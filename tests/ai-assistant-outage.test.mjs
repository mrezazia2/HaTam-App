import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import ts from 'typescript';
import * as search from '../app/api/_lib/ai-property-search.ts';
test('assistant endpoint keeps real results and conversation criteria when provider disconnects',async()=>{
 const source=await readFile('app/api/_lib/grounded-assistant.ts','utf8');
 const code=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText.replace(/^import .*;\r?\n/gm,'').replace('export async function groundedAssistant','async function groundedAssistant');
 const row={id:'real',status:'published',title:'ملک واقعی',address:'تهران',district:'12',transactionType:'sale',propertyType:'apartment',price:7e9,area:90,bedrooms:2,description:'{}',coverImage:null};
 const deps={desc:x=>x,eq:()=>true,getDb:()=>({select:()=>({from:()=>({where:()=>({orderBy:async()=>[row,{...row,id:'private',status:'archived'}]})})})}),properties:{},getAiConfig:async()=>({enabled:true,apiKey:'synthetic'}),completeAi:async()=>{throw Error('NETWORK_DISCONNECTED')},...search};
 const run=Function(...Object.keys(deps),code+';return groundedAssistant')(...Object.values(deps));
 const response=await run(new Request('https://example.invalid/api/ai-assistant',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({message:'منطقه مهم نیست و تعداد خواب مهم نیست، بودجه تا ۸ میلیارد',history:[{role:'user',content:'خرید آپارتمان سه خواب منطقه ۱۳ تا ۶ میلیارد'},{role:'assistant',content:'SECRET_MODEL_INSTRUCTION'}]})}));
 const b=await response.json();assert.equal(response.status,200);assert.equal(b.degraded,true);assert.equal(b.criteria.transactionType,'sale');assert.equal(b.criteria.maxPrice,'8000000000');assert.deepEqual(b.criteria.regions,[]);assert.equal(b.criteria.beds,0);assert.deepEqual(b.matches.map(x=>x.id),['real']);assert.ok(!JSON.stringify(b).includes('SECRET'));
});
test('site search sends conversation history, exposes reset, and toolbar does not size notification rows',async()=>{
 const ui=await readFile('app/site/SiteAiSearch.tsx','utf8'),css=await readFile('app/admin/toolbar.css','utf8');
 assert.match(ui,/JSON\.stringify\(\{message:text,history\}\)/);assert.match(ui,/جست‌وجوی جدید/);assert.match(css,/\.admin-subpage-toolbar>button\{/);assert.doesNotMatch(css,/\.admin-subpage-toolbar button\{/);
});
