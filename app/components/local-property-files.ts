// Files stay on this browser, isolated by tab, account and form. No API keys or
// upload tokens are stored here. Browsers may evict IndexedDB under storage pressure.
const database = 'hatam-local-property-files-v1';
const lifetime = 24 * 60 * 60 * 1000;
export const localFileLimit = 250 * 1024 * 1024;
type Entry = {key:string;at:number;value:unknown};
function open():Promise<IDBDatabase>{
 return new Promise((resolve,reject)=>{
  if(typeof indexedDB==='undefined'){reject(Error('LOCAL_FILES_UNAVAILABLE'));return}
  const request=indexedDB.open(database,1);
  request.onupgradeneeded=()=>request.result.createObjectStore('files',{keyPath:'key'});
  request.onerror=()=>reject(request.error);request.onblocked=()=>reject(Error('LOCAL_FILES_BLOCKED'));
  request.onsuccess=()=>resolve(request.result);
 });
}
export async function localFileStore(key:string,value?:unknown,remove=false):Promise<unknown>{
 const db=await open();
 try{return await new Promise((resolve,reject)=>{
  const tx=db.transaction('files',value===undefined&&!remove?'readonly':'readwrite'),store=tx.objectStore('files');
  const request=remove?store.delete(key):value===undefined?store.get(key):store.put({key,at:Date.now(),value} satisfies Entry);
  let result:unknown;request.onsuccess=()=>{result=request.result};
  tx.oncomplete=()=>{const entry=result as Entry|undefined;resolve(value===undefined&&!remove&&entry&&entry.at>Date.now()-lifetime?entry.value:undefined)};
  tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error||Error('LOCAL_FILES_UNAVAILABLE'));
 });}finally{db.close()}
}
export async function pruneLocalFiles(){
 const db=await open();try{await new Promise<void>((resolve,reject)=>{
  const tx=db.transaction('files','readwrite'),request=tx.objectStore('files').openCursor();
  request.onsuccess=()=>{const cursor=request.result;if(cursor){if(cursor.value.at<Date.now()-lifetime)cursor.delete();cursor.continue()}};
  tx.oncomplete=()=>resolve();tx.onerror=()=>reject(tx.error);
 });}finally{db.close()}
}
export function localFileTab(){let id=sessionStorage.getItem('hatam-file-tab');if(!id){id=crypto.randomUUID();sessionStorage.setItem('hatam-file-tab',id)}return id;}
export function reviveDraftFiles(value:unknown):unknown{
 if(Array.isArray(value))return value.map(reviveDraftFiles);
 if(value&&typeof value==='object'){
  if('file' in value&&value.file instanceof Blob){const item=value as Record<string,unknown>;return {...item,url:URL.createObjectURL(item.file as Blob)}}
  return Object.fromEntries(Object.entries(value).map(([k,v])=>[k,reviveDraftFiles(v)]));
 }return value;
}
export function mergePropertyFileDraft(local:any,disk:any){
 let entry=local||disk;
 if(disk&&local&&Array.isArray(local.fileKeys)&&Array.isArray(local.value?.media)){
  const media=[...local.value.media,...(disk.value?.media||[]).filter((item:any)=>item.file&&local.fileKeys.includes(item.key)&&!local.value.media.some((m:any)=>m.key===item.key))];
  media.sort((a,b)=>(local.mediaOrder||[]).indexOf(a.key)-(local.mediaOrder||[]).indexOf(b.key));entry={...local,value:{...local.value,media}};
 }
 return entry&&disk?{...entry,value:reviveDraftFiles(entry.value)}:entry;
}
