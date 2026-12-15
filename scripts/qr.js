// npm run qr -- <baseUrl> [--codes B-014,C-003] [--out qr]
// Writes one PNG per machine plus imprimir.html, an A4 sheet of cut-out labels.
// Each QR opens <baseUrl>/m/<code>, the public machine page.
import {mkdir,writeFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import QR from 'qrcode';
import {seedData} from '../server/seed.js';

export const SHOWCASE=['B-014','C-003','CT-002','M-008','V-006'];
const LOCAL=/^(localhost|127\.\d+\.\d+\.\d+|\[::1\]|0\.0\.0\.0)$/i;
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);

export function parseArgs(argv){
 const options={codes:SHOWCASE,out:'qr',base:null};
 for(let i=0;i<argv.length;i++){
  const arg=argv[i];
  if(arg==='--codes')options.codes=String(argv[++i]||'').split(',').map(x=>x.trim()).filter(Boolean);
  else if(arg==='--out')options.out=argv[++i];
  else if(arg.startsWith('--'))throw Error(`Opción desconocida: ${arg}`);
  else options.base=arg;
 }
 if(!options.base)throw Error('Indica la dirección base. Ejemplo: npm run qr -- http://192.168.1.20:3030');
 if(!options.codes.length)throw Error('--codes necesita al menos un código');
 if(!options.out)throw Error('--out necesita una carpeta');
 return options;
}

export function normalizeBase(value){
 let url;try{url=new URL(value);}catch{throw Error(`Dirección inválida: ${value}`);}
 if(!['http:','https:'].includes(url.protocol))throw Error('La dirección debe empezar con http:// o https://');
 if(url.search||url.hash)throw Error('La dirección base no debe llevar ? ni #');
 return {base:url.origin+url.pathname.replace(/\/+$/,''),local:LOCAL.test(url.hostname)};
}

export async function generate({base,codes=SHOWCASE,out='qr'}){
 const target=normalizeBase(base),assets=seedData(true).state.assets;
 const machines=codes.map(code=>{const a=assets.find(x=>x.code.toLowerCase()===code.toLowerCase());if(!a)throw Error(`Código no encontrado en la planta de demostración: ${code}`);return {code:a.code,name:a.name,location:a.location,url:`${target.base}/m/${encodeURIComponent(a.code)}`};});
 const dir=resolve(out);await mkdir(dir,{recursive:true});
 for(const m of machines){m.file=`${m.code}.png`;await QR.toFile(join(dir,m.file),m.url,{type:'png',width:600,margin:2,errorCorrectionLevel:'M'});}
 await writeFile(join(dir,'imprimir.html'),sheet(machines,target.base),'utf8');
 return {dir,machines,local:target.local};
}

function sheet(machines,base){
 return `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<title>Etiquetas QR · Fast Up</title>
<style>
@page { size: A4; margin: 10mm; }
* { box-sizing: border-box; }
body { margin: 0; font-family: Inter, system-ui, sans-serif; color: #14181F; background: #F5F5F2; }
.help { max-width: 190mm; margin: 16px auto; font-size: 14px; line-height: 20px; }
.grid { display: grid; grid-template-columns: repeat(2, 90mm); gap: 6mm; justify-content: center; }
.label { width: 90mm; height: 88mm; background: #FFF; border: 1px dashed #89919C; border-radius: 8px; padding: 5mm; display: flex; flex-direction: column; align-items: center; text-align: center; break-inside: avoid; }
.brand { font-size: 10pt; font-weight: 600; color: #4C5562; }
.code { font-family: ui-monospace, Consolas, monospace; font-size: 20pt; font-weight: 700; color: #1F5FD6; margin-top: 1mm; }
.name { font-size: 12pt; font-weight: 600; }
img { width: 46mm; height: 46mm; margin: 2mm 0; }
.cta { font-size: 10pt; font-weight: 600; }
.url { font-family: ui-monospace, Consolas, monospace; font-size: 7pt; color: #4C5562; word-break: break-all; margin-top: 1mm; }
@media print { body { background: #FFF; } .help { display: none; } }
</style>
</head>
<body>
<p class="help">Imprime en A4 al 100 % (sin ajustar a la página) y recorta por la línea punteada. Antes de pegar cada etiqueta, escanéala con un teléfono conectado a la misma red: debe abrir la página del equipo en <strong>${esc(base)}</strong>.</p>
<main class="grid">
${machines.map(m=>`<section class="label"><span class="brand">Fast Up · Mantenimiento</span><span class="code">${esc(m.code)}</span><span class="name">${esc(m.name)}</span><img src="${esc(m.file)}" alt="Código QR de ${esc(m.code)}"><span class="cta">Escanea para ver el estado del equipo</span><span class="url">${esc(m.url)}</span></section>`).join('\n')}
</main>
</body>
</html>
`;
}

async function main(){
 const options=parseArgs(process.argv.slice(2)),result=await generate(options);
 for(const m of result.machines)console.log(`${m.code}  ${m.url}`);
 const count=result.machines.length;console.log(`\n${count} ${count===1?'código QR':'códigos QR'} y hoja de impresión en ${join(result.dir,'imprimir.html')}`);
 if(result.local)console.warn('Aviso: esta dirección solo funciona en este computador. Para teléfonos usa la IP de la red (npm run demo:lan) o un túnel HTTPS (docs/DEMO.md).');
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))main().catch(error=>{console.error('Fast Up QR: '+error.message);process.exitCode=1;});
