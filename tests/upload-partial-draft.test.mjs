import test from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';import ts from 'typescript';
test('successful photo reaches draft before the next video finishes or fails',async()=>{
 const src=ts.transpileModule(await readFile('app/components/PropertyMediaUploader.tsx','utf8'),{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText.replace(/^import .*;\r?\n/gm,'').replace('export default function','function');
 const nodes=(type,props)=>({type,props}),updates=[];let rejectVideo,videoStarted=false;
 const video=new Promise((_,reject)=>{rejectVideo=reject});
 const deps={_jsx:nodes,_jsxs:nodes,useRef:current=>({current}),useState:initial=>[initial,()=>{}],useEffect:()=>{},useMemo:fn=>fn(),Cross2Icon:'icon',ImageIcon:'icon',UploadIcon:'icon',VideoIcon:'icon',CircularUploadProgress:'progress',uploadPropertyFile:async file=>{if(file.type==='video/mp4'){videoStarted=true;return video}return {key:'photo',url:'/photo',name:file.name,type:file.type,size:file.size}}};
 Object.assign(deps,{localFileStore:async()=>undefined,localFileTab:()=> 'tab',localFileLimit:250*1024*1024,pruneLocalFiles:async()=>{}});
 const Component=Function(...Object.keys(deps),src+';return PropertyMediaUploader')(...Object.values(deps));
 const tree=Component({role:'user',value:[],onChange:x=>updates.push(x)});
 const find=node=>{if(!node||typeof node!=='object')return;if(node.type==='input')return node;for(const child of [node.props?.children].flat(Infinity)){const found=find(child);if(found)return found}};
 const photo=new File(['photo'],'one.jpg',{type:'image/jpeg'}),movie=new File(['movie'],'two.mp4',{type:'video/mp4'});
 find(tree).props.onChange({target:{files:[photo,movie],value:'selected'}});
 await new Promise(r=>setImmediate(r));assert.equal(videoStarted,true);assert.equal(updates.at(-1)?.[0]?.key,'photo');
 rejectVideo(Error('simulated disconnect'));await new Promise(r=>setImmediate(r));assert.equal(updates.at(-1).length,1);assert.equal(updates.at(-1)[0].key,'photo');
});
