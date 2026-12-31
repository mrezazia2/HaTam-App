import test from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';import ts from 'typescript';
const source=ts.transpileModule(await readFile('app/components/local-property-files.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText.replace(/export /g,'');
test('browser store retains file bytes, expires entries, isolates keys and deletes after completion',async()=>{
 const records=new Map();let closed=0;
 const indexedDB={open(){const req={};queueMicrotask(()=>{req.result={close(){closed++},transaction(){const tx={};const request=fn=>{const r={};queueMicrotask(()=>{r.result=fn();r.onsuccess?.();queueMicrotask(()=>tx.oncomplete?.())});return r};tx.objectStore=()=>({put:e=>request(()=>records.set(e.key,structuredClone(e))),get:k=>request(()=>structuredClone(records.get(k))),delete:k=>request(()=>records.delete(k))});return tx}};req.onsuccess()});return req}};
 const api=Function('indexedDB',source+';return {localFileStore,reviveDraftFiles,localFileLimit}')(indexedDB);
 const file=new File(['real file bytes'],'property.mp4',{type:'video/mp4'});
 await api.localFileStore('tab:account:form',[file]);const files=await api.localFileStore('tab:account:form');assert.equal(await files[0].text(),'real file bytes');
 assert.equal(await api.localFileStore('tab:other-account:form'),undefined);
 records.get('tab:account:form').at=Date.now()-25*3600000;assert.equal(await api.localFileStore('tab:account:form'),undefined);
 await api.localFileStore('tab:account:form',[file]);await api.localFileStore('tab:account:form',undefined,true);assert.equal(records.size,0);assert.equal(closed,6);
 const revived=api.reviveDraftFiles({media:[{file,url:'blob:expired',key:'local'}]});assert.notEqual(revived.media[0].url,'blob:expired');assert.equal(await revived.media[0].file.text(),'real file bytes');URL.revokeObjectURL(revived.media[0].url);
 assert.equal(api.localFileLimit,250*1024*1024);
});
test('unavailable browser storage fails explicitly rather than claiming persistence',async()=>{
 const api=Function(source+';return {localFileStore}')();await assert.rejects(api.localFileStore('test',[]),/LOCAL_FILES_UNAVAILABLE/);
});
test('newer text draft reattaches old file bytes without reviving removed files or changing cover order',()=>{
 const merge=Function(source+';return mergePropertyFileDraft')();const file=new File(['video'],'video.mp4');
 const local={at:Date.now(),fileKeys:['a'],mediaOrder:['a','uploaded'],value:{title:'new text',media:[{key:'uploaded',url:'/photo'}]}};
 const disk={at:Date.now()-20000,value:{title:'old text',media:[{key:'a',file,url:'blob:old'},{key:'removed',file,url:'blob:deleted'}]}};
 const result=merge(local,disk);assert.equal(result.value.title,'new text');assert.deepEqual(result.value.media.map(x=>x.key),['a','uploaded']);assert.equal(result.value.media[0].file,file);URL.revokeObjectURL(result.value.media[0].url);
});
