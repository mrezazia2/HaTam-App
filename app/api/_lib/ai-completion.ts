import {createAiRequest,readAiOutput,type AiConfig} from './ai';
export async function completeAi(config:AiConfig,input:Array<{role:string;content:string}>,instructions:string,validate?:(text:string)=>unknown){
 const deadline=Date.now()+config.timeoutMs;
 const models=[...new Set([config.model,config.fallbackModel].filter(Boolean))] as string[];
 for(const [index,model] of models.entries()){
  const remaining=deadline-Date.now();if(remaining<=0)break;
  try{
   const q=createAiRequest({...config,model},input,instructions);
   const r=await fetch(q.url,{method:'POST',headers:q.headers,body:JSON.stringify(q.body),redirect:'error',signal:AbortSignal.timeout(Math.max(1,Math.floor(remaining*(index<models.length-1?0.8:1))))});
   if(!r.ok)continue;
   const text=readAiOutput(await r.json(),config.adapter);
   if(text&&text.length<=16000){validate?.(text);return text;}
  }catch{}
 }
 throw Error('AI_UNAVAILABLE');
}
