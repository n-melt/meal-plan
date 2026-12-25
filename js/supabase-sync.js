// Meal Planner 4.5.7: RLS-protected per-account synchronization.
// Reuse the existing Supabase Auth client. Never call this for a guest.
import {clean,read,last} from './preferences.js';
import {readPersonalEdits} from './personal-edits.js';
// Reuse the existing exported parser without requiring a new export in personal-edits.js.
const syncCleanPersonal=input=>readPersonalEdits('sync-validation',{getItem:()=>JSON.stringify(input)});

const syncTables={profiles:['user_id'],preferences:['user_id','zip_code'],favorites:['user_id','zip_code','recipe_id'],graveyard:['user_id','zip_code','recipe_id'],meal_selections:['user_id','zip_code','recipe_id'],meal_presets:['user_id','zip_code','preset_id'],preparation_transfers:['user_id','zip_code','ingredient_id'],shopping_checkmarks:['user_id','zip_code','check_id'],shopping_overrides:['user_id','plan_key','item_key'],recipe_ingredient_edits:['user_id','ingredient_id'],recipe_method_edits:['user_id','recipe_id'],custom_recipes:['user_id','recipe_id'],browse_filters:['user_id','zip_code']};
const syncCopy=x=>JSON.parse(JSON.stringify(x));
function syncCanonical(x){if(Array.isArray(x))return x.map(syncCanonical);if(x&&typeof x==='object')return Object.fromEntries(Object.keys(x).sort().map(k=>[k,syncCanonical(x[k])]));return x;}
export const syncEqual=(a,b)=>JSON.stringify(syncCanonical(a))===JSON.stringify(syncCanonical(b));
const syncKey=(table,row)=>JSON.stringify([table,...syncTables[table].map(k=>row[k])]);
function syncValues(row){if(!row)return null;const {created_at,updated_at,revision,plan_hash,...values}=row;return values;}
const syncMap=entries=>new Map(entries.map(({table,row})=>[syncKey(table,row),{table,row}]));
const syncOrder=(a,b)=>a.position-b.position||JSON.stringify(a).localeCompare(JSON.stringify(b));
const syncZip=z=>typeof z==='string'&&(/^[0-9]{5}$/.test(z)||z==='');
export function plannerZipRows(user_id,zip_code,input){
 const s=clean(input),rows=[],add=(table,values)=>rows.push({table,row:{user_id,zip_code,...values}});
 add('preferences',{theme:s.theme,stores:s.stores,group_by_store:s.groupByStore,show_prices:s.showPrices,keep_awake:s.keepAwake,checked_to_bottom:s.checkedToBottom,meal_tree:s.mealTree});
 add('browse_filters',{tags:s.tags,search:s.search,starred_only:s.starredOnly});
 for(const table of ['favorites','graveyard'])s[table].forEach((recipe_id,position)=>add(table,{recipe_id,position}));
 const positions=new Map(s.selected.map((id,i)=>[id,i]));
 for(const recipe_id of new Set([...s.selected,...Object.keys(s.portions)]))add('meal_selections',{recipe_id,selected:positions.has(recipe_id),selected_position:positions.get(recipe_id)??null,portion:s.portions[recipe_id]??null});
 s.mealSets.forEach((p,position)=>add('meal_presets',{preset_id:p.id,name:p.name,position,selected_recipe_ids:p.selected,portions:p.portions,prep_transfers:p.prepTransfers}));
 s.prepTransfers.forEach((p,position)=>add('preparation_transfers',{ingredient_id:p.ingredientId,edge_id:p.edgeId,position}));
 for(const [check_id,is_checked] of Object.entries(s.checked))add('shopping_checkmarks',{check_id,is_checked});
 return rows;
}
export function plannerPersonalRows(user_id,input){
 const e=syncCleanPersonal(input),rows=[],add=(table,values)=>rows.push({table,row:{user_id,...values}});
 for(const [ingredient_id,v] of Object.entries(e.ingredients))add('recipe_ingredient_edits',{ingredient_id,quantity:v.quantity,quantity_max:v.quantityMax,unit:v.unit});
 for(const [recipe_id,method] of Object.entries(e.methods))add('recipe_method_edits',{recipe_id,method});
 for(const [recipe_id,definition] of Object.entries(e.customRecipes||{}))add('custom_recipes',{recipe_id,definition});
 for(const [plan_key,items] of Object.entries(e.shopping))for(const [item_key,v] of Object.entries(items))add('shopping_overrides',{plan_key,item_key,quantity:v.quantity,unit:v.unit});
 return rows;
}
export function plannerDecode(entries,zip){
 const all=t=>entries.filter(x=>x.table===t).map(x=>x.row), scoped=t=>all(t).filter(r=>r.zip_code===zip),p=scoped('preferences')[0],f=scoped('browse_filters')[0];
 const m=scoped('meal_selections');
 const state=clean({...p&&{theme:p.theme,stores:p.stores,groupByStore:p.group_by_store,showPrices:p.show_prices,keepAwake:p.keep_awake,checkedToBottom:p.checked_to_bottom,mealTree:p.meal_tree},...f&&{tags:f.tags,search:f.search,starredOnly:f.starred_only},favorites:scoped('favorites').sort(syncOrder).map(r=>r.recipe_id),graveyard:scoped('graveyard').sort(syncOrder).map(r=>r.recipe_id),selected:m.filter(r=>r.selected).sort((a,b)=>a.selected_position-b.selected_position||a.recipe_id.localeCompare(b.recipe_id)).map(r=>r.recipe_id),portions:Object.fromEntries(m.filter(r=>r.portion!==null).map(r=>[r.recipe_id,r.portion])),mealSets:scoped('meal_presets').sort(syncOrder).map(r=>({id:r.preset_id,name:r.name,selected:r.selected_recipe_ids,portions:r.portions,prepTransfers:r.prep_transfers})),prepTransfers:scoped('preparation_transfers').sort(syncOrder).map(r=>({ingredientId:r.ingredient_id,edgeId:r.edge_id})),checked:Object.fromEntries(scoped('shopping_checkmarks').map(r=>[r.check_id,r.is_checked]))});
 const plans=new Map();for(const r of all('shopping_overrides')){if(!plans.has(r.plan_key))plans.set(r.plan_key,[]);plans.get(r.plan_key).push([r.item_key,{quantity:r.quantity,unit:r.unit}]);}
 const personal=syncCleanPersonal({ingredients:Object.fromEntries(all('recipe_ingredient_edits').map(r=>[r.ingredient_id,{quantity:r.quantity,quantityMax:r.quantity_max,unit:r.unit}])),methods:Object.fromEntries(all('recipe_method_edits').map(r=>[r.recipe_id,r.method])),customRecipes:Object.fromEntries(all('custom_recipes').map(r=>[r.recipe_id,r.definition])),shopping:Object.fromEntries([...plans].map(([k,v])=>[k,Object.fromEntries(v)]))});
 return {state,personal,profile:all('profiles')[0]||null};
}
// Diff only the UI snapshot that the user actually saw, not the newest server snapshot.
export function plannerDiff(previous,next,virtual=new Set()){
 const a=syncMap(previous),b=syncMap(next),ops=[];
 for(const key of new Set([...a.keys(),...b.keys()])){
  const old=a.get(key),now=b.get(key);if(syncEqual(old?.row??null,now?.row??null))continue;
  ops.push({table:(now||old).table,before:virtual.has(key)?null:old?.row??null,after:now?.row??null});
 }return ops;
}
// Three-way merge. Changes to disjoint fields of an existing row can coexist.
// A conflicting row is left intact remotely and the original local operation is archived.
export function plannerMerge(op,remote){
 const before=op.before,after=op.after,current=syncValues(remote);
 if(syncEqual(current,after))return {kind:'done'};
 if(syncEqual(current,before))return {kind:after?(current?'update':'insert'):'delete',row:after};
 if(!before||!after||!current)return {kind:'conflict'};
 const patch={};for(const k of Object.keys(after))if(!syncEqual(before[k],after[k])){
  if(!syncEqual(current[k],before[k])&&!syncEqual(current[k],after[k]))return {kind:'conflict'};
  patch[k]=after[k];
 }
 const row={...current,...patch};return syncEqual(row,current)?{kind:'done'}:{kind:'update',row};
}
function syncThrow(result){if(result.error)throw Object.assign(Error(result.error.message||'Database request failed'),{code:result.error.code});return result.data;}
function syncFilter(q,table,row){for(const k of syncTables[table]){
 // Shopping lookups use the indexed SHA-256 hash, not a potentially long plan key.
 if(k==='plan_key'&&row.plan_hash)q=q.eq('plan_hash',row.plan_hash);else q=q.eq(k,row[k]);
 }return q;}
async function syncLookup(db,op){const key=op.after||op.before;let lookup=key;
 if(op.table==='shopping_overrides'){
  const hash=await globalThis.crypto.subtle.digest('SHA-256',new TextEncoder().encode(key.plan_key));
  lookup={...key,plan_hash:Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('')};
 }
 const row=syncThrow(await syncFilter(db.from(op.table).select('*'),op.table,lookup).maybeSingle());
 if(row&&op.table==='shopping_overrides'&&row.plan_key!==key.plan_key)throw Error('Shopping plan key mismatch.');return row;
}
async function syncApply(db,op){
 for(let attempt=0;attempt<5;attempt++){
  const current=await syncLookup(db,op),decision=plannerMerge(op,current);
  if(decision.kind==='done'||decision.kind==='conflict')return {decision,current};
  if(decision.kind==='insert'){
   const r=await db.from(op.table).insert(decision.row).select('*').single();
   if(r.error?.code==='23505')continue;syncThrow(r);return {decision,current:r.data};
  }
  let q=decision.kind==='delete'?db.from(op.table).delete():db.from(op.table).update(decision.row);
  const r=syncThrow(await syncFilter(q,op.table,current).eq('revision',current.revision).eq('updated_at',current.updated_at).select('*').maybeSingle());
  if(r)return {decision,current:decision.kind==='delete'?null:r};
 }
 throw Error('The record changed repeatedly. Synchronization will retry.');
}
async function syncFetchAll(db,id,capabilities){
 const pages=await Promise.all(Object.entries(syncTables).map(async([table,keys])=>{
  const rows=[];let offset=0;
  for(;;){let q=db.from(table).select('*').eq('user_id',id);for(const k of keys)q=q.order(k==='plan_key'?'plan_hash':k);const result=await q.range(offset,offset+499);if(table==='custom_recipes'&&['42P01','PGRST205'].includes(result.error?.code)&&capabilities.customRecipes!==true){capabilities.customRecipes=false;return [];}const page=syncThrow(result);if(table==='custom_recipes')capabilities.customRecipes=true;if(!page.length)break;rows.push(...page);offset+=page.length;}
  return rows.map(row=>({table,row}));
 }));return pages.flat();
}
// The v1 browser journal is retained, so pending edits survive upgrades.
// The new server accepts unique operation IDs, not device timestamps.
export function plannerOperations(previous,next,virtual=new Set(),options={}){
 const ops=plannerDiff(previous,next);const order=entries=>entries.filter(e=>e.table==='meal_selections'&&e.row.selected).sort((a,b)=>a.row.selected_position-b.row.selected_position||a.row.recipe_id.localeCompare(b.row.recipe_id)).map(e=>e.row.recipe_id);
 const oldOrder=order(previous),wanted=order(next),nextSet=new Set(wanted),oldSet=new Set(oldOrder);
 const result=[];
 for(const op of ops){
  const row=op.after||op.before,key=syncKey(op.table,row);
  // A UI default is a virtual base, not an unconditional insert over another device's preference.
  if(virtual.has(key))op.virtual=true;
  if(options.strict)op.strict=true;
  if(op.table==='meal_selections'&&op.before?.selected&&op.after?.selected){op.after={...op.after,selected_position:op.before.selected_position};if(syncEqual(op.before,op.after))continue;}
  result.push(op);
 }
 const added=result.filter(o=>o.table==='meal_selections'&&o.after?.selected&&!o.before?.selected).sort((a,b)=>a.after.selected_position-b.after.selected_position);
 let addedIndex=0;for(let i=0;i<result.length;i++)if(result[i].table==='meal_selections'&&result[i].after?.selected&&!result[i].before?.selected)result[i]=added[addedIndex++];
 // Selection additions append on the server. Reordering is a distinct anchored
 // intent, so a concurrent insert or move of an unrelated meal is not erased.
 let work=[...oldOrder.filter(id=>nextSet.has(id)),...wanted.filter(id=>!oldSet.has(id))];
 const scope=next.find(e=>e.table==='meal_selections')?.row||previous.find(e=>e.table==='meal_selections')?.row;
 if(scope&&!syncEqual(work,wanted)){
  // Keep a longest common subsequence; an explicit dragged ID is preferred.
  const n=work.length,m=wanted.length,dp=Array.from({length:n+1},()=>new Uint16Array(m+1));
  for(let a=n-1;a>=0;a--)for(let b=m-1;b>=0;b--)dp[a][b]=work[a]===wanted[b]?1+dp[a+1][b+1]:Math.max(dp[a+1][b],dp[a][b+1]);
  const keep=new Set();let a=0,b=0;while(a<n&&b<m){if(work[a]===wanted[b]){keep.add(work[a]);a++;b++;}else if(dp[a+1][b]>=dp[a][b+1])a++;else b++;}
  if(options.moved&&wanted.includes(options.moved)&&syncEqual(work.filter(id=>id!==options.moved),wanted.filter(id=>id!==options.moved))){keep.clear();wanted.filter(id=>id!==options.moved).forEach(id=>keep.add(id));}
  for(let j=wanted.length-1;j>=0;j--){const id=wanted[j];if(keep.has(id))continue;const before=wanted[j+1]||null;
   const base=[...work];work=work.filter(x=>x!==id);const after=before?(wanted[j-1]||null):(work.at(-1)||null);let at=before?work.indexOf(before):work.length;if(at<0)at=after&&work.includes(after)?work.indexOf(after)+1:0;work.splice(at,0,id);
   if(syncEqual(base,work))continue;
   result.push({table:'meal_selections',kind:'move',user_id:scope.user_id,zip_code:scope.zip_code,recipe_id:id,before_id:before,after_id:after,base_order:base,...options.strict&&{strict:true}});
  }
 }
 return result;
}
function opIdentity(op){return op.kind==='move'?JSON.stringify(['meal_selections',op.user_id,op.zip_code,op.recipe_id]):syncKey(op.table,op.after||op.before);}
function opOwner(op){return op.kind==='move'?op.user_id:(op.after||op.before)?.user_id;}
function opScope(op){const r=op.after||op.before||op;return r.zip_code;}
function opReferences(op,recipeId){const r=op.after||op.before||op;return r.recipe_id===recipeId||(typeof r.ingredient_id==='string'&&r.ingredient_id.startsWith(recipeId+':'))||(Array.isArray(r.selected_recipe_ids)&&r.selected_recipe_ids.includes(recipeId))||(typeof r.plan_key==='string'&&r.plan_key.includes(JSON.stringify(recipeId)))||(typeof r.edge_id==='string'&&r.edge_id.split('>').includes(recipeId));}
function dependentOperation(op,failed){return failed.some(f=>{if(syncEqual(op,f))return false;if(opIdentity(op)===opIdentity(f))return true;if(f.table==='custom_recipes')return opReferences(op,(f.after||f.before).recipe_id);if(op.kind==='move'&&f.table==='meal_selections'&&opScope(op)===opScope(f))return true;return false;});}
async function operationHash(key,op){const hash=await globalThis.crypto.subtle.digest('SHA-256',new TextEncoder().encode(key+'\n'+JSON.stringify(syncCanonical(op))));return Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('');}
export function createPlannerSync({db,account,storage=globalThis.localStorage,onStatus=()=>{},onRemote=()=>{},confirmImport=()=>false,initialZip='',allowedZips=[]}){
 if(account.anonymous)throw Error('Guest data cannot be synchronized.');
 const id=account.id,prefix='recipePlanner:sync:v1:'+encodeURIComponent(id)+':',journalPrefix=prefix+'op:',archivePrefix=prefix+'recovery:',validZips=new Set([...allowedZips,'']),keys=()=>Array.from({length:storage.length},(_,i)=>storage.key(i)).filter(Boolean),unique=()=>globalThis.crypto.randomUUID();
 const readJson=k=>{const raw=storage.getItem(k);try{return JSON.parse(raw||'null');}catch{return {invalidJournal:true,raw};}};
 const capabilities={customRecipes:null,transactional:null};
 let device=storage.getItem(prefix+'device');if(!device){device=unique();storage.setItem(prefix+'device',device);}
 let rows=[],baselines=new Map(),virtuals=new Map(),closed=false,running=null,timer=null,poll=null,channel=null,started=false,dirty=0,lastError='',sequence=0,cloudHistory=0,serverRevision=0,repairing=false;
 const archive=(kind,value,key=unique())=>storage.setItem(archivePrefix+key,JSON.stringify({kind,at:new Date().toISOString(),...value}));
 const queued=()=>keys().filter(k=>k.startsWith(journalPrefix)).sort().map(k=>[k,readJson(k)]).filter(([,v])=>v!==null);
 const pendingCount=()=>queued().reduce((n,[,ops])=>n+(Array.isArray(ops)?ops.length:1),0);
 const status=()=>{const archives=keys().filter(k=>k.startsWith(archivePrefix));const issue=archives.map(readJson).filter(x=>x?.detail).sort((a,b)=>String(b.at).localeCompare(String(a.at)))[0];onStatus({issue:issue?`${issue.operation?.table||'Sync'}: ${issue.detail}`.slice(0,400):'',pending:pendingCount(),recovery:archives.length,conflicts:archives.filter(k=>!k.endsWith('initial-browser-backup')).length,cloudHistory,serverRevision,legacy:capabilities.transactional===false,error:lastError,running:!!running||repairing});};
 function enqueue(ops){if(!ops.length)return;const key=journalPrefix+String(Date.now()).padStart(16,'0')+'-'+String(sequence++).padStart(8,'0')+'-'+unique();storage.setItem(key,JSON.stringify(capabilities.transactional?ops.map(op=>({...op,protocol:2})):ops));dirty++;schedule();status();}
 function displayBaseline(scope,entries){baselines.set(scope,syncCopy(entries));const known=syncMap(rows);virtuals.set(scope,new Set(entries.filter(e=>!known.has(syncKey(e.table,e.row))).map(e=>syncKey(e.table,e.row))));}
 function capture(scope,next,options={}){if(closed||repairing)throw Error('Synchronization is temporarily unavailable.');const old=baselines.get(scope)||[],v=virtuals.get(scope)||new Set();const ops=capabilities.transactional?plannerOperations(old,next,v,options):plannerDiff(old,next,v);enqueue(ops);const changed=new Set(ops.map(opIdentity));baselines.set(scope,syncCopy(next));virtuals.set(scope,new Set([...v].filter(k=>!changed.has(k))));}
 function localSnapshot(){const suffix=':'+encodeURIComponent(id),zips=new Set();for(const k of keys())if(k.startsWith('recipePlanner:v1:')&&k.endsWith(suffix)){const z=decodeURIComponent(k.slice('recipePlanner:v1:'.length,-suffix.length));if(syncZip(z)||z==='unpriced')zips.add(z==='unpriced'?'':z);}
  const personal=readPersonalEdits(id,storage),context=last(id,storage),states=Object.fromEntries([...zips].map(z=>[z,read(z,id,storage)]));return {states,personal,context};}
 function localEntries(local){return [...Object.entries(local.states).flatMap(([z,s])=>plannerZipRows(id,z,s)),...plannerPersonalRows(id,local.personal)];}
 function schedule(delay=300){if(closed||!started||repairing)return;clearTimeout(timer);timer=setTimeout(()=>{refresh().catch(()=>{});},delay);}
 async function fetchAll(){
  if(typeof db.rpc==='function'&&capabilities.transactional!==false){const response=await db.rpc('planner_sync_snapshot');
   if(['PGRST202','42883'].includes(response.error?.code)&&capabilities.transactional!==true)capabilities.transactional=false;
   else{const data=syncThrow(response);if(!Array.isArray(data?.rows)||data.rows.some(e=>!syncTables[e.table]||e.row?.user_id!==id))throw Error('Invalid account snapshot.');capabilities.transactional=true;capabilities.customRecipes=true;cloudHistory=Number(data.history)||0;serverRevision=Number(data.revision)||0;return data.rows;}
  }else if(typeof db.rpc!=='function')capabilities.transactional=false;
  return syncFetchAll(db,id,capabilities);
 }
 async function applyOperation(key,op,held=false){
  if(capabilities.transactional){const operation=held?{table:op.table,kind:'hold',original:op}:op;const p_id=await operationHash(key,operation);const result=syncThrow(await db.rpc('planner_apply_operation',{p_id,p_device:device,p_operation:operation}));if(!['applied','merged','superseded','no_change','rejected','held'].includes(result?.outcome))throw Error('Unrecognized synchronization response.');return result;}
  if(held)return {outcome:'held',detail:'Dependency failed; retained in recovery'};
  if(op.kind==='move')throw Error('Apply migration 15 before synchronizing the new cooking order.');
  const result=await syncApply(db,op);return {outcome:result.decision.kind==='conflict'?'superseded':'applied',previous:result.current,result:result.current};
 }
 async function drain(){
  // Serialize same-browser tabs and deduplicate ambiguous network retries on the server.
  const work=async()=>{for(const [key] of queued()){
   const failed=recover().filter(x=>x.value?.blockingKeys?.includes(key)&&x.value.operation).map(x=>x.value.operation);
   let ops=readJson(key);if(ops===null)continue;
   if(!Array.isArray(ops)){archive('invalid-journal',{key,raw:storage.getItem(key)});storage.removeItem(key);continue;}
   while(ops.length&&!closed){const saved=ops[0],op=saved?.heldOperation||saved;
    if(!op||!Object.hasOwn(syncTables,op.table)||opOwner(op)!==id){archive('invalid-operation',{operation:op},key.slice(journalPrefix.length)+'-'+ops.length);}
    else{
     let result;const held=!!saved?.heldOperation||dependentOperation(op,failed);
     if(held&&!saved.heldOperation){ops[0]={heldOperation:op};storage.setItem(key,JSON.stringify(ops));}
     try{result=await applyOperation(key,op,held);}catch(e){
      // Legacy deterministic DB constraints are isolated too. Transport and
      // permission/schema errors are not discarded or guessed at.
      if(/^(22|23)/.test(e.code||''))result={outcome:'rejected',detail:(e.code||'')+': '+e.message};else {e.message=op.table+' ('+(op.kind||(!op.after?'delete':!op.before?'insert':'update'))+'): '+e.message;throw e;}
     }
     if(['rejected','held','superseded'].includes(result.outcome)){
      archive(result.outcome==='superseded'?'concurrent-edit':result.outcome==='held'?'dependency-held':'rejected-operation',{operation:op,server:result.previous,result:result.result,detail:result.detail,revision:result.revision,...(['rejected','held'].includes(result.outcome)?{blockingKeys:queued().map(([k])=>k)}:{})},key.slice(journalPrefix.length)+'-'+ops.length);
      if(result.outcome==='rejected'||result.outcome==='held')failed.push(op);
     }
    }
    ops=ops.slice(1);if(ops.length)storage.setItem(key,JSON.stringify(ops));else storage.removeItem(key);
   }
  }};
  if(globalThis.navigator?.locks)await navigator.locks.request(prefix+'writer',work);else await work();
 }
 async function refresh(){if(closed||repairing||!started)return;if(running)return running;
  running=(async()=>{try{await drain();const generation=dirty;const fresh=await fetchAll();if(closed)return;if(dirty!==generation||queued().length){schedule();return;}rows=fresh;lastError='';onRemote();}
   catch(e){lastError=[e.code,e.message||'Database synchronization failed.'].filter(Boolean).join(': ');throw e;}
   finally{running=null;status();}})();status();return running;
 }
 async function start(){
  rows=await fetchAll();
  if(!storage.getItem(prefix+'initialized')){
   const local=localSnapshot(),entries=localEntries(local);const hasLocal=entries.length>0;
   if(hasLocal){if(!storage.getItem(archivePrefix+'initial-browser-backup'))archive('pre-sync-browser-data',local,'initial-browser-backup');
    if(!rows.length&&!queued().length&&confirmImport())enqueue(entries.map(e=>({table:e.table,before:null,after:e.row})));
   }
   if(!rows.some(e=>e.table==='profiles')&&!queued().some(([,ops])=>Array.isArray(ops)&&ops.some(o=>o?.table==='profiles'))){
    const z=syncZip(local.context.zip)&&validZips.has(local.context.zip)?local.context.zip:initialZip;
    enqueue([{table:'profiles',before:null,after:{user_id:id,username:account.name,active_zip:z}}]);
   }
   storage.setItem(prefix+'initialized','1');
  }else if(!rows.some(e=>e.table==='profiles')&&!queued().some(([,ops])=>Array.isArray(ops)&&ops.some(o=>o?.table==='profiles'))){enqueue([{table:'profiles',before:null,after:{user_id:id,username:account.name,active_zip:initialZip}}]);}
  // A normal login with an empty journal needs only one account snapshot.
  if(queued().length){await drain();rows=await fetchAll();}started=true;
  // Do not delay the homepage waiting for a WebSocket connection.
  Promise.resolve().then(async()=>{try{await db.realtime.setAuth();if(closed)return;channel=db.channel('meal-planner:user:'+id,{config:{private:true}}).on('broadcast',{event:'planner_changed'},()=>schedule(450)).subscribe(s=>{if(s==='SUBSCRIBED')schedule(100);});}catch{/* API polling remains active */}});
  poll=setInterval(()=>{if(!globalThis.document?.hidden)schedule(0);},60000);status();
 }
 function recover(){return keys().filter(k=>k.startsWith(archivePrefix)||k.startsWith(journalPrefix)).map(k=>({key:k,value:readJson(k)}));}
 async function cloudRecovery(){if(!capabilities.transactional)return [];const result=[];for(let offset=0;;offset+=500){const page=syncThrow(await db.from('planner_sync_history').select('*').eq('user_id',id).order('server_revision').range(offset,offset+499));result.push(...page);if(page.length<500)break;}return result;}
 async function forceSync(){if(closed||repairing)return;if(running)try{await running;}catch{}try{if(db.auth?.refreshSession){const r=await db.auth.refreshSession();syncThrow(r);if((r.data?.user?.id||r.data?.session?.user?.id)!==id)throw Error('Account changed; log in again.');}await refresh();}catch(e){lastError=[e.code,e.message].filter(Boolean).join(': ');status();throw e;}}
 async function repair(){
  if(closed||repairing)throw Error('Synchronization is not available.');repairing=true;clearTimeout(timer);status();
  try{if(running)try{await running;}catch{}const work=async()=>{
    // Preserve the complete queue and local account snapshot before changing anything.
    const fresh=await fetchAll();const pending=queued();archive('repair-backup',{snapshot:localSnapshot(),pending:pending.map(([key,value])=>({key,value})),serverRevision});
    for(const [key] of pending)storage.removeItem(key);rows=fresh;baselines.clear();virtuals.clear();lastError='';dirty++;};
   if(globalThis.navigator?.locks)await navigator.locks.request(prefix+'writer',work);else await work();
  }finally{repairing=false;status();}
 }
 return {start,refresh,forceSync,repair,cloudRecovery,localBackup:localSnapshot,snapshot:z=>plannerDecode(rows,z),hasZip:z=>rows.some(e=>e.table==='preferences'&&e.row.zip_code===z),initializeShared(s){const scope='zip:';const actual=rows.filter(e=>e.row.zip_code==='').map(e=>({table:e.table,row:syncValues(e.row)}));displayBaseline(scope,actual);capture(scope,plannerZipRows(id,'',s));},zipCodes:()=>[...new Set(rows.map(e=>e.row.zip_code).filter(syncZip))],
  showZip(z,s){displayBaseline('zip:'+z,plannerZipRows(id,z,s));},ensureZip(z,s){if(!baselines.has('zip:'+z))displayBaseline('zip:'+z,plannerZipRows(id,z,s));},showPersonal(e){displayBaseline('personal',plannerPersonalRows(id,e));},showProfile(p){displayBaseline('profile',p?[{table:'profiles',row:syncValues(p)}]:[]);},
  saveZip(z,s,options){capture('zip:'+z,plannerZipRows(id,z,s),options);},savePersonal(e,options){if(capabilities.customRecipes!==true&&Object.keys(e.customRecipes||{}).length)throw Error('Apply the custom recipes database migration first.');capture('personal',plannerPersonalRows(id,e),options);},saveProfile(z){if(!validZips.has(z))throw Error('Invalid ZIP.');capture('profile',[{table:'profiles',row:{user_id:id,username:account.name,active_zip:z}}]);},
  recover,status,async stop(){closed=true;clearTimeout(timer);clearInterval(poll);if(channel)try{await db.removeChannel(channel);}catch{}if(running)try{await running;}catch{}},
  get supportsCustomRecipes(){return capabilities.customRecipes===true;},get transactional(){return capabilities.transactional===true;},get pending(){return pendingCount();}};
}
