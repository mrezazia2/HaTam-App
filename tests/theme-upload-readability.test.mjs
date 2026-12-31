import test from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';
test('shared composite field surfaces and archive text use the current theme',async()=>{
 const css=await readFile('app/theme/release-readability.css','utf8');
 assert.match(css,/\.triple-fields label[^}]*background:var\(--theme-surface-2\)/);
 assert.match(css,/\.entity-table article>a\{color:var\(--theme-text\)/);
 assert.match(css,/\.chat-shell aside button>span\{color:var\(--theme-muted\)/);
 assert.match(css,/body:has\(\.public-site-page\) \.global-theme-toggle\{display:none!important/);
});
test('pending edit uploads are isolated by property in both admin and role panels',async()=>{
 const admin=await readFile('app/admin/AdminWorkspace.tsx','utf8'),portal=await readFile('app/portals/PropertyManagerModal.tsx','utf8'),uploader=await readFile('app/components/PropertyMediaUploader.tsx','utf8');
 assert.ok(admin.includes('draftScope={"edit:"+item.id}'));assert.ok(portal.includes('draftScope={`edit:${propertyId}`}'));assert.ok(uploader.includes("location.search+':'+draftScope"));
});
