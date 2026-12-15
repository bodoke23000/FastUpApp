import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,readdir,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {generate,parseArgs,normalizeBase,SHOWCASE} from '../scripts/qr.js';
import {demoProcess,launchOptions,lanAddresses,resetDemoData} from '../scripts/launch.js';
import {mkdir,writeFile} from 'node:fs/promises';
import {existsSync} from 'node:fs';

const PNG=Buffer.from([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a]);
async function inTemp(run){const dir=await mkdtemp(join(tmpdir(),'fast-up-qr-'));try{await run(dir);}finally{await rm(dir,{recursive:true,force:true});}}

test('generates the five showcase PNGs and a print sheet with their URLs',async()=>inTemp(async dir=>{
 const result=await generate({base:'http://192.168.1.20:3030/',out:dir});
 assert.equal(result.local,false);
 assert.deepEqual((await readdir(dir)).sort(),[...SHOWCASE.map(c=>c+'.png'),'imprimir.html'].sort());
 for(const code of SHOWCASE){const bytes=await readFile(join(dir,code+'.png'));assert.ok(bytes.subarray(0,8).equals(PNG),code);assert.ok(bytes.length>1000);}
 const html=await readFile(join(dir,'imprimir.html'),'utf8');
 for(const code of SHOWCASE){assert.ok(html.includes(`http://192.168.1.20:3030/m/${code}`),code);assert.ok(html.includes(`src="${code}.png"`));}
 assert.match(html,/Compresor/);assert.match(html,/@page \{ size: A4/);assert.doesNotMatch(html,/https?:\/\/(?!192\.168)/,'no external resources');
}));

test('--codes picks other machines and the CLI warns about localhost',async()=>inTemp(async dir=>{
 const r=spawnSync(process.execPath,['scripts/qr.js','http://localhost:3030','--codes','iny-002,V-006','--out',dir],{encoding:'utf8'});
 assert.equal(r.status,0,r.stderr);assert.match(r.stdout,/INY-002 {2}http:\/\/localhost:3030\/m\/INY-002/);assert.match(r.stdout,/2 códigos QR/);assert.match(r.stderr,/solo funciona en este computador/);
 assert.deepEqual((await readdir(dir)).sort(),['INY-002.png','V-006.png','imprimir.html']);
}));

test('bad addresses, options and codes are rejected',async()=>{
 assert.throws(()=>parseArgs([]),/dirección base/);
 assert.throws(()=>normalizeBase('ftp://x'),/http/);
 assert.throws(()=>normalizeBase('no es url'),/inválida/);
 assert.throws(()=>normalizeBase('http://x/?a=1'),/no debe llevar/);
 assert.throws(()=>parseArgs(['http://x','--size','3']),/desconocida/);
 assert.equal(normalizeBase('https://demo.example.org///').base,'https://demo.example.org');
 assert.equal(normalizeBase('http://127.0.0.1:3030').local,true);
 await inTemp(dir=>assert.rejects(()=>generate({base:'http://x',codes:['ZZ-999'],out:dir}),/ZZ-999/));
 const r=spawnSync(process.execPath,['scripts/qr.js'],{encoding:'utf8'});assert.notEqual(r.status,0);assert.match(r.stderr,/npm run qr --/);
});

test('launcher modes: local by default, LAN, or a tunnel origin',()=>{
 const local=demoProcess('/p',{}).options.env,lan=demoProcess('/p',{},{lan:true}).options.env,tunnel=demoProcess('/p',{},{origin:'https://demo.example.org'}).options.env;
 assert.deepEqual([local.HOST,local.PUBLIC_ORIGIN,local.COOKIE_SECURE],['127.0.0.1','http://localhost:3030','false']);
 assert.deepEqual([lan.HOST,lan.PUBLIC_ORIGIN,lan.COOKIE_SECURE,lan.DEMO_MODE],['0.0.0.0','','false','true']);
 assert.deepEqual([tunnel.HOST,tunnel.PUBLIC_ORIGIN,tunnel.COOKIE_SECURE],['127.0.0.1','https://demo.example.org','true']);
 assert.deepEqual(launchOptions([]),{lan:false,origin:'',reset:false});
 assert.deepEqual(launchOptions(['--origin','https://a.example.org/path']),{lan:false,origin:'https://a.example.org',reset:false});
 assert.deepEqual(launchOptions(['--lan','--reset']),{lan:true,origin:'',reset:true});
 assert.throws(()=>launchOptions(['--origin','http://a.example.org']),/https/);
 assert.throws(()=>launchOptions(['--lan','--origin','https://a.example.org']),/either/);
 assert.throws(()=>launchOptions(['--wan']),/Unknown/);
 assert.deepEqual(lanAddresses({eth:[{family:'IPv4',internal:false,address:'192.168.1.20'},{family:'IPv6',internal:false,address:'fe80::1'}],lo:[{family:'IPv4',internal:true,address:'127.0.0.1'}]}),['192.168.1.20']);
});

test('--reset renames the demo data folder and never deletes it',async()=>inTemp(async dir=>{
 assert.equal(await resetDemoData(dir),null,'nothing to keep');
 await mkdir(join(dir,'data'));await writeFile(join(dir,'data','marker'),'x');
 const when=new Date('2026-12-14T09:30:00Z'),first=await resetDemoData(dir,when);
 assert.equal(first,join(dir,'data-previous-20261214-093000'));assert.ok(existsSync(join(first,'marker')));assert.ok(!existsSync(join(dir,'data')));
 await mkdir(join(dir,'data'));const second=await resetDemoData(dir,when);
 assert.equal(second,join(dir,'data-previous-20261214-093000-2'));
}));
