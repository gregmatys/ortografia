<?php
declare(strict_types=1);
namespace Orto;

use lbuchs\WebAuthn\WebAuthn;
use PDO;

// lbuchs/WebAuthn v2.2.0, MIT, 20adb4a240c3997bd8cac7dc4dde38ab0bea0ed1.
// Ładujemy bibliotekę dopiero przy weryfikacji odpowiedzi, niezależnie od logowania hasłem.
function base64Url(string $bytes): string {
    return rtrim(strtr(base64_encode($bytes), '+/', '-_'), '=');
}

function keyBytes(string $field, int $max): string {
    $value = $_POST[$field] ?? null;
    if (!is_string($value) || !$value || strlen($value) > 2 * $max) stop(400);
    $bytes = base64_decode(strtr($value, '-_', '+/'), true);
    if ($bytes === false || strlen($bytes) > $max || base64Url($bytes) !== $value) stop(400);
    return $bytes;
}

function keyReply(array $data): never {
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode($data, JSON_THROW_ON_ERROR);
    exit;
}

// Identyfikator konta nie ujawnia danych administratora. Zmiana konfiguracji hasła
// lub klucza serwera unieważnia poprzednie powiązania i sesje.
function keyOwner(string $binding): string {
    return hash_hmac('sha256', 'webauthn|'.config()['origin'], $binding);
}

function keyDatabase(): PDO {
    static $db;
    if (isset($db)) return $db;
    $db = db();
    $opts = $db->getAttribute(PDO::ATTR_DRIVER_NAME) === 'mysql' ? ' ENGINE=InnoDB' : '';
    $db->exec("CREATE TABLE IF NOT EXISTS ol_passkeys (
        key_hash CHAR(64) PRIMARY KEY, owner_hash CHAR(64) NOT NULL,
        credential_id TEXT NOT NULL, public_key TEXT NOT NULL, backup_eligible INTEGER NOT NULL,
        sign_count BIGINT NOT NULL, created_at BIGINT NOT NULL, last_used BIGINT, logins BIGINT NOT NULL
    )".$opts);
    return $db;
}

function keyExists(string $owner, ?string $hash = null): bool {
    return (bool) run(keyDatabase(), 'SELECT 1 FROM ol_passkeys WHERE owner_hash=?'.
        ($hash === null ? '' : ' AND key_hash=?').' LIMIT 1', $hash === null ? [$owner] : [$owner,$hash])->fetchColumn();
}

function recentPassword(): bool {
    return ($_SESSION['passwordAt'] ?? 0) > time() - 300;
}

function keyList(PDO $db, string $owner): never {
    $keys = run($db, 'SELECT key_hash,created_at,last_used FROM ol_passkeys WHERE owner_hash=? ORDER BY created_at DESC', [$owner]);
    $rows = [];
    foreach ($keys as $row) {
        $rows[] = ['id'=>$row['key_hash'], 'created'=>date('d.m.Y, H:i', (int)$row['created_at']),
            'used'=>$row['last_used'] ? date('d.m.Y, H:i', (int)$row['last_used']) : null];
    }
    keyReply(['keys'=>$rows,'fresh'=>recentPassword(),'csrf'=>$_SESSION['csrf']]);
}

function keyOptions(PDO $db, string $owner, string $rp, bool $create): never {
    if ($create && !recentPassword()) stop(428);
    $challenge = base64Url(random_bytes(32));
    $_SESSION['challenge'] = ['challenge'=>$challenge, 'create'=>$create, 'owner'=>$owner, 'until'=>time()+120];
    $opts = ['challenge'=>$challenge, 'timeout'=>90000];
    if (!$create) {
        // Klucze wykrywalne. Przed logowaniem nie udostępniamy identyfikatorów kluczy ani konta.
        keyReply($opts + ['rpId'=>$rp, 'userVerification'=>'required']);
    }
    $excluded = [];
    foreach (run($db,'SELECT credential_id FROM ol_passkeys WHERE owner_hash=?',[$owner]) as $key) {
        $excluded[] = ['type'=>'public-key','id'=>$key['credential_id']];
    }
    keyReply($opts + [
        'rp'=>['id'=>$rp,'name'=>'OrtoLama'],
        'user'=>['id'=>base64Url(hex2bin($owner)), 'name'=>'Panel autora', 'displayName'=>'Panel autora OrtoLamy'],
        'attestation'=>'none',
        'pubKeyCredParams'=>[['type'=>'public-key','alg'=>-7],['type'=>'public-key','alg'=>-257]],
        'authenticatorSelection'=>['authenticatorAttachment'=>'platform','userVerification'=>'required',
            'residentKey'=>'required','requireResidentKey'=>true],
        'excludeCredentials'=>$excluded
    ]);
}

function savePasskey(PDO $db, string $owner, WebAuthn $auth, string $challenge, string $client, string $id): never {
    $result = $auth->processCreate($client, keyBytes('attestationObject', 8192), $challenge, true, true);
    if (!hash_equals($result->credentialId, $id) || ($result->isBackedUp && !$result->isBackupEligible)) stop(403);
    $public = openssl_pkey_get_public($result->credentialPublicKey);
    $details = $public ? openssl_pkey_get_details($public) : false;
    if (!$details || !(($details['type'] === OPENSSL_KEYTYPE_EC && $details['ec']['curve_name'] === 'prime256v1') ||
            ($details['type'] === OPENSSL_KEYTYPE_RSA && $details['bits'] >= 2048))) stop(403);
    $hash = hash('sha256',$id);
    if (keyExists($owner,$hash)) stop(409);
    run($db, 'INSERT INTO ol_passkeys
        (key_hash,owner_hash,credential_id,public_key,backup_eligible,sign_count,created_at,logins)
        VALUES(?,?,?,?,?,?,?,0)', [$hash,$owner,base64Url($id),$result->credentialPublicKey,
        (int)$result->isBackupEligible,(int)$result->signatureCounter,time()]);
    keyList($db,$owner);
}

function verifyPasskey(PDO $db, string $owner, WebAuthn $auth, string $challenge, string $client, string $id): string {
    $hash = hash('sha256',$id);
    $row = run($db,'SELECT * FROM ol_passkeys WHERE key_hash=? AND owner_hash=?',[$hash,$owner])->fetch();
    if (!$row || !hash_equals($row['credential_id'],base64Url($id)) ||
        !hash_equals(hex2bin($owner),keyBytes('userHandle',64))) stop(403);
    $data = keyBytes('authenticatorData',1024);
    if (strlen($data) < 37) stop(400);
    $flags = ord($data[32]);
    $eligible = (bool)($flags & 0x08);
    if (($flags & 0x40) || (($flags & 0x10) && !$eligible) || $eligible !== (bool)$row['backup_eligible']) stop(403);
    $ok = $auth->processGet($client, $data, keyBytes('signature',512), $row['public_key'],
        $challenge, (int)$row['sign_count'], true, true);
    if (!$ok) stop(403);
    // Klucze synchronizowane mogą stale zwracać zero. Przy dodatnim liczniku
    // równoczesne żądania nie mogą cofnąć jego wartości ani przywrócić usuniętego klucza.
    $update = run($db,'UPDATE ol_passkeys SET sign_count=?,last_used=?,logins=logins+1
        WHERE key_hash=? AND owner_hash=? AND sign_count=?',
        [(int)$auth->getSignatureCounter(),time(),$hash,$owner,$row['sign_count']]);
    if ($update->rowCount() !== 1) stop(403);
    return $hash;
}

function passkeyAction(string $action, bool $authorized, string $binding): never {
    $login = in_array($action, ['login-options','login'], true);
    if (!$login && !$authorized) stop(401);
    if ($login && $authorized) stop(409);
    $origin = config()['origin'];
    if (!str_starts_with($origin,'https://') || !extension_loaded('openssl')) stop(503);
    $owner = keyOwner($binding);
    $rp = parse_url($origin, PHP_URL_HOST);
    $db = keyDatabase();
    if ($authorized) $_SESSION['until'] = time()+1800;
    if ($action === 'list') keyList($db,$owner);
    if ($action === 'confirm') {
        $status = passwordStatus($db);
        if ($status !== 200) stop($status === 401 ? 422 : $status);
        adminSession($binding);
        keyList($db,$owner);
    }
    if ($action === 'remove') {
        if (!recentPassword()) stop(428);
        $hash = $_POST['id'] ?? '';
        if (!is_string($hash) || !preg_match('/^[0-9a-f]{64}$/D',$hash)) stop(400);
        unset($_SESSION['challenge']);
        run($db,'DELETE FROM ol_passkeys WHERE owner_hash=? AND key_hash=?', [$owner,$hash]);
        keyList($db,$owner);
    }
    if ($action === 'login-options' || $action === 'register-options') {
        if (!quota($db, 'passkey|'.($_SERVER['REMOTE_ADDR'] ?? ''),600,30)) stop(429);
        keyOptions($db,$owner,$rp,!$login);
    }
    if ($action !== 'register' && $action !== 'login') stop(400);
    $saved = $_SESSION['challenge'] ?? null;
    unset($_SESSION['challenge']); // Jednorazowe także przy anulowanej lub nieudanej weryfikacji.
    if (!$saved || $saved['until'] <= time() || $saved['create'] !== !$login || $saved['owner'] !== $owner) stop(403);
    $id = keyBytes('rawId',1023);
    $client = keyBytes('clientDataJSON',2048);
    $c = json_decode($client,true,8);
    if (($c['origin'] ?? null) !== $origin || ($c['crossOrigin'] ?? false) !== false ||
        isset($c['topOrigin']) || ($c['challenge'] ?? null) !== $saved['challenge']) stop(403);
    require_once __DIR__.'/webauthn/src/WebAuthn.php';
    $auth = new WebAuthn('OrtoLama',$rp,['none'],true);
    $challenge = base64_decode(strtr($saved['challenge'],'-_','+/'), true);
    try {
        if (!$login) savePasskey($db,$owner,$auth,$challenge,$client,$id);
        $hash = verifyPasskey($db,$owner,$auth,$challenge,$client,$id);
    } catch (\lbuchs\WebAuthn\WebAuthnException | \TypeError | \ValueError $e) {
        stop(403);
    }
    adminSession($binding,$hash);
    keyReply(['ok'=>true]);
}
