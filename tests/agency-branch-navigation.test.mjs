import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
test('agency branches effect never returns its fetch promise as cleanup',async()=>{
 const source=await readFile('app/portals/AgencyBranchesView.tsx','utf8');
 assert.doesNotMatch(source,/useEffect\(load,/);
 assert.match(source,/useEffect\(\(\)=>\{void load\(\)\},\[\]\)/);
});
