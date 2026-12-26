import test from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes,createHash} from 'node:crypto';
import {mkdtemp} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {SqliteBinding} from '../runtime/sqlite.mjs';

test('VPS production HTTP: public routes, authenticated panels and blocked preview bypass',async()=>{
 process.env.NODE_ENV='production';
 process.env.AUTH_SECRET=randomBytes(32).toString('hex');
 process.env.INTEGRATION_SECRET_KEY=randomBytes(32).toString('hex');
 process.env.AUTOMATION_SECRET=randomBytes(32).toString('hex');
 process.env.INTEGRATION_ALLOWED_HOSTS='api.vendor.example';
 process.env.HATAM_DATA_DIR=await mkdtemp(join(tmpdir(),'hatam-http-'));
 const db=new SqliteBinding(join(process.env.HATAM_DATA_DIR,'hatam.sqlite'));db.migrate(resolve('drizzle'));
 const cookies={};
 for(const [i,role] of ['admin','user','consultant','agency'].entries()){
  const token=randomBytes(32).toString('hex');cookies[role]=`hatam_session=${token}`;
  await db.prepare("INSERT INTO accounts(id,role,name,mobile,status,created_at,updated_at) VALUES (?,?,?,?,'active',?,?)").bind(role,role,'Test',`0912000000${i}`,Date.now(),Date.now()).run();
  await db.prepare('INSERT INTO sessions(id,account_id,token_hash,expires_at,created_at) VALUES (?,?,?,?,?)').bind(role,role,createHash('sha256').update(`${process.env.AUTH_SECRET}:${token}`).digest('hex'),Date.now()+600000,Date.now()).run();
 }
 await db.prepare("UPDATE accounts SET agency_id='office' WHERE role IN ('consultant','agency')").run();
 for(const [id,status] of [['private','pending'],['public','published']]){
  await db.prepare("INSERT INTO properties(id,title,owner_account_id,consultant_account_id,agency_id,owner_mobile,address,transaction_type,property_type,area,bedrooms,price,status,created_at,updated_at) VALUES (?,?,'user','assigned-other','office','09121111111','Test address','sale','apartment',80,2,1000000,?,?,?)").bind(id,'Test property',status,Date.now(),Date.now()).run();
 }
 const workspaceNow=Date.now();
 await db.prepare("INSERT INTO properties(id,title,owner_account_id,consultant_account_id,agency_id,owner_mobile,address,transaction_type,property_type,area,bedrooms,price,status,created_at,updated_at) VALUES ('consultant-property','Consultant property','user','consultant','office','09120000001','Test address','sale','apartment',90,2,2000000,'published',?,?)").bind(workspaceNow,workspaceNow).run();
 await db.prepare("INSERT INTO leads(id,agency_id,consultant_account_id,name,mobile,request,status,created_at,updated_at) VALUES ('lead-1','office','consultant','Lead user','09121111111','Buy apartment','new',?,?)").bind(workspaceNow,workspaceNow).run();
 await db.prepare("INSERT INTO visits(id,property_id,customer_account_id,consultant_account_id,scheduled_at,status,created_at,updated_at) VALUES ('visit-1','consultant-property','user','consultant',?,'completed',?,?)").bind(workspaceNow,workspaceNow,workspaceNow).run();
 await db.prepare("INSERT INTO consultations(id,customer_account_id,consultant_account_id,property_id,subject,status,notes,created_at,updated_at) VALUES ('consultation-1','user','consultant','consultant-property','Test consultation','completed','',?,?)").bind(workspaceNow,workspaceNow).run();
 await db.prepare("INSERT INTO contracts(id,agency_id,property_id,consultant_account_id,customer_name,amount,status,created_at,updated_at) VALUES ('contract-1','office','consultant-property','consultant','Test customer',3000000,'completed',?,?)").bind(workspaceNow,workspaceNow).run();
 await db.prepare("INSERT INTO agency_branches(id,agency_id,name,phone,address,status,created_at,updated_at) VALUES ('foreign-branch','another-office','Foreign','02100000000','Elsewhere','active',?,?)").bind(workspaceNow,workspaceNow).run();
 await db.prepare("INSERT INTO accounts(id,role,name,mobile,status,agency_id,created_at,updated_at) VALUES ('foreign-consultant','consultant','Foreign consultant','09129999999','active','another-office',?,?)").bind(workspaceNow,workspaceNow).run();
 await db.prepare("INSERT INTO agency_members(id,agency_id,account_id,title,status,created_at,updated_at) VALUES ('foreign-member','another-office','foreign-consultant','Consultant','active',?,?)").bind(workspaceNow,workspaceNow).run();
 await db.prepare("INSERT INTO properties(id,title,agency_id,owner_mobile,address,transaction_type,property_type,area,bedrooms,price,status,created_at,updated_at) VALUES ('foreign-property','Foreign property','another-office','09129999999','Other address','sale','apartment',75,1,700000,'pending',?,?)").bind(workspaceNow,workspaceNow).run();
 await db.prepare("INSERT INTO leads(id,agency_id,name,mobile,request,status,created_at,updated_at) VALUES ('foreign-lead','another-office','Foreign lead','09128888888','Other request','new',?,?)").bind(workspaceNow,workspaceNow).run();
 await db.prepare("INSERT INTO contracts(id,agency_id,customer_name,amount,status,created_at,updated_at) VALUES ('foreign-contract','another-office','Foreign customer',9000,'draft',?,?)").bind(workspaceNow,workspaceNow).run();
 const {startProdServer}=await import('../node_modules/vinext/dist/server/prod-server.js');
 const {server,port}=await startProdServer({host:'127.0.0.1',port:0,outDir:resolve('dist')});
 const request=(path,options={})=>fetch(`http://127.0.0.1:${port}${path}`,{...options,redirect:'manual'});
 try{
 const optionalContent=await request('/api/content/quick-buy?optional=1');assert.equal(optionalContent.status,200);assert.equal((await optionalContent.json()).page,null);
 const requiredContent=await request('/api/content/quick-buy');assert.equal(requiredContent.status,404);await requiredContent.arrayBuffer();
 const assetUrls=new Set();for(const path of ['/','/quick-buy','/requests','/favorites','/app']){const page=await request(path);assert.equal(page.status,200);const html=await page.text();for(const match of html.matchAll(/(?:src|href)="(\/_next\/static\/[^"<>]+)"/g))assetUrls.add(match[1]);}
 for(const asset of assetUrls){const response=await request(asset);assert.equal(response.status,200,`HTML references missing asset: ${asset}`);await response.arrayBuffer();}
 for(const role of ['consultant','agency']){
  const favorite=await request('/api/favorites',{method:'POST',headers:{cookie:cookies[role],'content-type':'application/json'},body:JSON.stringify({propertyId:'public'})});assert.equal(favorite.status,201);await favorite.arrayBuffer();
  const ownFavorites=await (await request('/api/favorites',{headers:{cookie:cookies[role]}})).json();assert.equal(ownFavorites.items.length,1);
  const ownRequest=await request('/api/property-requests',{method:'POST',headers:{cookie:cookies[role],'content-type':'application/json'},body:JSON.stringify({requestType:'buy',title:'Role request test',description:'Private request regression'})});assert.equal(ownRequest.status,201);await ownRequest.arrayBuffer();
  const ownRequests=await (await request('/api/property-requests',{headers:{cookie:cookies[role]}})).json();assert.equal(ownRequests.items.length,1);
 }
 const implicitReview=await request('/api/properties/consultant-property',{method:'PATCH',headers:{cookie:cookies.consultant,'content-type':'application/json'},body:JSON.stringify({title:'Edited consultant file'})});assert.equal(implicitReview.status,200);assert.equal((await implicitReview.json()).status,'pending');
 await db.prepare("UPDATE properties SET status='published' WHERE id='consultant-property'").run();
 assert.equal((await request('/api/admin/archive-badges')).status,403);
 const badgesBefore=await (await request('/api/admin/archive-badges',{headers:{cookie:cookies.admin}})).json();assert.ok(badgesBefore.counts.properties>0);assert.ok(badgesBefore.counts.customers>0);
 const markArchive=(section,through,cookie=cookies.admin)=>request('/api/admin/archive-badges',{method:'POST',headers:{cookie,'content-type':'application/json'},body:JSON.stringify({section,through})});
 assert.equal((await markArchive('properties',badgesBefore.snapshot,cookies.user)).status,403);
 assert.equal((await markArchive('invalid',badgesBefore.snapshot)).status,400);
 assert.equal((await markArchive('properties',badgesBefore.snapshot)).status,200);
 const badgesAfter=await (await request('/api/admin/archive-badges',{headers:{cookie:cookies.admin}})).json();assert.equal(badgesAfter.counts.properties,0);assert.equal(badgesAfter.counts.customers,badgesBefore.counts.customers);
 assert.equal((await db.prepare("SELECT status FROM properties WHERE id='private'").first()).status,'pending');
 await db.prepare("INSERT INTO properties(id,title,owner_mobile,address,transaction_type,property_type,area,bedrooms,price,status,created_at,updated_at) VALUES ('badge-new','New arrival','09120000001','Test address','sale','apartment',80,2,1,'pending',?,?)").bind(Date.now()+1,Date.now()+1).run();
 const badgesNew=await (await request('/api/admin/archive-badges',{headers:{cookie:cookies.admin}})).json();assert.equal(badgesNew.counts.properties,1);
 await db.prepare("DELETE FROM properties WHERE id='badge-new'").run();
 const saveCode=(body,cookie=cookies.admin)=>request('/api/admin/custom-code',{method:'POST',headers:{cookie,'content-type':'application/json'},body:JSON.stringify(body)});
 const customConfig={css:'body{--qa-custom:1}',js:'window.hatamCustomQA=true;',cssEnabled:false,jsEnabled:false,target:'both'};
 assert.equal((await request('/api/admin/custom-code')).status,403);
 for(const role of ['user','consultant','agency'])assert.equal((await saveCode(customConfig,cookies[role])).status,403);
 assert.equal((await saveCode({...customConfig,target:'invalid'})).status,400);
 assert.equal((await saveCode({...customConfig,css:'x'.repeat(100001)})).status,400);
 assert.equal((await saveCode(customConfig)).status,200);
 const disabledCode=await request('/api/custom-code');assert.equal(disabledCode.headers.get('cache-control'),'no-store');assert.doesNotMatch(await disabledCode.text(),/hatamCustomQA|qa-custom/);
 assert.equal((await saveCode({...customConfig,cssEnabled:true,jsEnabled:true,target:'app'})).status,200);
 const enabledCode=await (await request('/api/custom-code')).text();assert.match(enabledCode,/hatamCustomQA/);assert.match(enabledCode,/safeMode/);assert.match(enabledCode,/login/);assert.match(enabledCode,/qa-custom/);new Function(enabledCode);
 const savedCode=await (await request('/api/admin/custom-code',{headers:{cookie:cookies.admin}})).json();assert.equal(savedCode.config.target,'app');assert.equal(savedCode.config.jsEnabled,true);
 assert.equal((await saveCode(customConfig)).status,200);
 for(const role of ['agency','consultant','user']){const form=new FormData();form.set('file',new Blob([Uint8Array.from([255,216,255,217])],{type:'image/jpeg'}),'role.jpg');const media=await request('/api/property-media',{method:'POST',headers:{cookie:cookies[role]},body:form});assert.equal(media.status,201,`${role} media upload`);const item=(await media.json()).item;assert.equal((await db.prepare('SELECT owner_account_id FROM property_media WHERE object_key=?').bind(item.key).first()).owner_account_id,role)}
 const workspaceMutation=(resource,action,payload,cookie=cookies.admin)=>request('/api/admin/workspace',{method:'POST',headers:{cookie,'content-type':'application/json'},body:JSON.stringify({resource,action,payload})});
 const customer={id:"test-initial",mobile:"09121119988",name:"Test initial",status:"فعال",initialPassword:"Temp-test478!"};
 assert.equal((await workspaceMutation("customers","save",{...customer,initialPassword:"bad"})).status,400);
 assert.equal((await workspaceMutation("customers","save",customer)).status,200);
 const hash=async()=> (await db.prepare("SELECT password_hash FROM accounts WHERE id='test-initial'").first()).password_hash;
 const initialHash=await hash();assert.ok(initialHash&&initialHash!==customer.initialPassword);
 assert.equal((await workspaceMutation("customers","save",customer)).status,409);
 assert.equal(await hash(),initialHash);
 const reset=await request('/api/admin/account-password',{method:'POST',headers:{cookie:cookies.admin,'content-type':'application/json'},body:JSON.stringify({resource:'customers',id:customer.id,password:'Updated-test789!'})});
 assert.equal(reset.status,200);assert.notEqual(await hash(),initialHash);
 const moderate=(payload,cookie=cookies.admin)=>request('/api/admin/properties/moderate',{method:'POST',headers:{cookie,'content-type':'application/json'},body:JSON.stringify(payload)});
 for(const role of ['user','consultant','agency']){const denied=await moderate({id:'private',source:'property',status:'published'},cookies[role]);assert.equal(denied.status,403);await denied.arrayBuffer()}
 const invalidModeration=await moderate({id:'private',source:'property',status:'anything'});assert.equal(invalidModeration.status,400);await invalidModeration.arrayBuffer();
 const absentModeration=await moderate({id:'missing',source:'property',status:'published'});assert.equal(absentModeration.status,404);await absentModeration.arrayBuffer();
 const directModeration=await moderate({id:'private',source:'property',status:'published'});assert.equal(directModeration.status,200);await directModeration.arrayBuffer();
 const archiveModeration=await moderate({id:'private',source:'property',status:'pending'});assert.equal(archiveModeration.status,200);await archiveModeration.arrayBuffer();
 const testMedia=await db.prepare("SELECT object_key FROM property_media WHERE owner_account_id='user' LIMIT 1").first();
 const urgentCreate=await request('/api/urgent-sales',{method:'POST',headers:{cookie:cookies.user,'content-type':'application/json'},body:JSON.stringify({firstName:'Test',lastName:'Owner',mobile:'09120000001',address:'Test address for publication',area:80,buildingAge:1399,expectedPrice:5000000000,mediaKeys:[testMedia.object_key]})});assert.equal(urgentCreate.status,201,await urgentCreate.clone().text());const moderationUrgentId=(await urgentCreate.json()).id;
 const urgentPublish=await moderate({id:moderationUrgentId,source:'urgent',status:'published'});assert.equal(urgentPublish.status,200,await urgentPublish.clone().text());const publishedId=(await urgentPublish.json()).id;
 const repeatedPublish=await moderate({id:moderationUrgentId,source:'urgent',status:'published'});assert.equal(repeatedPublish.status,200);assert.equal((await repeatedPublish.json()).id,publishedId);
 assert.equal((await db.prepare('SELECT COUNT(*) n FROM properties WHERE id=?').bind(publishedId).first()).n,1);
 assert.equal((await db.prepare('SELECT property_id FROM property_media WHERE object_key=?').bind(testMedia.object_key).first()).property_id,publishedId);
 const editConverted=await workspaceMutation('properties','save',{id:publishedId,name:'Edited published request',mobile:'09120000001',address:'Test address for publication',area:80,bedrooms:2,price:5000000000,status:'فعال',media:[{key:testMedia.object_key}]});assert.equal(editConverted.status,200,await editConverted.clone().text());await editConverted.arrayBuffer();
 assert.equal((await request(`/api/properties/${publishedId}`)).status,200);
 assert.equal((await moderate({id:publishedId,source:'property',status:'archived'})).status,200);
 const hiddenPublication=await request(`/api/properties/${publishedId}`);assert.equal(hiddenPublication.status,404);await hiddenPublication.arrayBuffer();
 const forbiddenStatus=await workspaceMutation('properties','status',{id:'private',status:'فعال'},cookies.user);assert.equal(forbiddenStatus.status,403);await forbiddenStatus.arrayBuffer();
 const approve=await workspaceMutation('properties','status',{id:'private',status:'فعال'});assert.equal(approve.status,200,await approve.clone().text());await approve.arrayBuffer();assert.equal((await db.prepare("SELECT status FROM properties WHERE id='private'").first()).status,'published');
 const reject=await workspaceMutation('properties','status',{id:'private',status:'در انتظار'});assert.equal(reject.status,200);await reject.arrayBuffer();
 const managedPage={id:'SITE-properties',title:'Managed archive title',slug:'properties',target:'site',status:'منتشرشده',blocks:[{id:'QA-CONTENT',type:'text',title:'Archive introduction',body:'Managed introduction from admin'}]};
 const saveManaged=await workspaceMutation('pages','save',managedPage);assert.equal(saveManaged.status,200,await saveManaged.clone().text());await saveManaged.arrayBuffer();
 const publicManaged=await request('/api/content/properties');assert.equal(publicManaged.status,200);const managedBody=await publicManaged.json();assert.equal(managedBody.page.title,managedPage.title);assert.equal(managedBody.page.blocks[0].body,managedPage.blocks[0].body);
 const duplicatePage=await workspaceMutation('pages','save',{...managedPage,id:'duplicate'});assert.equal(duplicatePage.status,409);await duplicatePage.arrayBuffer();
 const badPage=await workspaceMutation('pages','save',{...managedPage,slug:'../private'});assert.equal(badPage.status,400);await badPage.arrayBuffer();
 const deleteManaged=await workspaceMutation('pages','delete',{id:managedPage.id});assert.equal(deleteManaged.status,200);await deleteManaged.arrayBuffer();const deletedManaged=await request('/api/content/properties');assert.equal(deletedManaged.status,404);await deletedManaged.arrayBuffer();
 const publicConsultant=await request('/api/consultants?id=consultant');assert.equal(publicConsultant.status,200);const publicConsultantBody=await publicConsultant.json();assert.equal(publicConsultantBody.item.mobile,'09120000002');assert.equal(publicConsultantBody.item.id,'consultant');assert.equal(publicConsultantBody.item.passwordHash,undefined);
 const nonConsultant=await request('/api/consultants?id=user');assert.equal(nonConsultant.status,404);await nonConsultant.arrayBuffer();
 const absentConsultant=await request('/api/consultants?id=absent');assert.equal(absentConsultant.status,404);await absentConsultant.arrayBuffer();
 const profileUpdate=await request('/api/account/profile',{method:'PATCH',headers:{cookie:cookies.consultant,'content-type':'application/json'},body:JSON.stringify({id:'user',name:'Public consultant',address:'Tehran district 13',specialty:'Apartment specialist',biography:'Experienced local consultant'})});assert.equal(profileUpdate.status,200);await profileUpdate.arrayBuffer();
 assert.equal((await db.prepare("SELECT name FROM accounts WHERE id='user'").first()).name,'Test');
 const updatedPublic=(await (await request('/api/consultants?id=consultant')).json()).item;assert.equal(updatedPublic.specialty,'Apartment specialist');assert.equal(updatedPublic.biography,'Experienced local consultant');assert.equal(updatedPublic.avatarKey,undefined);
 const avatarData=()=>{const data=new FormData();data.set('file',new Blob([Uint8Array.from([255,216,255,217])],{type:'image/jpeg'}),'photo.jpg');return data};
 const guestAvatar=await request('/api/account/avatar',{method:'POST',body:avatarData()});assert.equal(guestAvatar.status,401);await guestAvatar.arrayBuffer();
 const savedAvatar=await request('/api/account/avatar',{method:'POST',headers:{cookie:cookies.consultant},body:avatarData()});assert.equal(savedAvatar.status,200,await savedAvatar.clone().text());const avatarUrl=(await savedAvatar.json()).avatar;
 const readAvatar=await request(avatarUrl);assert.equal(readAvatar.status,200);assert.equal(readAvatar.headers.get('content-type'),'image/jpeg');assert.equal((await readAvatar.arrayBuffer()).byteLength,4);
 const fakeAvatar=new FormData();fakeAvatar.set('file',new Blob(['<svg/>'],{type:'image/jpeg'}),'bad.jpg');const badAvatar=await request('/api/account/avatar',{method:'POST',headers:{cookie:cookies.consultant},body:fakeAvatar});assert.equal(badAvatar.status,400);await badAvatar.arrayBuffer();
 await db.prepare("UPDATE accounts SET status='suspended' WHERE id='consultant'").run();const hiddenAvatar=await request(avatarUrl);assert.equal(hiddenAvatar.status,403);await hiddenAvatar.arrayBuffer();await db.prepare("UPDATE accounts SET status='active' WHERE id='consultant'").run();
 const badValuation=await request('/api/consultations',{method:'POST',headers:{cookie:cookies.user,'content-type':'application/json'},body:JSON.stringify({kind:'valuation',valuation:{}})});assert.equal(badValuation.status,400);await badValuation.arrayBuffer();
 const validValuation={name:'مالک آزمایشی',mobile:'09120000001',address:'تهران منطقه ۱۳، آدرس کامل',area:'80',year:'1400',bedrooms:2,floor:1,units:2,price:'5000000000',amenities:['پارکینگ']};
 const valuationCreated=await request('/api/consultations',{method:'POST',headers:{cookie:cookies.user,'content-type':'application/json'},body:JSON.stringify({kind:'valuation',valuation:validValuation})});assert.equal(valuationCreated.status,201,await valuationCreated.clone().text());const valuationId=(await valuationCreated.json()).id;
 const valuationRow=await db.prepare('SELECT notes,subject FROM consultations WHERE id=?').bind(valuationId).first();assert.match(valuationRow.notes,/قیمت مدنظر \(تومان\): 5000000000/);assert.equal(valuationRow.subject,'درخواست قیمت‌گذاری ملک');
 await db.prepare("UPDATE properties SET featured=1 WHERE id='public'").run();
 const onlyFeatured=await request('/api/properties?featured=1');const featuredRows=(await onlyFeatured.json()).items;assert.deepEqual(featuredRows.map(x=>x.id),['public']);
 const filteredFeatured=await request('/api/properties?featured=1&minPrice=999999999999');assert.equal((await filteredFeatured.json()).items.length,0);
 const chunkInit=await request('/api/property-media/chunks?action=init',{method:'POST',headers:{cookie:cookies.user,'content-type':'application/json'},body:JSON.stringify({name:'parts.mp4',type:'video/mp4',size:9})});assert.equal(chunkInit.status,200,await chunkInit.clone().text());const chunkSession=await chunkInit.json();
 const foreignPart=await request(`/api/property-media/chunks?action=part&id=${encodeURIComponent(chunkSession.id)}&part=0`,{method:'POST',headers:{cookie:cookies.consultant},body:'123456789'});assert.equal(foreignPart.status,404);await foreignPart.arrayBuffer();
 const incompleteChunk=await request(`/api/property-media/chunks?action=complete&id=${encodeURIComponent(chunkSession.id)}`,{method:'POST',headers:{cookie:cookies.user}});assert.equal(incompleteChunk.status,409);await incompleteChunk.arrayBuffer();
 const chunkPart=await request(`/api/property-media/chunks?action=part&id=${encodeURIComponent(chunkSession.id)}&part=0`,{method:'POST',headers:{cookie:cookies.user},body:'123456789'});assert.equal(chunkPart.status,200);await chunkPart.arrayBuffer();
 const partialStatus=await request(`/api/property-media/chunks?action=status&id=${encodeURIComponent(chunkSession.id)}`,{method:'POST',headers:{cookie:cookies.user}});assert.equal(partialStatus.status,200);assert.deepEqual((await partialStatus.json()).completed,[0]);
 const chunkComplete=await request(`/api/property-media/chunks?action=complete&id=${encodeURIComponent(chunkSession.id)}`,{method:'POST',headers:{cookie:cookies.user}});assert.equal(chunkComplete.status,201,await chunkComplete.clone().text());const chunkItem=(await chunkComplete.json()).item;
 const resumedComplete=await request(`/api/property-media/chunks?action=status&id=${encodeURIComponent(chunkSession.id)}`,{method:'POST',headers:{cookie:cookies.user}});assert.equal(resumedComplete.status,200);assert.equal((await resumedComplete.json()).item.key,chunkItem.key);
 const chunkRead=await request(chunkItem.url,{headers:{cookie:cookies.user}});assert.equal(await chunkRead.text(),'123456789');
 const chunkGuest=await request(chunkItem.url);assert.equal(chunkGuest.status,403);await chunkGuest.arrayBuffer();
 const multiBytes=Buffer.alloc(4*1024*1024+9,7);const multiInit=await request('/api/property-media/chunks?action=init',{method:'POST',headers:{cookie:cookies.user,'content-type':'application/json'},body:JSON.stringify({name:'multi.mp4',type:'video/mp4',size:multiBytes.length,partSize:1024*1024})});assert.equal(multiInit.status,200);const multiSession=await multiInit.json();
 for(let i=0;i<multiSession.parts;i++){const part=await request(`/api/property-media/chunks?action=part&id=${encodeURIComponent(multiSession.id)}&part=${i}`,{method:'POST',headers:{cookie:cookies.user},body:multiBytes.subarray(i*multiSession.partSize,(i+1)*multiSession.partSize)});assert.equal(part.status,200);await part.arrayBuffer()}
 const multiComplete=await request(`/api/property-media/chunks?action=complete&id=${encodeURIComponent(multiSession.id)}`,{method:'POST',headers:{cookie:cookies.user}});assert.equal(multiComplete.status,201,await multiComplete.clone().text());const multiItem=(await multiComplete.json()).item;const multiRead=await request(multiItem.url,{headers:{cookie:cookies.user}});assert.deepEqual(Buffer.from(await multiRead.arrayBuffer()),multiBytes);
 const invalidUrgent=await request('/api/urgent-sales',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({firstName:'Test',lastName:'Owner',mobile:'09120000001',address:'Tehran district 13',area:'bad',buildingAge:1400,expectedPrice:5000000})});assert.equal(invalidUrgent.status,400);await invalidUrgent.arrayBuffer();
 const wrongRole=await request('/api/consultations',{method:'POST',headers:{cookie:cookies.consultant,'content-type':'application/json'},body:JSON.stringify({subject:'Valuation'})});assert.equal(wrongRole.status,403);assert.equal((await wrongRole.json()).error,'CUSTOMER_ROLE_REQUIRED');
 const missingCustomer=await request('/api/consultations',{method:'POST',headers:{cookie:cookies.admin,'content-type':'application/json'},body:JSON.stringify({subject:'Valuation'})});assert.equal(missingCustomer.status,400);assert.equal((await missingCustomer.json()).error,'CUSTOMER_REQUIRED');
 const cooperationPayload={firstName:'Test',lastName:'Applicant',mobile:'09120000001',age:'30',hasExperience:false};
 const applications=await Promise.all(Array.from({length:8},()=>request('/api/cooperate',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(cooperationPayload)})));
 for(const response of applications){assert.equal(response.status,200,await response.clone().text());await response.arrayBuffer()}
 assert.equal((await db.prepare('SELECT COUNT(*) total FROM cooperate_applications').first()).total,8);
 assert.equal((await db.prepare("SELECT COUNT(*) total FROM audit_logs WHERE action='cooperate_application.created'").first()).total,8);
 const adminApplications=await request('/api/admin/cooperate',{headers:{cookie:cookies.admin}});assert.equal(adminApplications.status,200);assert.equal((await adminApplications.json()).applications.length,8);
 // VIP access is enforced by the server, not just the membership screen.
 const vipPayload={firstName:'رضا',lastName:'آزمایشی',minPrice:'۵۰۰۰۰۰۰۰۰۰',maxPrice:'۶۰۰۰۰۰۰۰۰۰',regions:['13'],amenities:['پارکینگ']};
 const vipPost=()=>request('/api/vip',{method:'POST',headers:{cookie:cookies.user,'content-type':'application/json'},body:JSON.stringify(vipPayload)});
 const vipBlocked=await vipPost();assert.equal(vipBlocked.status,403);await vipBlocked.arrayBuffer();
 await db.prepare("INSERT INTO subscriptions(id,account_id,plan_id,status,starts_at,expires_at,created_at,updated_at) VALUES ('vip-fixture','user','PLAN-USER','active',?,?,?,?)").bind(Date.now()-1000,Date.now()+86400000,Date.now(),Date.now()).run();
 const vipAccess=await request('/api/vip',{headers:{cookie:cookies.user}});assert.equal((await vipAccess.json()).member,true);
 const vipCreated=await vipPost();assert.equal(vipCreated.status,201,await vipCreated.clone().text());const vipId=(await vipCreated.json()).id;
 const vipImage=new FormData();vipImage.set('file',new Blob([Uint8Array.from([255,216,255,217])],{type:'image/jpeg'}),'vip.jpg');
 const vipUpload=await request('/api/property-media',{method:'POST',headers:{cookie:cookies.admin},body:vipImage});assert.equal(vipUpload.status,201);const vipMedia=(await vipUpload.json()).item;
 const vipProperty=await request('/api/properties',{method:'POST',headers:{cookie:cookies.admin,'content-type':'application/json'},body:JSON.stringify({title:'VIP exclusive fixture',address:'VIP test address',transactionType:'sale',area:90,price:6000000000,latitude:35.7,longitude:51.4,description:JSON.stringify({internalPrice:100,name:'Private owner',amenities:['پارکینگ']}),mediaKeys:[vipMedia.key]})});assert.equal(vipProperty.status,201);const vipPropertyId=(await vipProperty.json()).id;
 const markVip=await request(`/api/properties/${vipPropertyId}`,{method:'PATCH',headers:{cookie:cookies.admin,'content-type':'application/json'},body:'{"status":"vip"}'});assert.equal(markVip.status,200);await markVip.arrayBuffer();
 const publicInventory=await request('/api/properties');assert.equal((await publicInventory.json()).items.some(x=>x.id===vipPropertyId),false);
 const guestVip=await request(`/api/properties/${vipPropertyId}`);assert.equal(guestVip.status,404);await guestVip.arrayBuffer();
 const guestVipMedia=await request(`/api/property-media?key=${encodeURIComponent(vipMedia.key)}`);assert.equal(guestVipMedia.status,403);await guestVipMedia.arrayBuffer();
 const memberVip=await request(`/api/properties/${vipPropertyId}`,{headers:{cookie:cookies.user}});assert.equal(memberVip.status,200);const safeVip=(await memberVip.json()).item;assert.equal('ownerMobile' in safeVip,false);assert.equal(safeVip.description.includes('internalPrice'),false);
 const memberInventory=await request('/api/vip',{headers:{cookie:cookies.user}});assert.equal((await memberInventory.json()).items.some(x=>x.id===vipPropertyId),true);
 const memberVipMedia=await request(`/api/property-media?key=${encodeURIComponent(vipMedia.key)}`,{headers:{cookie:cookies.user}});assert.equal(memberVipMedia.status,200);assert.equal(memberVipMedia.headers.get('cache-control'),'private, no-store');await memberVipMedia.arrayBuffer();
 const vipFavorite=await request('/api/favorites',{method:'POST',headers:{cookie:cookies.user,'content-type':'application/json'},body:JSON.stringify({propertyId:vipPropertyId})});assert.equal(vipFavorite.status,201);await vipFavorite.arrayBuffer();
 const cannotPromote=await request('/api/properties/public',{method:'PATCH',headers:{cookie:cookies.user,'content-type':'application/json'},body:'{"status":"vip"}'});assert.equal(cannotPromote.status,400);await cannotPromote.arrayBuffer();
 assert.equal((await db.prepare('SELECT request_type FROM property_requests WHERE id=?').bind(vipId).first()).request_type,'buy');
 assert.equal((await db.prepare("SELECT COUNT(*) total FROM audit_logs WHERE action='vip.request_created' AND entity_id=?").bind(vipId).first()).total,1);
 await db.prepare("UPDATE subscriptions SET expires_at=? WHERE id='vip-fixture'").bind(Date.now()-1000).run();
 const vipExpired=await vipPost();assert.equal(vipExpired.status,403);await vipExpired.arrayBuffer();
 const expiredDetail=await request(`/api/properties/${vipPropertyId}`,{headers:{cookie:cookies.user}});assert.equal(expiredDetail.status,404);await expiredDetail.arrayBuffer();
 const expiredMedia=await request(`/api/property-media?key=${encodeURIComponent(vipMedia.key)}`,{headers:{cookie:cookies.user}});assert.equal(expiredMedia.status,403);await expiredMedia.arrayBuffer();
 const expiredInventory=await request('/api/vip',{headers:{cookie:cookies.user}});assert.equal((await expiredInventory.json()).items.length,0);
 const expiredFavorites=await request('/api/favorites',{headers:{cookie:cookies.user}});assert.equal((await expiredFavorites.json()).items.some(x=>x.property.id===vipPropertyId),false);
  for(const path of ['/','/app','/api/system/health']){const r=await request(path);assert.equal(r.status,200,path);await r.arrayBuffer();}
  const disabledUpload=await request('/api/admin/upload-settings',{method:'POST',headers:{cookie:cookies.admin,'content-type':'application/json'},body:JSON.stringify({imageMaxMb:8,videoMaxMb:25,documentMaxMb:12,maxPropertyFiles:8,allowedExtensions:[]})});assert.equal(disabledUpload.status,200);assert.deepEqual((await disabledUpload.json()).settings.allowedExtensions,[]);
  const noVideoForm=new FormData();noVideoForm.set('video',new Blob([Uint8Array.from([0,0,0,1])],{type:'video/mp4'}),'sample.mp4');
  const blockedVideo=await request('/api/admin/trust-videos',{method:'POST',headers:{cookie:cookies.admin},body:noVideoForm});assert.equal(blockedVideo.status,400);assert.equal((await blockedVideo.json()).error,'FILE_TYPE_NOT_ALLOWED');
  const enabledUpload=await request('/api/admin/upload-settings',{method:'POST',headers:{cookie:cookies.admin,'content-type':'application/json'},body:JSON.stringify({imageMaxMb:15,videoMaxMb:100,documentMaxMb:50,maxPropertyFiles:12,allowedExtensions:['jpg','jpeg','png','webp','mp4','webm','mov','m4v','avi','mkv','pdf','zip','rar']})});assert.equal(enabledUpload.status,200);await enabledUpload.arrayBuffer();
  const trustForm=new FormData();trustForm.set('video',new Blob([Uint8Array.from([0,0,0,1])],{type:'video/mp4'}),'sample.mp4');trustForm.set('title','رضایت آزمایشی');
  const trustCreated=await request('/api/admin/trust-videos',{method:'POST',headers:{cookie:cookies.admin},body:trustForm});assert.equal(trustCreated.status,201,await trustCreated.clone().text());const trustId=(await trustCreated.json()).id;
  const trustPlayed=await request(`/api/trust-videos/${trustId}`);assert.equal(trustPlayed.status,200);await trustPlayed.arrayBuffer();
  const rangedVideo=await request(`/api/trust-videos/${trustId}`,{headers:{range:'bytes=0-1'}});assert.equal(rangedVideo.status,206);assert.equal((await rangedVideo.arrayBuffer()).byteLength,2);assert.match(rangedVideo.headers.get('content-range'),/^bytes 0-1\//);
  const badVideoRange=await request(`/api/trust-videos/${trustId}`,{headers:{range:'bytes=999999999-'}});assert.equal(badVideoRange.status,416);await badVideoRange.arrayBuffer();
  const publicVideos=await request('/api/trust-videos');assert.equal((await publicVideos.json()).items.some(x=>x.id===trustId),true);
  const trustMediaData=new FormData();trustMediaData.set('file',new Blob(['trustvideo'],{type:'video/mp4'}),'trust.mp4');const trustMediaUploaded=await request('/api/property-media',{method:'POST',headers:{cookie:cookies.admin},body:trustMediaData});assert.equal(trustMediaUploaded.status,201);const trustMedia=(await trustMediaUploaded.json()).item;
  const promoteTrust=()=>request('/api/admin/trust-videos',{method:'POST',headers:{cookie:cookies.admin,'content-type':'application/json'},body:JSON.stringify({mediaKey:trustMedia.key,title:'Resumable trust fixture'})});const promoted=await promoteTrust();assert.equal(promoted.status,201,await promoted.clone().text());const promotedId=(await promoted.json()).id;const promoteRetry=await promoteTrust();assert.equal(promoteRetry.status,200);assert.equal((await promoteRetry.json()).id,promotedId);
  const promotedPublic=await request('/api/trust-videos');assert.equal((await promotedPublic.json()).items.some(x=>x.id===promotedId),true);const promotedStream=await request(`/api/trust-videos/${promotedId}`,{headers:{range:'bytes=0-3'}});assert.equal(promotedStream.status,206);assert.equal(await promotedStream.text(),'trus');
  const disableTrust=await request('/api/admin/trust-videos',{method:'PATCH',headers:{cookie:cookies.admin,'content-type':'application/json'},body:JSON.stringify({id:promotedId,title:'Hidden test',enabled:false})});assert.equal(disableTrust.status,200);await disableTrust.arrayBuffer();const disabledPublic=await request(`/api/trust-videos/${promotedId}`);assert.equal(disabledPublic.status,404);await disabledPublic.arrayBuffer();const adminPreview=await request(`/api/trust-videos/${promotedId}`,{headers:{cookie:cookies.admin}});assert.equal(adminPreview.status,200);await adminPreview.arrayBuffer();
  const guestPlans=await request('/api/subscriptions');assert.equal(guestPlans.status,200);assert.equal((await guestPlans.json()).authenticated,false);
  const footerGuestWrite=await request('/api/site-footer',{method:'PUT',headers:{'content-type':'application/json'},body:'{}'});assert.equal(footerGuestWrite.status,403);await footerGuestWrite.arrayBuffer();
  const footerConfig={enabled:true,description:'Test footer',copyright:'Test',links:[{label:'Homes',href:'/properties'}]};const footerSave=await request('/api/site-footer',{method:'PUT',headers:{cookie:cookies.admin,'content-type':'application/json'},body:JSON.stringify(footerConfig)});assert.equal(footerSave.status,200);await footerSave.arrayBuffer();const footerRead=await request('/api/site-footer');assert.deepEqual((await footerRead.json()).footer,footerConfig);
  const footerXss=await request('/api/site-footer',{method:'PUT',headers:{cookie:cookies.admin,'content-type':'application/json'},body:JSON.stringify({...footerConfig,links:[{label:'Bad',href:'javascript:alert(1)'}]})});assert.equal(footerXss.status,400);await footerXss.arrayBuffer();
  const logoForm=new FormData();logoForm.set('file',new Blob([Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/jWQAAAAASUVORK5CYII=','base64')],{type:'image/png'}),'brand.png');logoForm.set('kind','logo');
  const logoCreated=await request('/api/brand-assets',{method:'POST',headers:{cookie:cookies.admin},body:logoForm});assert.equal(logoCreated.status,201,await logoCreated.clone().text());const logoUrl=(await logoCreated.json()).url;
  const faviconForm=new FormData();faviconForm.set('file',new Blob([Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/jWQAAAAASUVORK5CYII=','base64')],{type:'image/png'}),'favicon.png');faviconForm.set('kind','favicon');
  const faviconCreated=await request('/api/brand-assets',{method:'POST',headers:{cookie:cookies.admin},body:faviconForm});assert.equal(faviconCreated.status,201,await faviconCreated.clone().text());const faviconUrl=(await faviconCreated.json()).url;
  const appearance={site:{fontFamily:'Tahoma',fontScale:1.15,light:{background:'#ffffff',surface:'#ffffff',text:'#112233',primary:'#063326',accent:'#b68a36'},dark:{background:'#031812',surface:'#06291f',text:'#edf4f0',primary:'#063326',accent:'#d7ae58'}},app:{fontFamily:'Vazirmatn',fontScale:1.2,light:{background:'#f4f2eb',surface:'#fffdf8',text:'#10271f',primary:'#063326',accent:'#b68a36'},dark:{background:'#031812',surface:'#06291f',text:'#edf4f0',primary:'#063326',accent:'#d7ae58'}},panel:{fontFamily:'Arial',fontScale:1.1,light:{background:'#f4f2eb',surface:'#fffdf8',text:'#10271f',primary:'#063326',accent:'#b68a36'},dark:{background:'#031812',surface:'#06291f',text:'#edf4f0',primary:'#063326',accent:'#d7ae58'}}};
  appearance.admin={...appearance.panel,fontFamily:'Tahoma',light:{...appearance.panel.light,background:'#ffffff'}};
  appearance.consultant={...appearance.panel,fontScale:1.25};
  const brandSaved=await request('/api/brand',{method:'POST',headers:{cookie:cookies.admin,'content-type':'application/json'},body:JSON.stringify({brandName:'املاک حاتم',slogan:'مسیر روشن، کار جمع',logoUrl,faviconUrl,primaryColor:'#063326',secondaryColor:'#021a14',accentColor:'#d7ae58',fontFamily:'Vazirmatn',typeScale:1,appearance})});assert.equal(brandSaved.status,200,await brandSaved.clone().text());await brandSaved.arrayBuffer();
  const brandRead=await request('/api/brand');assert.equal(brandRead.status,200);const brandBody=await brandRead.json();assert.equal(brandBody.settings.logoUrl,logoUrl);assert.equal(brandBody.settings.faviconUrl,faviconUrl);assert.equal(brandBody.settings.appearance.app.fontScale,1.2);assert.equal(brandBody.settings.appearance.site.fontFamily,'Tahoma');assert.equal(brandBody.settings.appearance.admin.light.background,'#ffffff');assert.equal(brandBody.settings.appearance.consultant.fontScale,1.25);assert.equal(brandBody.settings.appearance.user.fontFamily,'Arial');
  const publicLogo=await request(logoUrl);assert.equal(publicLogo.status,200);await publicLogo.arrayBuffer();
  const publicFavicon=await request(faviconUrl);assert.equal(publicFavicon.status,200);await publicFavicon.arrayBuffer();
  const legacyFavicon='data:image/png;base64,aGVsbG8=';await db.prepare('UPDATE brand_settings SET favicon_url=? WHERE id=?').bind(legacyFavicon,'default').run();
  const legacyBrand={brandName:'املاک حاتم',slogan:'مسیر روشن، کار جمع',logoUrl,faviconUrl:legacyFavicon,primaryColor:'#063326',secondaryColor:'#021a14',accentColor:'#d7ae58',fontFamily:'Vazirmatn',typeScale:1,appearance};
  const preservedLegacy=await request('/api/brand',{method:'POST',headers:{cookie:cookies.admin,'content-type':'application/json'},body:JSON.stringify(legacyBrand)});assert.equal(preservedLegacy.status,200,await preservedLegacy.clone().text());await preservedLegacy.arrayBuffer();
  const forgedLegacy=await request('/api/brand',{method:'POST',headers:{cookie:cookies.admin,'content-type':'application/json'},body:JSON.stringify({...legacyBrand,faviconUrl:'data:image/png;base64,bmV3'})});assert.equal(forgedLegacy.status,400);await forgedLegacy.arrayBuffer();
  for(const path of ['/api/admin/finance','/api/wallet']){const r=await request(path,{headers:{'x-hatam-preview-role':'admin'}});assert.ok([401,403].includes(r.status),`${path}: ${r.status}`);await r.arrayBuffer();}
  const cron=await request('/api/system/process-communications',{method:'POST'});assert.equal(cron.status,403);await cron.arrayBuffer();
  for(const [role,path] of [['admin','/admin'],['admin','/admin/schedule'],['user','/panel'],['consultant','/consultant'],['agency','/agency']]){const r=await request(path,{headers:{cookie:cookies[role]}});assert.equal(r.status,200,`${path}: ${await r.text()}`);}
  const finance=await request('/api/admin/finance',{headers:{cookie:cookies.admin}});assert.equal(finance.status,200);assert.equal((await finance.json()).ok,true);
  const consultantWorkspace=await request('/api/consultant/workspace',{headers:{cookie:cookies.consultant}});assert.equal(consultantWorkspace.status,200);const consultantData=await consultantWorkspace.json();assert.equal(consultantData.leads.length,1);assert.equal(consultantData.clients.length,1);assert.equal(consultantData.performance.completedVisits,1);assert.equal(consultantData.performance.completedConsultations,1);assert.equal(consultantData.performance.completedContracts,1);assert.equal(consultantData.performance.contractValue,3000000);
  const forbiddenWorkspace=await request('/api/consultant/workspace',{headers:{cookie:cookies.user}});assert.equal(forbiddenWorkspace.status,403);await forbiddenWorkspace.arrayBuffer();
  const leadUpdated=await request('/api/consultant/workspace',{method:'PATCH',headers:{cookie:cookies.consultant,'content-type':'application/json'},body:JSON.stringify({id:'lead-1',status:'qualified'})});assert.equal(leadUpdated.status,200);await leadUpdated.arrayBuffer();assert.equal((await db.prepare("SELECT status FROM leads WHERE id='lead-1'").first()).status,'qualified');assert.equal((await db.prepare("SELECT COUNT(*) total FROM audit_logs WHERE action='lead.status' AND entity_id='lead-1'").first()).total,1);
  const profile=await request('/api/account/profile',{headers:{cookie:cookies.consultant}});assert.equal(profile.status,200);assert.equal((await profile.json()).profile.mobile,'09120000002');
  const profileSaved=await request('/api/account/profile',{method:'PATCH',headers:{cookie:cookies.consultant,'content-type':'application/json'},body:JSON.stringify({name:'Consultant QA',address:'Tehran'})});assert.equal(profileSaved.status,200);assert.equal((await profileSaved.json()).profile.address,'Tehran');assert.equal((await db.prepare("SELECT name FROM accounts WHERE id='consultant'").first()).name,'Consultant QA');
  const workflowSchedule=new Date(Date.now()+24*60*60_000).toISOString();
  const visitCreated=await request('/api/visits',{method:'POST',headers:{cookie:cookies.user,'content-type':'application/json'},body:JSON.stringify({propertyId:'consultant-property',scheduledAt:workflowSchedule})});assert.equal(visitCreated.status,201);const visitId=(await visitCreated.json()).id;assert.equal((await db.prepare("SELECT COUNT(*) total FROM reminders WHERE event_type='visit' AND event_id=? AND status='pending'").bind(visitId).first()).total,2);assert.equal((await db.prepare("SELECT COUNT(*) total FROM conversations WHERE subject=?").bind(`هماهنگی بازدید ${visitId}`).first()).total,1);
  const visitForbidden=await request('/api/visits',{method:'PATCH',headers:{cookie:cookies.user,'content-type':'application/json'},body:JSON.stringify({id:visitId,status:'confirmed',scheduledAt:workflowSchedule})});assert.equal(visitForbidden.status,400);await visitForbidden.arrayBuffer();
  const visitConfirmed=await request('/api/visits',{method:'PATCH',headers:{cookie:cookies.consultant,'content-type':'application/json'},body:JSON.stringify({id:visitId,status:'confirmed',scheduledAt:workflowSchedule})});assert.equal(visitConfirmed.status,200);await visitConfirmed.arrayBuffer();assert.equal((await db.prepare("SELECT COUNT(*) total FROM reminders WHERE event_type='visit' AND event_id=? AND status='pending'").bind(visitId).first()).total,2);assert.equal((await db.prepare("SELECT COUNT(*) total FROM audit_logs WHERE action='visit.status_changed' AND entity_id=?").bind(visitId).first()).total,1);
  const visitAgencyView=await request('/api/visits',{headers:{cookie:cookies.agency}});assert.equal(visitAgencyView.status,200);assert.ok((await visitAgencyView.json()).items.some(item=>item.id===visitId));
  const consultationCreated=await request('/api/consultations',{method:'POST',headers:{cookie:cookies.user,'content-type':'application/json'},body:JSON.stringify({propertyId:'consultant-property',subject:'QA consultation',notes:'Initial note',scheduledAt:workflowSchedule})});assert.equal(consultationCreated.status,201);const consultationId=(await consultationCreated.json()).id;assert.equal((await db.prepare("SELECT COUNT(*) total FROM reminders WHERE event_type='consultation' AND event_id=? AND status='pending'").bind(consultationId).first()).total,2);
  const consultationScheduled=await request('/api/consultations',{method:'PATCH',headers:{cookie:cookies.consultant,'content-type':'application/json'},body:JSON.stringify({id:consultationId,status:'scheduled',scheduledAt:workflowSchedule,notes:'Confirmed note'})});assert.equal(consultationScheduled.status,200);await consultationScheduled.arrayBuffer();assert.equal((await db.prepare('SELECT notes FROM consultations WHERE id=?').bind(consultationId).first()).notes,'Confirmed note');assert.equal((await db.prepare("SELECT COUNT(*) total FROM notifications WHERE type IN ('visit_status','consultation_status')").first()).total,4);
  const bootstrapIdempotent=await request('/api/communications/bootstrap',{method:'POST',headers:{cookie:cookies.user,'content-type':'application/json'},body:JSON.stringify({eventType:'visit',eventId:visitId})});assert.equal(bootstrapIdempotent.status,200);assert.equal((await bootstrapIdempotent.json()).reminders,0);assert.equal((await db.prepare("SELECT COUNT(*) total FROM conversations WHERE subject=?").bind(`هماهنگی بازدید ${visitId}`).first()).total,1);
  const branchCreated=await request('/api/agency/workspace',{method:'POST',headers:{cookie:cookies.agency,'content-type':'application/json'},body:JSON.stringify({resource:'branches',payload:{name:'Central branch',phone:'02112345678',address:'Tehran 13'}})});assert.equal(branchCreated.status,200);const branchId=(await branchCreated.json()).id;
  const agencyWorkspace=await request('/api/agency/workspace',{headers:{cookie:cookies.agency}});assert.equal(agencyWorkspace.status,200);assert.ok((await agencyWorkspace.json()).branches.some(item=>item.id===branchId));
  const branchEdited=await request('/api/agency/workspace',{method:'POST',headers:{cookie:cookies.agency,'content-type':'application/json'},body:JSON.stringify({resource:'branches',payload:{id:branchId,name:'East branch',phone:'02112345678',address:'Tehran 14',status:'suspended'}})});assert.equal(branchEdited.status,200);await branchEdited.arrayBuffer();assert.equal((await db.prepare('SELECT status FROM agency_branches WHERE id=?').bind(branchId).first()).status,'suspended');
  const crossAgencyEdit=await request('/api/agency/workspace',{method:'POST',headers:{cookie:cookies.agency,'content-type':'application/json'},body:JSON.stringify({resource:'branches',payload:{id:'foreign-branch',name:'Taken over',address:'Tehran'}})});assert.equal(crossAgencyEdit.status,404);await crossAgencyEdit.arrayBuffer();assert.equal((await db.prepare("SELECT name FROM agency_branches WHERE id='foreign-branch'").first()).name,'Foreign');
  for(const amount of ['bad-amount','Infinity','-Infinity',-1]){
   const invalidContract=await request('/api/agency/workspace',{method:'POST',headers:{cookie:cookies.agency,'content-type':'application/json'},body:JSON.stringify({resource:'contracts',payload:{customerName:'Invalid amount test',amount}})});
   assert.equal(invalidContract.status,400);assert.equal((await invalidContract.json()).error,'INVALID_CONTRACT');
  }
  const forbiddenAgencyWorkspace=await request('/api/agency/workspace',{headers:{cookie:cookies.consultant}});assert.equal(forbiddenAgencyWorkspace.status,403);await forbiddenAgencyWorkspace.arrayBuffer();
  const branchDeleted=await request(`/api/agency/workspace?resource=branches&id=${encodeURIComponent(branchId)}`,{method:'DELETE',headers:{cookie:cookies.agency}});assert.equal(branchDeleted.status,200);await branchDeleted.arrayBuffer();assert.equal((await db.prepare('SELECT COUNT(*) total FROM agency_branches WHERE id=?').bind(branchId).first()).total,0);
  const memberCreated=await request('/api/agency/workspace',{method:'POST',headers:{cookie:cookies.agency,'content-type':'application/json'},body:JSON.stringify({resource:'members',payload:{mobile:'09120000002',title:'Senior consultant',status:'active'}})});assert.equal(memberCreated.status,200);const memberId=(await memberCreated.json()).id;
  const agencyPost=(resource,payload)=>request('/api/agency/workspace',{method:'POST',headers:{cookie:cookies.agency,'content-type':'application/json'},body:JSON.stringify({resource,payload})});
  const duplicateMember=await agencyPost('members',{mobile:'09120000002',status:'active'});
  assert.equal(duplicateMember.status,409);assert.equal((await duplicateMember.json()).error,'MEMBER_EXISTS');
  const memberEdited=await request('/api/agency/workspace',{method:'POST',headers:{cookie:cookies.agency,'content-type':'application/json'},body:JSON.stringify({resource:'members',payload:{id:memberId,mobile:'09120000002',title:'Sales consultant',status:'active'}})});assert.equal(memberEdited.status,200);await memberEdited.arrayBuffer();assert.equal((await db.prepare('SELECT title FROM agency_members WHERE id=?').bind(memberId).first()).title,'Sales consultant');
  const foreignMemberRejected=await request('/api/agency/workspace',{method:'POST',headers:{cookie:cookies.agency,'content-type':'application/json'},body:JSON.stringify({resource:'members',payload:{mobile:'09129999999',title:'Taken over',status:'active'}})});assert.equal(foreignMemberRejected.status,409);await foreignMemberRejected.arrayBuffer();
  const propertyUnassigned=await request('/api/agency/workspace',{method:'POST',headers:{cookie:cookies.agency,'content-type':'application/json'},body:JSON.stringify({resource:'assign-property',payload:{propertyId:'consultant-property',consultantAccountId:null}})});assert.equal(propertyUnassigned.status,200);await propertyUnassigned.arrayBuffer();assert.equal((await db.prepare("SELECT consultant_account_id value FROM properties WHERE id='consultant-property'").first()).value,null);
  const propertyAssigned=await request('/api/agency/workspace',{method:'POST',headers:{cookie:cookies.agency,'content-type':'application/json'},body:JSON.stringify({resource:'assign-property',payload:{propertyId:'consultant-property',consultantAccountId:'consultant'}})});assert.equal(propertyAssigned.status,200);await propertyAssigned.arrayBuffer();assert.equal((await db.prepare("SELECT consultant_account_id value FROM properties WHERE id='consultant-property'").first()).value,'consultant');assert.equal((await db.prepare("SELECT COUNT(*) total FROM audit_logs WHERE action='agency.property_assigned' AND entity_id='consultant-property'").first()).total,2);
  const foreignPropertyAssign=await request('/api/agency/workspace',{method:'POST',headers:{cookie:cookies.agency,'content-type':'application/json'},body:JSON.stringify({resource:'assign-property',payload:{propertyId:'foreign-property',consultantAccountId:'consultant'}})});assert.equal(foreignPropertyAssign.status,404);await foreignPropertyAssign.arrayBuffer();
  const foreignConsultantAssign=await request('/api/agency/workspace',{method:'POST',headers:{cookie:cookies.agency,'content-type':'application/json'},body:JSON.stringify({resource:'assign-property',payload:{propertyId:'consultant-property',consultantAccountId:'foreign-consultant'}})});assert.equal(foreignConsultantAssign.status,400);await foreignConsultantAssign.arrayBuffer();
  const managedProperty=await request('/api/properties/consultant-property',{headers:{cookie:cookies.agency}});assert.equal(managedProperty.status,200);assert.equal((await managedProperty.json()).item.id,'consultant-property');
  const editedProperty=await request('/api/properties/consultant-property',{method:'PATCH',headers:{cookie:cookies.agency,'content-type':'application/json'},body:JSON.stringify({title:'Agency edited property',address:'Edited address in Tehran',transactionType:'sale',propertyType:'apartment',area:95,bedrooms:3,price:2500000,status:'pending',latitude:35.7,longitude:51.4,description:'Updated by agency',mediaKeys:[],coverMediaKey:'',note:'Agency QA edit'})});assert.equal(editedProperty.status,200);await editedProperty.arrayBuffer();assert.equal((await db.prepare("SELECT title FROM properties WHERE id='consultant-property'").first()).title,'Agency edited property');assert.equal((await db.prepare("SELECT COUNT(*) total FROM property_status_history WHERE property_id='consultant-property' AND note='Agency QA edit'").first()).total,1);
  const forbiddenPropertyEdit=await request('/api/properties/foreign-property',{method:'PATCH',headers:{cookie:cookies.agency,'content-type':'application/json'},body:'{"title":"Taken over"}'});assert.equal(forbiddenPropertyEdit.status,403);await forbiddenPropertyEdit.arrayBuffer();
  const agencyMediaForm=new FormData();agencyMediaForm.append('file',new Blob([Uint8Array.from([255,216,255,217])],{type:'image/jpeg'}),'agency.jpg');
  const agencyUpload=await request('/api/property-media',{method:'POST',headers:{cookie:cookies.agency},body:agencyMediaForm});assert.equal(agencyUpload.status,201);const agencyMedia=(await agencyUpload.json()).item;
  const agencyPropertyCreated=await request('/api/properties',{method:'POST',headers:{cookie:cookies.agency,'content-type':'application/json'},body:JSON.stringify({title:'Agency media property',address:'Agency media address',transactionType:'sale',propertyType:'apartment',area:85,bedrooms:2,price:6000000,latitude:35.7,longitude:51.4,mediaKeys:[agencyMedia.key]})});assert.equal(agencyPropertyCreated.status,201);const agencyPropertyId=(await agencyPropertyCreated.json()).id;
  const extra=[];
  const {readFileSync}=await import('node:fs');
  const photo=readFileSync('public/assets/hatam/luxury-living.webp');
  const film=process.env.HATAM_QA_VIDEO?readFileSync(process.env.HATAM_QA_VIDEO):Buffer.alloc(1100000);
  const mediaForm=new FormData();mediaForm.append('file',new Blob([photo],{type:'image/webp'}),'second.webp');
  const uploadedPhoto=await request('/api/property-media',{method:'POST',headers:{cookie:cookies.agency},body:mediaForm});
  assert.equal(uploadedPhoto.status,201);extra.push((await uploadedPhoto.json()).item.key);
  const chunk=async(action,body,type='application/json')=>{
   const response=await request('/api/property-media/chunks?action='+action,{method:'POST',headers:{cookie:cookies.agency,'content-type':type,origin:'http://127.0.0.1:'+port},body});
   assert.ok(response.ok,await response.clone().text());return response.json();
  };
  const session=await chunk('init',JSON.stringify({name:'clip.mp4',type:'video/mp4',size:film.length,partSize:1048576}));
  const suffix='&id='+encodeURIComponent(session.id);
  for(let i=0;i<session.parts;i++){
   await chunk('part'+suffix+'&part='+i,film.subarray(i*session.partSize,(i+1)*session.partSize),'application/octet-stream');
   if(i===0)assert.deepEqual((await chunk('status'+suffix)).completed,[0]);
  }
  extra.push((await chunk('complete'+suffix)).item.key);
  const changed=await request('/api/properties/'+agencyPropertyId,{method:'PATCH',headers:{cookie:cookies.agency,'content-type':'application/json'},body:JSON.stringify({mediaKeys:[agencyMedia.key,...extra],coverMediaKey:extra[0]})});
  assert.equal(changed.status,200,await changed.text());
  const refreshed=await (await request('/api/properties/'+agencyPropertyId,{headers:{cookie:cookies.agency}})).json();
  assert.equal(refreshed.media.length,3);assert.equal(refreshed.item.coverImage,'/api/property-media?key='+encodeURIComponent(extra[0]));
  assert.equal(refreshed.media[0].key,extra[0]);
  for(const [index,key] of extra.entries()){
   const downloaded=await request(refreshed.media.find(m=>m.key===key).url,{headers:{cookie:cookies.agency}});
   assert.equal(downloaded.status,200);assert.ok(Buffer.from(await downloaded.arrayBuffer()).equals(index?film:photo));
  }

  const agencyPropertyAssigned=await request('/api/agency/workspace',{method:'POST',headers:{cookie:cookies.agency,'content-type':'application/json'},body:JSON.stringify({resource:'assign-property',payload:{propertyId:agencyPropertyId,consultantAccountId:'consultant'}})});assert.equal(agencyPropertyAssigned.status,200);await agencyPropertyAssigned.arrayBuffer();
  const agencyPropertyApproved=await request(`/api/properties/${agencyPropertyId}`,{method:'PATCH',headers:{cookie:cookies.admin,'content-type':'application/json'},body:'{"status":"published"}'});assert.equal(agencyPropertyApproved.status,200);await agencyPropertyApproved.arrayBuffer();
  const consultantManagedProperty=await request(`/api/properties/${agencyPropertyId}`,{headers:{cookie:cookies.consultant}});assert.equal(consultantManagedProperty.status,200);assert.equal((await consultantManagedProperty.json()).media.length,3);
  const consultantManagedMedia=await request(`/api/property-media?key=${encodeURIComponent(agencyMedia.key)}`,{headers:{cookie:cookies.consultant}});assert.equal(consultantManagedMedia.status,200);assert.equal((await consultantManagedMedia.arrayBuffer()).byteLength,4);
  const consultantDeletedMedia=await request(`/api/property-media?key=${encodeURIComponent(agencyMedia.key)}`,{method:'DELETE',headers:{cookie:cookies.consultant}});assert.equal(consultantDeletedMedia.status,200);assert.equal((await consultantDeletedMedia.json()).status,'pending');assert.equal((await db.prepare('SELECT status FROM properties WHERE id=?').bind(agencyPropertyId).first()).status,'pending');assert.equal((await db.prepare("SELECT COUNT(*) total FROM audit_logs WHERE action='property_media.deleted' AND entity_id=?").bind((await db.prepare('SELECT id FROM property_media WHERE object_key=?').bind(agencyMedia.key).first()).id).first()).total,1);
  const leadCreated=await request('/api/agency/workspace',{method:'POST',headers:{cookie:cookies.agency,'content-type':'application/json'},body:JSON.stringify({resource:'leads',payload:{name:'Agency lead',mobile:'09127777777',request:'Apartment in district 13',status:'new'}})});assert.equal(leadCreated.status,200);const agencyLeadId=(await leadCreated.json()).id;
  const assignedLead=await agencyPost('leads',{id:agencyLeadId,name:'Agency lead',mobile:'09127777777',request:'Apartment in district 13',consultantAccountId:'consultant',status:'new'});
  assert.equal(assignedLead.status,200);await assignedLead.arrayBuffer();
  const inbox=await (await request('/api/consultant/workspace',{headers:{cookie:cookies.consultant}})).json();
  assert.ok(inbox.leads.some(item=>item.id===agencyLeadId));
  const leadEditedByAgency=await request('/api/agency/workspace',{method:'POST',headers:{cookie:cookies.agency,'content-type':'application/json'},body:JSON.stringify({resource:'leads',payload:{id:agencyLeadId,name:'Agency lead',mobile:'09127777777',request:'Updated request',status:'contacted'}})});assert.equal(leadEditedByAgency.status,200);await leadEditedByAgency.arrayBuffer();assert.equal((await db.prepare('SELECT status FROM leads WHERE id=?').bind(agencyLeadId).first()).status,'contacted');
  const foreignLeadEdit=await request('/api/agency/workspace',{method:'POST',headers:{cookie:cookies.agency,'content-type':'application/json'},body:JSON.stringify({resource:'leads',payload:{id:'foreign-lead',name:'Taken over',mobile:'09127777777',request:'No',status:'won'}})});assert.equal(foreignLeadEdit.status,404);await foreignLeadEdit.arrayBuffer();
  const leadDeletedByAgency=await request(`/api/agency/workspace?resource=leads&id=${encodeURIComponent(agencyLeadId)}`,{method:'DELETE',headers:{cookie:cookies.agency}});assert.equal(leadDeletedByAgency.status,200);await leadDeletedByAgency.arrayBuffer();
  const contractSigning=new Date(Date.now()+48*60*60_000).toISOString();
  const contractCreated=await request('/api/agency/workspace',{method:'POST',headers:{cookie:cookies.agency,'content-type':'application/json'},body:JSON.stringify({resource:'contracts',payload:{customerName:'Agency customer',customerMobile:'09120000001',amount:1200000,propertyId:'consultant-property',consultantAccountId:'consultant',signingAt:contractSigning,notes:'Bring identity documents',status:'draft'}})});assert.equal(contractCreated.status,200);const agencyContractId=(await contractCreated.json()).id;assert.equal((await db.prepare("SELECT COUNT(*) total FROM reminders WHERE event_type='contract' AND event_id=? AND status='pending'").bind(agencyContractId).first()).total,2);assert.equal((await db.prepare('SELECT COUNT(*) total FROM conversations WHERE subject=?').bind(`هماهنگی قرارداد ${agencyContractId}`).first()).total,1);
  const userContracts=await request('/api/contracts',{headers:{cookie:cookies.user}});assert.equal(userContracts.status,200);assert.ok((await userContracts.json()).items.some(item=>item.id===agencyContractId));
  const contractForm=new FormData();contractForm.append('contractId',agencyContractId);contractForm.append('file',new Blob([Uint8Array.from([37,80,68,70])],{type:'application/pdf'}),'agreement.pdf');
  const contractUpload=await request('/api/contract-documents',{method:'POST',headers:{cookie:cookies.user},body:contractForm});assert.equal(contractUpload.status,201);const contractDocument=(await contractUpload.json()).item;
  const contractDocuments=await request(`/api/contract-documents?contractId=${encodeURIComponent(agencyContractId)}`,{headers:{cookie:cookies.consultant}});assert.equal(contractDocuments.status,200);assert.ok((await contractDocuments.json()).items.some(item=>item.key===contractDocument.key));
  const contractDocumentBytes=await request(`/api/contract-documents?key=${encodeURIComponent(contractDocument.key)}`,{headers:{cookie:cookies.user}});assert.equal(contractDocumentBytes.status,200);assert.equal((await contractDocumentBytes.arrayBuffer()).byteLength,4);
  const contractEdited=await request('/api/agency/workspace',{method:'POST',headers:{cookie:cookies.agency,'content-type':'application/json'},body:JSON.stringify({resource:'contracts',payload:{id:agencyContractId,customerName:'Agency customer',customerMobile:'09120000001',amount:1500000,propertyId:'consultant-property',consultantAccountId:'consultant',signingAt:contractSigning,notes:'Updated documents',status:'review'}})});assert.equal(contractEdited.status,200);await contractEdited.arrayBuffer();assert.equal((await db.prepare('SELECT amount FROM contracts WHERE id=?').bind(agencyContractId).first()).amount,1500000);assert.equal((await db.prepare('SELECT COUNT(*) total FROM conversations WHERE subject=?').bind(`هماهنگی قرارداد ${agencyContractId}`).first()).total,1);
  const foreignContractEdit=await request('/api/agency/workspace',{method:'POST',headers:{cookie:cookies.agency,'content-type':'application/json'},body:JSON.stringify({resource:'contracts',payload:{id:'foreign-contract',customerName:'Taken over',amount:1,status:'completed'}})});assert.equal(foreignContractEdit.status,404);await foreignContractEdit.arrayBuffer();
  const contractDeleted=await request(`/api/agency/workspace?resource=contracts&id=${encodeURIComponent(agencyContractId)}`,{method:'DELETE',headers:{cookie:cookies.agency}});assert.equal(contractDeleted.status,200);await contractDeleted.arrayBuffer();
  const saveIntegration=(url)=>request('/api/admin/integrations',{method:'POST',headers:{cookie:cookies.admin,'content-type':'application/json'},body:JSON.stringify({category:'sms',provider:'test',enabled:false,publicConfig:{baseUrl:url},secret:'short-test-secret'})});
  for(const url of ['https://127.0.0.1','http://api.vendor.example','https://unapproved.example']){
   const r=await saveIntegration(url);assert.equal(r.status,400);await r.arrayBuffer();
  }
  const saved=await saveIntegration('https://api.vendor.example/send');assert.equal(saved.status,200);assert.equal((await saved.text()).includes('short-test-secret'),false);
  const integrations=await request('/api/admin/integrations',{headers:{cookie:cookies.admin}});const integrationText=await integrations.text();assert.equal(integrationText.includes('short-test-secret'),false);assert.equal(integrationText.includes('encryptedSecret'),false);
  const malformed=await request('/api/admin/finance',{headers:{cookie:'hatam_session=%ZZ'}});assert.equal(malformed.status,403);await malformed.arrayBuffer();
  for(const path of ['/api/admin/finance','/api/auth/set-password','/api/auth/logout','/api/auth/password-login','/api/auth/request-otp','/api/auth/verify-otp']){
   const cross=await request(path,{method:path==='/api/admin/finance'?'PATCH':'POST',headers:{cookie:cookies.admin,origin:'https://untrusted.example','content-type':'application/json'},body:'{}'});
   assert.ok([401,403].includes(cross.status),`${path} rejects foreign Origin: ${cross.status}`);await cross.arrayBuffer();
  }
  const wallet=await request('/api/wallet',{headers:{cookie:cookies.user}});assert.equal(wallet.status,200);assert.equal((await wallet.json()).wallet.balance,0);
  const form=new FormData();form.append('file',new Blob([Uint8Array.from([255,216,255,217])],{type:'image/jpeg'}),'test.jpg');
  const uploaded=await request('/api/property-media',{method:'POST',headers:{cookie:cookies.user},body:form});assert.equal(uploaded.status,201);const media=(await uploaded.json()).item;
  const propertyCreated=await request('/api/properties',{method:'POST',headers:{cookie:cookies.user,'content-type':'application/json'},body:JSON.stringify({title:'QA property',address:'QA address',transactionType:'sale',area:80,bedrooms:2,price:5000000,latitude:35.7,longitude:51.4,mediaKeys:[media.key],description:JSON.stringify({internalPrice:'PRIVATE_PRICE',amenities:['پارکینگ']})})});assert.equal(propertyCreated.status,201);const propertyId=(await propertyCreated.json()).id;
  const anonymous=await request(`/api/properties/${propertyId}`);assert.equal(anonymous.status,404);await anonymous.arrayBuffer();
  const approved=await request(`/api/properties/${propertyId}`,{method:'PATCH',headers:{cookie:cookies.admin,'content-type':'application/json'},body:'{"status":"published"}'});assert.equal(approved.status,200);await approved.arrayBuffer();
  const published=await request(`/api/properties/${propertyId}`);assert.equal(published.status,200);assert.equal((await published.text()).includes('PRIVATE_PRICE'),false);
  const listing=await request('/api/properties');const listingBody=await listing.json();assert.ok(listingBody.items.some(x=>x.id===propertyId));assert.equal(JSON.stringify(listingBody).includes('PRIVATE_PRICE'),false);
  const publicMedia=await request(`/api/property-media?key=${encodeURIComponent(media.key)}`);assert.equal(publicMedia.status,200);assert.equal((await publicMedia.arrayBuffer()).byteLength,4);
  const filtered=await request('/api/properties?minPrice=4000000&maxPrice=6000000&minArea=70&maxArea=90&beds=2&amenities=%D9%BE%D8%A7%D8%B1%DA%A9%DB%8C%D9%86%DA%AF');assert.equal(filtered.status,200);assert.ok((await filtered.json()).items.some(item=>item.id===propertyId));
  const excluded=await request('/api/properties?minPrice=7000000');assert.equal(excluded.status,200);assert.ok(!(await excluded.json()).items.some(item=>item.id===propertyId));
  const urgentForm=new FormData();urgentForm.append('file',new Blob([Uint8Array.from([255,216,255,217])],{type:'image/jpeg'}),'urgent.jpg');
  const urgentUpload=await request('/api/property-media',{method:'POST',headers:{cookie:cookies.user},body:urgentForm});assert.equal(urgentUpload.status,201);const urgentMedia=(await urgentUpload.json()).item;
  const urgentCreated=await request('/api/urgent-sales',{method:'POST',headers:{cookie:cookies.user,'content-type':'application/json'},body:JSON.stringify({firstName:'Test',lastName:'Owner',mobile:'09120000001',address:'Tehran district 13',latitude:35.7,longitude:51.4,area:80,bedrooms:2,buildingAge:1400,expectedPrice:5000000,mediaKeys:[urgentMedia.key]})});assert.equal(urgentCreated.status,201,await urgentCreated.clone().text());const urgentId=(await urgentCreated.json()).id;
  const editedUrgent=await request('/api/urgent-sales',{method:'PATCH',headers:{cookie:cookies.admin,'content-type':'application/json'},body:JSON.stringify({id:urgentId,firstName:'Updated',lastName:'Owner',area:95,expectedPrice:6000000,status:'reviewing'})});assert.equal(editedUrgent.status,200,await editedUrgent.clone().text());await editedUrgent.arrayBuffer();assert.equal((await db.prepare('SELECT first_name firstName,area FROM urgent_sale_requests WHERE id=?').bind(urgentId).first()).area,95);
  assert.equal((await db.prepare('SELECT urgent_sale_id id FROM property_media WHERE object_key=?').bind(urgentMedia.key).first()).id,urgentId);
  const adminUrgent=await request('/api/urgent-sales',{headers:{cookie:cookies.admin}});assert.equal(adminUrgent.status,200);assert.equal((await adminUrgent.json()).items.find(item=>item.id===urgentId)?.media[0]?.key,urgentMedia.key);
  const unassignedMedia=await request(`/api/property-media?key=${encodeURIComponent(urgentMedia.key)}`,{headers:{cookie:cookies.consultant}});assert.equal(unassignedMedia.status,403);await unassignedMedia.arrayBuffer();
  const assignedUrgent=await request('/api/urgent-sales',{method:'PATCH',headers:{cookie:cookies.admin,'content-type':'application/json'},body:JSON.stringify({id:urgentId,assignedConsultantId:'consultant',assignedConsultantName:'Test',consultantAccess:'view',status:'assigned'})});assert.equal(assignedUrgent.status,200);await assignedUrgent.arrayBuffer();
  const assignedMedia=await request(`/api/property-media?key=${encodeURIComponent(urgentMedia.key)}`,{headers:{cookie:cookies.consultant}});assert.equal(assignedMedia.status,200);await assignedMedia.arrayBuffer();
  const reusedUrgentMedia=await request('/api/properties',{method:'POST',headers:{cookie:cookies.user,'content-type':'application/json'},body:JSON.stringify({title:'Invalid reused media',address:'Tehran district 13',transactionType:'sale',area:80,price:5000000,latitude:35.7,longitude:51.4,mediaKeys:[urgentMedia.key]})});assert.equal(reusedUrgentMedia.status,403);await reusedUrgentMedia.arrayBuffer();
  assert.equal((await db.prepare("SELECT COUNT(*) total FROM audit_logs WHERE action='urgent_sale.created' AND entity_id=?").bind(urgentId).first()).total,1);
  const created=await request('/api/chat',{method:'POST',headers:{cookie:cookies.user,'content-type':'application/json'},body:JSON.stringify({action:'create',participantAccountIds:['agency'],subject:'Private test'})});
  assert.equal(created.status,201);const conversationId=(await created.json()).id;
  // Observe both SSE channels before sending; a durable message must trigger both.
  const streams=[];
  try{
   for(const path of [`/api/chat/stream?conversationId=${conversationId}`,'/api/notifications/stream']){
    const controller=new AbortController();const response=await request(path,{headers:{cookie:cookies.agency},signal:controller.signal});assert.equal(response.status,200);
    const reader=response.body.getReader();streams.push({controller,reader});const initial=await reader.read();assert.match(new TextDecoder().decode(initial.value),/event: ready/);
   }
   const sent=await request('/api/chat',{method:'POST',headers:{cookie:cookies.user,'content-type':'application/json'},body:JSON.stringify({conversationId,body:'Realtime test'})});assert.equal(sent.status,201);await sent.arrayBuffer();
   for(const [index,stream] of streams.entries()){
    let timer;const event=await Promise.race([stream.reader.read(),new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error('SSE update timeout')),5000)})]).finally(()=>clearTimeout(timer));
    assert.match(new TextDecoder().decode(event.value),index===0?/event: message/:/event: notification/);
   }
  }finally{for(const stream of streams){await stream.reader.cancel();stream.controller.abort()}}
  for(const role of ['user','agency','admin','consultant']){
   const r=await request(`/api/chat?conversationId=${conversationId}`,{headers:{cookie:cookies[role]}});assert.equal(r.status,role==='consultant'?403:200);await r.arrayBuffer();
  }
  const adminSummary=await (await request('/api/chat',{headers:{cookie:cookies.admin}})).json();assert.equal(adminSummary.items.find(x=>x.id===conversationId).unread,0,'admin read receipt clears only their badge');
  const ownNoticeRead=await request('/api/notifications',{method:'PATCH',headers:{cookie:cookies.agency,'content-type':'application/json'},body:JSON.stringify({all:true})});assert.equal(ownNoticeRead.status,200);await ownNoticeRead.arrayBuffer();
  const noticeSummary=await (await request('/api/notifications',{headers:{cookie:cookies.agency}})).json();assert.equal(noticeSummary.unread,0);
  await db.prepare("INSERT INTO notifications(id,account_id,type,title,body,created_at) VALUES ('other-unread','user','test','Test','Private',?)").bind(Date.now()).run();
  await (await request('/api/notifications',{method:'PATCH',headers:{cookie:cookies.agency,'content-type':'application/json'},body:JSON.stringify({all:true})})).arrayBuffer();
  assert.equal((await db.prepare("SELECT read_at FROM notifications WHERE id='other-unread'").first()).read_at,null,'mark all cannot modify another account');
  const unwanted=await request('/api/chat',{method:'POST',headers:{cookie:cookies.consultant,'content-type':'application/json'},body:JSON.stringify({conversationId,body:'Unauthorized'})});assert.equal(unwanted.status,403);await unwanted.arrayBuffer();
  const agencyReply=await request('/api/chat',{method:'POST',headers:{cookie:cookies.agency,'content-type':'application/json'},body:JSON.stringify({conversationId,body:'Agency reply'})});
  assert.equal(agencyReply.status,201);await agencyReply.arrayBuffer();
  const customerThread=await (await request('/api/chat?conversationId='+conversationId,{headers:{cookie:cookies.user}})).json();
  assert.ok(customerThread.items.some(message=>message.body==='Agency reply'));
  {
   for (const [endpoint,confirmed,prefix] of [['visits','confirmed','هماهنگی بازدید '],['consultations','scheduled','هماهنگی مشاوره ']]) {
   const send=(role,method,data)=>request('/api/'+endpoint,{method,headers:{cookie:cookies[role],'content-type':'application/json'},body:JSON.stringify(data)});
   const original=await db.prepare("SELECT status,consultant_account_id FROM properties WHERE id='consultant-property'").first();
   await db.prepare("UPDATE properties SET status='published',consultant_account_id=NULL WHERE id='consultant-property'").run();
   const scheduledAt=new Date(Date.now()+72*3600000).toISOString();
   const created=await send('user','POST',{propertyId:'consultant-property',scheduledAt});
   assert.equal(created.status,201);
   const {id}=await created.json();
   for(const [role,changes] of [['admin',{status:'requested',consultantAccountId:'consultant'}],['consultant',{status:confirmed}]]){
    const updated=await send(role,'PATCH',{id,scheduledAt,...changes});
    assert.equal(updated.status,200,await updated.text());
    if(endpoint==='consultations' && role==='admin'){
     for(const [recipient,link] of [['user','/panel'],['consultant','/consultant']]){
      const notice=await db.prepare("SELECT link FROM notifications WHERE account_id=? AND type='consultation_status' AND title='ارجاع مشاوره'").bind(recipient).first();
      assert.equal(notice?.link,link);
     }
    }
    const room=await db.prepare("SELECT COUNT(*) total, MIN(id) id FROM conversations WHERE subject=?").bind(prefix+id).first();
    assert.equal(room.total,1);
    const sender=role==='admin'?'user':'consultant';
    const sent=await request('/api/chat',{method:'POST',headers:{cookie:cookies[sender],'content-type':'application/json'},body:JSON.stringify({conversationId:room.id,body:'Visit '+sender})});
    assert.equal(sent.status,201,await sent.text());
    const other=sender==='user'?'consultant':'user';
    const thread=await request('/api/chat?conversationId='+room.id,{headers:{cookie:cookies[other]}});
    assert.ok((await thread.json()).items.some(item=>item.body==='Visit '+sender));
   }
   await db.prepare("UPDATE properties SET status=?,consultant_account_id=? WHERE id='consultant-property'").bind(original.status,original.consultant_account_id).run();
   }
  }
  await db.prepare("INSERT INTO property_media(id,object_key,owner_account_id,file_name,content_type,size,status,created_at,updated_at) VALUES ('private-media','properties/user/private.jpg','user','private.jpg','image/jpeg',10,'active',?,?)").bind(Date.now(),Date.now()).run();
  const privateMedia=await request('/api/property-media?key=properties%2Fuser%2Fprivate.jpg',{headers:{cookie:cookies.consultant}});assert.equal(privateMedia.status,403);await privateMedia.arrayBuffer();
  for(const role of ['user','consultant','agency']){
   const r=await request('/api/admin/finance',{headers:{cookie:cookies[role]}});assert.equal(r.status,403);await r.arrayBuffer();
  }
  // Sharing an agency must not grant a consultant access to a colleague's file.
  for(const [path,method,expected] of [['/api/properties/private','GET',404],['/api/properties/private','PATCH',403],['/api/properties/private/history','GET',403]]){
   const r=await request(path,{method,headers:{cookie:cookies.consultant,'content-type':'application/json'},...(method==='PATCH'?{body:'{}'}:{})});assert.equal(r.status,expected,`${method} ${path}`);await r.arrayBuffer();
  }
  for(const role of ['user','agency','admin']){
   const r=await request('/api/properties/private',{headers:{cookie:cookies[role]}});assert.equal(r.status,200,role);await r.arrayBuffer();
  }
  // An existing session loses operational access as soon as the account is disabled.
  for(const status of ['pending','suspended','rejected']){
   await db.prepare('UPDATE accounts SET status=? WHERE id=?').bind(status,'user').run();
   for(const path of ['/api/chat','/api/notifications','/api/properties?scope=mine','/api/properties/private/history']){
    const r=await request(path,{headers:{cookie:cookies.user}});assert.equal(r.status,401,`${status}: ${path}`);await r.arrayBuffer();
   }
   const session=await request('/api/auth/session',{headers:{cookie:cookies.user}});const body=await session.json();assert.equal(body.account?.status??null,status==='pending'?'pending':null);
   const password=await request('/api/auth/password-status',{headers:{cookie:cookies.user}});assert.equal(password.status,status==='pending'?200:401);await password.arrayBuffer();
   const media=await request('/api/property-media?key=properties%2Fuser%2Fprivate.jpg',{headers:{cookie:cookies.user}});assert.equal(media.status,403);await media.arrayBuffer();
  }
  await db.prepare("UPDATE accounts SET status='active' WHERE id='user'").run();
  const restored=await request('/api/notifications',{headers:{cookie:cookies.user}});assert.equal(restored.status,200);await restored.arrayBuffer();
  const seedOtp=async(id,mobile,expiresAt=Date.now()+60000)=>{
   const hash=createHash('sha256').update(`${process.env.AUTH_SECRET}:${id}:1234`).digest('hex');
   await db.prepare("INSERT INTO otp_challenges(id,mobile,role,code_hash,attempts,expires_at,created_at) VALUES (?,?,'user',?,0,?,?)").bind(id,mobile,hash,expiresAt,Date.now()).run();
  };
  const verify=(id,mobile,code='1234')=>request('/api/auth/verify-otp',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({challengeId:id,mobile,code,role:'user',mode:'login'})});
  const agencyMobile=(await db.prepare("SELECT mobile FROM accounts WHERE id='agency'").first()).mobile;
  await seedOtp('owner-role-mismatch',agencyMobile);
  const mismatch=await verify('owner-role-mismatch',agencyMobile,'۱۲۳۴');
  assert.equal(mismatch.status,409);
  assert.equal((await mismatch.json()).error,'ROLE_MISMATCH');
  assert.equal(mismatch.headers.get('set-cookie'),null);
  await seedOtp('guest-property','09124444444');
  const guestRegistration=await request('/api/auth/verify-otp',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({challengeId:'guest-property',mobile:'09124444444',code:'1234',role:'user',mode:'register',surface:'app'})});assert.equal(guestRegistration.status,200);const guestCookie=guestRegistration.headers.get('set-cookie').split(';')[0];await guestRegistration.arrayBuffer();
  const guestName=await request('/api/auth/onboarding',{method:'PATCH',headers:{cookie:guestCookie,'content-type':'application/json'},body:JSON.stringify({firstName:'Guest',lastName:'Owner'})});assert.equal(guestName.status,200);await guestName.arrayBuffer();
  const guestMediaData=new FormData();guestMediaData.set('file',new Blob([Uint8Array.from([255,216,255,217])],{type:'image/jpeg'}),'guest.jpg');const guestMediaResponse=await request('/api/property-media',{method:'POST',headers:{cookie:guestCookie},body:guestMediaData});assert.equal(guestMediaResponse.status,201);const guestMedia=(await guestMediaResponse.json()).item;
  const guestSale=await request('/api/urgent-sales',{method:'POST',headers:{cookie:guestCookie,'content-type':'application/json'},body:JSON.stringify({firstName:'Guest',lastName:'Owner',mobile:'09124444444',address:'Tehran district 13 test address',area:80,buildingAge:1400,expectedPrice:5000000000,mediaKeys:[guestMedia.key]})});assert.equal(guestSale.status,201);const guestSaleId=(await guestSale.json()).id;
  const guestOwner=await db.prepare("SELECT id,name FROM accounts WHERE mobile='09124444444'").first();assert.equal(guestOwner.name,'Guest Owner');assert.equal((await db.prepare('SELECT account_id FROM urgent_sale_requests WHERE id=?').bind(guestSaleId).first()).account_id,guestOwner.id);assert.equal((await db.prepare('SELECT urgent_sale_id FROM property_media WHERE object_key=?').bind(guestMedia.key).first()).urgent_sale_id,guestSaleId);
  for(const [index,role] of ['user','consultant','agency'].entries()){
   const id='qa-register-'+role,mobile='0912555555'+index,code='1234',hash=createHash('sha256').update(process.env.AUTH_SECRET+':'+id+':'+code).digest('hex');
   await db.prepare('INSERT INTO otp_challenges(id,mobile,role,code_hash,attempts,expires_at,created_at) VALUES (?,?,?,?,0,?,?)').bind(id,mobile,role,hash,Date.now()+300000,Date.now()).run();
   const response=await request('/api/auth/verify-otp',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({challengeId:id,mobile,role,mode:'register',code,surface:'app'})});
   assert.equal(response.status,200,await response.clone().text());const result=await response.json();assert.equal(result.status,role==='agency'?'pending':'active');if(role!=='agency')assert.equal(result.destination,'/app');
  }
  for(const path of ['/api/auth/request-otp','/api/auth/password-login']){
   const malformed=await request(path,{method:'POST',headers:{'content-type':'application/json'},body:'{'});assert.equal(malformed.status,400,`${path} rejects malformed JSON`);await malformed.arrayBuffer();
  }
  for(const payload of ['{','null','[]',JSON.stringify({mobile:1234}),JSON.stringify({mobile:'09120000001',challengeId:'x',role:'constructor',mode:'login',code:'1234'})]){
   const r=await request('/api/auth/verify-otp',{method:'POST',headers:{'content-type':'application/json'},body:payload});assert.equal(r.status,400);await r.arrayBuffer();
  }
  await seedOtp('race','09120000001');
  const raced=await Promise.all([verify('race','09120000001'),verify('race','09120000001')]);
  assert.deepEqual(raced.map(r=>r.status).sort(),[200,400],'OTP must issue only one session');
  assert.equal(raced.filter(r=>r.headers.has('set-cookie')).length,1);
  await Promise.all(raced.map(r=>r.arrayBuffer()));
  await seedOtp('persian-digits','09120000001');
  const persianDigits=await verify('persian-digits','۰۹۱۲۰۰۰۰۰۰۱','۱۲۳۴');assert.equal(persianDigits.status,200);await persianDigits.arrayBuffer();
  const replay=await verify('race','09120000001');assert.equal(replay.status,400);assert.equal(replay.headers.has('set-cookie'),false);await replay.arrayBuffer();
  await seedOtp('wrong-attempts','09122222222');
  const wrong=await Promise.all(Array.from({length:5},()=>verify('wrong-attempts','09122222222','0000')));
  await Promise.all(wrong.map(r=>r.arrayBuffer()));
  const attemptCount=await db.prepare("SELECT attempts FROM otp_challenges WHERE id='wrong-attempts'").first();assert.equal(attemptCount.attempts,5);
  const locked=await verify('wrong-attempts','09122222222');assert.equal(locked.status,429);await locked.arrayBuffer();
  await seedOtp('expired','09123333333',Date.now()-1000);
  const expired=await verify('expired','09123333333');assert.equal(expired.status,400);await expired.arrayBuffer();
  await db.prepare("UPDATE accounts SET status='suspended' WHERE id='user'").run();
  await seedOtp('blocked','09120000001');
  const blocked=await verify('blocked','09120000001');assert.equal(blocked.status,403);assert.equal(blocked.headers.has('set-cookie'),false);await blocked.arrayBuffer();
 }finally{server.closeAllConnections();await new Promise(resolve=>server.close(resolve));db.close();}
 // The imported production bundle owns a SQLite handle until process exit.
 // Temporary fixture directory is intentionally retained for failure inspection.
});
