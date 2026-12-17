<?php
declare(strict_types=1);
namespace Orto;

use PDO;
use Throwable;

const PARENT_COOKIE = 'ortolama-parent';
const DEVICE_COOKIE = 'ortolama-progress';
const PAIR_REQUEST_COOKIE = 'ortolama-progress-pair';
const DEVICE_API_PATH = '/api/postepy-urzadzenia.php';
const PAIR_TTL = 600;
const CONSENT_VERSION = 1;
const HISTORY_DAYS = 90;
const LINK_DAYS = 180;

function familyReply(array $data): never {
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode($data, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE);
    exit;
}

function familyRequest(int $limit = 8192): array {
    if (strtolower(trim(explode(';', $_SERVER['CONTENT_TYPE'] ?? '', 2)[0])) !== 'application/json' ||
        (int)($_SERVER['CONTENT_LENGTH'] ?? 0) > $limit) stop(400);
    $stream = fopen('php://input', 'rb');
    $body = $stream === false ? false : stream_get_contents($stream, $limit + 1);
    if ($body === false || strlen($body) > $limit) stop(400);
    $data = json_decode($body, true, 12);
    if (!is_array($data) || !str_starts_with(ltrim($body), '{')) stop(400);
    return $data;
}

function familySender(): string {
    $host = parse_url(config()['origin'], PHP_URL_HOST);
    $sender = config()['parent_mail_from'] ?? ('powiadomienia@'.$host);
    if (!is_string($sender) || !filter_var($sender, FILTER_VALIDATE_EMAIL) || !str_ends_with($sender, '@'.$host)) {
        stop(503);
    }
    return $sender;
}

function familyDatabase(): PDO {
    $db = db();
    $opts = $db->getAttribute(PDO::ATTR_DRIVER_NAME) === 'mysql'
        ? ' ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin' : '';
    $db->exec("CREATE TABLE IF NOT EXISTS ol_family_sessions (
        token_hash CHAR(64) PRIMARY KEY, parent_hash CHAR(64) NOT NULL, expires BIGINT NOT NULL, verified_at BIGINT NOT NULL
    )".$opts);
    $db->exec("CREATE TABLE IF NOT EXISTS ol_family_login (
        challenge_hash CHAR(64) PRIMARY KEY, parent_hash CHAR(64) NOT NULL, code_hash CHAR(64) NOT NULL,
        expires BIGINT NOT NULL, attempts INTEGER NOT NULL
    )".$opts);
    $db->exec("CREATE TABLE IF NOT EXISTS ol_family_login_links (
        link_id CHAR(48) PRIMARY KEY, challenge_hash CHAR(64) NOT NULL UNIQUE, token_hash CHAR(64) NOT NULL,
        approved_at BIGINT
    )".$opts);
    $db->exec("CREATE TABLE IF NOT EXISTS ol_family_devices (
        id CHAR(32) PRIMARY KEY, parent_hash CHAR(64) NOT NULL, label VARCHAR(100) NOT NULL,
        pair_hash CHAR(64) UNIQUE, pair_expires BIGINT, device_hash CHAR(64) UNIQUE,
        consent_at BIGINT NOT NULL, consent_version INTEGER NOT NULL, linked_at BIGINT, browser_since BIGINT, expires BIGINT
    )".$opts);
    $db->exec("CREATE TABLE IF NOT EXISTS ol_family_pairing_requests (
        device_id CHAR(32) PRIMARY KEY, qr_hash CHAR(64) NOT NULL UNIQUE,
        claim_hash CHAR(64) UNIQUE, approved_at BIGINT
    )".$opts);
    $deviceIndex = $opts ? ', INDEX ol_family_round_dates (finished)' : '';
    $db->exec("CREATE TABLE IF NOT EXISTS ol_family_rounds (
        device_id CHAR(32) NOT NULL, round_id CHAR(36) NOT NULL, finished BIGINT NOT NULL,
        payload TEXT NOT NULL, PRIMARY KEY(device_id,round_id)$deviceIndex
    )".$opts);
    if (!$opts) $db->exec('CREATE INDEX IF NOT EXISTS ol_family_round_dates ON ol_family_rounds(finished)');
    return $db;
}

function familyDigest(string $purpose, string $value): string {
    return hash_hmac('sha256', 'ortolama-family-v1|'.$purpose.'|'.$value, config()['key']);
}

function pairingNumber(string $claimHash): string {
    return sprintf('%04d', hexdec(substr(familyDigest('pair-number', $claimHash), 0, 7)) % 10000);
}

function prunePairingRequests(PDO $db): void {
    run($db, 'DELETE FROM ol_family_pairing_requests WHERE NOT EXISTS (SELECT 1 FROM ol_family_devices
        WHERE ol_family_devices.id=ol_family_pairing_requests.device_id)');
}

function familyToken(string $cookie, string $purpose): ?string {
    $value = $_COOKIE[$cookie] ?? '';
    return is_string($value) && preg_match('/^[a-f0-9]{64}$/D', $value) ? familyDigest($purpose, $value) : null;
}

function familyCookie(string $name, string $value, int $expires, string $path): void {
    setcookie($name, $value, [
        'expires' => $expires, 'path' => $path, 'secure' => str_starts_with(config()['origin'], 'https:'),
        'httponly' => true, 'samesite' => 'Strict',
    ]);
}

function familyParent(PDO $db): string {
    $token = familyToken(PARENT_COOKIE, 'session');
    $parent = $token === null ? false : run($db, 'SELECT parent_hash FROM ol_family_sessions
        WHERE token_hash=? AND expires>?', [$token, time()])->fetchColumn();
    if (!$parent) stop(401);
    return $parent;
}

function familyDevice(PDO $db): array {
    $token = familyToken(DEVICE_COOKIE, 'device');
    $device = $token === null ? false : run($db, 'SELECT id,label,linked_at,browser_since FROM ol_family_devices
        WHERE device_hash=? AND consent_version=? AND expires>?',
        [$token, CONSENT_VERSION, time()])->fetch();
    if (!$device) stop(401);
    return $device;
}

function familyCleanup(PDO $db): void {
    $now = time();
    if (!quota($db, 'family-retention', 3600, 1)) return;
    run($db, 'DELETE FROM ol_family_login WHERE expires<=?', [$now]);
    run($db, 'DELETE FROM ol_family_login_links WHERE NOT EXISTS (SELECT 1 FROM ol_family_login
        WHERE ol_family_login.challenge_hash=ol_family_login_links.challenge_hash)');
    run($db, 'DELETE FROM ol_family_sessions WHERE expires<=?', [$now]);
    run($db, 'DELETE FROM ol_family_devices WHERE linked_at IS NULL AND pair_expires<=?', [$now]);
    prunePairingRequests($db);
    run($db, 'DELETE FROM ol_family_rounds WHERE finished<?', [($now - HISTORY_DAYS * 86400) * 1000]);
    $db->beginTransaction();
    run($db, 'DELETE FROM ol_family_devices WHERE expires<=?', [$now]);
    run($db, 'DELETE FROM ol_family_rounds WHERE NOT EXISTS (SELECT 1 FROM ol_family_devices
        WHERE ol_family_devices.id=ol_family_rounds.device_id)');
    $db->commit();
}

function familyEndpoint(callable $action): never {
    $method = $_SERVER['REQUEST_METHOD'] ?? '';
    if ($method !== 'POST' && $method !== 'GET') stop(405);
    $name = $_GET['akcja'] ?? 'stan';
    if (!is_string($name)) stop(400);
    verifyHost($method === 'POST');
    if (($_SERVER['HTTP_SEC_FETCH_SITE'] ?? 'same-origin') !== 'same-origin') stop(403);
    try {
        $action(familyDatabase(), $name, $method);
    } catch (Throwable) {
        stop(503);
    }
    stop(404);
}
