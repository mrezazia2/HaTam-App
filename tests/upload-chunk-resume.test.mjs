import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import ts from 'typescript';
test('chunk retry resumes server-completed parts without resending them',async()=>{
 const progress=ts.transpileModule(await readFile('app/components/upload-progress.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.ESNext}}).outputText;
 const url='data:text/javascript;base64,'+Buffer.from(progress).toString('base64');
 const code=ts.transpileModule(await readFile('app/components/upload-property-media.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.ESNext}}).outputText.replace(/^import .*preparePropertyImage.*;\r?\n/gm,'const preparePropertyImage=async file=>file;const networkUploadPolicy=()=>({partSize:1048576,concurrency:2});\n').replace("'./upload-progress'",JSON.stringify(url));
 const {uploadPropertyFile}=await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'));
 const original=globalThis.fetch,bytes=1024*1024,file=new File([new Uint8Array(3*bytes)],'resume.mp4',{type:'video/mp4'});
 let fail=true,completeAttempts=0;const sent=[],completed=new Set();
 globalThis.fetch=async input=>{
  const u=new URL(String(input),'https://local.test'),action=u.searchParams.get('action');
  if(action==='init')return Response.json({id:'resume-test',partSize:bytes,parts:3});
  if(action==='status')return Response.json({completed:[...completed]});
  if(action==='part'){
   const part=Number(u.searchParams.get('part'));sent.push(part);
   if(part===2&&fail)throw new Error('simulated disconnect');
   completed.add(part);return Response.json({ok:true});
  }
  if(action==='complete'){if(++completeAttempts===1)throw Error('disconnect during completion');return Response.json({item:{key:'complete',url:'/video',name:file.name,type:file.type,size:file.size}})}
  throw Error('unexpected upload request');
 };
 try{
  await assert.rejects(uploadPropertyFile(file,'agency'));
  assert.deepEqual([...completed].sort(),[0,1]);sent.length=0;fail=false;
  assert.equal((await uploadPropertyFile(file,'agency')).key,'complete');
  assert.deepEqual(sent,[2]);
  assert.equal(completeAttempts,2);
 }finally{globalThis.fetch=original}
});
