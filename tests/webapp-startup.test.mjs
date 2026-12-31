import test from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';
test('web-app preserves the root collision guard without eagerly importing the site experience',async()=>{
 const src=await readFile('app/app/page.tsx','utf8');
 assert.doesNotMatch(src,/import\s*\{\s*HomeExperience\s*\}\s*from/);
 assert.match(src,/dynamic\(\(\)=>import\("\.\.\/Experience"\)/);
 assert.match(src,/if \(pathname === "\/"\) return <HomeExperience \/>/);
 assert.match(src,/<HatamClient\s*\/>/);
});
