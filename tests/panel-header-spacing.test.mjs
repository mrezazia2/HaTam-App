import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
test('app role workspaces reserve space below the shared header',async()=>{
 const css=await readFile('app/portals/app-consultant-workspace.css','utf8');
 assert.match(css,/\.mobile-scroll-content > \.app-consultant-workspace\s*\{[^}]*padding-top: 76px/);
});
