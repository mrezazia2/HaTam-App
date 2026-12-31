"use client";
import {useEffect,useRef,useState} from 'react';
import {localFileStore,localFileTab,mergePropertyFileDraft,localFileLimit} from './local-property-files';
const memory=new Map<string,{at:number;value:unknown}>();
const lifetime=24*60*60*1000;
export function durablePropertyDraft(value:unknown){return JSON.stringify(value,(k,v)=>k==='media'&&Array.isArray(v)?v.filter(x=>!x.file&&!String(x.url).startsWith('blob:')):v)}
export function compatiblePropertyDraft(value:unknown,template:unknown):boolean{
 if(template===null)return value===null||typeof value==='number'&&Number.isFinite(value);
 if(Array.isArray(template))return Array.isArray(value);
 if(template&&typeof template==='object')return !!value&&typeof value==='object'&&!Array.isArray(value)&&Object.entries(template).every(([k,v])=>Object.hasOwn(value,k)&&compatiblePropertyDraft((value as Record<string,unknown>)[k],v));
 return typeof value===typeof template;
}
export function usePropertyDraft<T>(scope:string,value:T,restore:(value:T)=>void,complete=false){
 const latest=useRef(value),initial=useRef(JSON.stringify(value)),restoreRef=useRef(restore),key=useRef(''),done=useRef(complete),[status,setStatus]=useState('');
 latest.current=value;restoreRef.current=restore;done.current=done.current||complete;
 useEffect(()=>{
  let cancelled=false;
  let fileKey='',lastSaved='',hydrated=false;
  const removeFiles=()=>{if(fileKey)void localFileStore(fileKey,undefined,true).catch(()=>{})};
  const save=()=>{if(!key.current||!hydrated)return;try{if(done.current){memory.delete(key.current);sessionStorage.removeItem(key.current);removeFiles();return}const media=(latest.current as {media?:{key:string;file?:File}[]})?.media;const entry={at:Date.now(),value:latest.current,fileKeys:media?.filter(item=>item.file).map(item=>item.key)||[],mediaOrder:media?.map(item=>item.key)||[]};memory.set(key.current,entry);sessionStorage.setItem(key.current,durablePropertyDraft(entry));
    const signature=JSON.stringify(latest.current,(_k,v)=>v instanceof File?{name:v.name,size:v.size,lastModified:v.lastModified}:v);
    if(fileKey&&signature!==lastSaved){lastSaved=signature;let bytes=0;JSON.stringify(latest.current,(_k,v)=>{if(v instanceof File)bytes+=v.size;return v});
      if(bytes>localFileLimit){removeFiles();if(!cancelled)setStatus('حجم فایل‌های محلی بیش از ظرفیت پیش‌نویس است؛ قبل از خروج ارسالشان را کامل کنید.');return}
      void localFileStore(fileKey,bytes?entry:undefined,!bytes).catch(()=>{lastSaved='';if(!cancelled)setStatus('ذخیرهٔ فایل محلی ممکن نشد؛ قبل از رفرش ارسال را کامل کنید.')});
    }
  }catch{if(!cancelled)setStatus('ذخیرهٔ پیش‌نویس روی این دستگاه ممکن نیست؛ صفحه را نبندید.')}};
  fetch('/api/auth/session',{cache:'no-store'}).then(r=>r.ok?r.json():Promise.reject()).then(async data=>{
   if(cancelled)return;key.current='hatam-property-draft-v1:'+scope+':'+(data.account?.id||'guest');
   try{fileKey='draft-files:'+localFileTab()+':'+key.current;const disk=await localFileStore(fileKey).catch(()=>undefined) as {at:number;value:T}|undefined;if(cancelled)return;const local=memory.get(key.current)||JSON.parse(sessionStorage.getItem(key.current)||'null');
    const entry=mergePropertyFileDraft(local,disk);
    hydrated=true;
    if(!done.current&&entry&&entry.at>Date.now()-lifetime&&compatiblePropertyDraft(entry.value,latest.current)&&JSON.stringify(latest.current)===initial.current){restoreRef.current(entry.value);setStatus('پیش‌نویس قبلی بازیابی شد. فایل‌های محلیِ محفوظ بدون انتخاب مجدد آماده‌اند؛ ارسال فایل مهمان پس از تأیید شماره انجام می‌شود.')}else setStatus('اطلاعات فرم در همین تب خودکار به صورت پیش‌نویس ذخیره می‌شود.')}catch{hydrated=true;setStatus('پیش‌نویس قبلی قابل بازیابی نبود.')}
  }).catch(()=>{if(!cancelled)setStatus('برای ذخیرهٔ پیش‌نویس، اتصال حساب را بررسی کنید؛ صفحه را نبندید.')});
  const timer=setInterval(save,1000);window.addEventListener('pagehide',save);
  return()=>{cancelled=true;save();clearInterval(timer);window.removeEventListener('pagehide',save)};
 },[scope]);
 useEffect(()=>{if(complete&&key.current){memory.delete(key.current);try{sessionStorage.removeItem(key.current)}catch{}}},[complete]);
 return {status,clear:()=>{done.current=true;if(key.current){memory.delete(key.current);try{sessionStorage.removeItem(key.current)}catch{}}}};
}
