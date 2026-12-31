"use client";
import Link from 'next/link';
import {useEffect,useState,type FormEvent} from 'react';
import {MagicWandIcon,PaperPlaneIcon} from '@radix-ui/react-icons';
import SiteShell from './SiteShell';
import {useChatHistory} from '../communications/use-chat-history';
type Message={role:'user'|'assistant';content:string};
type Match={id:string;title:string;address:string;price:number;area:number;bedrooms:number;coverImage?:string|null};
export default function SiteAiSearch(){
 const [message,setMessage]=useState(''),[busy,setBusy]=useState(false),[messages,setMessages]=useChatHistory(),[matches,setMatches]=useState<Match[]>([]),[error,setError]=useState('');
 useEffect(()=>{setMessage(new URLSearchParams(location.search).get('q')||'')},[]);
 const submit=async(e:FormEvent)=>{
  e.preventDefault();const text=message.trim();if(!text||busy)return;
  const history=messages.slice(-8);setBusy(true);setError('');setMessage('');
  setMessages(current=>[...current,{role:'user',content:text}]);
  try{
   const r=await fetch('/api/ai-assistant',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({message:text,history})}),d=await r.json();
   if(!r.ok||!d.ok)throw Error(d.message||'جست‌وجو انجام نشد؛ دوباره تلاش کنید.');
   setMessages(current=>[...current,{role:'assistant',content:d.reply}]);setMatches(d.matches||[]);
  }catch(e){setError(e instanceof Error?e.message:'ارتباط برقرار نشد؛ دوباره تلاش کنید.');setMessage(text);setMessages(current=>current.slice(0,-1))}
  finally{setBusy(false)}
 };
 return <SiteShell title="جست‌وجوی هوشمند سایت" description="خواسته‌تان را با زبان ساده بنویسید؛ دستیار حاتم فقط میان فایل‌های تأییدشده سایت جست‌وجو می‌کند."><section className="site-ai-shell"><div className="site-ai-intro"><MagicWandIcon/><div><strong>دستیار هوشمند حاتم</strong><p>مثلاً: آپارتمان دو خواب در منطقه ۱۴ تا بودجه ۸ میلیارد تومان</p></div></div><div className="site-ai-conversation" role="log" aria-label="سابقه جست‌وجو">{messages.map((x,i)=><p key={i} className={`site-ai-reply ${x.role}`}><strong>{x.role==='user'?'شما':'دستیار'}: </strong>{x.content}</p>)}</div>{error&&<p role="alert" className="site-ai-reply">{error}</p>}{matches.length>0&&<div className="site-ai-matches">{matches.map(x=><Link key={x.id} href={`/property/${x.id}`}>{x.coverImage&&<img src={x.coverImage} alt="" loading="lazy"/>}<strong>{x.title}</strong><span>{x.address}</span><span>{x.area.toLocaleString('fa-IR')} متر · {x.bedrooms.toLocaleString('fa-IR')} خواب</span><span>{x.price>0?`${x.price.toLocaleString('fa-IR')} تومان`:'قیمت در جزئیات ملک'}</span></Link>)}</div>}<form onSubmit={submit}><input aria-label="پیام جست‌وجو" maxLength={1000} value={message} onChange={e=>setMessage(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'&&e.nativeEvent.isComposing)e.preventDefault()}} placeholder={messages.length?'معیارها را تغییر دهید؛ مثلاً سه خواب باشد…':'خانه‌ای که می‌خواهید را توصیف کنید…'}/><button disabled={busy||!message.trim()} aria-label="ارسال"><PaperPlaneIcon/>{busy?'در حال جست‌وجو':'جست‌وجو'}</button></form>{messages.length>0&&<button className="site-ai-reset" disabled={busy} onClick={()=>{setMessages([]);setMatches([]);setError('');setMessage('')}}>جست‌وجوی جدید</button>}</section></SiteShell>
}
