<?php
declare(strict_types=1);
namespace Orto;
require dirname(__DIR__).'/api/core.php';
require __DIR__.'/report.php';
header("Content-Security-Policy: default-src 'self'; img-src 'self' data:; base-uri 'none'; frame-ancestors 'none'; form-action 'self'; object-src 'none'; style-src 'self' 'unsafe-inline'");
header('X-Frame-Options: DENY');
try {
    $method = $_SERVER['REQUEST_METHOD'];
    if (!in_array($method, ['GET','POST'], true)) stop(405);
    verifyHost($method === 'POST');
    $cfg = config();
    $secure = str_starts_with($cfg['origin'],'https://');
    ini_set('session.use_strict_mode', '1');
    ini_set('session.use_only_cookies','1');
    session_name('ortolama_admin');
    session_set_cookie_params(['path'=>'/admin/', 'secure'=>$secure, 'httponly'=>true, 'samesite'=>'Strict']);
    if (!session_start()) stop(503);
    $_SESSION['csrf'] ??= bin2hex(random_bytes(24));
    $csrf = $_SESSION['csrf'];
    $binding = hash_hmac('sha256', $cfg['hash'], $cfg['key']);
    $authorized = hash_equals($binding, $_SESSION['owner'] ?? '') && ($_SESSION['until'] ?? 0) > time();
    $message = '';
    if ($method === 'POST') {
        if (!is_string($_POST['csrf'] ?? null) || !hash_equals($csrf, $_POST['csrf'])) stop(403);
        if (isset($_POST['logout'])) {
            $_SESSION = [];
            session_destroy();
            setcookie(session_name(), '', ['expires'=>1,'path'=>'/admin/','secure'=>$secure,'httponly'=>true,'samesite'=>'Strict']);
            header('Location: /admin/', true, 303);
            exit;
        }
        $db = db();
        $pass = $_POST['password'] ?? '';
        if (!quota($db, 'admin|'.date('Y-m-d').'|'.($_SERVER['REMOTE_ADDR'] ?? ''),600,10)) {
            http_response_code(429);
            $message = 'Za dużo prób. Spróbuj ponownie za 10 minut.';
        } elseif (is_string($pass) && strlen($pass)<=72 && password_verify($pass,$cfg['hash'])) {
            session_regenerate_id(true);
            $_SESSION = ['owner'=>$binding,'until'=>time()+1800,'csrf'=>bin2hex(random_bytes(24))];
            header('Location: /admin/',true,303);
            exit;
        } else {
            http_response_code(401);
            $message = 'Nieprawidłowe hasło.';
        }
    }
    if ($authorized) $_SESSION['until'] = time()+1800;
    session_write_close();
    if (isset($_GET['dane'])) {
        if (!$authorized) stop(401);
        if (!is_string($_GET['dane'])) stop(400);
        header('Content-Type: application/json; charset=utf-8');
        echo json_encode(report(db(),$_GET['dane']), JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE);
        exit;
    }
    if ($authorized) {
        echo str_replace('%%CSRF%%', $csrf, file_get_contents(__DIR__.'/panel.html'));
        exit;
    }
} catch (\Throwable $e) {
    stop(503,'Panel jest chwilowo niedostępny. Spróbuj ponownie później.');
}
?>
<!doctype html>
<html lang="pl">
<head>
  <meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Logowanie · OrtoLama</title>
  <link rel="icon" href="/quiz/favicon.svg?v=3"><link rel="stylesheet" href="/admin/panel.css">
</head>
<body class="login">
<main>
  <div class="brand"><span class="lama"></span>OrtoLama</div>
  <h1>Panel autora</h1>
  <form method="post" action="/admin/">
    <input type="hidden" name="csrf" value="<?= $csrf ?>">
    <label for="password">Hasło</label>
    <input id="password" type="password" autocomplete="current-password" maxlength="72" name="password" required autofocus>
    <?php if ($message): ?><p role="alert"><?= $message ?></p><?php endif ?>
    <button class="primary">Zaloguj się</button>
  </form>
  <a href="/">Wróć do gry</a>
</main>
</body></html>
