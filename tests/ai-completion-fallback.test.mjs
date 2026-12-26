import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import ts from 'typescript';
test('invalid model output retries fallback and outage fails safely',async()=>{
 let code=ts.transpileModule(await readFile('app/api/_lib/ai-completion.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText.replace(/^import .*;\r?\n/gm,'');
 code='const createAiRequest=(c)=>({url:"https://example.invalid",headers:{},body:{model:c.model}});const readAiOutput=x=>x.text;\n'+code;
 const {completeAi}=await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'));
 const original=globalThis.fetch,calls=[];
 try{
 globalThis.fetch=async(_,q)=>{const model=JSON.parse(q.body).model;calls.push(model);return {ok:true,json:async()=>({text:model==='primary'?'not JSON':'{"beds":2}'})}};
 const c={model:'primary',fallbackModel:'backup',timeoutMs:1000};
 assert.equal(await completeAi(c,[],'',JSON.parse),'{"beds":2}');assert.deepEqual(calls,['primary','backup']);
 globalThis.fetch=async(_,q)=>JSON.parse(q.body).model==='primary'?new Promise((resolve,reject)=>q.signal.addEventListener('abort',()=>reject(Error('timeout')),{once:true})):{ok:true,json:async()=>({text:'{"beds":3}'})};
 assert.equal(await completeAi({...c,timeoutMs:100},[],'',JSON.parse),'{"beds":3}');
 globalThis.fetch=async()=>{throw Error('offline')};
 await assert.rejects(completeAi(c,[],''),/AI_UNAVAILABLE/);
 }finally{globalThis.fetch=original}
});
