import {matchesProperty,propertyBuildingYear,type PropertyFilters} from '../../mobile/property-filters.ts';
import {normalizeSearchNumbers} from './persian-search-numbers.ts';
export type SearchCriteria=PropertyFilters&{transactionType?:string;propertyType?:string;city?:string;minDeposit?:number;maxDeposit?:number;minRent?:number;maxRent?:number;floor?:number};
export const extractionInstructions='فقط JSON معتبر فیلتر ملک برگردان؛ بدون آگهی، شناسه، قیمت پیشنهادی یا توضیح. کلیدهای مجاز: transactionType (sale,rent,presale)، propertyType (apartment,villa,land,office,commercial)، city، regions آرایه نام منطقه، neighborhoods آرایه محله، minPrice,maxPrice,minArea,maxArea,minBuildYear,maxBuildYear اعداد، beds عدد، amenities آرایه فارسی امکانات. قیمت تومان است. معیار جدید جای قبلی را می‌گیرد؛ حذف معیار را اعمال کن. معیارهای نامعلوم را حدس نزن. رهن و اجاره را به قیمت خرید تبدیل نکن.';
export function parseCriteriaOutput(text:string){return validateCriteria(JSON.parse(text.trim().replace(/^```(?:json)?\s*([\s\S]*?)\s*```$/,'$1')))}
export function conversationCriteria(criteria:SearchCriteria,messages:string[]){
 const next={...criteria},normalize=(x:string)=>x.replace(/ي/g,'ی').replace(/ك/g,'ک').toLowerCase();
 if(next.city){const city=next.city.toLowerCase()==='tehran'?'تهران':next.city;if(messages.some(x=>normalize(x).includes(normalize(city))))next.city=city;else delete next.city}
 // Explicitly parsed user changes outrank an inconsistent model interpretation.
 for(const message of messages.slice(-1)){
  const explicit=localCriteria([message]);
  for(const [key,value] of Object.entries(explicit))if(value!==''&&value!==undefined)(next as Record<string,unknown>)[key]=value;
  if(explicit.maxPrice)next.minPrice='';
  if(/قیمت مهم نیست|بودجه مهم نیست/.test(message)){next.minPrice='';next.maxPrice=''}
  if(/رهن مهم نیست/.test(message)){delete next.minDeposit;delete next.maxDeposit}
  if(/اجاره مهم نیست/.test(message)){delete next.minRent;delete next.maxRent}
 }
 return next;
}
export function validateCriteria(raw:unknown):SearchCriteria{
 if(!raw||typeof raw!=='object'||Array.isArray(raw))throw Error('INVALID_CRITERIA');
 const x=raw as Record<string,unknown>,f:SearchCriteria={minPrice:'',maxPrice:''};
 const allowed=['transactionType','propertyType','city','regions','neighborhoods','minPrice','maxPrice','minArea','maxArea','minBuildYear','maxBuildYear','beds','amenities','minDeposit','maxDeposit','minRent','maxRent','floor'];
 if(Object.keys(x).some(k=>!allowed.includes(k)))throw Error('INVALID_CRITERIA');
 for(const k of ['minPrice','maxPrice','minArea','maxArea','minBuildYear','maxBuildYear'] as const){
  if(x[k]==null||x[k]==='')continue;
  if(typeof x[k]!=='number'&&typeof x[k]!=='string')throw Error('INVALID_CRITERIA');
  const n=Number(x[k]);if(!Number.isFinite(n)||n<0||n>1e16)throw Error('INVALID_CRITERIA');f[k]=String(n);
 }
 for(const k of ['minDeposit','maxDeposit','minRent','maxRent','floor'] as const)if(x[k]!=null){const n=x[k];if(typeof n!=='number'||!Number.isFinite(n)||n<0||n>1e16)throw Error('INVALID_CRITERIA');f[k]=n}
 if(x.beds!=null){const n=x.beds;if(typeof n!=='number'||!Number.isInteger(n)||n<0||n>30)throw Error('INVALID_CRITERIA');f.beds=n}
 for(const k of ['regions','neighborhoods','amenities'] as const)if(x[k]!=null){
  if(!Array.isArray(x[k])||x[k].length>20||x[k].some(v=>typeof v!=='string'||v.length>80))throw Error('INVALID_CRITERIA');
  f[k]=x[k] as string[];
 }
 if(x.transactionType!=null){if(!['sale','rent','presale'].includes(String(x.transactionType)))throw Error('INVALID_CRITERIA');f.transactionType=String(x.transactionType)}
 if(x.propertyType!=null){if(!['apartment','villa','land','office','commercial'].includes(String(x.propertyType)))throw Error('INVALID_CRITERIA');f.propertyType=String(x.propertyType)}
 if(x.city!=null){if(typeof x.city!=='string'||x.city.length>80)throw Error('INVALID_CRITERIA');f.city=x.city}
 for(const [a,b] of [['minPrice','maxPrice'],['minArea','maxArea'],['minBuildYear','maxBuildYear'],['minDeposit','maxDeposit'],['minRent','maxRent']] as const)if(f[a]!=null&&f[a]!==''&&f[b]!=null&&f[b]!==''&&Number(f[a])>Number(f[b]))throw Error('INVALID_CRITERIA');
 return f;
}
export function localCriteria(messages:string[]):SearchCriteria{
 const f:SearchCriteria={minPrice:'',maxPrice:''};
 for(const raw of messages){
  const s=normalizeSearchNumbers(raw);
  if(/فروش|خرید/.test(s))f.transactionType='sale';if(/اجاره|رهن/.test(s))f.transactionType='rent';if(/پیش.?فروش/.test(s))f.transactionType='presale';
  if(/آپارتمان/.test(s))f.propertyType='apartment';
  const money=s.match(/(?:تا(?: سقف)?|حداکثر|بودجه)\s*(\d+(?:\.\d+)?)\s*(میلیارد|میلیون|تومان)/);
  if(money&&f.transactionType!=='rent'){f.maxPrice=String(Number(money[1])*(money[2]==='میلیارد'?1e9:money[2]==='میلیون'?1e6:1));f.minPrice=''}
  for(const [word,key] of [['رهن','maxDeposit'],['اجاره','maxRent']] as const){const m=s.match(new RegExp(word+'\\s*(?:تا|حداکثر)?\\s*(\\d+(?:\\.\\d+)?)\\s*(میلیارد|میلیون)'));if(m)f[key]=Number(m[1])*(m[2]==='میلیارد'?1e9:1e6)}
  const beds=s.match(/(\d+)\s*خواب/);if(beds)f.beds=Number(beds[1]);else if(/دو خواب/.test(s))f.beds=2;else if(/سه خواب/.test(s))f.beds=3;
  const area=s.match(/(?:حداقل|از)\s*(\d+)\s*متر/);if(area)f.minArea=area[1];
  for(const a of ['پارکینگ','آسانسور','انباری','بالکن','حیاط'])if(s.includes(a)){f.amenities=(f.amenities||[]).filter(v=>v!==a);if(!s.includes('بدون '+a)&&!s.includes(a+' مهم نیست'))f.amenities.push(a)}
  const region=s.match(/منطقه\s*(\d+)/);if(region)f.regions=[region[1]];
  if(/منطقه مهم نیست|همه مناطق/.test(s))f.regions=[];
  if(/محله مهم نیست|همه محله/.test(s))f.neighborhoods=[];
  if(/(?:تعداد )?خواب مهم نیست/.test(s))f.beds=0;
  if(/رهن مهم نیست/.test(s)){delete f.minDeposit;delete f.maxDeposit}
  if(/اجاره مهم نیست/.test(s)){delete f.minRent;delete f.maxRent}
  if(/قیمت مهم نیست|بودجه مهم نیست/.test(s)){f.minPrice='';f.maxPrice=''}
 }
 return f;
}
type Row={id:string;status?:string;title:string;address:string;district:string|null;transactionType:string;propertyType:string;price:number;area:number;bedrooms:number;description:string;coverImage:string|null;latitude?:number|null;longitude?:number|null};
export function searchPublished<T extends Row>(rows:T[],criteria:SearchCriteria){
 return rows.filter(p=>{
  if(p.status&&p.status!=='published')return false;
  if(criteria.transactionType&&p.transactionType!==criteria.transactionType)return false;
  if(criteria.propertyType&&p.propertyType!==criteria.propertyType)return false;
  if(criteria.city&&!p.address.includes(criteria.city))return false;
  if((criteria.minPrice||criteria.maxPrice)&&(!Number.isFinite(p.price)||p.price<=0))return false;
  let d:Record<string,unknown>={};try{const parsed=JSON.parse(p.description);if(parsed&&typeof parsed==='object'&&!Array.isArray(parsed))d=parsed}catch{}
  for(const [field,min,max] of [['deposit','minDeposit','maxDeposit'],['rent','minRent','maxRent']] as const){
   if(criteria[min]!=null||criteria[max]!=null){const n=Number(d[field]);if(d[field]==null||!Number.isFinite(n)||criteria[min]!=null&&n<criteria[min]!||criteria[max]!=null&&n>criteria[max]!)return false}
  }
  if(criteria.floor!=null&&(d.floor==null||Number(d.floor)!==criteria.floor))return false;
  const region=(s:string)=>s.replace(/[۰-۹]/g,c=>String('۰۱۲۳۴۵۶۷۸۹'.indexOf(c))).replace(/[٠-٩]/g,c=>String('٠١٢٣٤٥٦٧٨٩'.indexOf(c))).replace(/منطقه|region|district|\s/gi,'');
  return matchesProperty({amount:p.price,size:p.area,beds:p.bedrooms,district:region(p.district||''),area:p.address+' '+String(d?.neighborhood||''),buildingYear:propertyBuildingYear(d||{}),amenities:Array.isArray(d?.amenities)?d.amenities.map(String):[],latitude:p.latitude,longitude:p.longitude},{...criteria,regions:criteria.regions?.map(region)});
 });
}
