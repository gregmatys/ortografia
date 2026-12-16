<?php
declare(strict_types=1);
namespace Orto;

use PDO;

require __DIR__.'/core.php';
require __DIR__.'/family.php';

function linkDevice(PDO $db, array $data): never {
    $code = $data['code'] ?? '';
    $clock = $data['timestamp'] ?? null;
    if (!is_string($code) || !preg_match('/^[A-F0-9]{10}$/D', $code) || !is_int($clock) ||
        $clock < 1577836800000 || $clock > 4102444800000) stop(400);
    if (!quota($db, 'family-redeem-pair|'.($_SERVER['REMOTE_ADDR'] ?? ''), 600, 20)) stop(429);
    $old = familyToken(DEVICE_COOKIE, 'device');
    if ($old !== null && run($db, 'SELECT id FROM ol_family_devices WHERE device_hash=? AND expires>?',
        [$old, time()])->fetchColumn()) stop(409);
    $device = bin2hex(random_bytes(32));
    $now = time();
    $linkedAt = (int)floor(microtime(true) * 1000);
    $expires = $now + LINK_DAYS * 86400;
    $updated = run($db, 'UPDATE ol_family_devices SET device_hash=?,linked_at=?,browser_since=?,expires=?,pair_hash=NULL,pair_expires=NULL
        WHERE pair_hash=? AND pair_expires>? AND device_hash IS NULL AND consent_version=?',
        [familyDigest('device', $device), $linkedAt, $clock, $expires, familyDigest('pair', $code), $now, CONSENT_VERSION]);
    if ($updated->rowCount() !== 1) stop(403);
    familyCookie(DEVICE_COOKIE, $device, $expires, '/api/postepy-urzadzenia.php');
    $id = run($db, 'SELECT id FROM ol_family_devices WHERE device_hash=?',
        [familyDigest('device', $device)])->fetchColumn();
    if (!$id) stop(401);
    familyReply(['id' => $id]);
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
        !is_int($score) || !is_int($total) || $total < 1 || $total > $bank['topics'][$topic]['size'] ||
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
        if ($action === 'stan') {
            $device = familyDevice($db);
            familyReply(['id' => $device['id'], 'label' => $device['label'], 'since' => (int)$device['browser_since']]);
        }
        return;
    }
    $data = familyRequest(24576);
    if ($action === 'polacz') linkDevice($db, $data);
    if ($action === 'zapisz') saveSummaries($db, familyDevice($db), $data);
});
