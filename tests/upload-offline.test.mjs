import test from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';import ts from 'typescript';
test('offline upload waits for reconnection and removes its event listener',async()=>{
 const code=ts.transpileModule(await readFile('app/components/upload-property-media.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText.replace(/^import .*;\r?\n/gm,'').replace(/export /g,'');
 let online;const navigator={onLine:false},listeners=new Map();const window={addEventListener:(event,fn)=>{listeners.set(event,fn);online=fn},removeEventListener:event=>listeners.delete(event)};
 const wait=Function('navigator','window',code+';return waitForUploadNetwork')(navigator,window);let done=false;const pending=wait().then(()=>done=true);await Promise.resolve();assert.equal(done,false);navigator.onLine=true;online();await pending;assert.equal(done,true);assert.equal(listeners.size,0);await wait();
});
