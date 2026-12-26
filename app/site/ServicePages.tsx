"use client";
import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import { CalendarIcon, CheckCircledIcon, CubeIcon, MagicWandIcon, PaperPlaneIcon } from "@radix-ui/react-icons";
import SiteShell from "./SiteShell";
import AppValuation from "../mobile/AppValuation";
import {persianDigits} from "../auth/digits";

type Property={id:string;title:string;address:string};
const digits=(value:string)=>value.replace(/[^0-9۰-۹]/g,"").replace(/[۰-۹]/g,d=>String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)));
const money=(value:string)=>{const raw=digits(value);return raw?Number(raw).toLocaleString("fa-IR"):""};
function useProperties(){const [items,setItems]=useState<Property[]>([]),[error,setError]=useState("");useEffect(()=>{const c=new AbortController();fetch("/api/properties",{signal:c.signal}).then(async r=>{if(!r.ok)throw Error();return r.json()}).then(d=>setItems(d.items||[])).catch(()=>{if(!c.signal.aborted)setError("دریافت املاک انجام نشد؛ صفحه را دوباره باز کنید.")});return()=>c.abort()},[]);return {items,error}}

export function VisitRequestPage(){
 const {items:properties,error:catalogError}=useProperties(),[propertyId,setPropertyId]=useState(""),[query,setQuery]=useState(""),[day,setDay]=useState(""),[time,setTime]=useState("10:00"),[busy,setBusy]=useState(false),[result,setResult]=useState("");
 const dateValue=(date:Date)=>new Date(date.getTime()-date.getTimezoneOffset()*60000).toISOString().slice(0,10);
 const selected=properties.find(p=>p.id===propertyId),today=dateValue(new Date());
 const submit=async(e:FormEvent)=>{e.preventDefault();setResult("");const scheduled=new Date(day+"T"+time);if(!propertyId||!Number.isFinite(scheduled.getTime())||scheduled.getTime()<Date.now()+15*60000){setResult("ملک و زمان حداقل ۱۵ دقیقه بعد را انتخاب کنید.");return}setBusy(true);try{const r=await fetch("/api/visits",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({propertyId,scheduledAt:scheduled.toISOString()})}),d=await r.json();if(r.status===401)return location.assign("/login/user?returnTo=%2Fvisits%2Fnew");setResult(r.ok?"درخواست شما ثبت شد. زمان نهایی پس از هماهنگی مشاور اعلام می‌شود.":d.error==="CUSTOMER_ROLE_REQUIRED"?"ثبت بازدید از حساب مشتری امکان‌پذیر است.":"ثبت درخواست انجام نشد؛ ملک و زمان را بررسی کنید.")}catch{setResult("ارتباط برقرار نشد؛ دوباره تلاش کنید.")}finally{setBusy(false)}};
 return <SiteShell title="هماهنگی بازدید ملک" description="ملک و زمان پیشنهادی خود را انتخاب کنید؛ مشاور برای تأیید نهایی با شما هماهنگ می‌کند.">{catalogError&&<p role="alert">{catalogError}</p>}<form className="site-service-form visit-request-form" onSubmit={submit}><label className="wide">۱. پیدا کردن ملک<input value={query} onChange={e=>setQuery(e.target.value)} placeholder="نام ملک، محله یا آدرس…"/></label><label className="wide">ملک مورد نظر<select required value={propertyId} onChange={e=>setPropertyId(e.target.value)}><option value="">یک ملک انتخاب کنید</option>{properties.filter(p=>p.id===propertyId|| (p.title+" "+p.address).includes(query)).map(p=><option key={p.id} value={p.id}>{p.title} — {p.address}</option>)}</select></label>{selected&&<p className="wide site-form-result">انتخاب شما: {selected.title} · {selected.address}</p>}<div className="wide visit-day-options" role="group" aria-label="روزهای پیشنهادی">{Array.from({length:5},(_,i)=>{const date=new Date();date.setDate(date.getDate()+i+1);const value=dateValue(date);return <button type="button" aria-pressed={day===value} key={value} onClick={()=>setDay(value)}>{date.toLocaleDateString("fa-IR",{weekday:"short",month:"short",day:"numeric"})}</button>})}</div><label>۲. تاریخ بازدید<input type="date" required min={today} value={day} onChange={e=>setDay(e.target.value)}/></label><label>ساعت پیشنهادی<input type="time" required value={time} onChange={e=>setTime(e.target.value)}/></label><p className="wide">ثبت درخواست به معنی رزرو قطعی نیست؛ وضعیت آن در پنل مشتری قابل پیگیری خواهد بود.</p><button disabled={busy||!properties.length}><CalendarIcon/>{busy?"در حال ثبت…":"ثبت درخواست بازدید"}</button>{result&&<p role="status" className="site-form-result wide">{result}</p>}</form></SiteShell>
}

export function ValuationPage(){return <SiteShell title="ارزش‌گذاری ملک" description="درخواست بررسی قیمت ملک توسط کارشناسان حاتم"><AppValuation/></SiteShell>}

export function VirtualTourPage(){return <SiteShell title="بازدید سه‌بعدی" description="تور ۳۶۰ درجه فایل‌های منتخب حاتم به‌زودی در دسترس قرار می‌گیرد."><section className="site-coming-soon"><div><CubeIcon/></div><span>در حال آماده‌سازی</span><h2>قدم‌زدن در خانه، پیش از بازدید حضوری</h2><p>این خدمت پس از آماده‌شدن رسانه‌های ۳۶۰ درجه برای ملک‌های تأییدشده فعال می‌شود. در حال حاضر امکان شروع تور وجود ندارد.</p><button disabled>شروع بازدید سه‌بعدی</button><Link href="/properties">مشاهده آرشیو املاک</Link></section></SiteShell>}

export {default as AiSearchPage} from './SiteAiSearch';
