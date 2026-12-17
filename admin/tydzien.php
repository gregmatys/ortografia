<?php
declare(strict_types=1);

namespace Orto\Weekly;

use DateTimeImmutable;
use PDO;
use function Orto\{catalog, config, mergeCounts, run, stop, verifyHost};

require_once dirname(__DIR__).'/api/core.php';
require_once __DIR__.'/report.php';

// Wyłącznie liczniki gry WWW. Wiersze bazy kont i historia graczy są poza raportem.
function readOnlyDatabase(): PDO {
    $c = config();
    $options = [PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE=>PDO::FETCH_ASSOC];
    if (str_starts_with($c['dsn'], 'sqlite:')) {
        $options[PDO::SQLITE_ATTR_OPEN_FLAGS] = PDO::SQLITE_OPEN_READONLY;
        $db = new PDO($c['dsn'], null, null, $options);
        $db->exec('PRAGMA busy_timeout=3500');
        $db->exec('PRAGMA query_only=ON');
        $db->beginTransaction();
    } elseif (str_starts_with($c['dsn'], 'mysql:')) {
        $db = new PDO($c['dsn'], $c['user'] ?? null, $c['password'] ?? null, $options);
        $db->exec('SET TRANSACTION READ ONLY');
        $db->beginTransaction();
    } else stop(503);
    return $db;
}

function merge(array &$rows, string $key, array $counts): void {
    $rows[$key] ??= [];
    mergeCounts($rows[$key], $counts);
}

// Kwantyl z połączonego histogramu. Dla parzystej próby bierzemy obie środkowe obserwacje.
function medianSeconds(array $row): ?float {
    $times = $row['times'] ?? [];
    $size = array_sum($times);
    if (!$size || $size !== ($row['timed'] ?? 0)) return null;
    ksort($times, SORT_NUMERIC);
    $left = null;
    $seen = 0;
    foreach ($times as $tick=>$count) {
        $seen += $count;
        if ($seen >= $size / 2) $left ??= (int)$tick;
        if ($seen > $size / 2) return ($left + (int)$tick) / 20;
    }
    return null;
}

function period(PDO $db, DateTimeImmutable $start, DateTimeImmutable $end, array $catalog, bool $networks): array {
    $days = $words = $topics = $modes = $sources = $campaigns = $rounds = $segments = $pairs = $total = [];
    for ($d=$start; $d<=$end; $d=$d->modify('+1 day')) {
        $days[$d->format('Y-m-d')] = ['visits'=>0,'active'=>0,'starts'=>0,'finished'=>0,'answers'=>0,'reviewStarts'=>0,'networks'=>null];
    }
    $rows = run($db, 'SELECT day_key, item, tally FROM ol_counts WHERE day_key BETWEEN ? AND ?',
        [array_key_first($days), array_key_last($days)]);
    foreach ($rows as $record) {
        $day = $record['day_key'];
        $parts = explode('|', $record['item'], 4);
        $v = json_decode($record['tally'], true, 16, JSON_THROW_ON_ERROR);
        switch ($parts[0]) {
            case 'net':
                if ($networks && isset($v['occupied']) && $v['occupied'] >= 0 && $v['occupied'] < 65536) {
                    $days[$day]['networks'] = (int)round(-65536 * log1p(-$v['occupied']/65536));
                }
                break;
            case 'src':
                [, $source, $medium, $campaign] = $parts;
                $source = in_array($source,$catalog['sources'],true) ? $source : 'inne';
                $src = ['visits'=>$v['visits'] ?? 0, 'active'=>$v['active'] ?? 0];
                mergeCounts($days[$day],$src);
                merge($sources, $source, $src);
                if ($campaign !== '' || $medium !== '') {
                    $campaign = in_array($campaign,$catalog['campaigns'],true) ? $campaign : '—';
                    $medium = in_array($medium,$catalog['media'],true) ? $medium : '—';
                    merge($campaigns, $source.' / '.$medium.' / '.$campaign, $src);
                }
                break;
            case 'round':
                [, $mode, $level, $topic] = $parts;
                $r = ['starts'=>$v['starts'] ?? 0, 'finished'=>$v['finished'] ?? 0,
                    'answers'=>$v['answers'] ?? 0, 'reviewStarts'=>$v['reviews'] ?? 0];
                mergeCounts($days[$day],$r);
                merge($rounds, $catalog['topics'][$topic]['title'] ?? 'Archiwalne', $r);
                merge($modes, modeName($mode,$level), $r);
                break;
            case 'task':
                [, $mode, $level, $id] = $parts;
                // Wliczamy także próby usuniętych zadań, bez zgadywania ich obecnej treści.
                $counts = array_intersect_key($v, array_flip(['n','reviews','fixed','errors','hints','hintErrors','timed','times']));
                mergeCounts($total, $counts);
                merge($modes, modeName($mode,$level), $counts);
                $question = $catalog['tasks'][$id] ?? null;
                if (!$question) {
                    $total['archived'] = ($total['archived'] ?? 0)+($v['n'] ?? 0)+($v['reviews'] ?? 0);
                    break;
                }
                $title = $catalog['topics'][$question['topic']]['title'];
                merge($topics,$title,$counts);
                $counts['wrong'] = array_intersect_key($v['wrong'] ?? [],array_flip($question['options']));
                merge($words,$id,$counts);
                // Kierunek pomyłki i liczba okazji do wybrania konkretnej błędnej odpowiedzi.
                if ($question['topic'] !== 'pary') foreach ($question['options'] as $option) {
                    if ($option === $question['answer']) continue;
                    $label = $question['answer'].' → '.$option;
                    merge($pairs,$label,['n'=>$v['n'] ?? 0,'errors'=>$counts['wrong'][$option] ?? 0]);
                    if (!empty($counts['wrong'][$option])) $pairs[$label]['words'][$question['word']] = true;
                }
                merge($segments,$title.' · '.modeName($mode,$level),$counts);
        }
    }
    foreach (['visits','active','starts','finished','answers','reviewStarts'] as $field) {
        $total[$field] = array_sum(array_column($days,$field));
    }
    $total['unmatched'] = $total['answers']-($total['n'] ?? 0)-($total['reviews'] ?? 0);
    $total['coverage'] = count(array_filter($days,fn($d)=>$d['visits'] || $d['answers'] || $d['starts'] || $d['active']));
    $total['known'] = count(array_filter($words,fn($r)=>($r['n'] ?? 0) >= 100));
    return compact('days','words','topics','modes','sources','campaigns','rounds','segments','pairs','total');
}

function modeName(string $mode,string $level): string {
    $name = ['game'=>'Gra','learn'=>'Nauka','timed'=>'Na czas'][$mode] ?? 'Inny tryb';
    return $name.($level==='0' ? ' · bez poziomu' : ' · poz. '.(int)$level);
}

function rate(int $n, int $base): string {
    return $base > 0 ? number_format($n*100/$base,1,',',' ').'%' : '—';
}
function ratio(int $n,int $base): string {
    return $base > 0 ? "$n/$base · ".rate($n,$base) : ($n ? "$n/0 · sprawdź" : '—');
}
function timing(array $v): string {
    $m = medianSeconds($v);
    return $m === null ? '—' : str_replace('.',',',(string)$m).' s ('.$v['timed'].')';
}

function summary(array $v): array {
    $n = $v['n'] ?? 0;
    $e = $v['errors'] ?? 0;
    $h = $v['hints'] ?? 0;
    $he = $v['hintErrors'] ?? 0;
    return [
        'Błędy'=>ratio($e,$n), 'Podpowiedzi'=>ratio($h,$n),
        'Błędy z pomocą'=>ratio($he,$h), 'Błędy bez pomocy'=>ratio($e-$he,$n-$h),
        'Poprawne powtórki'=>ratio($v['fixed'] ?? 0, $v['reviews'] ?? 0), 'Mediana (próby)'=>timing($v)
    ];
}
function scale(array $v): array {
    return [
        'Gra po otwarciu'=>ratio($v['active'],$v['visits']),
        'Koniec / start'=>ratio($v['finished'],$v['starts']),
        'Starty powtórek'=>$v['reviewStarts'], 'Odpowiedzi'=>$v['answers']
    ];
}
function leaders(array $rows,string $field,int $limit=10, int $min=0): array {
    $rows=array_filter($rows,fn($r)=>($r['n'] ?? 0)>=$min);
    $value = static fn($r)=>match($field) {
        'rate'=>($r['errors'] ?? 0)/max(1,$r['n'] ?? 0),
        'median'=>medianSeconds($r) ?? 0,
        default=>$r[$field] ?? 0
    };
    uasort($rows,fn($a,$b)=>[$value($b),$b['n'] ?? 0]<=>[$value($a),$a['n'] ?? 0]);
    return array_slice($rows,0,$limit,true);
}

function changes(array $rows,array $previous,int $threshold): array {
    $out=[];
    foreach ($rows as $id=>$row) {
        $old = $previous[$id] ?? [];
        if (($old['n'] ?? 0)<$threshold || ($row['n'] ?? 0)<$threshold) continue;
        $change=100*(($row['errors'] ?? 0)/$row['n']-($old['errors'] ?? 0)/$old['n']);
        $out[$id]=['change'=>$change, 'size'=>abs($change),
            'before'=>ratio($old['errors'] ?? 0,$old['n']), 'after'=>ratio($row['errors'] ?? 0,$row['n'])];
    }
    return leaders($out,'size',6);
}

function wordRows(array $words, array $catalog): array {
    $result=[];
    foreach($words as $id=>$r) {
        $q = $catalog['tasks'][$id];
        $label = $q['topic']==='pary' ? $q['word'].' → '.$q['answer'] : $q['before'].'['.$q['answer'].']'.$q['after'];
        $options = $r['wrong'] ?? [];
        arsort($options);
        $wrong = $options ? array_key_first($options).' × '.reset($options) : '—';
        $result[]=['Zadanie'=>$label,'Najczęstszy błąd'=>$wrong]+summary($r);
    }
    return $result;
}

function escape(string|int $value): string {
    return htmlspecialchars((string)$value,ENT_QUOTES|ENT_SUBSTITUTE,'UTF-8');
}

function head(string $title): void {
    echo '<!doctype html><html lang="pl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'.escape($title).' · OrtoLama</title>
<link rel="stylesheet" href="/admin/panel.css">
<style>
main{margin:38px auto 80px;width:min(94%,1220px)}
h1{margin:26px 0 12px}h2{margin:34px 0 12px}h3{margin:25px 0 10px}
p{margin:12px 0;max-width:85ch;line-height:1.55}
section{margin-top:32px;border-top:1px solid var(--line);padding-top:2px}
section>div{overflow:auto;background:white;border:1px solid var(--line);border-radius:16px}
th,td{text-align:left;padding:11px 15px;white-space:nowrap}td:first-child{font-weight:600}
tr:nth-child(even){background:#faf9fd}
summary{cursor:pointer;margin:20px 0 14px;font-weight:600;color:var(--purple)}
form{border-radius:18px;border:1px solid var(--line);background:white;max-width:580px;padding:24px;margin-top:25px}
samp,input{width:100%;display:block;overflow-wrap:anywhere;margin:8px 0 18px;font:1rem/1.5 monospace}
input{padding:10px;border:1px solid #ccc;border-radius:10px}
form .primary{margin:4px 0}
</style></head><body><main><div class="brand"><span class="lama"></span>OrtoLama</div><h1>'.escape($title).'</h1>';
}

function table(string $title,array $rows): void {
    if (!$rows) return;
    echo '<h3>'.escape($title).'</h3><div><table><thead><tr>';
    foreach (array_keys(reset($rows)) as $label) echo '<th scope="col">'.escape($label).'</th>';
    echo '</tr></thead><tbody>';
    foreach ($rows as $row) {
        echo '<tr>';
        foreach ($row as $value) echo '<td>'.escape($value).'</td>';
        echo '</tr>';
    }
    echo '</tbody></table></div>';
}
function spanOf(array $p): string {
    return array_key_first($p['days']).' – '.array_key_last($p['days']);
}
function overview(string $title, array $p): array {
    $v=$p['total'];
    return ['Okres'=>$title,'Daty'=>spanOf($p),'Dni z danymi'=>$v['coverage'].'/'.count($p['days'])]
        +scale($v)+summary($v)+['Zadania ≥100 prób'=>$v['known']];
}

function breakdown(array $p, array $catalog, array $previous = []): void {
    $v=$p['total'];
    if (!$v['coverage']) {
        echo '<p>Brak zarejestrowanych zdarzeń w tym okresie. Sprawdź dostępność pomiaru.</p>';
        return;
    }
    if ($v['unmatched'] || !empty($v['archived'])) {
        echo '<p>Kontrola spójności. Różnica liczby odpowiedzi między rundami i zadaniami wynosi '.
            (int)$v['unmatched'].'. Liczba odpowiedzi spoza aktualnego katalogu wynosi '.(int)($v['archived'] ?? 0).'.</p>';
    }
    $words=$p['words'];
    $misses=array_filter($words,fn($r)=>!empty($r['errors']));
    table('Słowa z największą liczbą pomyłek',wordRows(leaders($misses,'errors',8),$catalog));
    $ready=leaders($words,'rate',8,100);
    if ($ready) table('Największy odsetek błędów przy co najmniej 100 próbach',wordRows($ready,$catalog));
    else echo '<p>Żadne zadanie nie ma jeszcze 100 prób w tym okresie. Na podstawie małych prób nie ustalamy rankingu trudności.</p>';
    $slow=array_filter($words,fn($r)=>($r['timed'] ?? 0)>=30 && ($r['errors'] ?? 0)/max(1,$r['n'] ?? 0)<.15);
    table('Długie zastanowienie mimo mniej niż 15% błędów',wordRows(leaders($slow,'median',4),$catalog));
    $review=array_filter($words,fn($r)=>($r['reviews'] ?? 0)>=5);
    foreach ($review as &$row) $row['missed']=($row['reviews'] ?? 0)-($row['fixed'] ?? 0);
    unset($row);
    table('Najwięcej błędów w osobnych powtórkach',wordRows(leaders(array_filter($review,fn($r)=>$r['missed']>0),'missed',5),$catalog));
    $data=[];
    foreach (leaders(array_filter($p['pairs'],fn($r)=>$r['errors']>0),'errors',10) as $name=>$r) {
        $data[]=['Poprawna → wybrana'=>$name, 'Pomyłki / okazje'=>ratio($r['errors'],$r['n']),
            'Różne słowa z błędem'=>count($r['words'])];
    }
    table('Najczęściej mylone zapisy',$data);
    $data=[];
    foreach (leaders($p['topics'],'errors',18) as $name=>$row) $data[]=['Reguła'=>$name]+summary($row);
    table('Reguły we wszystkich rundach, także w miksie',$data);
    $data=[];
    foreach (leaders($p['modes'],'answers',12) as $name=>$row) {
        $data[]=['Tryb'=>$name,'Ukończenia / starty'=>ratio($row['finished'] ?? 0,$row['starts'] ?? 0)]+summary($row);
    }
    table('Tryby i poziomy',$data);
    if ($previous) {
        $data=[];
        foreach (changes($p['segments'],$previous['segments'],30) as $name=>$row) {
            $data[]=['Reguła, tryb, poziom'=>$name,'Poprzednio'=>$row['before'],'Ostatnio'=>$row['after'],
                'Zmiana błędów'=>number_format($row['change'],1,',',' ').' p.p.'];
        }
        table('Największe zmiany błędów, co najmniej 30 prób w obu tygodniach',$data);
    }
    $data=[];
    foreach (leaders($p['rounds'],'starts',16) as $name=>$r) {
        $data[]=['Zestaw'=>$name,'Ukończenia / starty'=>ratio($r['finished'],$r['starts']),
            'Starty powtórek'=>$r['reviewStarts'],'Odpowiedzi'=>$r['answers']];
    }
    table('Zestawy wybierane do gry',$data);
    foreach (['sources'=>'Źródła otwarć','campaigns'=>'Źródło / medium / kampania'] as $field=>$label) {
        $data=[];
        foreach (leaders($p[$field],'visits',15) as $name=>$r) {
            $data[]=['Kanał'=>$name==='brak'?'Brak informacji':$name,'Otwarcia'=>$r['visits'],
                'Z odpowiedzią'=>$r['active'],'Udział aktywnych'=>rate($r['active'],$r['visits'])];
        }
        table($label,$data);
    }
    $data=[];
    foreach ($p['days'] as $date=>$day) $data[]=['Dzień'=>$date]+scale($day)+['Szacunek aktywnych sieci'=>$day['networks'] ?? '—'];
    table('Dane dzienne',$data);
}

function showDigest(PDO $db, DateTimeImmutable $today): void {
    $catalog = catalog();
    $networks = !empty(config()['networks']);
    $monday = $today->modify('monday this week');
    $week = period($db,$monday->modify('-7 days'),$monday->modify('-1 day'),$catalog,$networks);
    $before = period($db,$monday->modify('-14 days'),$monday->modify('-8 days'),$catalog,$networks);
    $now = period($db,$monday,$today,$catalog,$networks);
    $db->commit();
    head('Tydzień w grze');
    if (defined('ORTO_WEEKLY_IN_PANEL')) echo '<a href="/admin/">Wróć do panelu</a>';
    echo '<p>WWW · '.escape(date('d.m.Y H:i')).' · czas warszawski. Wiersz bieżący obejmuje część dzisiejszego dnia.</p>';
    echo '<section>';
    table('Podsumowanie',[overview('Ostatni tydzień',$week),overview('Poprzedni tydzień',$before),overview('Bieżący, niepełny',$now)]);
    echo '<p>Aktywne otwarcie zawiera przynajmniej jedną odpowiedź. Otwarcia i dzienne szacunki sieci nie określają liczby osób. Start i koniec rundy mogą przypaść w różnych dniach.</p>
    <p>Trudność obejmuje odpowiedzi ze zwykłych rund, również ćwiczenia dobrane przez Kropkę. Osobne powtórki po błędach liczymy oddzielnie. Porównania podpowiedzi są opisowe. Gracze sami decydują o ich użyciu.</p></section>';
    foreach (['Ostatni zamknięty tydzień'=>$week, 'Poprzedni tydzień'=>$before, 'Bieżący tydzień · dane częściowe'=>$now] as $label=>$p) {
        echo '<section><h2>'.escape($label).'</h2><p>'.escape(spanOf($p)).'</p>';
        breakdown($p,$catalog,$label==='Ostatni zamknięty tydzień' ? $before : []);
        echo '</section>';
    }
    echo '</main></body></html>';
}

// Niezależny od sesji panelu. Wyłączenie w prywatnym config.php: 'weeklyReports' => false.
// Klucz publiczny tylko dla raportów produkcyjnych. Klucz prywatny zostaje na urządzeniu właściciela.
const VERIFY_KEY = <<<'PEM'
-----BEGIN PUBLIC KEY-----
MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEDDcwerZomqbF9CPE1HAwiWp7BMxr
z3iwPkvgLe1210JuzQk+aC7UmUuxtMIybp6dZW2eS1QdRXfyTVXfYZ3pgQ==
-----END PUBLIC KEY-----
PEM;
const PURPOSE = 'https://ortolama.pl/admin/tydzien.php|weekly-read-v1|';

function authenticate(): void {
    $method = $_SERVER['REQUEST_METHOD'];
    if (!in_array($method, ['GET','POST'], true)) stop(405);
    verifyHost($method==='POST');
    if (config()['origin'] !== 'https://ortolama.pl' || (config()['weeklyReports'] ?? true) !== true) stop(404);
    if ($method==='POST' && (int)($_SERVER['CONTENT_LENGTH'] ?? 0)>512) stop(413);
    header("Content-Security-Policy: default-src 'self'; script-src 'none'; object-src 'none'; img-src 'self' data:; base-uri 'none'; frame-ancestors 'none'; form-action 'self'; style-src 'self' 'unsafe-inline'");
    header('X-Frame-Options: DENY');
    header('Content-Type: text/html; charset=utf-8');
    ini_set('session.use_strict_mode','1');
    ini_set('session.use_only_cookies','1');
    session_name('ortolama_weekly');
    session_set_cookie_params(['path'=>'/admin/tydzien.php','secure'=>true,'httponly'=>true,'samesite'=>'Strict']);
    if (!session_start()) stop(503);
    if ($method === 'GET') {
        $nonce=bin2hex(random_bytes(32));
        $_SESSION=['nonce'=>$nonce,'expires'=>time()+180];
        session_write_close();
        head('Odczyt raportu tygodniowego');
        echo '<p>Tylko zbiorcze statystyki. Ten formularz wymaga osobnego podpisu z urządzenia właściciela.</p>
            <form method="post" action="/admin/tydzien.php?automat=1">
              Wyzwanie ważne przez 3 minuty<samp>'.$nonce.'</samp>
              <label for="proof">Podpis dla tej sesji</label>
              <input id="proof" type="text" name="proof" autocomplete="off" spellcheck="false" maxlength="128" required>
              <button type="submit" class="primary">Pokaż raport</button>
            </form><p><a href="/admin/">Panel autora</a></p></main></body></html>';
        exit;
    }
    // Każda próba zużywa wyzwanie. Odpowiedź nie wystawia sesji ani tokenu dostępu.
    $nonce = $_SESSION['nonce'] ?? null;
    $expires = $_SESSION['expires'] ?? 0;
    $_SESSION=[];
    session_destroy();
    setcookie('ortolama_weekly', '', ['expires'=>1,'path'=>'/admin/tydzien.php','secure'=>true,'httponly'=>true,'samesite'=>'Strict']);
    $proof=$_POST['proof'] ?? null;
    if (!$nonce || $expires<=time() || !is_string($proof) || strlen($proof)>128) stop(403);
    $signature=base64_decode($proof,true);
    if (!$signature || openssl_verify(PURPOSE.$nonce,$signature,VERIFY_KEY,OPENSSL_ALGO_SHA256)!==1) stop(403);
}

if (PHP_SAPI !== 'cli' && !defined('ORTO_WEEKLY_IN_PANEL')) {
    if (($_GET['automat'] ?? '') !== '1') {
        if ($_SERVER['REQUEST_METHOD'] !== 'GET') stop(405);
        verifyHost();
        header('Location: /admin/?raport=tydzien', true, 303);
        exit;
    }
    try {
        authenticate();
        showDigest(readOnlyDatabase(),new DateTimeImmutable('today'));
    } catch (\Throwable $e) {
        stop(503,'Odczyt raportu chwilowo niedostępny. Sprawdź konfigurację i stan pomiaru.');
    }
}
