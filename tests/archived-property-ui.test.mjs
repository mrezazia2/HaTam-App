import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
test('unavailable detail exits before price and request actions',async()=>{
 const s=await readFile('app/Prototype.tsx','utf8');
 const start=s.indexOf('function DetailScreen('),end=s.indexOf('function ProfileScreen(');
 const d=s.slice(start,end),guard=d.indexOf('if(loading||error)return');
 assert.ok(guard>0);
 const g=d.slice(guard,d.indexOf('return (',guard));
 assert.match(g,/این ملک در دسترس نیست/);
 assert.doesNotMatch(g,/submitRequest|شروع چت|۰ تومان|درخواست بازدید/);
 assert.ok(d.indexOf('if(loading||error)return')<d.indexOf('className="detail-hero"'));
});
