<?php
declare(strict_types=1);
namespace Orto;
use PDO;

function validEvent(array $event): bool {
    $id = $event['nonce'] ?? null;
    if (!is_string($id) || !preg_match('/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/D', $id)) return false;
    $type = $event['type'] ?? null;
    if (!in_array($type, ['visit','start','answer'], true)) return false;
    $catalog = catalog();
    $fields = ['type','nonce'];
    if ($type === 'visit' || ($type === 'answer' && isset($event['source']))) {
        array_push($fields, 'source','campaign','medium');
        if (!in_array($event['source'] ?? null, $catalog['sources'], true) ||
            !in_array($event['campaign'] ?? null, [...$catalog['campaigns'],''], true) ||
            !in_array($event['medium'] ?? null, [...$catalog['media'],''], true)) return false;
    }
    if ($type !== 'visit') {
        array_push($fields, 'topic','mode','level','review','length');
        $topic = $event['topic'] ?? null;
        $mode = $event['mode'] ?? null;
        $level = $event['level'] ?? null;
        $length = $event['length'] ?? null;
        if (!is_string($topic) || !isset($catalog['topics'][$topic]) ||
            !in_array($mode, ['game','learn','timed'], true) || !is_bool($event['review'] ?? null) ||
            !is_int($length) || $length < 1 || $length > max(12, $catalog['topics'][$topic]['size']) ||
            (!$event['review'] && $mode !== 'learn' && !in_array($length, [12, $catalog['topics'][$topic]['size']], true)) ||
            !in_array($level, $mode === 'learn' || $topic === 'pary' ? [0] : [1,2,3], true)) return false;
    }
    if ($type === 'answer') {
        array_push($fields, 'task','choice','ms','index','hint');
        if (!is_string($event['task'] ?? null) || !isset($catalog['tasks'][$event['task']])) return false;
        $q = $catalog['tasks'][$event['task']];
        if (($topic !== $q['topic'] && !($topic === 'miks' && $q['topic'] !== 'pary')) ||
            !in_array($event['choice'] ?? null, $q['options'], true) || $q['min'] > max(1,$level) ||
            !is_bool($event['hint'] ?? null) || ($mode === 'timed' && $event['hint']) ||
            !is_int($event['index'] ?? null) || $event['index'] < 0 || $event['index'] >= $length ||
            !array_key_exists('ms', $event) || ($event['ms'] !== null && (!is_int($event['ms']) ||
            $event['ms'] < 0 || $event['ms'] > 120000))) return false;
    }
    return !array_diff(array_keys($event), $fields);
}

// Zliczanie liniowe w bitmapie. Jeden bit może odpowiadać wielu sieciom, inny układ każdego dnia.
// Brak identyfikatorów odwiedzających, listy adresów i powiązań z odpowiedziami w bazie.
function network(PDO $db, string $day): void {
    $ip = @inet_pton($_SERVER['REMOTE_ADDR'] ?? '');
    if (!$ip || empty(config()['networks'])) return;
    $bin = hash_hmac('sha256', $day.'|'.$ip, config()['key'], true);
    $position = unpack('n', $bin)[1];
    change($db,$day,'net',static function (&$r) use ($position) {
        $bitmap = isset($r['bits']) ? base64_decode($r['bits']) : str_repeat("\0",8192);
        $byte = intdiv($position,8);
        $mask = 1 << ($position % 8);
        if (!(ord($bitmap[$byte]) & $mask)) {
            $bitmap[$byte] = chr(ord($bitmap[$byte]) | $mask);
            inc($r,'occupied');
            $r['bits'] = base64_encode($bitmap);
        }
    });
}

function collect(PDO $db, array $event): void {
    $day = date('Y-m-d');
    $db->beginTransaction();
    try {
        if (!quota($db, 'event|'.$event['nonce'], 1800, 1)) {
            $db->rollBack();
            return;
        }
        $type = $event['type'];
        if (isset($event['source'])) {
            $src = 'src|'.$event['source'].'|'.$event['medium'].'|'.$event['campaign'];
            change($db, $day, $src, static function (&$r) use ($type) {
                inc($r,$type === 'visit' ? 'visits' : 'active');
            });
            if ($type === 'answer') network($db,$day);
        }
        if ($type !== 'visit') {
            $review = $event['review'];
            $mode = $event['mode'];
            $level = $event['level'];
            $topic = $event['topic'];
            $group = "round|$mode|$level|$topic";
            change($db,$day,$group,static function (&$r) use ($type,$event,$review) {
                if ($type === 'start') {
                    inc($r,'starts');
                    if ($review) inc($r,'reviews');
                } else {
                    inc($r,'answers');
                    if ($event['index']+1 === $event['length']) inc($r,'finished');
                }
            });
        }
        if ($type === 'answer') {
            $task = $event['task'];
            $correct = $event['choice'] === catalog()['tasks'][$task]['answer'];
            change($db,$day,"task|$mode|$level|$task",static function (&$r) use ($event,$correct,$review) {
                if ($review) {
                    inc($r,'reviews');
                    if ($correct) inc($r,'fixed');
                    return;
                }
                inc($r,'n');
                if (!$correct) {
                    inc($r,'errors');
                    $r['wrong'] ??= [];
                    inc($r['wrong'],$event['choice']);
                }
                if ($event['hint']) {
                    inc($r,'hints');
                    if (!$correct) inc($r,'hintErrors');
                }
                if ($event['ms'] !== null) {
                    inc($r,'timed');
                    inc($r,'sumMs',$event['ms']);
                    $r['times'] ??= [];
                    inc($r['times'],(int)round($event['ms']/100));
                }
            });
        }
        $db->commit();
    } catch (\Throwable $e) {
        if ($db->inTransaction()) $db->rollBack();
        throw $e;
    }
    if (random_int(1,80) === 1) {
        run($db,'DELETE FROM ol_recent WHERE expires < ?', [time()]);
        run($db,'DELETE FROM ol_counts WHERE day_key < ?', [date('Y-m-d',strtotime('-365 days'))]);
    }
}
