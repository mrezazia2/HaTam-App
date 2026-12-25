import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
test('agency workspace bounds stalled requests and releases its timer',async()=>{
 const source=await readFile('app/portals/AgencyWorkspaceView.tsx','utf8');
 assert.match(source,/setTimeout\(\(\) => controller.abort\(\), 20000\)/);
 assert.match(source,/signal: controller.signal/);
 assert.match(source,/finally\s*\{\s*clearTimeout\(timeout\);\s*setLoading\(false\)/);
});
