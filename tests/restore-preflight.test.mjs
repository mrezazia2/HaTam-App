import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
test('restore validates archive integrity before stopping production services',async()=>{
 const s=await readFile('deploy/restore.sh','utf8');
 assert.ok(s.indexOf('gzip -t "$archive"')<s.indexOf('stop app reminders'));
 assert.ok(s.indexOf('tar -tzf "$archive"')<s.indexOf('stop app reminders'));
});
