import {randomBytes} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import fs from 'node:fs';
import {dirname,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=resolve(dirname(fileURLToPath(import.meta.url)));
const privateDir=root+'/.ortolama';
const credentials=root+'/private';
const secret=credentials+'/haslo-panelu.txt';
if(fs.existsSync(privateDir+'/config.php')||fs.existsSync(secret)){
  throw Error('Istniejąca konfiguracja pozostała bez zmian.');
}
fs.mkdirSync(credentials,{recursive:true,mode:0o700});
const value=randomBytes(27).toString('base64url');
const r=spawnSync(process.env.PHP||'php',[root+'/configure.php',privateDir,'https://ortolama.pl'],{input:value,encoding:'utf8'});
if(r.status!==0) throw Error('Nie udało się utworzyć konfiguracji');
fs.writeFileSync(secret,value+'\n',{flag:'wx',mode:0o600});
console.log('Konfiguracja instalacyjna oraz osobne hasło zapisane lokalnie poza dist.');
