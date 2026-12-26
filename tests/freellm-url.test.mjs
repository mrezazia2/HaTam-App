import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import ts from 'typescript';
test('FreeLLM local development is narrowly scoped and production requires approved HTTPS host',async()=>{
 const compile=s=>'data:text/javascript;base64,'+Buffer.from(ts.transpileModule(s,{compilerOptions:{module:ts.ModuleKind.ESNext}}).outputText).toString('base64');
 const dependency=compile(await readFile('app/api/_lib/service-url.ts','utf8'));
 const source=(await readFile('app/api/_lib/freellm-url.ts','utf8')).replace("'./service-url'",JSON.stringify(dependency));
 const {freeLlmBase}=await import(compile(source));
 assert.equal(freeLlmBase('http://127.0.0.1:31415/v1',true,''),'http://127.0.0.1:31415/v1');
 for(const [url,dev] of [['http://127.0.0.1:31415/v1',false],['http://127.0.0.1:80/v1',true],['file:///etc/passwd',true],['https://bad.example/v1',false]])assert.throws(()=>freeLlmBase(url,dev,''));
 assert.equal(freeLlmBase('https://approved.example/v1',false,'approved.example'),'https://approved.example/v1');
});
