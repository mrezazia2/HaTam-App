const prepared=new WeakMap<File,Promise<File>>();
export function networkUploadPolicy(connection?:{effectiveType?:string;saveData?:boolean}){const slow=connection?.saveData||['slow-2g','2g','3g'].includes(connection?.effectiveType||'');return {partSize:slow?256*1024:1024*1024,concurrency:slow?1:2}}
export function imageUploadSize(width:number,height:number){const scale=Math.min(1,1920/Math.max(width,height));return {width:Math.max(1,Math.round(width*scale)),height:Math.max(1,Math.round(height*scale))}}
export function preparePropertyImage(file:File):Promise<File>{
 if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size<512*1024||typeof document==='undefined'||typeof createImageBitmap==='undefined')return Promise.resolve(file);
 const existing=prepared.get(file);if(existing)return existing;
 const result=(async()=>{let bitmap:ImageBitmap|undefined;try{
  bitmap=await createImageBitmap(file);const size=imageUploadSize(bitmap.width,bitmap.height),canvas=document.createElement('canvas');canvas.width=size.width;canvas.height=size.height;
  const context=canvas.getContext('2d');if(!context)return file;context.drawImage(bitmap,0,0,size.width,size.height);
  const blob=await new Promise<Blob|null>(resolve=>canvas.toBlob(resolve,'image/webp',0.82));
  if(!blob||blob.type!=='image/webp'||blob.size>=file.size*0.9)return file;
  return new File([blob],file.name.replace(/\.[^.]+$/,'')+'.webp',{type:'image/webp',lastModified:file.lastModified});
 }catch{return file}finally{bitmap?.close()}})();prepared.set(file,result);return result;
}
