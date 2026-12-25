// Client-side contract tests for migration 15. RPC is mocked, not a PostgreSQL integration test.
import test from 'node:test';
import assert from 'node:assert/strict';
import {plannerOperations,plannerZipRows,createPlannerSync} from '../js/supabase-sync.js';
import {clean} from '../js/preferences.js';
const id='11111111-1111-4111-8111-111111111111';
const account={id,name:'Household',anonymous:false};
const copy=x=>JSON.parse(JSON.stringify(x));
const memory=()=>{const m=new Map();return {get length(){return m.size;},key:i=>[...m.keys()][i]??null,getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k)};};
const rows=(selected,portions={})=>plannerZipRows(id,'',clean({selected,portions}));
function move(order,op){const out=order.filter(x=>x!==op.recipe_id);let at=out.indexOf(op.before_id);if(at<0)at=out.includes(op.after_id)?out.indexOf(op.after_id)+1:op.before_id||op.after_id?out.length:0;out.splice(at,0,op.recipe_id);return out;}
function permutations(a){if(!a.length)return [[]];return a.flatMap(x=>permutations(a.filter(y=>y!==x)).map(p=>[x,...p]));}

test('every permutation of five selected meals is expressible as anchored moves',()=>{
 const original=['A','B','C','D','E'];for(const wanted of permutations(original)){
  const ops=plannerOperations(rows(original),rows(wanted));assert.ok(ops.every(o=>o.kind==='move'));
  assert.deepEqual(ops.reduce(move,original),wanted);
 }
});
test('independent adds and removes do not emit stale position writes',()=>{
 const ops=plannerOperations(rows(['A','B','C']),rows(['B','C','D']));assert.equal(ops.length,2);assert.deepEqual(ops.map(o=>[o.before?.recipe_id??null,o.after?.recipe_id??null]),[['A',null],[null,'D']]);
 const reselect=plannerOperations(rows(['A'],{C:2,B:3}),rows(['A','B','C'],{C:2,B:3}));assert.deepEqual(reselect.map(o=>o.after.recipe_id),['B','C']);
});
test('explicit drag preserves unrelated insertions and undo requests are strict',()=>{
 const ops=plannerOperations(rows(['A','B','C']),rows(['B','A','C']),new Set(),{moved:'A',strict:true});assert.equal(ops.length,1);assert.equal(ops[0].recipe_id,'A');assert.equal(ops[0].strict,true);assert.deepEqual(move(['A','B','C','D'],ops[0]),['B','A','C','D']);
});
const tableKeys={profiles:['user_id'],preferences:['user_id','zip_code'],browse_filters:['user_id','zip_code'],favorites:['user_id','zip_code','recipe_id'],graveyard:['user_id','zip_code','recipe_id'],meal_selections:['user_id','zip_code','recipe_id'],meal_presets:['user_id','zip_code','preset_id'],preparation_transfers:['user_id','zip_code','ingredient_id'],shopping_checkmarks:['user_id','zip_code','check_id'],shopping_overrides:['user_id','plan_key','item_key'],recipe_ingredient_edits:['user_id','ingredient_id'],recipe_method_edits:['user_id','recipe_id'],custom_recipes:['user_id','recipe_id']};
function mock(){
 const data=new Map(),history=new Map();let count=0;const db={snapshots:0,refreshes:0,requests:[],failAfterCommit:false,rejectTable:null,offline:false,realtime:{setAuth:async()=>{}},channel(){return {on(){return this;},subscribe(){return this;}}},removeChannel:async()=>{},auth:{refreshSession:async()=>{db.refreshes++;return {data:{user:{id}}};}},from(){return {select(){return this;},eq(){return this;},order(){return this;},range(a,b){return Promise.resolve({data:[...history.values()].slice(a,b+1)});}};}};
 const k=(t,r)=>JSON.stringify([t,...tableKeys[t].map(f=>r[f])]);
 db.rpc=async(name,args)=>{if(db.offline)return {error:{message:'offline'}};if(name==='planner_sync_snapshot'){db.snapshots++;return {data:{rows:copy([...data.values()]),revision:count,history:[...history.values()].filter(r=>['merged','superseded','rejected','held'].includes(r.outcome)).length}};}
  assert.equal(name,'planner_apply_operation');db.requests.push(copy(args));const {p_id,p_operation:o}=args;let result=history.get(p_id);if(result)return {data:copy(result)};
  const r=o.after||o.before;let before=null,after=null,outcome='applied',detail='';
  if(o.kind==='hold'){outcome='held';detail='Dependency failed';}
  else if(db.rejectTable===o.table){outcome='rejected';detail='23514: check constraint';}
  else if(o.kind==='move'){const matches=[...data.values()].filter(e=>e.table==='meal_selections'&&e.row.zip_code===o.zip_code&&e.row.selected).sort((a,b)=>a.row.selected_position-b.row.selected_position);before=matches.map(e=>e.row.recipe_id);if(o.strict&&JSON.stringify(before)!==JSON.stringify(o.base_order)){outcome='superseded';after=before;}else{after=move(before,o);for(const [i,rid] of after.entries())matches.find(e=>e.row.recipe_id===rid).row.selected_position=i;}}
  else {const key=k(o.table,r),current=data.get(key)?.row??null;before=copy(current);if(o.strict&&JSON.stringify(current)!==JSON.stringify(o.before)&&!(o.virtual&&!current)){outcome='superseded';after=current;}
   else if(!o.after){data.delete(key);}
   else if(!current){after=copy(o.after);if(o.table==='meal_selections'&&after.selected)after.selected_position=[...data.values()].filter(e=>e.table==='meal_selections'&&e.row.zip_code===after.zip_code&&e.row.selected).length;data.set(key,{table:o.table,row:after});}
   else{after=copy(current);for(const [f,v] of Object.entries(o.after))if(JSON.stringify(v)!==JSON.stringify(o.before?.[f]))after[f]=v;data.set(key,{table:o.table,row:after});outcome='merged';}}
  result={operation_id:p_id,server_revision:++count,revision:count,operation:copy(o),outcome,detail,previous:before,result:after};history.set(p_id,copy(result));if(db.failAfterCommit){db.failAfterCommit=false;return {error:{message:'response lost'}};}return {data:copy(result)};
 };return db;
}
const show=(s,z='')=>{const x=s.snapshot(z);s.showZip(z,x.state);s.showPersonal(x.personal);s.showProfile(x.profile);return x;};
const client=(db,storage=memory(),onStatus=()=>{})=>createPlannerSync({db,storage,account,initialZip:'37201',allowedZips:['37201'],onStatus});
test('one snapshot for initialized login; independent devices add meals and force refresh',async()=>{
 const db=mock(),a=client(db),b=client(db);try{await a.start();const n=db.snapshots;await b.start();assert.equal(db.snapshots-n,1);const x=show(a),y=show(b);x.state.selected=['A'];y.state.selected=['B'];a.saveZip('',x.state);b.saveZip('',y.state);await a.refresh();await b.refresh();await a.forceSync();assert.equal(db.refreshes,1);assert.deepEqual(a.snapshot('').state.selected,['A','B']);}finally{await a.stop();await b.stop();}
});
test('lost response retains journal and retries same operation ID after reload',async()=>{
 const db=mock(),storage=memory();let a=client(db,storage);try{await a.start();const x=show(a);x.state.selected=['A'];a.saveZip('',x.state);db.failAfterCommit=true;await assert.rejects(a.refresh(),/response lost/);assert.equal(a.pending,1);const request=db.requests.at(-1);await a.stop();a=client(db,storage);await a.start();assert.equal(a.pending,0);assert.equal(db.requests.at(-1).p_id,request.p_id);assert.deepEqual(a.snapshot('').state.selected,['A']);}finally{await a.stop();}
});
test('rejected operation does not block unrelated queued operations; recovery is exported',async()=>{
 const db=mock(),a=client(db);try{await a.start();const x=show(a);x.personal.methods.A='Bad';db.rejectTable='recipe_method_edits';a.savePersonal(x.personal);x.state.favorites=['B'];a.saveZip('',x.state);await a.refresh();assert.equal(a.pending,0);assert.deepEqual(a.snapshot('').state.favorites,['B']);assert.ok(a.recover().some(r=>r.value.kind==='rejected-operation'));assert.ok((await a.cloudRecovery()).some(r=>r.outcome==='rejected'));}finally{await a.stop();}
});
test('dependent operation remains held after a lost response, including across restart',async()=>{
 const db=mock(),storage=memory();let a=client(db,storage);try{await a.start();let x=show(a);db.rejectTable='recipe_method_edits';x.personal.methods.A='First';a.savePersonal(x.personal);x.personal.methods.A='Second';a.savePersonal(x.personal);const rpc=db.rpc;db.rpc=async(name,args)=>{if(name==='planner_apply_operation'&&args.p_operation.kind==='hold')db.failAfterCommit=true;return rpc(name,args);};await assert.rejects(a.refresh(),/response lost/);const last=db.requests.at(-1);assert.equal(last.p_operation.kind,'hold');await a.stop();db.rpc=rpc;a=client(db,storage);await a.start();assert.equal(db.requests.at(-1).p_id,last.p_id);assert.equal(a.pending,0);assert.equal(a.snapshot('').personal.methods.A,undefined);}finally{await a.stop();}
});
test('repair backs up pending journal and reloads cloud without submitting edits',async()=>{
 const db=mock(),a=client(db);try{await a.start();const x=show(a);x.state.selected=['A'];a.saveZip('',x.state);const n=db.requests.length;await a.repair();assert.equal(db.requests.length,n);assert.equal(a.pending,0);assert.deepEqual(a.snapshot('').state.selected,[]);assert.ok(a.recover().some(r=>r.value.kind==='repair-backup'&&r.value.pending.length===1));}finally{await a.stop();}
});
