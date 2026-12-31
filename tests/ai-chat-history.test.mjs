import test from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';import ts from 'typescript';
test('conversation survives remount and refresh, can be reset, and storage denial is harmless',async()=>{
 const src=ts.transpileModule(await readFile('app/communications/use-chat-history.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText.replace(/^import .*;\r?\n/gm,'').replace('export function','function');
 const storage=new Map();let states,effects,index;
 const useState=initial=>{const key=index++;if(!(key in states))states[key]=initial;return [states[key],value=>{states[key]=typeof value==='function'?value(states[key]):value}]};
 const useEffect=fn=>effects.push(fn);
 let blocked=false;
 const sessionStorage={getItem:k=>{if(blocked)throw Error('denied');return storage.get(k)||null},setItem:(k,v)=>{if(blocked)throw Error('denied');storage.set(k,v)}};
 const hook=Function('useState','useEffect','sessionStorage',src+';return useChatHistory')(useState,useEffect,sessionStorage);
 const render=()=>{index=0;effects=[];const result=hook();for(const f of effects)f();return result};
 states=[];render();let [,set]=render();const conversation=[{role:'user',content:'ملک تا ده میلیارد'},{role:'assistant',content:'نتیجه واقعی'}];set(conversation);render();
 states=[];render();assert.deepEqual(render()[0],conversation);
 render()[1]([]);render();states=[];render();assert.deepEqual(render()[0],[]);
 storage.set('hatam-ai-conversation-v1','not JSON');states=[];assert.doesNotThrow(render);
 blocked=true;states=[];assert.doesNotThrow(render);assert.doesNotThrow(render);
});
