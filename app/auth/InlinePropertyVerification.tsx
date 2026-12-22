"use client";
import {useEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import './property-verification.css';
import CircularUploadProgress from '../components/CircularUploadProgress';
import type {UploadProgress} from '../components/upload-progress';
import {asciiDigits} from './digits';
import {otpMessage} from './otpMessage';
export default function InlinePropertyVerification({mobile,firstName,lastName,onVerified,onCancel}:{mobile:string;firstName:string;lastName:string;onCancel?:()=>void;onVerified:()=>void|Promise<void>}){
 const authenticated=useRef(false),attempted=useRef(''),input=useRef<HTMLInputElement>(null);const [mounted,setMounted]=useState(false),[finishing,setFinishing]=useState(false);
 const [uploads,setUploads]=useState<Record<string,{percent:number;state:string}>>({});useEffect(()=>{const track=(event:Event)=>{const d=(event as CustomEvent).detail;setUploads(current=>({...current,[d.file.name]:{percent:d.percent,state:d.state}}))};window.addEventListener('hatam:upload-progress',track);return()=>window.removeEventListener('hatam:upload-progress',track)},[]);
 const [challenge,setChallenge]=useState(''),[code,setCode]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const [role,setRole]=useState('user'),[verified,setVerified]=useState(false);
 const lock=useRef(false),needsName=useRef(false);
 const mode=role==='user'?'register':'login';
 const resetCode=()=>{setChallenge('');setCode('');attempted.current=''};
 const send=async()=>{
  if(lock.current||authenticated.current)return;
  lock.current=true;setBusy(true);setError('');
  try{
   const r=await fetch('/api/auth/request-otp',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({mobile,role,mode})});
   const d=await r.json();
   if(!r.ok||!d.challengeId){setError(otpMessage(d.error,'request',d.retryAfter));return}
   resetCode();setChallenge(d.challengeId);
  }catch{setError('ارتباط برقرار نشد. دوباره تلاش کنید.')}
  finally{lock.current=false;setBusy(false)}
 };
 const verify=async()=>{
  if(lock.current||(!authenticated.current&&(!challenge||code.length!==4)))return;
  lock.current=true;setBusy(true);setError('');
  try{
   if(!authenticated.current){
    attempted.current=code;
    const r=await fetch('/api/auth/verify-otp',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({challengeId:challenge,mobile,role,mode,code:asciiDigits(code),surface:'app'})});
    const profile=await r.json();
    if(!r.ok||!profile.ok){
     if(['ROLE_MISMATCH','OTP_EXPIRED','OTP_EXPIRED_OR_LOCKED','OTP_LOCKED','ACCOUNT_NOT_FOUND','ACCOUNT_NOT_ACTIVE'].includes(profile.error)||profile.attemptsLeft===0)resetCode();
     setError(otpMessage(profile.error,'verify',profile.retryAfter,profile.attemptsLeft));return
    }
    if(profile.status!=='active'){resetCode();setError('حساب شما هنوز فعال نشده است. با پشتیبانی تماس بگیرید.');return}
    authenticated.current=true;setVerified(true);
    needsName.current=role==='user'&&!profile.profileComplete;
   }
   if(needsName.current){
    const saved=await fetch('/api/auth/onboarding',{method:'PATCH',headers:{'content-type':'application/json'},body:JSON.stringify({firstName,lastName})});
    if(!saved.ok){setError('شماره تأیید شد. تکمیل نام حساب انجام نشد؛ دوباره ادامه دهید.');return}
    needsName.current=false;
   }
   setFinishing(true);await onVerified();
  }catch(e){setError(finishing||authenticated.current?'شماره تأیید شده است. برای ادامه بدون کد جدید دوباره تلاش کنید.':'ارتباط با سرور برقرار نشد. دوباره تلاش کنید.')}
  finally{lock.current=false;setBusy(false);setFinishing(false)}
 };
 useEffect(()=>{queueMicrotask(()=>setMounted(true));const active=document.activeElement as HTMLElement|null;return()=>{active?.focus()}},[]);
 useEffect(()=>{if(challenge)input.current?.focus()},[challenge]);
 useEffect(()=>{if(challenge&&code.length===4&&!busy&&attempted.current!==code){attempted.current=code;void verify()}},[code,challenge,busy]);
 if(!mounted)return null;
 return createPortal(<div className="property-verify-overlay"><section className="property-verify-dialog" role="dialog" aria-modal="true" onKeyDown={event=>{if(event.key==="Escape"&&!busy)onCancel?.();if(event.key==="Tab"){const nodes=Array.from(event.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled),input:not(:disabled),select:not(:disabled)'));const first=nodes[0],last=nodes[nodes.length-1];if(event.shiftKey&&document.activeElement===first){event.preventDefault();last?.focus()}else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first?.focus()}}}} aria-label="تأیید شماره برای ثبت ملک"><h2>تأیید شماره برای ثبت درخواست</h2>
 {verified?<button type="button" disabled={busy} onClick={verify}>ادامه ثبت بدون کد جدید</button>:<>
 <p>{challenge?'کد چهاررقمی پیامک‌شده را وارد کنید. پس از تأیید، درخواست خودکار ثبت می‌شود.':'نوع حساب مربوط به شمارهٔ '+mobile+' را انتخاب کنید و کد تأیید بگیرید.'}</p>
 <label>نوع حساب<select disabled={busy} value={role} onChange={e=>{resetCode();setError('');setRole(e.target.value)}}>
 <option value="user">مشتری (ورود یا ثبت‌نام)</option><option value="consultant">ورود مشاور</option><option value="agency">ورود آژانس</option></select></label>
 {!challenge?<button type="button" disabled={busy} onClick={send}>ارسال کد تأیید</button>:<><label>کد پیامکی<input ref={input} aria-label="کد تأیید چهاررقمی" dir="ltr" inputMode="numeric" autoComplete="one-time-code" disabled={busy} value={code} onChange={e=>setCode(asciiDigits(e.target.value).replace(/\D/g,'').slice(0,4))}/></label><button type="button" disabled={busy||code.length!==4} onClick={verify}>تأیید و ادامه</button><button type="button" disabled={busy} onClick={send}>ارسال دوباره</button></>}</>}{busy&&<p role="status">{finishing?"در حال آپلود رسانه‌ها و ثبت خودکار ملک؛ صفحه را نبندید…":"در حال ارتباط امن و تأیید شماره…"}</p>}{Object.entries(uploads).map(([name,item])=><div key={name} role="status"><small>{name}</small><CircularUploadProgress percent={item.percent} state={item.state as UploadProgress["state"]}/><b style={{color:item.state==="failed"?"#bb3933":item.state==="complete"?"#18945b":undefined}}>{item.state==="complete"?"✓ ارسال کامل":item.state==="failed"?"✕ ارسال ناقص":item.percent.toLocaleString("fa-IR")+"٪"}</b></div>)}{onCancel&&<button type="button" className="verify-close" disabled={busy} onClick={onCancel}>بازگشت به فرم</button>}{error&&<p role="alert">{error}</p>}</section></div>,document.body);
}
