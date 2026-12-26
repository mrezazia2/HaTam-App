import test from 'node:test';
import assert from 'node:assert/strict';
import {localCriteria,validateCriteria,searchPublished,parseCriteriaOutput,conversationCriteria} from '../app/api/_lib/ai-property-search.ts';
test('JSON fences are validated and an unasked city is never added by the model',()=>{
 const f=parseCriteriaOutput('```json\n{"city":"Tehran","regions":["region 12"]}\n```');
 assert.equal(conversationCriteria(f,['خرید در منطقه ۱۲']).city,undefined);
 assert.equal(conversationCriteria(f,['در تهران']).city,'تهران');
 assert.throws(()=>parseCriteriaOutput('توضیح {"beds":2}'));
 const updated=conversationCriteria(validateCriteria({beds:2,maxPrice:8e9}),['آپارتمان خرید تا ۸ میلیارد دو خواب در منطقه ۱۲','سه خواب باشه و بودجه تا ۱۰ میلیارد']);
 assert.equal(updated.beds,3);assert.equal(updated.maxPrice,'10000000000');
});
test('Persian conversation updates budget, bedrooms, location and removes amenities',()=>{
 const f=localCriteria(['آپارتمان خرید تا ۸ میلیارد دو خواب با پارکینگ منطقه ۱۳','تا ۶ میلیارد پارکینگ مهم نیست']);
 assert.equal(f.maxPrice,'6000000000');assert.equal(f.beds,2);assert.deepEqual(f.regions,['13']);assert.deepEqual(f.amenities,[]);
});
test('invalid model criteria are rejected',()=>{
 for(const x of [[],null,{maxPrice:true},{beds:99},{transactionType:'delete'},{minPrice:30,maxPrice:20}])assert.throws(()=>validateCriteria(x));
});
test('only actual published matches survive shared filters',()=>{
 const p={id:'a',status:'published',title:'واقعی',address:'تهران پیروزی',district:'منطقه ۱۳',transactionType:'sale',propertyType:'apartment',price:5e9,area:90,bedrooms:2,description:JSON.stringify({amenities:['پارکینگ'],buildYear:1400}),coverImage:null};
 const f=validateCriteria({transactionType:'sale',maxPrice:6e9,regions:['13'],amenities:['پارکینگ'],minBuildYear:1399});
 assert.deepEqual(searchPublished([p,{...p,id:'hidden',status:'archived'},{...p,id:'expensive',price:9e9}],f).map(x=>x.id),['a']);
 assert.equal(searchPublished([p],{...f,amenities:['آسانسور']}).length,0);
 const rent={...p,transactionType:'rent',description:JSON.stringify({deposit:500000000,rent:10000000,floor:2})};
 assert.equal(searchPublished([rent],validateCriteria({transactionType:'rent',maxDeposit:600000000,maxRent:12000000,floor:2})).length,1);
 assert.equal(searchPublished([rent],validateCriteria({maxRent:5000000})).length,0);
 assert.equal(searchPublished([{...rent,description:'{}'}],validateCriteria({maxRent:12000000})).length,0);
});
