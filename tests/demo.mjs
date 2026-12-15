// Podgląd bez połączenia z produkcją. Wszystkie liczby w tym pliku są syntetyczne.
import fs from 'node:fs';
import {root, bank} from './cgi.mjs';
function sample(period,bank) {
  const numDays=period==='today'||period==='yesterday'?1:+period;
  const days={},tasks=[],sources=[],rounds=[];
  const topics=bank.topics;
  const taskBank=bank.tasks;
  const end=new Date();
  const totalRows=Object.entries(taskBank);
  const sizes={};
  if(period==='yesterday') end.setDate(end.getDate()-1);
  for(let i=0;i<totalRows.length;i++){
    const [id,q]=totalRows[i];
    for(const mode of ['game','learn','timed']){
      const pair=q.topic==='pary';
      if(mode==='learn'&&q.min>1)continue;
      for (const level of pair || mode==='learn' ? [0]:[1,2,3].slice(q.min-1)) {
        const part=((i*17+level*13)%43)/43;
        const n=Math.floor(numDays*(mode==='game'?1:mode==='learn'?.44:.26)*(.1+part*5.2));
        if(!n)continue;
        const errRate=([.47,.36,.25,.19,.12][[ 'cię[ż]ar','łańcu[ch]','nietope[rz]','[ci]ężar','pi[ę]ta'].indexOf(id.split(':')[1])])??(.02+((i*37+13)%91)/280);
        const errors=Math.round(n*errRate);
        const hints=mode==='timed'?0:Math.round(n*errRate*.64);
        const reviews=Math.round(errors*.47);
        const fixed=Math.round(reviews*(.58+(i%6)/15));
        const values=q.options.filter(x=>x!==q.answer);
        const second=values.length>1?Math.round(errors*.31):0;
        const wrong=errors?{[values[0]]:errors-second}:{};
        if(second)wrong[values[1]]=second;
        const tick=Math.round(16+errRate*86+i%9),left=Math.floor(n*.35),right=Math.floor(n*.25);
        const times={[tick-9]:left,[tick]:n-left-right,[tick+23]:right};
        tasks.push({id,mode,level,n,errors,reviews,fixed,hints,hintErrors:Math.round(hints*.22),wrong,
          sumMs:(n*tick-left*9+right*23)*100,timed:n,times});
        const key=mode+'|'+level+'|'+((i%3===0&&!pair&&mode!=='learn')?'miks':q.topic);
        const row=sizes[key]??={answers:0,reviews:0};
        row.answers+=n+reviews;row.reviews+=reviews;
      }
    }
  }
  for(const [key,r] of Object.entries(sizes)){
    const [mode,level,topic]=key.split('|');
    const starts=Math.ceil((r.answers-r.reviews)/(mode==='learn'?8:10.4))+Math.ceil(r.reviews/3);
    rounds.push({mode,level:+level,topic,starts,finished:Math.floor(starts*.82),answers:r.answers,reviews:Math.ceil(r.reviews/3)});
  }
  const weights=Array.from({length:numDays},(_,i)=>.71+.28*Math.sin(i*1.17)+.18*Math.cos(i*1.9)+i*.018);
  const total=weights.reduce((a,b)=>a+b,0);
  function divide(n,weights,total,i) {
    return Math.round(n*weights.slice(0,i+1).reduce((a,b)=>a+b,0)/total)-Math.round(n*weights.slice(0,i).reduce((a,b)=>a+b,0)/total);
  }
  let opens=0,active=0;
  for(let i=0;i<numDays;i++){
    const date=new Date(end);
    date.setDate(end.getDate()-numDays+1+i);
    const day={};
    for (const field of ['answers','starts','reviews','finished']){
      day[field]=divide(rounds.reduce((sum,r)=>sum+r[field],0),weights,total,i);
    }
    day.visits=Math.round(day.starts*.57);day.active=Math.round(day.starts*.42);day.networks=Math.round(day.active*.83);
    opens+=day.visits;active+=day.active;
    days[date.toLocaleDateString('sv-SE')]=day;
  }
  const channels=[['google','',''],['facebook','social','rodzice'],['brak','',''],['librus','referral','szkola'],['newsletter','email','start'],['inne','','']];
  const shares=[36,23,17,14,7,3];
  channels.forEach(([source,medium,campaign],i)=>sources.push({source,medium,campaign,visits:divide(opens,shares,100,i),active:divide(active,shares,100,i)}));
  return {tasks,days,topics,bank:taskBank,sources,rounds,networks:true};
}
const read=path=>fs.readFileSync(root+'/'+path,'utf8');
const uri=(file,mime)=>'data:'+mime+';base64,'+fs.readFileSync(root+'/'+file).toString('base64');
const css=read('admin/panel.css').replace('/quiz/fonts/Fredoka-Polski.woff2',uri('dist/quiz/fonts/Fredoka-Polski.woff2','font/woff2'))
  .replace('/quiz/kropka.webp',uri('dist/quiz/kropka.webp','image/webp'));
const js=read('admin/model.js').replaceAll('export function','function')+'\n'+
  sample.toString()+'\nconst demoBank='+JSON.stringify(bank)+';\n'+read('admin/panel.js').replace(/^import .*?;\n/,'')
  .replace(/const result=await fetch\(.*?\);\n/,'const result={ok:true,status:200,json:()=>sample(period,demoBank)};\n');
const html=read('admin/panel.html').replace(/<link rel="icon".*\n/,()=>'<style>'+css+'</style>\n')
  .replace(/<form action="\/admin\/"[\s\S]*?<\/form>/,'')
  .replace('id="preview" hidden','id="preview"').replace('<button id="refresh"','<button hidden id="refresh"')
  .replace('<script type="module" src="/admin/panel.js"></script>',()=>'<script type="module">'+js.replaceAll('</script','<\\/script')+'</script>');
if(html.includes('await fetch(')||html.includes('%%CSRF%%')) throw Error('Niezależna wersja demonstracyjna wymaga aktualizacji');
fs.mkdirSync(root+'/demo',{recursive:true});
fs.writeFileSync(root+'/demo/OrtoLama-panel.html',html);
