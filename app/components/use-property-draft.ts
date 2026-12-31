"use client";
import {useEffect,useRef,useState} from 'react';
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
  const save=()=>{if(!key.current)return;try{if(done.current){memory.delete(key.current);sessionStorage.removeItem(key.current);return}const entry={at:Date.now(),value:latest.current};memory.set(key.current,entry);sessionStorage.setItem(key.current,durablePropertyDraft(entry));}catch{if(!cancelled)setStatus('ذخیرهٔ پیش‌نویس روی این دستگاه ممکن نیست؛ صفحه را نبندید.')}};
  fetch('/api/auth/session',{cache:'no-store'}).then(r=>r.ok?r.json():Promise.reject()).then(data=>{
   if(cancelled)return;key.current='hatam-property-draft-v1:'+scope+':'+(data.account?.id||'guest');
   try{const entry=memory.get(key.current)||JSON.parse(sessionStorage.getItem(key.current)||'null');if(!done.current&&entry&&entry.at>Date.now()-lifetime&&compatiblePropertyDraft(entry.value,latest.current)&&JSON.stringify(latest.current)===initial.current){restoreRef.current(entry.value);setStatus('پیش‌نویس قبلی بازیابی شد. فایل‌های محلیِ ارسال‌نشده پس از رفرش باید دوباره انتخاب شوند.')}else setStatus('اطلاعات فرم در همین تب خودکار به صورت پیش‌نویس ذخیره می‌شود.')}catch{setStatus('پیش‌نویس قبلی قابل بازیابی نبود.')}
  }).catch(()=>{if(!cancelled)setStatus('برای ذخیرهٔ پیش‌نویس، اتصال حساب را بررسی کنید؛ صفحه را نبندید.')});
  const timer=setInterval(save,1000);window.addEventListener('pagehide',save);
  return()=>{cancelled=true;save();clearInterval(timer);window.removeEventListener('pagehide',save)};
 },[scope]);
 useEffect(()=>{if(complete&&key.current){memory.delete(key.current);try{sessionStorage.removeItem(key.current)}catch{}}},[complete]);
 return {status,clear:()=>{done.current=true;if(key.current){memory.delete(key.current);try{sessionStorage.removeItem(key.current)}catch{}}}};
}
