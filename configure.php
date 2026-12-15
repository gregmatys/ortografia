<?php
// Uruchamiaj przez CLI, poza katalogiem WWW. Hasło jest czytane ze standardowego wejścia.
declare(strict_types=1);
if (PHP_SAPI !== 'cli') exit;
umask(0077);
$folder = $argv[1] ?? __DIR__.'/.ortolama';
$origin = $argv[2] ?? 'https://ortolama.pl';
if (!preg_match('#^https://[a-z0-9.-]+$|^http://(localhost|127\.0\.0\.1)(:[0-9]{2,5})?$#D', $origin)) exit(2);
if (!is_dir($folder) && !mkdir($folder,0700,true)) exit(2);
$file = $folder.'/config.php';
if (file_exists($file)) {
    fwrite(STDERR,"Plik konfiguracyjny już istnieje. Nie wprowadzono zmian.\n");
    exit(2);
}
$pass = rtrim(stream_get_contents(STDIN), "\r\n");
if (strlen($pass) < 16 || strlen($pass) > 72) {
    fwrite(STDERR,"Podaj hasło o długości od 16 do 72 bajtów.\n");
    exit(2);
}
$config = [
    'origin' => $origin, 'key'=>bin2hex(random_bytes(32)), 'hash'=>password_hash($pass,PASSWORD_DEFAULT),
    'networks'=>true,
    'dsn'=>getenv('ORTOLAMA_DSN') ?: null, 'user'=>getenv('ORTOLAMA_DB_USER') ?: null,
    'password'=>getenv('ORTOLAMA_DB_PASSWORD') ?: null,
];
$text = "<?php\n\$config = ".var_export($config,true).";\n\$config['dsn'] ??= 'sqlite:'.__DIR__.'/statystyki.sqlite';\nreturn \$config;\n";
$handle = fopen($file,'x');
if (!$handle || fwrite($handle,$text) !== strlen($text)) exit(2);
fclose($handle);
echo "Konfiguracja zapisana w katalogu prywatnym.\n";
