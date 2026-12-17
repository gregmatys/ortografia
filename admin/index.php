<?php
declare(strict_types=1);
namespace Orto;
require dirname(__DIR__).'/api/core.php';
$keyModule = dirname(__DIR__).'/api/passkeys.php';
if (is_file($keyModule)) require_once $keyModule;
require __DIR__.'/report.php';
function passwordStatus(\PDO $db): int {
    $pass = $_POST['password'] ?? '';
    if (!quota($db, 'admin|'.date('Y-m-d').'|'.($_SERVER['REMOTE_ADDR'] ?? ''),600,10)) return 429;
    return is_string($pass) && strlen($pass)<=72 && password_verify($pass,config()['hash']) ? 200 : 401;
}
function adminSession(string $binding, ?string $key = null): void {
    if (!session_regenerate_id(true)) stop(503);
    $_SESSION = ['owner'=>$binding,'until'=>time()+1800,'csrf'=>bin2hex(random_bytes(24))];
    if ($key === null) $_SESSION['passwordAt'] = time();
    else $_SESSION['loginKey'] = $key;
}
header("Content-Security-Policy: default-src 'self'; img-src 'self' data:; base-uri 'none'; frame-ancestors 'none'; form-action 'self'; object-src 'none'; style-src 'self' 'unsafe-inline'");
header('X-Frame-Options: DENY');
header('Permissions-Policy: publickey-credentials-get=(self), publickey-credentials-create=(self)');
try {
    $method = $_SERVER['REQUEST_METHOD'];
    if (!in_array($method, ['GET','POST'], true)) stop(405);
    if (isset($_GET['passkey']) && $method !== 'POST') stop(405);
    if ((int)($_SERVER['CONTENT_LENGTH'] ?? 0) > 24576) stop(413);
    verifyHost($method === 'POST');
    $cfg = config();
    $secure = str_starts_with($cfg['origin'],'https://');
    $keysEnabled = $secure && extension_loaded('openssl') && function_exists(__NAMESPACE__.'\\keyExists')
        && is_file(__DIR__.'/keys.html') && is_file(__DIR__.'/keys.js');
    ini_set('session.use_strict_mode', '1');
    ini_set('session.use_only_cookies','1');
    session_name('ortolama_admin');
    session_set_cookie_params(['path'=>'/admin/', 'secure'=>$secure, 'httponly'=>true, 'samesite'=>'Strict']);
    if (!session_start()) stop(503);
    $_SESSION['csrf'] ??= bin2hex(random_bytes(24));
    $csrf = $_SESSION['csrf'];
    $binding = hash_hmac('sha256', $cfg['hash'], $cfg['key']);
    $authorized = hash_equals($binding, $_SESSION['owner'] ?? '') && ($_SESSION['until'] ?? 0) > time();
    if ($authorized && isset($_SESSION['loginKey'])) {
        $authorized = $keysEnabled && keyExists(keyOwner($binding), $_SESSION['loginKey']);
    }
    $weekly = ($_GET['raport'] ?? '') === 'tydzien';
    $next = $weekly ? '/admin/?raport=tydzien' : '/admin/';
    $message = '';
    if ($method === 'POST') {
        if (!is_string($_POST['csrf'] ?? null) || !hash_equals($csrf, $_POST['csrf'])) stop(403);
        if (isset($_GET['passkey'])) {
            if (!$keysEnabled) stop(503);
            if (!is_string($_GET['passkey'])) stop(400);
            passkeyAction($_GET['passkey'], $authorized, $binding);
        }
        if (isset($_POST['logout'])) {
            $_SESSION = [];
            session_destroy();
            setcookie(session_name(), '', ['expires'=>1,'path'=>'/admin/','secure'=>$secure,'httponly'=>true,'samesite'=>'Strict']);
            header('Location: /admin/', true, 303);
            exit;
        }
        $status = passwordStatus(db());
        if ($status === 429) {
            http_response_code(429);
            $message = 'Za dużo prób. Spróbuj ponownie za 10 minut.';
        } elseif ($status === 200) {
            adminSession($binding);
            // Pierwszy klucz wymaga hasła. Tylko dwa znane cele powrotu.
            $setup = $keysEnabled && !keyExists(keyOwner($binding));
            header('Location: '.$next.($setup ? ($weekly ? '&' : '?').'ustaw=klucz' : ''),true,303);
            exit;
        } else {
            http_response_code(401);
            $message = 'Nieprawidłowe hasło.';
        }
    }
    if ($authorized) $_SESSION['until'] = time()+1800;
    $offerKey = $authorized && $keysEnabled && ($_GET['ustaw'] ?? '') === 'klucz'
        && recentPassword() && !keyExists(keyOwner($binding));
    session_write_close();
    if (isset($_GET['dane'])) {
        if (!$authorized) stop(401);
        if (!is_string($_GET['dane'])) stop(400);
        header('Content-Type: application/json; charset=utf-8');
        echo json_encode(report(db(),$_GET['dane']), JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE);
        exit;
    }
    if ($authorized && !$offerKey) {
        if ($weekly) {
            define('ORTO_WEEKLY_IN_PANEL', true);
            require_once __DIR__.'/tydzien.php';
            Weekly\showDigest(Weekly\readOnlyDatabase(),new \DateTimeImmutable('today'));
            exit;
        }
        echo str_replace(['%%CSRF%%','<!--passkeys-->'],
            [$csrf, $keysEnabled ? file_get_contents(__DIR__.'/keys.html') : ''],
            file_get_contents(__DIR__.'/panel.html'));
        exit;
    }
    $canLoginWithKey = !$authorized && $keysEnabled && keyExists(keyOwner($binding));
} catch (\Throwable $e) {
    stop(503,'Panel jest chwilowo niedostępny. Spróbuj ponownie później.');
}
?>
<!doctype html>
<html lang="pl">
<head>
  <meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Panel autora · OrtoLama</title>
  <link rel="icon" href="/quiz/favicon.svg?v=3"><link rel="stylesheet" href="/admin/panel.css?v=access1">
</head>
<body class="login">
<main data-next="<?= $next ?>">
  <div class="brand"><span class="lama"></span>OrtoLama</div>
  <h1>Panel autora</h1>
  <?php if ($offerKey || $canLoginWithKey): ?>
    <div id="key-login" hidden>
      <?php if ($offerKey): ?>
        <input type="hidden" name="csrf" value="<?= $csrf ?>">
        <p class="welcome">Zapisz klucz dostępu, żeby następnym razem zalogować się bez hasła.</p>
      <?php endif ?>
      <button class="primary" type="button" id="use-key" data-action="<?= $offerKey ? 'register' : 'login' ?>">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.3 8a9.5 9.5 0 0 1 17.4 0M2.6 15c.4-1.6-.1-3.1.8-4.3M5.2 18c1.4-2.6.1-6.1 2.3-8.6A6.2 6.2 0 0 1 18 13c0 2.1.8 3.8 1.8 4.9M7.9 20c1.9-3.6.4-6.2 1.7-8.3a3 3 0 0 1 5.5 1.6 13 13 0 0 0 2.3 6.7M12.1 13a18 18 0 0 1-1.4 8.5M13.9 19.8l.6 1.2M21.2 11.6l.3 3.1"/></svg>
        <span id="key-label"><?= $offerKey ? 'Zapisz klucz dostępu' : 'Zaloguj się kluczem' ?></span>
      </button>
    </div>
    <p id="key-status" role="status"></p>
    <script type="module" src="/admin/keys.js?v=access1"></script>
  <?php endif ?>
  <?php if ($offerKey): ?>
    <a class="alternate" href="<?= $next ?>">Pomiń i otwórz <?= $weekly ? 'raport' : 'panel' ?></a>
  <?php else: ?>
    <form method="post" id="password-login" action="<?= $next ?>">
      <input type="hidden" name="csrf" value="<?= $csrf ?>">
      <?php if (!$canLoginWithKey && $keysEnabled): ?>
        <p class="welcome">Przy pierwszym logowaniu podaj hasło do panelu. Potem możesz włączyć <span id="method-name">logowanie kluczem</span>.</p>
        <script type="module" src="/admin/keys.js?v=access1"></script>
      <?php endif ?>
      <label for="password">Hasło do panelu</label>
      <input id="password" type="password" autocomplete="current-password" maxlength="72" name="password" required <?= $canLoginWithKey && !$message ? '' : 'autofocus' ?>>
      <?php if ($message): ?><p role="alert"><?= $message ?></p><?php endif ?>
      <button class="primary password-login"><?= !$canLoginWithKey && $keysEnabled ? 'Dalej' : 'Zaloguj się hasłem' ?></button>
    </form>
    <?php if ($canLoginWithKey): ?>
      <button type="button" class="alternate" id="switch-login" aria-controls="password-login" hidden>Użyj hasła</button>
    <?php endif ?>
  <?php endif ?>
</main>
</body></html>
