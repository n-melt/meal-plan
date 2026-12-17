import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {webcrypto} from 'node:crypto';
import {createLocalAccount,verifyLocalAccount,localAccounts,saveLocalSession,readLocalSession,clearLocalSession,importableLegacyProfiles} from '../js/accounts.js';
import {readPersonalEdits,writePersonalEdits} from '../js/personal-edits.js';
import {mealNutrition} from '../js/nutrition.js';
function makeStorage(){const m=new Map();return {get length(){return m.size;},key:i=>[...m.keys()][i]??null,getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k)};}
const data=JSON.parse(fs.readFileSync(new URL('../data/recipes.json',import.meta.url)));
test('accounts use unique salts and hashes; case-insensitive usernames; wrong password rejected',async()=>{
 const storage=makeStorage(),options={storage,crypto:webcrypto};const a=await createLocalAccount('Alice','long-password',options),b=await createLocalAccount('Bob','long-password',options);
 assert.notEqual(a.id,b.id);assert.equal(a.name,'Alice');const raw=storage.getItem('recipePlanner:auth:v1:accounts'),records=JSON.parse(raw);
 assert.ok(!raw.includes('long-password'));assert.notEqual(records[0].salt,records[1].salt);assert.notEqual(records[0].hash,records[1].hash);assert.equal(records[0].iterations,600000);
 assert.deepEqual(await verifyLocalAccount('ALICE','long-password',options),a);await assert.rejects(verifyLocalAccount('Alice','incorrect',options),/Incorrect/);await assert.rejects(createLocalAccount('alice','another-password',options),/already in use/);await assert.rejects(createLocalAccount('Carol','short',options),/8 and 256/);
 await assert.rejects(createLocalAccount('Carol','long-password',{storage,crypto:{}}),/Web Crypto/);
});
test('remember me survives tab replacement, session-only login does not, logout clears both',async()=>{
 const storage=makeStorage(),session=makeStorage(),a=await createLocalAccount('Alice','long-password',{storage,crypto:webcrypto});
 saveLocalSession(a,true,{storage,session});assert.deepEqual(readLocalSession({storage,session:makeStorage()}),a);
 saveLocalSession(a,false,{storage,session});assert.deepEqual(readLocalSession({storage,session}),a);assert.equal(readLocalSession({storage,session:makeStorage()}),null);
 clearLocalSession({storage,session});assert.equal(readLocalSession({storage,session}),null);
});
test('legacy personal profiles copied once; shared plan copied only for first importing user',async()=>{
 const storage=makeStorage(),options={storage,crypto:webcrypto};const profiles={active:'p-legacy',profiles:[{id:'p-legacy',name:'Old cook'}]};
 storage.setItem('recipePlanner:personal:v1:profiles',JSON.stringify(profiles));storage.setItem('recipePlanner:v1:37201:default',JSON.stringify({selected:['R001']}));storage.setItem('recipePlanner:context',JSON.stringify({zip:'37201',household:'default'}));
 writePersonalEdits('p-legacy',{ingredients:{},methods:{R001:'personal instructions'},shopping:{}},storage);writePersonalEdits('default',{ingredients:{},methods:{R001:'default instructions'},shopping:{}},storage);
 assert.equal(importableLegacyProfiles(storage).find(p=>p.active).id,'p-legacy');const a=await createLocalAccount('Alice','long-password',{...options,legacyProfile:'p-legacy'}),b=await createLocalAccount('Bob','long-password',{...options,legacyProfile:'default'});
 assert.deepEqual(readPersonalEdits(a.id,storage).methods,{R001:'personal instructions'});assert.deepEqual(readPersonalEdits(b.id,storage).methods,{R001:'default instructions'});assert.equal(importableLegacyProfiles(storage).length,0);
 assert.equal(storage.getItem('recipePlanner:v1:37201:'+a.id),storage.getItem('recipePlanner:v1:37201:default'));assert.equal(storage.getItem('recipePlanner:v1:37201:'+b.id),null);assert.equal(JSON.parse(storage.getItem('recipePlanner:context:'+a.id)).zip,'37201');
 writePersonalEdits(a.id,{ingredients:{},methods:{R001:'changed again'},shopping:{}},storage);assert.equal(readPersonalEdits('p-legacy',storage).methods.R001,'personal instructions');assert.equal(readPersonalEdits(b.id,storage).methods.R001,'default instructions');assert.equal(localAccounts(storage).length,2);
});
test('macro pairs use the actual serving count and keep unknown values unavailable',()=>{
 const recipe=id=>data.recipes.find(r=>r.id===id),normal=mealNutrition(recipe('R001'),{},data.ingredients),double=mealNutrition(recipe('R001'),{R001:8},data.ingredients);
 assert.deepEqual(normal.perServing,[32,1,7,204]);assert.deepEqual(double.perServing,normal.perServing);assert.deepEqual(double.values,normal.values.map(v=>v*2));
 for(const r of data.recipes){const m=mealNutrition(r,{},data.ingredients);assert.equal(m.perServing.length,4);if(m.servings===null||m.kind==='Unavailable')assert.deepEqual(m.perServing,[null,null,null,null]);else m.perServing.forEach((v,i)=>assert.ok(Math.abs(v*m.servings-m.values[i])<1e-8));}
});
