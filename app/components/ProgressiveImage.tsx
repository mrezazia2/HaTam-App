"use client";
import {useEffect,useRef,useState} from 'react';
import './progressive-image.css';
export default function ProgressiveImage({src,alt,eager=false}:{src:string;alt:string;eager?:boolean}){
 const image=useRef<HTMLImageElement>(null),[state,setState]=useState<'loading'|'ready'|'error'>('loading');
 useEffect(()=>{setState(image.current?.complete&&image.current.naturalWidth?'ready':src?'loading':'error')},[src]);
 return <span className={`progressive-image is-${state}`}><img ref={image} src={src||undefined} alt={alt} loading={eager?'eager':'lazy'} decoding="async" fetchPriority={eager?'high':'low'} onLoad={()=>setState('ready')} onError={()=>setState('error')}/>{state!=='ready'&&<span className="progressive-image-status" role="status">{state==='loading'?<><i aria-hidden="true"/><span>در حال دریافت عکس</span></>:<span>عکس دریافت نشد</span>}</span>}</span>
}
