<?php
declare(strict_types=1);
namespace Orto;

use PDO;

require __DIR__.'/core.php';
require __DIR__.'/family.php';
require __DIR__.'/parent-mail.php';

const PARENT_API_PATH = '/api/rodzic.php';
const PARENT_LOGIN_COOKIE = 'ortolama-parent-login';
const PARENT_LOGIN_TTL = 600;

function sendParentCode(PDO $db, array $data): never {
    $email = $data['email'] ?? '';
    if (!is_string($email) || strlen($email) > 254 || !filter_var($email, FILTER_VALIDATE_EMAIL)) stop(400);
    $parent = familyDigest('email', strtolower($email));
    if (!quota($db, 'family-mail-parent|'.$parent, 600, 3) ||
        !quota($db, 'family-mail-ip|'.($_SERVER['REMOTE_ADDR'] ?? ''), 3600, 8) ||
        !quota($db, 'family-mail-all', 3600, 18)) stop(429);
    familyCleanup($db);
    $browser = bin2hex(random_bytes(32));
    $challenge = substr(familyDigest('parent-login-browser', $browser), 0, 48);
    $challengeHash = familyDigest('challenge', $challenge);
    $code = sprintf('%06d', random_int(0, 999999));
    $expires = time() + PARENT_LOGIN_TTL;
    run($db, 'INSERT INTO ol_family_login(challenge_hash,parent_hash,code_hash,expires,attempts) VALUES(?,?,?,?,0)',
        [$challengeHash, $parent, familyDigest('login', $challenge.'|'.$code), $expires]);
    $link = parentLinkId($challenge).'.'.familyDigest('parent-login-link-token', $challenge);
    if (!sendParentLoginMail($email, $code, $link)) {
        run($db, 'DELETE FROM ol_family_login WHERE challenge_hash=?', [$challengeHash]);
        stop(503);
    }
    familyCookie(PARENT_LOGIN_COOKIE, $browser, $expires, PARENT_API_PATH);
    familyReply(['challenge' => $challenge]);
}

function parentLinkId(string $challenge): string {
    // Identyfikator w e-mailu jest niezależny od identyfikatora formularza kodu.
    return substr(familyDigest('parent-login-link-id', $challenge), 0, 48);
}

function verifyParentLink(PDO $db, array $data): never {
    $id = $data['challenge'] ?? '';
    $token = $data['token'] ?? '';
    if (!is_string($id) || !preg_match('/^[a-f0-9]{48}$/D', $id) ||
        !is_string($token) || !preg_match('/^[a-f0-9]{64}$/D', $token)) stop(400);

    $browser = familyToken(PARENT_LOGIN_COOKIE, 'parent-login-browser');
    if ($browser === null) stop(403);
    $challenge = substr($browser, 0, 48);
    if (!hash_equals(parentLinkId($challenge), $id) ||
        !hash_equals(familyDigest('parent-login-link-token', $challenge), $token)) stop(403);

    $hash = familyDigest('challenge', $challenge);
    $parent = run($db, 'SELECT parent_hash FROM ol_family_login WHERE challenge_hash=? AND expires>?',
        [$hash, time()])->fetchColumn();
    if (!$parent) stop(403);
    completeParentLogin($db, $hash, $parent);
}

function verifyParentCode(PDO $db, array $data): never {
    $challenge = $data['challenge'] ?? '';
    $code = $data['code'] ?? '';
    // Ośmiocyfrowe kody wysłane przed wdrożeniem pozostają ważne do wygaśnięcia.
    if (!is_string($challenge) || !preg_match('/^[a-f0-9]{48}$/D', $challenge) ||
        !is_string($code) || !preg_match('/^(?:[0-9]{6}|[0-9]{8})$/D', $code)) stop(400);
    $hash = familyDigest('challenge', $challenge);
    $attempt = run($db, 'UPDATE ol_family_login SET attempts=attempts+1
        WHERE challenge_hash=? AND expires>? AND attempts<3', [$hash, time()]);
    if ($attempt->rowCount() !== 1) stop(429);
    $row = run($db, 'SELECT parent_hash,code_hash FROM ol_family_login WHERE challenge_hash=?', [$hash])->fetch();
    if (!$row || !hash_equals($row['code_hash'], familyDigest('login', $challenge.'|'.$code))) stop(403);
    completeParentLogin($db, $hash, $row['parent_hash']);
}

function completeParentLogin(PDO $db, string $challengeHash, string $parent): never {
    $now = time();
    $db->beginTransaction();
    if (run($db, 'DELETE FROM ol_family_login WHERE challenge_hash=? AND expires>?',
        [$challengeHash, $now])->rowCount() !== 1) {
        $db->rollBack();
        stop(403);
    }
    $oldSession = familyToken(PARENT_COOKIE, 'session');
    if ($oldSession !== null) run($db, 'DELETE FROM ol_family_sessions WHERE token_hash=?', [$oldSession]);
    $session = bin2hex(random_bytes(32));
    $expires = $now + 7 * 86400;
    run($db, 'INSERT INTO ol_family_sessions(token_hash,parent_hash,expires,verified_at) VALUES(?,?,?,?)',
        [familyDigest('session', $session), $parent, $expires, $now]);
    $db->commit();
    familyCookie(PARENT_COOKIE, $session, $expires, PARENT_API_PATH);
    familyReply(['ok' => true]);
}

function parentDashboard(PDO $db, string $parent): never {
    familyCleanup($db);
    $devices = [];
    foreach (run($db, 'SELECT id,label,linked_at FROM ol_family_devices
        WHERE parent_hash=? AND expires>? ORDER BY linked_at DESC', [$parent,time()]) as $device) {
        $devices[$device['id']] = ['id' => $device['id'], 'label' => $device['label'], 'rounds' => []];
    }
    foreach ($devices as $id => &$device) {
        $rows = run($db, 'SELECT payload FROM ol_family_rounds
            WHERE device_id=? AND finished>=? ORDER BY finished DESC LIMIT 100',
            [$id,(time() - HISTORY_DAYS * 86400) * 1000]);
        foreach ($rows as $row) $device['rounds'][] = json_decode($row['payload'], true, 12, JSON_THROW_ON_ERROR);
    }
    unset($device);
    familyReply(['devices' => array_values($devices), 'consentVersion' => CONSENT_VERSION]);
}

function createPairing(PDO $db, string $parent, array $data): never {
    $session = familyToken(PARENT_COOKIE, 'session');
    $verified = run($db, 'SELECT verified_at FROM ol_family_sessions WHERE token_hash=? AND parent_hash=? AND expires>?',
        [$session,$parent,time()])->fetchColumn();
    if (!$verified || (int)$verified < time() - 600) stop(428);
    $label = $data['label'] ?? '';
    if (!is_string($label)) stop(400);
    $label = trim($label);
    if (($data['consentVersion'] ?? null) !== CONSENT_VERSION || ($data['guardian'] ?? false) !== true ||
        ($data['consent'] ?? false) !== true || !preg_match('/^[\p{L}\p{N} ._-]{1,30}$/uD', $label)) stop(400);
    if (!quota($db, 'family-issue-pair|'.$parent, 600, 10)) stop(429);
    familyCleanup($db);
    $db->beginTransaction();
    run($db, 'DELETE FROM ol_family_devices WHERE parent_hash=? AND linked_at IS NULL', [$parent]);
    $count = run($db, 'SELECT COUNT(*) FROM ol_family_devices WHERE parent_hash=? AND expires>?',
        [$parent,time()])->fetchColumn();
    if ((int)$count >= 8) {
        $db->rollBack();
        stop(409);
    }
    $code = strtoupper(bin2hex(random_bytes(5)));
    $id = bin2hex(random_bytes(16));
    $now = time();
    run($db, 'INSERT INTO ol_family_devices(id,parent_hash,label,pair_hash,pair_expires,consent_at,consent_version)
        VALUES(?,?,?,?,?,?,?)', [$id, $parent, $label, familyDigest('pair', $code), $now + 600, $now, CONSENT_VERSION]);
    $db->commit();
    familyReply(['code' => $code, 'expiresIn' => 600]);
}

function eraseDevice(PDO $db, string $parent, array $data): never {
    $id = $data['id'] ?? '';
    if (!is_string($id) || !preg_match('/^[a-f0-9]{32}$/D', $id)) stop(400);
    $db->beginTransaction();
    $changed = run($db, 'DELETE FROM ol_family_devices WHERE id=? AND parent_hash=?', [$id, $parent])->rowCount();
    if ($changed !== 1) {
        $db->rollBack();
        stop(404);
    }
    run($db, 'DELETE FROM ol_family_rounds WHERE device_id=?', [$id]);
    $db->commit();
    familyReply(['ok' => true]);
}

familyEndpoint(function (PDO $db, string $action, string $method): void {
    if ($method === 'GET') {
        if ($action === 'stan') parentDashboard($db, familyParent($db));
        return;
    }
    $data = familyRequest();
    if ($action === 'wyslij-kod') sendParentCode($db, $data);
    if ($action === 'zaloguj') verifyParentCode($db, $data);
    if ($action === 'zaloguj-linkiem') verifyParentLink($db, $data);
    $parent = familyParent($db);
    if ($action === 'polacz') createPairing($db, $parent, $data);
    if ($action === 'odlacz') eraseDevice($db, $parent, $data);
    if ($action === 'wyloguj') {
        run($db, 'DELETE FROM ol_family_sessions WHERE token_hash=?', [familyToken(PARENT_COOKIE, 'session')]);
        familyCookie(PARENT_COOKIE, '', 1, PARENT_API_PATH);
        familyReply(['ok' => true]);
    }
});
