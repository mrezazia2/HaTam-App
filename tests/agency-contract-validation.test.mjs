import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
test('contract payload conversion is inside protected save block',async()=>{
 const s=await readFile('app/portals/AgencyWorkspaceView.tsx','utf8');
 const save=s.slice(s.indexOf('const save = async'));
 assert.ok(save.indexOf('try {')<save.indexOf('const payload ='));
 assert.match(save,/finally\s*\{\s*setBusy\(false\)/);
});
test('contract amount rejects nonfinite values instead of coercing invalid text to zero',async()=>{
 const s=await readFile('app/api/agency/workspace/route.ts','utf8');
 assert.match(s,/!Number.isFinite\(amount\)/);
 assert.doesNotMatch(s,/Number\(value.amount\) \|\| 0/);
});
