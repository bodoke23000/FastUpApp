import {existsSync} from 'node:fs';
import {mkdir,writeFile,rename} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {resolve,join} from 'node:path';
import {spawn,spawnSync} from 'node:child_process';
import {networkInterfaces} from 'node:os';
import {inspectPort} from '../server/startup.js';

// lan: listen on the local network; allowed origins then follow the address each device uses.
// origin: the public HTTPS address of a tunnel; cookies become Secure.
export function demoProcess(project,environment=process.env,{lan=false,origin=''}={}){
 const network=origin?{HOST:'127.0.0.1',PUBLIC_ORIGIN:origin,COOKIE_SECURE:'true'}:lan?{HOST:'0.0.0.0',PUBLIC_ORIGIN:'',COOKIE_SECURE:'false'}:{HOST:'127.0.0.1',PUBLIC_ORIGIN:'http://localhost:3030',COOKIE_SECURE:'false'};
 return {args:['server/index.js'],options:{cwd:project,stdio:'inherit',windowsHide:true,env:{...environment,DATABASE_MODE:'embedded',DATABASE_URL:'',DATA_DIRECTORY:join(project,'data'),DEMO_MODE:'true',NODE_ENV:'development',PORT:'3030',...network,WEBHOOK_URL:'',WEBHOOK_SECRET:''}}};
}

export function launchOptions(argv){
 const options={lan:false,origin:'',reset:false};
 for(let i=0;i<argv.length;i++){
  if(argv[i]==='--lan')options.lan=true;
  else if(argv[i]==='--reset')options.reset=true;
  else if(argv[i]==='--origin'){let url;try{url=new URL(argv[++i]);}catch{throw Error('--origin needs the tunnel address, for example https://example.trycloudflare.com');}if(url.protocol!=='https:')throw Error('--origin must be an https:// address');options.origin=url.origin;}
  else throw Error('Unknown option: '+argv[i]);
 }
 if(options.lan&&options.origin)throw Error('Use either --lan or --origin, not both');
 return options;
}

// --reset keeps the previous demo data: data/ is renamed, never deleted, and the next start seeds fresh data.
export async function resetDemoData(project,now=new Date()){
 const current=join(project,'data');if(!existsSync(current))return null;
 const stamp=now.toISOString().replace(/[-:]/g,'').replace('T','-').slice(0,15);let target=join(project,'data-previous-'+stamp),n=1;
 while(existsSync(target))target=join(project,`data-previous-${stamp}-${++n}`);
 await rename(current,target);return target;
}

export const lanAddresses=(interfaces=networkInterfaces())=>Object.values(interfaces).flat().filter(x=>x&&x.family==='IPv4'&&!x.internal).map(x=>x.address);

async function main(){
const project=fileURLToPath(new URL('../',import.meta.url));process.chdir(project);const flags=launchOptions(process.argv.slice(2));
if(Number(process.versions.node.split('.')[0])<24)throw Error('Fast Up requires Node.js 24 or newer.');
const existing=await inspectPort({port:3030});
if(existing.kind==='fast-up'){
 console.log(existing.config.status==='starting'?'Fast Up is already starting. Wait a moment, then open:':'Fast Up is already running'+(existing.config.version?' (v'+existing.config.version+')':'')+'. Open:');
 console.log('http://localhost:3030');
 console.log('A second copy was not started. Keep the original server window open.');
 console.log('To use this folder instead, stop the original server with Ctrl+C, then launch again.');
 return;
}
if(existing.kind==='occupied')throw Error('Port 3030 is being used by another program or an unresponsive server. Close that program or stop its original terminal, then try again. No existing process or data was changed.');
if(flags.reset){const kept=await resetDemoData(project);console.log(kept?`Previous demo data kept in ${kept}. Starting with fresh demo data.`:'No previous demo data found. Starting with fresh demo data.');}
if(['pg','@electric-sql/pglite','exceljs','qrcode'].some(dependency=>!existsSync(join(project,'node_modules',dependency)))){
 console.log('Installing application dependencies from the npm registry…');
 const tools=join(project,'.tools'),npmDirectory=join(tools,'npm');await mkdir(npmDirectory,{recursive:true});
 const cli=join(npmDirectory,'package','bin','npm-cli.js');
 if(!existsSync(cli)){const response=await fetch('https://registry.npmjs.org/npm/-/npm-11.6.2.tgz');if(!response.ok)throw Error('Cannot download the npm installer');const archive=join(tools,'npm.tgz');await writeFile(archive,Buffer.from(await response.arrayBuffer()));const extracted=spawnSync('tar',['-xf',archive,'-C',npmDirectory],{stdio:'inherit',windowsHide:true});if(extracted.status)throw Error('Could not unpack npm. Install Node.js 24 with npm, then run npm ci.');}
 const installed=spawnSync(process.execPath,[cli,'ci','--ignore-scripts','--cache',join(tools,'npm-cache')],{stdio:'inherit',windowsHide:true});if(installed.status)process.exit(installed.status||1);
}
console.log('Fast Up evaluation: '+(flags.origin||'http://localhost:3030'));
if(flags.lan){
 const addresses=lanAddresses();
 if(!addresses.length)console.log('No local network address was found. Connect to Wi-Fi or Ethernet and launch again.');
 for(const address of addresses)console.log(`On the local network: http://${address}:3030  (machine pages: http://${address}:3030/m/C-003)`);
 if(addresses.length)console.log(`Print QR labels: npm run qr -- http://${addresses[0]}:3030`);
 console.log('Phones can open the machine pages over this address. Signing in on a phone needs HTTPS: see docs/DEMO.md (tunnel).');
 console.log('Demo accounts use a public password: use this only on a trusted network with demo data.');
}
if(flags.origin)console.log('Print QR labels: npm run qr -- '+flags.origin);
console.log('Sign in: supervisor@fastup.local / FastUp-Demo-2026!');
console.log('Press Ctrl+C to stop.');
const command=demoProcess(project,process.env,flags),child=spawn(process.execPath,command.args,command.options);
child.on('exit',code=>process.exit(code||0));process.on('SIGINT',()=>child.kill('SIGINT'));process.on('SIGTERM',()=>child.kill('SIGTERM'));
child.on('error',error=>{console.error('Fast Up could not launch: '+error.message);process.exitCode=1;});
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))main().catch(error=>{console.error('Fast Up: '+error.message);process.exitCode=1;});
