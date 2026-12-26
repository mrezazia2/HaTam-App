import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import ts from 'typescript';
test('existing adapter protocols remain intact alongside chat completions',async()=>{
 let code=ts.transpileModule(await readFile('app/api/_lib/ai.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.ESNext}}).outputText;
 code=code.replace(/^import .*;\r?\n/gm,'');
 code='const env={INTEGRATION_ALLOWED_HOSTS:"api.avalai.ir"};const freeLlmBase=x=>x;\n'+code;
 const {createAiRequest,readAiOutput}=await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'));
 const base={baseUrl:'https://api.avalai.ir/v1',model:'test',apiKey:'synthetic',maxOutputTokens:50};
 for(const [adapter,path] of [['openai','/responses'],['openai_compatible','/responses'],['anthropic','/messages'],['gemini',':generateContent'],['chat_completions','/chat/completions'],['freellmapi','/chat/completions']]){
  assert.ok(createAiRequest({...base,adapter},[{role:'user',content:'سلام'}],'system').url.endsWith(path));
 }
 assert.equal(readAiOutput({choices:[{message:{content:' آماده '}}]},'chat_completions'),'آماده');
 assert.equal(readAiOutput({output_text:'ready'},'openai'),'ready');
 assert.equal(readAiOutput({content:[{type:'text',text:'ready'}]},'anthropic'),'ready');
 assert.equal(readAiOutput({candidates:[{content:{parts:[{text:'ready'}]}}]},'gemini'),'ready');
});
