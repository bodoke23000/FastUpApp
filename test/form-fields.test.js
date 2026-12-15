import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

// Browsers count a number input's steps from its min: with min 0.01 and step 0.25 only
// 0.01, 0.26, 0.51… are accepted, so 1 h or 0.75 h cannot be saved. Every number field must
// have a default and a min that are reachable steps.
test('number fields accept their own minimum and default value',async()=>{
 const source=await readFile(new URL('../public/app.js',import.meta.url),'utf8');
 const fields=[...source.matchAll(/\{name:'(\w+)'[^{}]*?type:'number'[^{}]*\}/g)].map(m=>m[0]);
 assert.ok(fields.length>=10,'found the form number fields');
 const num=(field,key)=>{const m=field.match(new RegExp(String.raw`[{,]${key}:'?([0-9.]+|any)'?`));return m?m[1]:undefined;};
 const onStep=(value,base,step)=>{const k=(Number(value)-Number(base))/Number(step);return Math.abs(k-Math.round(k))<1e-9;};
 for(const field of fields){
  const name=field.match(/name:'(\w+)'/)[1],min=num(field,'min'),step=num(field,'step')??'1',value=num(field,'value');
  if(step==='any')continue;const base=min??0;
  if(min!==undefined)assert.ok(onStep(min,base,step),`${name}: min ${min}`);
  if(value!==undefined)assert.ok(onStep(value,base,step),`${name}: default ${value} is not a valid step from ${base} by ${step}`);
  for(const typical of ['0.5','0.75','1','2'])if(Number(typical)>=Number(base)&&Number(step)<=0.25)assert.ok(onStep(typical,base,step),`${name}: ${typical} rejected (min ${base}, step ${step})`);
 }
});
