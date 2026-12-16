<?php
declare(strict_types=1);
namespace Orto;
use PDO;

ini_set('display_errors', '0');
date_default_timezone_set('Europe/Warsaw');
header('Cache-Control: no-store, private');
header('X-Content-Type-Options: nosniff');
// Formularze logowania i wylogowania potrzebują Origin, bez ścieżki ani parametrów.
header('Referrer-Policy: strict-origin');
header('X-Robots-Tag: noindex, nofollow');

function stop(int $status, string $message = ''): never {
    http_response_code($status);
    header('Content-Type: text/plain; charset=utf-8');
    exit($message);
}
function config(): array {
    static $config;
    if (isset($config)) return $config;
    // Katalog prywatny jest obok katalogu WWW. Serwer nigdy nie zakłada hasła domyślnego.
    $path = getenv('ORTOLAMA_CONFIG') ?: dirname(__DIR__, 2).'/.ortolama/config.php';
    if (!is_file($path)) stop(503, 'Panel czeka na konfigurację serwera.');
    $config = require $path;
    if (!is_string($config['hash'] ?? null) || !password_get_info($config['hash'])['algo'] ||
        strlen($config['key'] ?? '') < 32 || empty($config['origin'])) stop(503);
    return $config;
}
function verifyHost(bool $post = false): void {
    $origin = config()['origin'];
    $tls = ($_SERVER['HTTPS'] ?? '') === 'on' || ($_SERVER['HTTPS'] ?? '') === '1' ||
           ($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https';
    $actual = ($tls ? 'https://' : 'http://').($_SERVER['HTTP_HOST'] ?? '');
    if ($origin !== $actual || ($post && ($origin !== ($_SERVER['HTTP_ORIGIN'] ?? '') ||
        ($_SERVER['HTTP_SEC_FETCH_SITE'] ?? 'same-origin') !== 'same-origin'))) stop(403);
}
function db(): PDO {
    $c = config();
    $db = new PDO($c['dsn'], $c['user'] ?? null, $c['password'] ?? null,
        [PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE=>PDO::FETCH_ASSOC]);
    $mysql = $db->getAttribute(PDO::ATTR_DRIVER_NAME) === 'mysql';
    if (!$mysql) $db->exec('PRAGMA busy_timeout=3500');
    $opts = $mysql ? ' ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin' : '';
    $db->exec("CREATE TABLE IF NOT EXISTS ol_counts (
        day_key CHAR(10) NOT NULL, item VARCHAR(180) NOT NULL, tally TEXT NOT NULL,
        PRIMARY KEY(day_key,item))".$opts);
    $index = $mysql ? ', INDEX ol_expiry(expires)' : '';
    $db->exec("CREATE TABLE IF NOT EXISTS ol_recent (
        token CHAR(64) PRIMARY KEY, expires INTEGER NOT NULL, hits INTEGER NOT NULL$index)".$opts);
    if (!$mysql) $db->exec('CREATE INDEX IF NOT EXISTS ol_expiry ON ol_recent(expires)');
    return $db;
}
function run(PDO $db, string $sql, array $params = []): \PDOStatement {
    $q = $db->prepare($sql);
    $q->execute($params);
    return $q;
}
function insertOnce(PDO $db, string $sql, array $params): void {
    $mysql = $db->getAttribute(PDO::ATTR_DRIVER_NAME) === 'mysql';
    run($db, ($mysql ? 'INSERT IGNORE INTO ' : 'INSERT OR IGNORE INTO ').$sql, $params);
}
function quota(PDO $db, string $tag, int $ttl, int $limit): bool {
    $token = hash_hmac('sha256', $tag, config()['key']);
    $now = time();
    insertOnce($db, 'ol_recent(token,expires,hits) VALUES(?,?,0)', [$token,$now+$ttl]);
    $stmt = run($db, 'UPDATE ol_recent SET hits=CASE WHEN expires<=? THEN 1 ELSE hits+1 END,
          expires=CASE WHEN expires<=? THEN ? ELSE expires END WHERE token=? AND (expires<=? OR hits<?)',
          [$now,$now,$now+$ttl,$token,$now,$limit]);
    return $stmt->rowCount() === 1;
}

// Zmiany zawsze w jednej transakcji. INSERT przed SELECT blokuje też pierwszy przyrost w SQLite.
function change(PDO $db, string $day, string $item, callable $fn): void {
    $mysql = $db->getAttribute(PDO::ATTR_DRIVER_NAME) === 'mysql';
    $conflict = $mysql ? ' ON DUPLICATE KEY UPDATE tally=tally' : ' ON CONFLICT(day_key,item) DO NOTHING';
    run($db,"INSERT INTO ol_counts(day_key,item,tally) VALUES(?,?,'{}')".$conflict, [$day,$item]);
    $lock = $mysql ? ' FOR UPDATE' : '';
    $row = run($db,'SELECT tally FROM ol_counts WHERE day_key=? AND item=?'.$lock,[$day,$item])->fetchColumn();
    $data = json_decode($row, true, 16, JSON_THROW_ON_ERROR);
    $fn($data);
    run($db,'UPDATE ol_counts SET tally=? WHERE day_key=? AND item=?',
        [json_encode($data,JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE),$day,$item]);
}
function inc(array &$row, string|int $key, int $delta=1): void {
    $row[$key] = ($row[$key] ?? 0) + $delta;
}
function catalog(): array {
    static $bank;
    return $bank ??= json_decode(file_get_contents(__DIR__.'/katalog.json'), true, 16, JSON_THROW_ON_ERROR);
}
