<?php
declare(strict_types=1);
namespace Orto;

use PDO;

require __DIR__.'/core.php';
require __DIR__.'/family.php';

function pairingDeviceIsLinked(PDO $db): bool {
    $current = familyToken(DEVICE_COOKIE, 'device');
    return $current !== null && (bool)run($db, 'SELECT id FROM ol_family_devices WHERE device_hash=? AND expires>?',
        [$current, time()])->fetchColumn();
}

function pairingClock(array $data): int {
    $clock = $data['timestamp'] ?? null;
    if (!is_int($clock) || $clock < 1577836800000 || $clock > 4102444800000) stop(400);
    return $clock;
}

function linkDevice(PDO $db, array $data): never {
    $code = $data['code'] ?? '';
    if (!is_string($code) || !preg_match('/^[A-F0-9]{10}$/D', $code)) stop(400);
    $clock = pairingClock($data);
    if (!quota($db, 'family-redeem-pair|'.($_SERVER['REMOTE_ADDR'] ?? ''), 600, 20)) stop(429);
    if (pairingDeviceIsLinked($db)) stop(409);
    $device = bin2hex(random_bytes(32));
    $now = time();
    $linkedAt = (int)floor(microtime(true) * 1000);
    $expires = $now + LINK_DAYS * 86400;
    $updated = run($db, 'UPDATE ol_family_devices SET device_hash=?,linked_at=?,browser_since=?,expires=?,pair_hash=NULL,pair_expires=NULL
        WHERE pair_hash=? AND pair_expires>? AND device_hash IS NULL AND consent_version=?',
        [familyDigest('device', $device), $linkedAt, $clock, $expires, familyDigest('pair', $code), $now, CONSENT_VERSION]);
    if ($updated->rowCount() !== 1) stop(403);
    familyCookie(DEVICE_COOKIE, $device, $expires, DEVICE_API_PATH);
    $id = run($db, 'SELECT id FROM ol_family_devices WHERE device_hash=?',
        [familyDigest('device', $device)])->fetchColumn();
    if (!$id) stop(401);
    familyReply(['id' => $id]);
}

function requestDevicePairing(PDO $db, array $data): never {
    $code = $data['code'] ?? '';
    if (!is_string($code) || !preg_match('/^(?:[0-9]{6}|[a-f0-9]{64})$/D', $code)) stop(400);
    if (pairingDeviceIsLinked($db)) stop(409);
    $isQr = strlen($code) === 64;
    $ip = $_SERVER['REMOTE_ADDR'] ?? '';
    $hash = familyDigest($isQr ? 'pair-qr' : 'pair', $code);
    $field = $isQr ? 'request.qr_hash' : 'device.pair_hash';
    $now = time();
    $pair = run($db, 'SELECT device.id, device.pair_expires, request.claim_hash
        FROM ol_family_devices device JOIN ol_family_pairing_requests request ON request.device_id=device.id
        WHERE '.$field.'=? AND device.pair_expires>? AND device.linked_at IS NULL AND device.consent_version=?',
        [$hash, $now, CONSENT_VERSION])->fetch();
    if ($pair && $pair['claim_hash'] !== null) {
        $existing = familyToken(PAIR_REQUEST_COOKIE, 'pair-claim');
        if ($existing !== null && hash_equals($pair['claim_hash'], $existing)) {
            familyReply(['id' => $pair['id'], 'numer' => pairingNumber($existing)]);
        }
    }
    if (!quota($db, 'family-pair-request|'.$ip, PAIR_TTL, 20) ||
        (!$isQr && (!quota($db, 'family-pair-digits|'.$ip, PAIR_TTL, 5) ||
                    !quota($db, 'family-pair-digits-all', PAIR_TTL, 120)))) stop(429);
    if (!$pair) stop(403);
    if ($pair['claim_hash'] !== null) stop(409);

    $claim = bin2hex(random_bytes(32));
    $claimHash = familyDigest('pair-claim', $claim);
    $updated = run($db, 'UPDATE ol_family_pairing_requests SET claim_hash=? WHERE device_id=? AND claim_hash IS NULL
        AND EXISTS (SELECT 1 FROM ol_family_devices WHERE id=? AND pair_expires>? AND linked_at IS NULL AND consent_version=?)',
        [$claimHash, $pair['id'], $pair['id'], $now, CONSENT_VERSION]);
    if ($updated->rowCount() !== 1) stop(409);
    familyCookie(PAIR_REQUEST_COOKIE, $claim, (int)$pair['pair_expires'], DEVICE_API_PATH);
    familyReply(['id' => $pair['id'], 'numer' => pairingNumber($claimHash)]);
}

function currentDevicePairing(PDO $db): never {
    $claim = familyToken(PAIR_REQUEST_COOKIE, 'pair-claim');
    if ($claim === null) stop(401);
    $pair = run($db, 'SELECT device.id FROM ol_family_devices device
        JOIN ol_family_pairing_requests request ON request.device_id=device.id
        WHERE request.claim_hash=? AND device.pair_expires>? AND device.linked_at IS NULL AND device.consent_version=?',
        [$claim, time(), CONSENT_VERSION])->fetch();
    if (!$pair) stop(401);
    familyReply(['id' => $pair['id'], 'numer' => pairingNumber($claim)]);
}

function receiveDevicePairing(PDO $db, array $data): never {
    $id = $data['id'] ?? '';
    if (!is_string($id) || !preg_match('/^[a-f0-9]{32}$/D', $id)) stop(400);
    $clock = pairingClock($data);
    $claim = familyToken(PAIR_REQUEST_COOKIE, 'pair-claim');
    if ($claim === null) stop(403);
    $now = time();
    $pair = run($db, 'SELECT request.approved_at FROM ol_family_devices device
        JOIN ol_family_pairing_requests request ON request.device_id=device.id
        WHERE device.id=? AND request.claim_hash=? AND device.pair_expires>? AND device.linked_at IS NULL
        AND device.consent_version=?', [$id, $claim, $now, CONSENT_VERSION])->fetch();
    if (!$pair) stop(403);
    if ($pair['approved_at'] === null) familyReply(['ok' => false]);
    if (pairingDeviceIsLinked($db)) stop(409);

    $device = bin2hex(random_bytes(32));
    $linkedAt = (int)floor(microtime(true) * 1000);
    $expires = $now + LINK_DAYS * 86400;
    $updated = run($db, 'UPDATE ol_family_devices SET device_hash=?,linked_at=?,browser_since=?,expires=?,
        pair_hash=NULL,pair_expires=NULL WHERE id=? AND linked_at IS NULL AND pair_expires>? AND consent_version=?
        AND EXISTS (SELECT 1 FROM ol_family_pairing_requests WHERE device_id=? AND claim_hash=? AND approved_at IS NOT NULL)',
        [familyDigest('device', $device), $linkedAt, $clock, $expires, $id, $now, CONSENT_VERSION, $id, $claim]);
    if ($updated->rowCount() !== 1) stop(403);
    familyCookie(DEVICE_COOKIE, $device, $expires, DEVICE_API_PATH);
    familyCookie(PAIR_REQUEST_COOKIE, '', 1, DEVICE_API_PATH);
    familyReply(['ok' => true, 'id' => $id]);
}

function cancelDeviceRequest(PDO $db, array $data): never {
    $id = $data['id'] ?? '';
    if (!is_string($id) || !preg_match('/^[a-f0-9]{32}$/D', $id)) stop(400);
    $claim = familyToken(PAIR_REQUEST_COOKIE, 'pair-claim');
    if ($claim === null) stop(403);
    $db->beginTransaction();
    // Odbiór połączenia i anulowanie konkurują o ten sam wiersz urządzenia.
    $removed = run($db, 'DELETE FROM ol_family_devices WHERE id=? AND linked_at IS NULL
        AND EXISTS (SELECT 1 FROM ol_family_pairing_requests WHERE device_id=? AND claim_hash=?)', [$id, $id, $claim]);
    if ($removed->rowCount() !== 1) {
        $db->rollBack();
        stop(403);
    }
    run($db, 'DELETE FROM ol_family_pairing_requests WHERE device_id=?', [$id]);
    $db->commit();
    familyCookie(PAIR_REQUEST_COOKIE, '', 1, DEVICE_API_PATH);
    familyReply(['ok' => true]);
}

function validSummary(array $round, int $since, int $clockShift): ?array {
    $id = $round['id'] ?? '';
    $topic = $round['topicId'] ?? '';
    $mode = $round['mode'] ?? '';
    $timestamp = $round['finishedAt'] ?? null;
    $finished = is_int($timestamp) && $timestamp >= 1577836800000 && $timestamp <= 4102444800000
        ? $timestamp + $clockShift : null;
    $score = $round['score'] ?? null;
    $total = $round['total'] ?? null;
    $level = $round['level'] ?? null;
    $misses = $round['mistakes'] ?? null;
    $review = $round['review'] ?? null;
    $bank = catalog();
    if (!is_string($id) || !preg_match('/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/D', $id) ||
        !is_string($topic) || !isset($bank['topics'][$topic]) || !in_array($mode, ['game', 'learn', 'timed'], true) ||
        !is_int($finished) || $finished < $since || $finished > (time() + 300) * 1000 ||
        !is_int($score) || !is_int($total) || $total < 1 || $total > max(12, $bank['topics'][$topic]['size']) ||
        $score < 0 || $score > $total || !is_bool($review) ||
        ($level !== null && !in_array($level, [1, 2, 3], true)) || !is_array($misses) || count($misses) !== $total - $score) {
        return null;
    }
    static $words = null;
    if ($words === null) {
        $words = [];
        foreach ($bank['tasks'] as $task) $words[$task['topic']][$task['word']] = true;
    }
    $mistakes = [];
    foreach ($misses as $miss) {
        $source = $miss['topicId'] ?? '';
        $word = $miss['word'] ?? '';
        if (!is_string($source) || !is_string($word) || !isset($words[$source][$word]) ||
            ($source !== $topic && $topic !== 'miks') || isset($mistakes[$word])) return null;
        $mistakes[$word] = $word;
    }
    return ['id' => $id, 'topic' => $bank['topics'][$topic]['title'], 'mode' => $mode, 'finishedAt' => $finished,
        'score' => $score, 'total' => $total, 'coins' => $mode === 'game' ? $score : 0, 'level' => $level,
        'review' => $review, 'mistakes' => array_values($mistakes)];
}

function saveSummaries(PDO $db, array $device, array $data): never {
    $items = $data['rounds'] ?? null;
    if (!is_array($items) || count($items) < 1 || count($items) > 15) stop(400);
    $since = max((int)$device['linked_at'], (time() - HISTORY_DAYS * 86400) * 1000);
    $clockShift = (int)$device['linked_at'] - (int)$device['browser_since'];
    $db->beginTransaction();
    // Zapis i odłączenie blokują ten sam wiersz przed zmianą historii.
    $token = familyToken(DEVICE_COOKIE, 'device');
    $mysql = $db->getAttribute(PDO::ATTR_DRIVER_NAME) === 'mysql';
    if (!$mysql) run($db, 'UPDATE ol_family_devices SET device_hash=device_hash WHERE id=? AND device_hash=?',
        [$device['id'], $token]);
    $stillLinked = run($db, 'SELECT id FROM ol_family_devices
        WHERE id=? AND device_hash=? AND expires>?'.($mysql ? ' FOR UPDATE' : ''),
        [$device['id'], $token, time()])->fetchColumn();
    if (!$stillLinked) {
        $db->rollBack();
        stop(401);
    }
    $saved = [];
    foreach ($items as $item) {
        $summary = is_array($item) ? validSummary($item, $since, $clockShift) : null;
        if (!$summary) continue;
        insertOnce($db, 'ol_family_rounds(device_id,round_id,finished,payload) VALUES(?,?,?,?)',
            [$device['id'], $summary['id'], $summary['finishedAt'],
                json_encode($summary, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE)]);
        $saved[] = $summary['id'];
    }
    $db->commit();
    familyReply(['saved' => $saved]);
}

familyEndpoint(function (PDO $db, string $action, string $method): void {
    if ($method === 'GET') {
        if ($action === 'oczekuje-na-polaczenie') currentDevicePairing($db);
        if ($action === 'stan') {
            $device = familyDevice($db);
            familyReply(['id' => $device['id'], 'label' => $device['label'], 'since' => (int)$device['browser_since']]);
        }
        return;
    }
    $data = familyRequest(24576);
    if ($action === 'polacz') linkDevice($db, $data);
    if ($action === 'zglos-polaczenie') requestDevicePairing($db, $data);
    if ($action === 'odbierz-polaczenie') receiveDevicePairing($db, $data);
    if ($action === 'anuluj-prosbe') cancelDeviceRequest($db, $data);
    if ($action === 'zapisz') saveSummaries($db, familyDevice($db), $data);
});
