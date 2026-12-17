import test from 'node:test';
import assert from 'node:assert/strict';
import {webcrypto} from 'node:crypto';
import {createMemoryStorage,createAuthStorage,createPlannerAuth,usernameAlias,cloudImportChoices,prepareCloudImport,copyCloudImport} from '../js/supabase-auth.js';
import {createLocalAccount} from '../js/accounts.js';
const config={projectUrl:'https://testproject.supabase.co',publishableKey:'sb_publishable_test',siteUrl:'https://n-melt.github.io/meal-plan/',aliasDomain:'n-melt.github.io',minPasswordLength:6};
const makeUser=(id,name,guest=false)=>({id,user_metadata:{username:name},is_anonymous:guest});
function fakeSdk(){
 const users=new Map();let n=0;
 const calls=[];
 const createClient=(url,key,{auth:{storage,storageKey}})=>{
  const get=()=>JSON.parse(storage.getItem(storageKey)||'null');
  const session=user=>({user,access_token:'test-access',refresh_token:'test-refresh'});
  const accept=user=>{const s=session(user);storage.setItem(storageKey,JSON.stringify(s));return {data:{user,session:s},error:null};};
  const deny=(code,message)=>({data:{user:null,session:null},error:{code,message}});
  return {auth:{
   signUp:async args=>{calls.push(args);if(users.has(args.email))return deny('user_already_exists','Already registered');const u=makeUser('user-'+(++n),args.options.data.username);users.set(args.email,{user:u,password:args.password});return accept(u);},
   signInWithPassword:async args=>{calls.push(args);const record=users.get(args.email);return record?.password===args.password?accept(record.user):deny('invalid_credentials','Invalid');},
   signInAnonymously:async()=>accept(makeUser('guest-'+(++n),'',true)),
   getSession:async()=>({data:{session:get()},error:null}),
   getUser:async()=>({data:{user:get()?.user},error:null}),
   signOut:async()=>{storage.removeItem(storageKey);return {error:null};},
   onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}})
  }};
 };
 return {createClient,calls};
}
const env=()=>{const persistent=createMemoryStorage(),tab=createMemoryStorage(),sdk=fakeSdk();return {persistent,tab,sdk,client:(newTab=tab)=>createPlannerAuth(config,{persistent,tab:newTab,crypto:webcrypto,createClient:sdk.createClient})};};

test('username aliases are stable, case-insensitive, and email is not required from users',async()=>{
 const alias=await usernameAlias('Élodie','n-melt.github.io',webcrypto);
 assert.equal(alias,await usernameAlias('éLODIE','n-melt.github.io',webcrypto));
 assert.match(alias,/^[a-f0-9]{64}@n-melt\.github\.io$/);
 assert.notEqual(alias,await usernameAlias('Elodie','n-melt.github.io',webcrypto));
 await assert.rejects(usernameAlias('a@b','n-melt.github.io',webcrypto),/3–40/);
});
test('signup, duplicate, login, server user metadata, and six-character minimum',async()=>{
 const {client,sdk}=env(),auth=client();
 await assert.rejects(auth.signUp('Alice','12345'),/at least 6/);
 const a=await auth.signUp('Alice','123456');assert.equal(a.name,'Alice');assert.equal(a.anonymous,false);assert.equal(sdk.calls[0].password,'123456');
 await auth.signOut();await assert.rejects(auth.signUp('ALICE','123456'),/already in use/);
 await assert.rejects(auth.signIn('alice','wrong'),/Incorrect/);
 assert.deepEqual(await auth.signIn('aLiCe','123456'),a);
});
test('remembered session survives a new tab; temporary login restores only in the same tab',async()=>{
 const {client,persistent,tab}=env();let auth=client();const a=await auth.signUp('Alice','123456',true);
 assert.ok(persistent.getItem(auth.storageKey));assert.equal(tab.getItem(auth.storageKey),null);
 assert.deepEqual(await client(createMemoryStorage()).restore(),a);
 await auth.signOut();assert.equal(await client(createMemoryStorage()).restore(),null);
 await auth.signIn('Alice','123456',false);assert.ok(tab.getItem(auth.storageKey));assert.equal(persistent.getItem(auth.storageKey),null);
 assert.deepEqual(await client().restore(),a);assert.equal(await client(createMemoryStorage()).restore(),null);
});
test('guest tokens never enter disk-backed storage and never restore',async()=>{
 const {client,persistent,tab}=env(),auth=client(),a=await auth.guest();assert.equal(a.anonymous,true);
 assert.equal(auth.storage.mode,'guest');assert.equal(persistent.getItem(auth.storageKey),null);assert.equal(tab.getItem(auth.storageKey),null);
 assert.equal(await client().restore(),null);assert.equal(await client(createMemoryStorage()).restore(),null);
 await auth.signOut();assert.equal(auth.storage.userId(),null);
});
test('placeholder or wrong service URL fails closed',()=>{
 const {persistent,tab,sdk}=env();const options={persistent,tab,createClient:sdk.createClient};
 assert.throws(()=>createPlannerAuth({...config,projectUrl:'https://YOUR_PROJECT_REF.supabase.co'},options),/Project URL/);
 assert.throws(()=>createPlannerAuth({...config,projectUrl:config.siteUrl},options),/Supabase Project URL/);
});
test('legacy v4.5.5 migration requires matching old credentials, copies without overwriting or deleting',async()=>{
 const storage=createMemoryStorage();const old=await createLocalAccount('Alice','old-pass',{storage,crypto:webcrypto});
 storage.setItem('recipePlanner:v1:37201:'+old.id,'{"selected":["R001"]}');
 storage.setItem('recipePlanner:v1:37202:'+old.id,'{"selected":["R002"]}');
 storage.setItem('recipePlanner:context:'+old.id,JSON.stringify({zip:'37201',household:old.id}));
 storage.setItem('recipePlanner:personal:v1:edits:'+old.id,'{"methods":{"R001":"Edited"}}');
 const choice=cloudImportChoices(storage).find(p=>p.value==='local:'+old.id);
 await assert.rejects(prepareCloudImport(choice.value,'Alice','wrong',storage),/original username and password/);
 const src=await prepareCloudImport(choice.value,'Alice','old-pass',storage),account={id:'remote-uuid',anonymous:false};
 storage.setItem('recipePlanner:v1:37202:'+account.id,'{"selected":["NEW"]}');
 copyCloudImport(src,account,storage);
 assert.equal(storage.getItem('recipePlanner:v1:37201:'+account.id),storage.getItem('recipePlanner:v1:37201:'+old.id));
 assert.equal(storage.getItem('recipePlanner:v1:37202:'+account.id),'{"selected":["NEW"]}');
 assert.equal(JSON.parse(storage.getItem('recipePlanner:context:'+account.id)).household,account.id);
 assert.equal(storage.getItem('recipePlanner:personal:v1:edits:'+account.id),storage.getItem('recipePlanner:personal:v1:edits:'+old.id));
 assert.equal(cloudImportChoices(storage).some(p=>p.value===choice.value),false);
});
