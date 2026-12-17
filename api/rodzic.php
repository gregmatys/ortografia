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
    $method = $data['metoda'] ?? 'link';
    if ($method !== 'link' && $method !== 'kod') stop(400);
    $parent = familyDigest('email', strtolower($email));
    if (!quota($db, 'family-mail-parent|'.$parent, 600, 3) ||
        !quota($db, 'family-mail-ip|'.($_SERVER['REMOTE_ADDR'] ?? ''), 3600, 8) ||
        !quota($db, 'family-mail-all', 3600, 18)) stop(429);
    familyCleanup($db);
    $browser = $method === 'link' ? bin2hex(random_bytes(32)) : null;
    $challenge = $browser === null ? bin2hex(random_bytes(24)) : substr(familyDigest('parent-login-browser', $browser), 0, 48);
    $challengeHash = familyDigest('challenge', $challenge);
    $linkId = parentLinkId($challenge);
    $token = familyDigest('parent-login-link-token', $challenge);
    $code = $method === 'kod' ? sprintf('%06d', random_int(0, 999999)) : '';
    $expires = time() + PARENT_LOGIN_TTL;
    $db->beginTransaction();
    run($db, 'INSERT INTO ol_family_login(challenge_hash,parent_hash,code_hash,expires,attempts) VALUES(?,?,?,?,0)',
        [$challengeHash, $parent, familyDigest('login', $challenge.'|'.$code), $expires]);
    if ($browser !== null) {
        run($db, 'INSERT INTO ol_family_login_links(link_id,challenge_hash,token_hash) VALUES(?,?,?)',
            [$linkId, $challengeHash, familyDigest('parent-mail-link', $token)]);
    }
    $db->commit();
    if (!sendParentLoginMail($email, $code, $browser === null ? '' : $linkId.'.'.$token)) {
        $db->beginTransaction();
        run($db, 'DELETE FROM ol_family_login WHERE challenge_hash=?', [$challengeHash]);
        run($db, 'DELETE FROM ol_family_login_links WHERE challenge_hash=?', [$challengeHash]);
        $db->commit();
        stop(503);
    }
    if ($browser === null) familyReply(['challenge' => $challenge]);
    familyCookie(PARENT_LOGIN_COOKIE, $browser, $expires, PARENT_API_PATH);
    familyReply(['challenge' => $challenge, 'numer' => parentLoginNumber($challengeHash)]);
}

function parentLinkId(string $challenge): string {
    // Identyfikator w e-mailu jest niezależny od identyfikatora formularza kodu.
    return substr(familyDigest('parent-login-link-id', $challenge), 0, 48);
}

function parentLoginNumber(string $challengeHash): string {
    $digest = familyDigest('parent-login-number', $challengeHash);
    return sprintf('%04d', hexdec(substr($digest, 0, 7)) % 10000);
}

function findParentLink(PDO $db, array $data): ?array {
    $id = $data['challenge'] ?? '';
    $token = $data['token'] ?? '';
    if (!is_string($id) || !preg_match('/^[a-f0-9]{48}$/D', $id) ||
        !is_string($token) || !preg_match('/^[a-f0-9]{64}$/D', $token)) stop(400);

    $link = run($db, 'SELECT links.challenge_hash, links.token_hash, login.parent_hash
        FROM ol_family_login_links links JOIN ol_family_login login ON login.challenge_hash=links.challenge_hash
        WHERE links.link_id=? AND links.approved_at IS NULL AND login.expires>?', [$id, time()])->fetch();
    if (!$link || !hash_equals($link['token_hash'], familyDigest('parent-mail-link', $token))) return null;
    return $link;
}

function verifyParentLink(PDO $db, array $data): never {
    $link = findParentLink($db, $data);
    $browser = familyToken(PARENT_LOGIN_COOKIE, 'parent-login-browser');
    if ($link) {
        if ($browser !== null && hash_equals($link['challenge_hash'], familyDigest('challenge', substr($browser, 0, 48)))) {
            completeParentLogin($db, $link['challenge_hash'], $link['parent_hash']);
        }
        familyReply(['numer' => parentLoginNumber($link['challenge_hash'])]);
    }

    // Wiadomości wysłane przed dodaniem potwierdzenia na drugim urządzeniu.
    $challenge = $browser === null ? '' : substr($browser, 0, 48);
    if ($challenge === '' || !hash_equals(parentLinkId($challenge), $data['challenge']) ||
        !hash_equals(familyDigest('parent-login-link-token', $challenge), $data['token'])) stop(403);
    $hash = familyDigest('challenge', $challenge);
    $parent = run($db, 'SELECT login.parent_hash FROM ol_family_login login
        LEFT JOIN ol_family_login_links links ON links.challenge_hash=login.challenge_hash
        WHERE login.challenge_hash=? AND login.expires>? AND links.link_id IS NULL',
        [$hash, time()])->fetchColumn();
    if (!$parent) stop(403);
    completeParentLogin($db, $hash, $parent);
}

function approveParentLogin(PDO $db, array $data): never {
    $number = $data['numer'] ?? '';
    if (!is_string($number) || !preg_match('/^[0-9]{4}$/D', $number)) stop(400);
    $link = findParentLink($db, $data);
    if (!$link || !hash_equals(parentLoginNumber($link['challenge_hash']), $number)) stop(403);

    $now = time();
    $db->beginTransaction();
    $login = run($db, 'UPDATE ol_family_login SET attempts=attempts+3 WHERE challenge_hash=? AND expires>?',
        [$link['challenge_hash'], $now]);
    if ($login->rowCount() !== 1) {
        $db->rollBack();
        stop(403);
    }
    $approval = run($db, 'UPDATE ol_family_login_links SET approved_at=?
        WHERE challenge_hash=? AND approved_at IS NULL', [$now, $link['challenge_hash']]);
    if ($approval->rowCount() !== 1) {
        $db->rollBack();
        stop(403);
    }
    $db->commit();
    familyReply(['ok' => true]);
}

function finishApprovedParentLogin(PDO $db, array $data): never {
    $challenge = $data['challenge'] ?? '';
    if (!is_string($challenge) || !preg_match('/^[a-f0-9]{48}$/D', $challenge)) stop(400);
    $browser = familyToken(PARENT_LOGIN_COOKIE, 'parent-login-browser');
    if ($browser === null || !hash_equals(substr($browser, 0, 48), $challenge)) stop(403);

    $hash = familyDigest('challenge', $challenge);
    $row = run($db, 'SELECT login.parent_hash, links.approved_at
        FROM ol_family_login login LEFT JOIN ol_family_login_links links ON links.challenge_hash=login.challenge_hash
        WHERE login.challenge_hash=? AND login.expires>?', [$hash, time()])->fetch();
    if (!$row) stop(403);
    if ($row['approved_at'] === null) familyReply(['ok' => false]);
    completeParentLogin($db, $hash, $row['parent_hash'], true);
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

function completeParentLogin(PDO $db, string $challengeHash, string $parent, bool $approved = false): never {
    $now = time();
    $db->beginTransaction();
    $condition = $approved ? 'IS NOT NULL' : 'IS NULL';
    if (run($db, 'DELETE FROM ol_family_login WHERE challenge_hash=? AND expires>?
        AND (SELECT approved_at FROM ol_family_login_links WHERE challenge_hash=?) '.$condition,
        [$challengeHash, $now, $challengeHash])->rowCount() !== 1) {
        $db->rollBack();
        stop(403);
    }
    run($db, 'DELETE FROM ol_family_login_links WHERE challenge_hash=?', [$challengeHash]);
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
    prunePairingRequests($db);
    $count = run($db, 'SELECT COUNT(*) FROM ol_family_devices WHERE parent_hash=? AND expires>?',
        [$parent,time()])->fetchColumn();
    if ((int)$count >= 8) {
        $db->rollBack();
        stop(409);
    }
    $id = bin2hex(random_bytes(16));
    $qr = bin2hex(random_bytes(32));
    $now = time();
    $mysql = $db->getAttribute(PDO::ATTR_DRIVER_NAME) === 'mysql';
    $ignore = $mysql ? ' ON DUPLICATE KEY UPDATE pair_hash=pair_hash' : ' ON CONFLICT(pair_hash) DO NOTHING';
    for ($attempt = 0; $attempt < 5; $attempt++) {
        $code = sprintf('%06d', random_int(0, 999999));
        $inserted = run($db, 'INSERT INTO ol_family_devices(id,parent_hash,label,pair_hash,pair_expires,consent_at,consent_version)
            VALUES(?,?,?,?,?,?,?)'.$ignore, [$id, $parent, $label, familyDigest('pair', $code), $now + PAIR_TTL, $now, CONSENT_VERSION]);
        if ($inserted->rowCount() === 1) {
            run($db, 'INSERT INTO ol_family_pairing_requests(device_id,qr_hash) VALUES(?,?)',
                [$id, familyDigest('pair-qr', $qr)]);
            $db->commit();
            familyReply(['id' => $id, 'code' => $code, 'qr' => $qr, 'expiresIn' => PAIR_TTL]);
        }
    }
    $db->rollBack();
    stop(503);
}

function parentPairingId(array $data): string {
    $id = $data['id'] ?? '';
    if (!is_string($id) || !preg_match('/^[a-f0-9]{32}$/D', $id)) stop(400);
    return $id;
}

function parentPairingStatus(PDO $db, string $parent, array $data): never {
    $id = parentPairingId($data);
    $pair = run($db, 'SELECT device.linked_at, device.pair_expires, request.claim_hash, request.approved_at
        FROM ol_family_devices device LEFT JOIN ol_family_pairing_requests request ON request.device_id=device.id
        WHERE device.id=? AND device.parent_hash=?', [$id, $parent])->fetch();
    if (!$pair) stop(404);
    if ($pair['linked_at'] !== null) familyReply(['stan' => 'polaczone']);
    if ((int)$pair['pair_expires'] <= time()) stop(403);
    if ($pair['approved_at'] !== null) familyReply(['stan' => 'potwierdzone']);
    if ($pair['claim_hash'] === null) familyReply(['stan' => 'oczekuje']);
    familyReply(['stan' => 'do-potwierdzenia', 'numer' => pairingNumber($pair['claim_hash'])]);
}

function approveDevicePairing(PDO $db, string $parent, array $data): never {
    $id = parentPairingId($data);
    $number = $data['numer'] ?? '';
    if (!is_string($number) || !preg_match('/^[0-9]{4}$/D', $number)) stop(400);
    $pair = run($db, 'SELECT request.claim_hash, request.approved_at FROM ol_family_devices device
        LEFT JOIN ol_family_pairing_requests request ON request.device_id=device.id
        WHERE device.id=? AND device.parent_hash=? AND (device.linked_at IS NOT NULL OR device.pair_expires>?)',
        [$id, $parent, time()])->fetch();
    if (!$pair) stop(404);
    $claim = $pair['claim_hash'];
    if ($claim === null || !hash_equals(pairingNumber($claim), $number)) stop(403);
    if ($pair['approved_at'] !== null) familyReply(['ok' => true]);
    $now = time();
    $updated = run($db, 'UPDATE ol_family_pairing_requests SET approved_at=? WHERE device_id=? AND claim_hash=?
        AND approved_at IS NULL AND EXISTS (SELECT 1 FROM ol_family_devices
        WHERE id=? AND parent_hash=? AND pair_expires>? AND linked_at IS NULL)', [$now, $id, $claim, $id, $parent, $now]);
    if ($updated->rowCount() !== 1) stop(403);
    familyReply(['ok' => true]);
}

function cancelDevicePairing(PDO $db, string $parent, array $data): never {
    $id = parentPairingId($data);
    $db->beginTransaction();
    if (run($db, 'DELETE FROM ol_family_devices WHERE id=? AND parent_hash=? AND linked_at IS NULL',
        [$id, $parent])->rowCount() !== 1) {
        $db->rollBack();
        stop(404);
    }
    run($db, 'DELETE FROM ol_family_pairing_requests WHERE device_id=?', [$id]);
    $db->commit();
    familyReply(['ok' => true]);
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
    run($db, 'DELETE FROM ol_family_pairing_requests WHERE device_id=?', [$id]);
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
    if ($action === 'potwierdz-link') approveParentLogin($db, $data);
    if ($action === 'sprawdz-logowanie') finishApprovedParentLogin($db, $data);
    $parent = familyParent($db);
    if ($action === 'polacz') createPairing($db, $parent, $data);
    if ($action === 'stan-polaczenia') parentPairingStatus($db, $parent, $data);
    if ($action === 'potwierdz-polaczenie') approveDevicePairing($db, $parent, $data);
    if ($action === 'odrzuc-polaczenie') cancelDevicePairing($db, $parent, $data);
    if ($action === 'odlacz') eraseDevice($db, $parent, $data);
    if ($action === 'wyloguj') {
        run($db, 'DELETE FROM ol_family_sessions WHERE token_hash=?', [familyToken(PARENT_COOKIE, 'session')]);
        familyCookie(PARENT_COOKIE, '', 1, PARENT_API_PATH);
        familyReply(['ok' => true]);
    }
});
