import test from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';import ts from 'typescript';
test('durable draft retains text and uploaded references but excludes temporary local file URLs',async()=>{
 const code=ts.transpileModule(await readFile('app/components/use-property-draft.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText.replace(/^import .*;\r?\n/gm,'');
 const {durablePropertyDraft}=await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'));
 const value=JSON.parse(durablePropertyDraft({value:{form:{address:'تهران',price:'100'},media:[{key:'uploaded',url:'/api/property-media?key=x'},{key:'local',url:'blob:one',file:{}},{key:'blob-only',url:'blob:two'}]}}));
 assert.equal(value.value.form.address,'تهران');assert.deepEqual(value.value.media.map(x=>x.key),['uploaded']);
});
test('draft restores after remount, is isolated by account and clears after successful save',async()=>{
 const src=ts.transpileModule(await readFile('app/components/use-property-draft.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText.replace(/^import .*;\r?\n/gm,'').replace(/export /g,'');
 let slots=[],position=0,pending=[],cleanups=[],timers=[],account='one';const saved=new Map();
 const useRef=initial=>{const n=position++;return slots[n]??(slots[n]={current:initial})};
 const useState=initial=>{const n=position++;if(!slots[n])slots[n]={value:initial};return [slots[n].value,v=>slots[n].value=v]};
 const useEffect=(fn,deps)=>{const n=position++,old=slots[n];if(!old||deps.some((x,i)=>!Object.is(x,old[i]))){slots[n]=deps;pending.push(fn)}};
 const storage={getItem:k=>saved.get(k)||null,setItem:(k,v)=>saved.set(k,v),removeItem:k=>saved.delete(k)};
 const hook=Function('useRef','useState','useEffect','sessionStorage','fetch','window','setInterval','clearInterval','localFileStore','localFileTab','mergePropertyFileDraft','localFileLimit',src+';return usePropertyDraft')(useRef,useState,useEffect,storage,async()=>({ok:true,json:async()=>({account:{id:account}})}),{addEventListener(){},removeEventListener(){}},fn=>{timers.push(fn);return fn},fn=>{timers=timers.filter(x=>x!==fn)},async()=>undefined,()=> 'test-tab',(x,y)=>x||y,250*1024*1024);
 const render=(value,restore)=>{position=0;pending=[];const out=hook('create',value,restore);for(const f of pending){const cleanup=f();if(cleanup)cleanups.push(cleanup)}return out};
 const unmount=()=>{for(const f of cleanups)f();cleanups=[];slots=[]};const settle=()=>new Promise(r=>setImmediate(r));
 render({form:{title:''},media:[]},()=>{});await settle();render({form:{title:'نیمه‌کاره'},media:[]},()=>{});timers.forEach(f=>f());unmount();
 let restored;render({form:{title:''},media:[]},x=>restored=x);await settle();assert.equal(restored.form.title,'نیمه‌کاره');
 render(restored,()=>{}).clear();unmount();assert.equal(saved.size,0);
 account='two';restored=undefined;render({form:{title:''},media:[]},x=>restored=x);await settle();assert.equal(restored,undefined);unmount();
});
