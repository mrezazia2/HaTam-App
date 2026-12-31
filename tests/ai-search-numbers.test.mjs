import test from 'node:test';import assert from 'node:assert/strict';
import {localCriteria,searchPublished} from '../app/api/_lib/ai-property-search.ts';
test('budget variants and written Persian numbers have identical ceilings',()=>{
 for(const x of ['10','۱۰','١٠','ده'])assert.equal(localCriteria([`ملک تا ${x} میلیارد`]).maxPrice,'10000000000');
 assert.equal(localCriteria(['تا بیست و پنج میلیارد']).maxPrice,'25000000000');
 assert.equal(localCriteria(['تا ده و نیم میلیارد']).maxPrice,'10500000000');
 assert.equal(localCriteria(['تا ۱۰٬۰۰۰٬۰۰۰٬۰۰۰ تومان']).maxPrice,'10000000000');
});
test('all published properties under ceiling are included, zero and above ceiling excluded',()=>{
 const p={status:'published',title:'ملک',address:'تهران',district:'12',transactionType:'sale',propertyType:'apartment',area:80,bedrooms:2,description:'{}',coverImage:null};
 const rows=[0,5e9,8e9,9e9,10e9,11e9].map((price,i)=>({...p,id:String(i),price}));
 assert.equal(searchPublished(rows,localCriteria(['تا ده میلیارد'])).length,4);
});
