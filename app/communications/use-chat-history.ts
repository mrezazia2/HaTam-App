"use client";
import {useEffect,useState} from 'react';
type Message={role:'user'|'assistant';content:string};
// Per-tab storage avoids mixing conversations between different browser tabs.
export function useChatHistory(initial:Message[]=[]){
 const [messages,setMessages]=useState<Message[]>(initial),[ready,setReady]=useState(false);
 useEffect(()=>{try{const raw=JSON.parse(sessionStorage.getItem('hatam-ai-conversation-v1')||'null');if(Array.isArray(raw))setMessages(raw.filter(x=>x&&['user','assistant'].includes(x.role)&&typeof x.content==='string'&&x.content.length<=16000).slice(-80))}catch{}setReady(true)},[]);
 useEffect(()=>{if(ready)try{sessionStorage.setItem('hatam-ai-conversation-v1',JSON.stringify(messages.slice(-80)))}catch{}},[messages,ready]);
 return [messages,setMessages] as const;
}
