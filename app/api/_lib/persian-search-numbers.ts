const words:Record<string,number>={صفر:0,یک:1,دو:2,سه:3,چهار:4,پنج:5,شش:6,هفت:7,هشت:8,نه:9,ده:10,یازده:11,دوازده:12,سیزده:13,چهارده:14,پانزده:15,شانزده:16,هفده:17,هجده:18,نوزده:19,بیست:20,سی:30,چهل:40,پنجاه:50,شصت:60,هفتاد:70,هشتاد:80,نود:90,صد:100,دویست:200,سیصد:300,چهارصد:400,پانصد:500,ششصد:600,هفتصد:700,هشتصد:800,نهصد:900};
export function normalizeSearchNumbers(text:string){
 const s=text.replace(/[۰-۹]/g,c=>String('۰۱۲۳۴۵۶۷۸۹'.indexOf(c))).replace(/[٠-٩]/g,c=>String('٠١٢٣٤٥٦٧٨٩'.indexOf(c))).replace(/[٬,](?=\d{3}(?:\D|$))/g,'').replace(/٫/g,'.').replace(/میلیار(?!د)/g,'میلیارد');
 const pattern=new RegExp('(?<![آ-ی])(?:'+Object.keys(words).join('|')+')(?:\\s+و\\s+(?:'+Object.keys(words).join('|')+'))*(?![آ-ی])','g');
 return s.replace(pattern,x=>String(x.split(/\s+و\s+/).reduce((sum,w)=>sum+words[w],0))).replace(/(\d+)\s+و\s+نیم/g,(_,n)=>String(Number(n)+0.5));
}
