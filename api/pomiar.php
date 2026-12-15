<?php
declare(strict_types=1);
namespace Orto;
require __DIR__.'/core.php';
require __DIR__.'/counts.php';
try {
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') stop(405);
    verifyHost(true);
    if (strtolower(trim(explode(';', $_SERVER['CONTENT_TYPE'] ?? '')[0])) !== 'application/json') stop(415);
    if (intval($_SERVER['CONTENT_LENGTH'] ?? 0) > 1024) stop(413);
    $raw = file_get_contents('php://input', false, null, 0, 1025);
    if (strlen($raw) > 1024) stop(413);
    $event = json_decode($raw, true, 4);
    if (!is_array($event) || !validEvent($event)) stop(400);
    collect(db(), $event);
    http_response_code(204);
} catch (\Throwable $e) {
    stop(503);
}
