import {requireAdmin,forbidden} from '../../_lib/authorization';
import {getAiConfig} from '../../_lib/ai';
import {freeLlmBase} from '../../_lib/freellm-url';
import {env} from 'cloudflare:workers';
export const dynamic='force-dynamic';
export async function GET(request:Request){
 if(!await requireAdmin(request))return forbidden();
 const c=await getAiConfig();
 if(c.adapter!=='freellmapi'&&c.adapter!=='chat_completions')return Response.json({ok:false,message:'این آداپتور دریافت مدل‌ها را پشتیبانی نمی‌کند.'},{status:400});
 const started=Date.now();
 try{
  const base=freeLlmBase(c.baseUrl,typeof process!=='undefined'&&process.env.NODE_ENV==='development',[(env as unknown as Record<string,string>).INTEGRATION_ALLOWED_HOSTS||'',c.provider==='AvalAI'?'api.avalai.ir':''].filter(Boolean).join(','));
  const r=await fetch(base+'/models',{headers:{authorization:'Bearer '+c.apiKey},redirect:'error',signal:AbortSignal.timeout(c.timeoutMs)});
  if(!r.ok)return Response.json({ok:false,status:r.status,durationMs:Date.now()-started,message:'دریافت مدل‌ها پشتیبانی نشد یا اتصال ناموفق بود.'},{status:502});
  const d=await r.json() as {data?:Array<{id?:unknown}>};
  const models=(Array.isArray(d.data)?d.data:[]).filter(x=>typeof x.id==='string'&&x.id.length<200).slice(0,200).map(x=>x.id);
  return Response.json({ok:true,models,durationMs:Date.now()-started});
 }catch{return Response.json({ok:false,durationMs:Date.now()-started,message:'دریافت مدل‌ها انجام نشد؛ اتصال و تنظیمات ذخیره‌شده را بررسی کنید.'},{status:502})}
}
