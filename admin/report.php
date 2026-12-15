<?php
declare(strict_types=1);
namespace Orto;
use PDO;
function mergeCounts(array &$row, array $values): void {
    foreach ($values as $key => $n) {
        if (is_array($n)) {
            $row[$key] ??= [];
            mergeCounts($row[$key], $n);
        } else inc($row,$key,$n);
    }
}
function report(PDO $db, string $range): array {
    $today = new \DateTimeImmutable('today');
    $end = $range === 'yesterday' ? $today->modify('-1 day') : $today;
    $length = match ($range) {
        'today','yesterday'=>1, '7'=>7, '30'=>30, '90'=>90, default=>stop(400),
    };
    $from = $end->modify('-'.($length-1).' days');
    $bank = catalog();
    $days = $tasks = $sources = $rounds = [];
    for ($d=$from; $d<=$end; $d=$d->modify('+1 day')) {
        $days[$d->format('Y-m-d')] = ['visits'=>0,'active'=>0,'networks'=>0,'starts'=>0,'finished'=>0,'answers'=>0];
    }
    $records = run($db,'SELECT day_key,item,tally FROM ol_counts WHERE day_key BETWEEN ? AND ?',
        [$from->format('Y-m-d'),$end->format('Y-m-d')]);
    foreach ($records as $record) {
        $day = &$days[$record['day_key']];
        $key = $record['item'];
        $parts = explode('|',$key);
        $data = json_decode($record['tally'],true,16,JSON_THROW_ON_ERROR);
        switch ($parts[0]) {
            case 'net':
                $occupied = $data['occupied'] ?? 0;
                $day['networks'] = $occupied === 65536 ? null : (int)round(-65536*log1p(-$occupied/65536));
                break;
            case 'src':
                $sources[$key] ??= ['source'=>$parts[1],'medium'=>$parts[2],'campaign'=>$parts[3]];
                mergeCounts($sources[$key], $data);
                mergeCounts($day, $data);
                break;
            case 'round':
                $rounds[$key] ??= ['mode'=>$parts[1],'level'=>(int)$parts[2],'topic'=>$parts[3]];
                mergeCounts($rounds[$key],$data);
                mergeCounts($day, $data);
                break;
            case 'task':
                if (!isset($bank['tasks'][$parts[3]])) break;
                $tasks[$key] ??= ['mode'=>$parts[1],'level'=>(int)$parts[2],'id'=>$parts[3]];
                mergeCounts($tasks[$key],$data);
        }
        unset($day);
    }
    return ['days'=>$days,'rounds'=>array_values($rounds),'sources'=>array_values($sources),
        'tasks'=>array_values($tasks),'topics'=>$bank['topics'],'bank'=>$bank['tasks'],
        'networks'=>!empty(config()['networks'])];
}
