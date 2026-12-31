import test from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';
import {imageUploadSize,preparePropertyImage,networkUploadPolicy} from '../app/components/prepare-property-image.ts';
test('slow network uses smaller parts and a single in-flight part',()=>{assert.deepEqual(networkUploadPolicy({effectiveType:'3g'}),{partSize:262144,concurrency:1});assert.equal(networkUploadPolicy().concurrency,2)});
test('image preparation preserves aspect ratio, never upscales and leaves unsupported/video files alone',async()=>{
 assert.deepEqual(imageUploadSize(4000,3000),{width:1920,height:1440});assert.deepEqual(imageUploadSize(3000,4000),{width:1440,height:1920});assert.deepEqual(imageUploadSize(800,600),{width:800,height:600});
 const file=new File(['video'],'clip.mp4',{type:'video/mp4'});assert.equal(await preparePropertyImage(file),file);
 const photo=new File(['photo'],'small.jpg',{type:'image/jpeg'});assert.equal(await preparePropertyImage(photo),photo);
});
test('archive image placeholder has lazy loading and media privacy remains response-controlled',async()=>{
 const ui=await readFile('app/components/ProgressiveImage.tsx','utf8'),proxy=await readFile('deploy/Caddyfile','utf8'),route=await readFile('app/api/property-media/route.ts','utf8');
 assert.match(ui,/loading=\{eager\?'eager':'lazy'\}/);assert.match(ui,/onError/);assert.match(ui,/role="status"/);
 assert.match(proxy,/not path \/api\/property-media/);assert.match(route,/private, no-store/);assert.match(route,/const isPublic = property\?\.status === "published"/);
});
test('large photo is reduced only when WebP is smaller, and decoder failure falls back safely',async()=>{
 const originalDocument=globalThis.document,originalBitmap=globalThis.createImageBitmap;let closed=0,canvas;
 globalThis.document={createElement:()=>canvas={width:0,height:0,getContext:()=>({drawImage(){}}),toBlob:callback=>callback(new Blob([new Uint8Array(100000)],{type:'image/webp'}))}};
 globalThis.createImageBitmap=async()=>({width:4000,height:3000,close:()=>closed++});
 try{const source=new File([new Uint8Array(800000)],'photo.jpg',{type:'image/jpeg'});const result=await preparePropertyImage(source);assert.equal(result.type,'image/webp');assert.equal(result.name,'photo.webp');assert.equal(result.size,100000);assert.equal(canvas.width,1920);assert.equal(closed,1);assert.equal(await preparePropertyImage(source),result);
 globalThis.createImageBitmap=async()=>{throw Error('decode failed')};const bad=new File([new Uint8Array(800000)],'unsupported.jpg',{type:'image/jpeg'});assert.equal(await preparePropertyImage(bad),bad);
 }finally{if(originalDocument===undefined)delete globalThis.document;else globalThis.document=originalDocument;if(originalBitmap===undefined)delete globalThis.createImageBitmap;else globalThis.createImageBitmap=originalBitmap}
});
