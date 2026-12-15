import { suma, tabela, zadania } from './model.js';
const $ = s => document.querySelector(s);
const all = s => [...document.querySelectorAll(s)];
const PL = new Intl.NumberFormat('pl-PL');
const num = n => PL.format(n);
const fmt = n => n.toLocaleString('pl-PL',{maximumFractionDigits:1});
const pct = n => n == null ? '—' : fmt(n*100)+'%';
const ratio = (x,y) => y ? pct(x/y) : '—';
const sec = n => n == null ? '—' : fmt(n)+' s';
const date = d => new Date(d+'T12:00:00Z').toLocaleDateString('pl-PL',{day:'numeric',month:'short',year:'numeric',timeZone:'Europe/Warsaw'});
const esc = s => String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const labels = {google:'Google',facebook:'Facebook',youtube:'YouTube',instagram:'Instagram',tiktok:'TikTok',chatgpt:'ChatGPT',alias:'ortografia.edu.pl',
  duckduckgo:'DuckDuckGo',bing:'Bing',librus:'Librus',vulcan:'Vulcan',whatsapp:'WhatsApp',messenger:'Messenger',teams:'Microsoft Teams',
  newsletter:'Newsletter',szkola:'Szkoła',rodzice:'Rodzice',qr:'Kod QR',inne:'Inne',brak:'Brak informacji'};
const modes = {game:'Gra',learn:'Nauka',timed:'Na czas'};
const icons = [
  '<path d="M5 19v-7m7 7V5m7 14V9"/>',
  '<circle cx="12" cy="12" r="9"/><path d="M12 7v6m0 4h.01"/>',
  '<path d="M9 17c0-4-4-4-4-9a7 7 0 0 1 14 0c0 5-4 5-4 9ZM10 21h4"/>',
  '<path d="M4 10a8 8 0 1 1 1 7M4 4v6h6m-1 2 2 2 5-5"/>',
];
let data, visible=[], page=0, sort='rate', dir=-1, tab='words', request=0, chartKey='active';
const pageSize=15;
const bars = (value, css='') => '<span class="track '+css+'"><i style="width:'+Math.min(100,Math.max(0,(value || 0)*100))+'%"></i></span>';
const line = (label,value) => '<div class="between"><span>'+label+'</span><b>'+value+'</b></div>';
const spelling = r=> r.topic==='pary' ? esc(r.word) : esc(r.before)+'<mark>'+esc(r.answer)+'</mark>'+esc(r.after);
function kpis(items) {
  $('#metrics').innerHTML = items.map(([name,value,note],i)=>'<div class="kpi"><div class="kpi-label"><i><svg viewBox="0 0 24 24" aria-hidden="true">'+icons[i]+'</svg></i>'+name+'</div><strong>'+value+'</strong><p>'+note+'</p></div>').join('');
}
function drawWords(reset=true) {
  if (reset) page=0;
  const filter={mode:$('#mode').value,topic:$('#topic').value,level:$('#level').value,
    query:$('#query').value,small:$('#small').checked,sort,dir};
  const rows=zadania(data,filter);
  const total=suma(rows,'n'),errors=suma(rows,'errors'),reviews=suma(rows,'reviews'),hints=suma(rows,'hints'),fixed=suma(rows,'fixed');
  const ready=rows.filter(r=>r.n>=100).length;
  kpis([['Odpowiedzi',num(total),'Różne zadania: '+num(rows.filter(r=>r.n).length)],
    ['Odsetek błędów',ratio(errors,total),num(errors)+' z '+num(total)+' prób'],
    ['Z podpowiedzią',ratio(hints,total),num(hints)+' z '+num(total)+' prób'],
    ['Udane powtórki',ratio(fixed,reviews),num(fixed)+' z '+num(reviews)+' powtórek']]);
  visible=tabela(rows,filter);
  const offset=page*pageSize;
  $('#matches').textContent='Widoczne zadania: '+num(visible.length)+' · Z minimum 100 prób: '+num(ready);
  $('#table-title').textContent = filter.small ? 'Wyniki zadań' : 'Ranking zadań';
  for (const btn of all('[data-sort]')) {
    if (btn.dataset.sort===sort) btn.parentNode.setAttribute('aria-sort',dir===1 ? 'ascending':'descending');
    else btn.parentNode.removeAttribute('aria-sort');
  }
  $('#rows').innerHTML=visible.slice(offset,offset+pageSize).map((r,i)=>{
    const tone = r.n < 100 ? '' : r.rate>=.3 ? 'high' : r.rate>=.15 ? 'mid' : 'low';
    return '<tr><td><button class="word" data-row="'+(offset+i)+'" aria-haspopup="dialog">'+spelling(r)+'</button><small>'+esc(data.topics[r.topic].title)+'</small></td>'+
      '<td>'+num(r.n)+(r.n<100?'<small>mała próba</small>':'')+'</td><td>'+num(r.errors)+'</td>'+
      '<td><div class="rate '+tone+'">'+bars(r.rate)+'<span>'+pct(r.rate)+'</span></div></td>'+
      '<td>'+(r.mistake?'<b class="tip">'+esc(r.mistake)+'</b> · '+num(r.wrong[r.mistake])+'×':'—')+'</td>'+
      '<td>'+sec(r.median)+'</td><td>'+pct(r.help)+'</td><td>'+pct(r.repeat)+'</td></tr>';
  }).join('');
  $('#empty').hidden=visible.length>0;
  $('#csv').disabled=!visible.length;
  $('.scroll').hidden=!visible.length;
  if (!visible.length) {
    const low=rows.length && !ready && !filter.small && !filter.query;
    $('#empty h3').textContent=low?'Czekamy na 100 prób dla jednego zadania':data.tasks.length?'Brak wyników dla tych ustawień':'Jeszcze nie ma odpowiedzi';
    $('#empty p').textContent=low?'Włącz mniejsze próby, aby przejrzeć pierwsze wyniki.':data.tasks.length?'Zmień okres, temat lub tryb gry.':'Tutaj pojawią się statystyki, gdy gracze odpowiedzą na pytania w wybranym okresie.';
    $('#reset').textContent=low?'Pokaż pierwsze wyniki':'Wyczyść filtry';
    $('#reset').hidden=!data.tasks.length;
    $('#reset').onclick=()=>{
      if (!low) { for(const id of ['topic','level','mode','query']) $('#'+id).value=''; adjustLevel(); }
      $('#small').checked=true;
      drawWords();
    };
  }
  $('#pager').hidden=visible.length<=pageSize;
  $('#position').textContent=(offset+1)+'–'+Math.min(visible.length,offset+pageSize)+' z '+visible.length;
  $('#prev').disabled=!page;
  $('#next').disabled=offset+pageSize>=visible.length;
  $('#note').textContent='Trudność to odsetek błędnych odpowiedzi bez powtórek. Zawiera próby z podpowiedzią. Kliknij słowo, aby zobaczyć rozkład odpowiedzi. Wyniki poniżej 100 prób traktuj orientacyjnie. W miksie liczy się zagadnienie danego słowa.';
}
function openDetail(r) {
  const values = r.options.map(x=>[x, x===r.answer ? r.n-r.errors : r.wrong[x]||0]);
  const facts = [
    ['Błędy bez podpowiedzi',ratio(r.errors-r.hintErrors,r.n-r.hints)],
    ['Błędy z podpowiedzią',ratio(r.hintErrors,r.hints)],
    ['Średni czas odpowiedzi',sec(r.mean)],['Mediana czasu',sec(r.median)],
    ['Udane powtórki',num(r.fixed)+' / '+num(r.reviews)+' · '+pct(r.repeat)]
  ];
  $('#details').innerHTML='<p class="sub">'+esc(data.topics[r.topic].title)+'</p><h2 id="detail-title">'+spelling(r)+'</h2><h3>Wybory graczy</h3>'+
    values.map(([x,v])=>line('<b>'+esc(x)+'</b>'+(x===r.answer?' · poprawnie':''),num(v)+' · '+ratio(v,r.n))+bars(v/r.n,x===r.answer?'low':'high')).join('')+
    '<dl>'+facts.map(([k,v])=>'<div><dt>'+k+'</dt><dd>'+v+'</dd></div>').join('')+
    '</dl><p class="sub">Czas z '+num(r.timed)+' prób. Pomijamy czas powyżej 2 minut i pytania, przy których ukryto kartę. Medianę liczymy na podstawie czasów zaokrąglonych do 0,1 s.</p>';
  $('#detail').showModal();
}
function renderChart(days) {
  const series={active:'Otwarcia z grą',visits:'Wszystkie otwarcia',starts:'Rozpoczęte rundy',finished:'Ukończone rundy',answers:'Odpowiedzi'};
  if(data.networks) series.networks='Aktywne sieci dziennie';
  const values=days.map(d=>d[chartKey]);
  const max=Math.max(...values,1);
  const dates=Object.keys(data.days);
  const description=i=>date(dates[i])+' · '+series[chartKey]+' · '+(values[i]===null?'brak szacunku':num(values[i]));
  const select=i=>{
    $('#bar-value').textContent=description(i);
    all('.chart button').forEach((el,j)=>el.classList.toggle('selected',j===i));
  };
  $('#plot').innerHTML='<div class="between"><h2>Aktywność dzienna</h2><select id="series" aria-label="Wartość na wykresie">'+
    Object.entries(series).map(([k,label])=>'<option value="'+k+'" '+(k===chartKey?'selected':'')+'>'+label+'</option>').join('')+
    '</select></div><div id="bar-value" aria-live="polite"></div><div class="chart">'+
    values.map((value,i)=>'<button aria-label="'+description(i)+'"><i style="height:'+(value?Math.max(1,value*100/max):0)+'%"></i></button>').join('')+'</div>'+
    line(date(dates[0]),dates.length>1?date(dates.at(-1)):'');
  $('#series').onchange=e=>{chartKey=e.target.value; renderChart(days); $('#series').focus();};
  all('.chart button').forEach((el,i)=>{el.onmouseenter=el.onfocus=el.onclick=()=>select(i);});
  select(days.length-1);
}
function drawTraffic(days) {
  const starts=suma(days,'starts'),visits=suma(days,'visits'),active=suma(days,'active'),done=suma(days,'finished');
  const valid=days.filter(d=>d.networks!==null);
  kpis([['Otwarcia gry',num(visits),num(active)+' z odpowiedzią'],
    data.networks?['Aktywne sieci',valid.length?'≈ '+fmt(suma(valid,'networks')/valid.length):'—','średnio dziennie']:['Odpowiedzi',num(suma(days,'answers')),'łącznie z powtórkami'],
    ['Rozpoczęte rundy',num(starts),'w tym powtórki: '+num(suma(days,'reviews'))],
    ['Ukończone rundy',num(done),num(suma(days,'answers'))+' odpowiedzi łącznie']]);
  function summary(field,dict,title) {
    const vals=Object.entries(dict).map(([k,label])=>[label,suma(data.rounds.filter(r=>r[field]===k),'starts')]).sort((a,b)=>b[1]-a[1]);
    return '<section class="sheet breakdown"><h2>'+title+'</h2><p class="sub">Rozpoczęte rundy</p>'+
      vals.map(([label,count])=>line(esc(label),num(count)+' · '+ratio(count,starts))+bars(count/starts)).join('')+'</section>';
  }
  const topics=Object.fromEntries(Object.entries(data.topics).map(([id,t])=>[id,t.title]));
  $('#traffic').innerHTML='<section id="plot" class="sheet breakdown"></section><div class="split">'+summary('topic',topics,'Popularność tematów')+'<div>'+
    summary('mode',modes,'Tryby gry')+summary('level',{'1':'Poziom 1','2':'Poziom 2','3':'Poziom 3','0':'Bez poziomu'},'Poziomy')+'</div></div>';
  renderChart(days);
  $('#note').textContent='Otwarcie z grą oznacza przynajmniej jedną odpowiedź po załadowaniu strony. Odświeżenie liczy się ponownie. Runda kończy się z ostatnią odpowiedzią.'+
    (data.networks?' Liczba sieci to przybliżona liczba różnych adresów połączeń z odpowiedzią w ciągu dnia. W szkole wiele osób może dzielić jeden adres, a jedna osoba może korzystać z kilku sieci.':'');
}
function drawSources(days) {
  const total=suma(days,'visits'), active=suma(days,'active');
  const bySource={};
  for (const s of data.sources) bySource[s.source]=(bySource[s.source]||0)+(s.visits||0);
  const rank=Object.entries(bySource).filter(([id])=>!['inne','brak'].includes(id)).sort((a,b)=>b[1]-a[1]);
  kpis([['Otwarcia',num(total),'wszystkie źródła'],['Z odpowiedzią',num(active),'co najmniej jedna próba'],
    ['Z kampanii',num(suma(data.sources.filter(s=>s.campaign),'visits')),'z oznaczeniem UTM'],
    ['Najczęstsze źródło',labels[rank[0]?.[0]]||'—','wśród rozpoznanych']]);
  $('#sources').innerHTML='<section class="sheet"><div class="tools"><h2>Skąd trafiają gracze</h2></div><div class="scroll"><table><thead><tr><th>Źródło</th><th>Medium</th><th>Kampania</th><th>Otwarcia</th><th>Udział</th><th>Z odpowiedzią</th></tr></thead><tbody>'+
    [...data.sources].sort((a,b)=>(b.visits||0)-(a.visits||0)).map(s=>'<tr><td>'+esc(labels[s.source]||'Inne')+'</td><td>'+esc(s.medium||'—')+'</td><td>'+esc(s.campaign||'—')+'</td><td>'+num(s.visits||0)+'</td><td>'+ratio(s.visits||0,total)+'</td><td>'+num(s.active||0)+'</td></tr>').join('')+
    '</tbody></table></div>'+(!data.sources.length?'<p class="breakdown">Brak wejść w wybranym okresie.</p>':'')+'</section>';
  $('#note').textContent='Źródło ustalamy na podstawie oznaczenia utm_source lub rozpoznanej domeny odsyłającej. „Brak informacji” obejmuje wejścia bezpośrednie i linki bez danych o źródle. Pełne adresy nie trafiają do statystyk.';
}
function render() {
  if(!data) return;
  for (const btn of all('[data-tab]')) {
    if(btn.dataset.tab===tab) {btn.setAttribute('aria-current','page');$('h1').textContent=btn.textContent;}
    else btn.removeAttribute('aria-current');
    $('#'+btn.dataset.tab).hidden=btn.dataset.tab!==tab;
  }
  $('#filters').hidden=tab!=='words';
  const days=Object.values(data.days);
  if(tab==='words') drawWords();
  if(tab==='traffic') drawTraffic(days);
  if(tab==='sources') drawSources(days);
}
async function load() {
  const token=++request;
  $('#status').textContent='Pobieranie statystyk…';$('#status').hidden=false;
  $('#content').hidden=true;$('#refresh').disabled=true;
  const period=$('#range').value;
  try {
    const result=await fetch('/admin/?dane='+period,{cache:'no-store',signal:AbortSignal.timeout(20000)});
    if (token!==request) return;
    if(result.status===401){location.replace('/admin/');return;}
    if(!result.ok) throw Error();
    const response=await result.json();
    if(token!==request) return;
    data=response;
    const days=Object.keys(data.days);
    $('#span').textContent=date(days[0])+(days.length>1?' – '+date(days.at(-1)):'');
    if($('#topic').options.length===1) {
      for (const [id,t] of Object.entries(data.topics)) if(id!=='miks') $('#topic').add(new Option(t.title,id));
    }
    render();
    $('#status').hidden=true;
    $('#content').hidden=false;
  } catch {
    if (token===request) {$('#span').textContent='';$('#status').textContent='Nie udało się wczytać danych. Spróbuj odświeżyć panel.';}
  } finally { if(token===request) $('#refresh').disabled=false; }
}
function adjustLevel() {
  const off=$('#mode').value==='learn'||$('#topic').value==='pary';
  if(off || $('#level').disabled) $('#level').value=off?'0':'';
  $('#level').disabled=off;
}
function download() {
  const csv=[['Zadanie','Zagadnienie','Próby','Błędy','Błędy (%)','Najczęstsza pomyłka','Mediana (s)','Średnia (s)','Z pomocą','Powtórki','Poprawne powtórki'],
    ...visible.map(r=>[r.id.split(':')[1],data.topics[r.topic].title,r.n,r.errors,r.rate===null?'':fmt(100*r.rate),r.mistake,
      r.median===null?'':fmt(r.median),r.mean===null?'':fmt(r.mean),r.hints,r.reviews,r.fixed])];
  const body=csv.map(row=>row.map(v=>'"'+String(v).replaceAll('"','""')+'"').join(';')).join('\r\n');
  const a=document.createElement('a');
  a.download='OrtoLama-'+Object.keys(data.days)[0]+'-'+Object.keys(data.days).at(-1)+'.csv';
  a.href=URL.createObjectURL(new Blob(['\ufeff',body],{type:'text/csv;charset=utf-8'}));
  a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
}
for (const el of all('[data-tab]')) el.onclick=()=>{tab=el.dataset.tab;render();};
for(const el of all('[data-sort]')) el.onclick=()=>{
  const col=el.dataset.sort;
  dir=sort===col?-dir:(col==='word'?1:-1);sort=col;drawWords();
};
$('#range').onchange=load;$('#refresh').onclick=load;
$('#query').oninput=()=>drawWords();
$('#filters').onchange=()=>{adjustLevel();drawWords();};
$('#small').onchange=()=>drawWords();
$('#rows').onclick=e=>{const btn=e.target.closest('button[data-row]');if(btn) openDetail(visible[+btn.dataset.row]);};
$('#detail').onclick=e=>{if(e.target===$('#detail')) e.target.close();};
for(const id of ['next','prev']) $('#'+id).onclick=()=>{page+=id==='next'?1:-1;drawWords(false);$('#words').scrollIntoView();};
$('#csv').onclick=download;
window.addEventListener('pageshow',e=>{if(e.persisted) location.reload();});
load();
