import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
test('agency tabs reset incompatible archive filters and bulk selection',async()=>{
 const source=await readFile('app/portals/AgencyWorkspaceView.tsx','utf8');
 assert.match(source,/useEffect\(\(\) => \{[^]*?archive.setValue\(\{status:"",from:"",to:""\}\);[^]*?selection.setSelected\(\[\]\);[^]*?\}, \[section\]\)/);
});
