import {createPlannerSync,syncEqual} from './supabase-sync.js';
import {createPlannerAuth,createMemoryStorage,cloudImportChoices,prepareCloudImport,copyCloudImport,SUPABASE_MIN_PASSWORD} from './supabase-auth.js';
import {groupRecipeIngredients} from './recipe-components.js';
import {mealNutrition} from './nutrition.js';
import {layoutMealFamilies,newTreeDraft,treeDraftIds,chooseTreeMother,toggleTreeDaughter,commitTreeDraft,displayAmount,shoppingDisplayAmount,transferCandidates,activeTransfers,preparationRows} from './meal-tree.js';
import {foodIcon,presetRecipeName} from './food-types.js';
import {loadData,validate} from './data.js';
import {read,write,last,remember,clean,serializePreferences,parsePreferences} from './preferences.js';
import {filterRecipes,recipeTags,selectedRecipes,scaleFor,activeRecipes,buryRecipe,loadMealSet,generateWeek} from './recipes.js';
import {shopping,totals,convertAmount,aggregate,shoppingCheckId,shoppingGroups} from './shopping.js';
import {cleanCustomRecipe,customRecipeCatalog,emptyPersonalEdits,readPersonalEdits,writePersonalEdits,personalRecipeData,personalMethod,originalMethod,personalPlanKey,numberInputText,rangeInputText,parsePersonalRange,sameAmount,methodDiff} from './personal-edits.js';
const $=s=>document.querySelector(s), esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=n=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(n), qty=n=>n===null?'Amount unspecified':Number(n.toFixed(3));
// Display precision never changes quantities used for pricing or aggregation.
function shoppingQuantity(n){return n===null||!Number.isFinite(n)?'N/A':String(Number(n.toFixed(2)));}
function fraction(n){
 if(n===null||!Number.isFinite(n))return 'Unspecified';
 const sign=n<0?'-':'',value=Math.abs(n),whole=Math.floor(value),part=value-whole;
 let numerator=0,denominator=1,error=part;
 for(let d=1;d<=8;d++){
  const a=Math.round(part*d),e=Math.abs(part-a/d);
  if(e<error-1e-12){numerator=a;denominator=d;error=e;}
 }
 const prefix=error>0.000001?'≈ ':'';
 if(numerator===denominator)return prefix+sign+String(whole+1);
 if(!numerator)return part>1e-6?prefix+sign+String(Number(value.toPrecision(6))):prefix+sign+String(whole);
 return prefix+sign+(whole?whole+' ':'')+numerator+'/'+denominator;
}
let data,baseCatalog,state,context={},zip='',household='',activeAccount=null;
const guestPlannerStorage=createMemoryStorage();
function plannerStorage(){return activeAccount?.anonymous?guestPlannerStorage:globalThis.localStorage;}
let personalEdits=emptyPersonalEdits(),personalMemo={},editSession=null;
let plannerSync=null;
let syncDeferred=false;
const syncZipCache=new Map();
let syncUnsaved=false;
// The empty ZIP scope is reserved for the account-wide meal plan. Price and
// store settings remain scoped to the actual pricing ZIP. Existing ZIP plans
// are retained; the first upgrade seeds the shared plan from the active ZIP.
const sharedFields=['selected','portions','prepTransfers','mealSets','graveyard','favorites','theme','mealTree'];
let sharedPlan=null;
function sharedFrom(s){const target=clean({});for(const k of sharedFields)target[k]=JSON.parse(JSON.stringify(s[k]));return target;}
function withShared(s){if(!sharedPlan)return s;return clean({...s,...Object.fromEntries(sharedFields.map(k=>[k,JSON.parse(JSON.stringify(sharedPlan[k]))]))});}
function sharedMarker(){return 'recipePlanner:shared-plan:v1:'+encodeURIComponent(household);}
function loadGuestShared(s){if(sharedPlan)return;sharedPlan=plannerStorage().getItem(sharedMarker())?sharedFrom(read('',household,plannerStorage())):sharedFrom(s);}

const pencilIcon='<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m14 5 5 5M4 20l5-1L21 7l-4-4L5 15z"/></svg>';
function personalData(){if(personalMemo.source!==data||personalMemo.edits!==personalEdits)personalMemo={source:data,edits:personalEdits,value:personalRecipeData(data,personalEdits)};return personalMemo.value;}
function shoppingOverrides(){return personalEdits.shopping[personalPlanKey(data,state)]||{};}
function personalText(value,changed){return changed?`<span class="personal-handwriting">${esc(value)}</span>`:esc(value);}
function editControls(section,label){const editing=editSession?.section===section;return `<div class="personal-edit-controls"><button type="button" class="personal-edit-button" data-personal-toggle="${section}" aria-label="${editing?'Done editing':'Edit'} ${label}" title="${editing?'Done':'Edit '+label}">${editing?'Done':pencilIcon}</button>${editing?'<button type="button" class="personal-reset-button" data-personal-reset-section>Reset all</button><button type="button" class="personal-reset-button" data-personal-cancel>Cancel</button>':''}</div>`;}
function editableRecipeSection(recipe,section,label,body){return `<div class="personal-section"><details class="recipe-section" data-disclosure="${esc(recipe.id)}:${section}"><summary>${label}</summary>${body}</details>${editControls(section,label.toLowerCase())}</div>`;}
function methodMarkup(recipe){const value=personalMethod(recipe,personalEdits);return `<div class="method section-content" id="previewMethod">${methodDiff(originalMethod(recipe),value).map(part=>personalText(part.text,part.edited)).join('')}</div>`;}
function savePersonal(next,options){
 if(!activeAccount)throw Error('Log in first.');
 if(plannerSync)plannerSync.savePersonal(next,options);
 if(!writePersonalEdits(activeAccount.id,next,plannerStorage())&&!plannerSync)throw Error('Browser storage is unavailable. Your edits have not been saved.');
 personalEdits=next;
}

function notice(s){$('#status').textContent=s;}
function save(options={}){
 if(!activeAccount)return;
 try{
  const next=zip?sharedFrom(state):clean(state);
  // The legacy ZIP rows retain their original meal selections; only ZIP-scoped
  // settings/checkmarks are updated there. All new meal changes go to the shared scope.
  const oldZipState=zip?(syncZipCache.get(zip)||read(zip,household,plannerStorage())):null;
  const local=zip?clean({...state,...Object.fromEntries(sharedFields.map(k=>[k,oldZipState[k]]))}):null;
  if(plannerSync){
   if(!syncEqual(sharedPlan,next))plannerSync.saveZip('',next,options);
   if(zip)plannerSync.saveZip(zip,local,options);
  }
  sharedPlan=next;write('',household,next,plannerStorage());plannerStorage().setItem(sharedMarker(),'1');
  if(zip){if(plannerSync)syncZipCache.set(zip,local);if(!write(zip,household,local,plannerStorage())&&!plannerSync)notice('Browser saving is unavailable. Keep this page open and check browser storage.');}
 }
 catch(e){syncUnsaved=true;notice('Cloud queue could not be saved: '+e.message+'. Retry synchronization before leaving this page.');return;}
 syncUnsaved=false;
}
function saveActiveZip(){
 remember(zip,household,plannerStorage());
 if(plannerSync)try{plannerSync.saveProfile(zip);}catch(e){notice('Could not queue the ZIP change: '+e.message);}
}
function sourceSite(url){try{const h=new URL(url).hostname.replace(/^www\./,'');return ({'budgetbytes.com':'Budget Bytes','halfbakedharvest.com':'Half-Baked Harvest','seriouseats.com':'Serious Eats','nourishedkitchen.com':'Nourished Kitchen','recipes.anovaculinary.com':'Anova Culinary','veggiedesserts.com':'Veggie Desserts'})[h]||h;}catch{return 'Recipe source';}}
function safeLink(url,label){try{const u=new URL(url);return /^https?:$/.test(u.protocol)?`<a href="${esc(u.href)}" target="_blank" rel="noopener noreferrer">${label}</a>`:'';}catch{return '';}}
function switchContext(){if(!activeAccount)return;editSession=null;const old=state;const local=plannerSync&&syncZipCache.has(zip)?clean(syncZipCache.get(zip)):read(zip,household,plannerStorage());if(!plannerSync)loadGuestShared(local);state=zip?withShared(local):clean(sharedPlan||local);const ids=new Set(data.recipes.map(r=>r.id));for(const k of ['selected','favorites'])state[k]=state[k].filter(id=>ids.has(id));remember(zip,household,plannerStorage());if(zip)plannerSync?.ensureZip(zip,local);if(treeDraftOwner===old&&old)treeDraftOwner=state;restoreControls();render();}
function filterTagMarkup(d){
 const cuisine=new Set(['american','argentinian','caribbean','chinese','filipino','indian','italian','jamaican','japanese','mediterranean','mexican','middle eastern','nicaraguan','thai','greek','french','korean','vietnamese','spanish','moroccan','turkish','ethiopian','lebanese','brazilian','peruvian']);
 const style=new Set(['air fryer','one pot','salad','sheet pan','slow cooker','soup','sous vide','pressure cooker','instant pot','grilled','baked','roasted','stir fry','no cook','skillet','steamed']);
 const groups={'Cuisine':[],'Cooking style':[],'Etc.':[]};
 for(const t of [...new Set([...d.recipes.flatMap(r=>r.tags),'Graveyard','Mother','Daughter'])].sort((a,b)=>a.localeCompare(b))){const k=t.toLowerCase();groups[cuisine.has(k)?'Cuisine':style.has(k)?'Cooking style':'Etc.'].push(t);}
 return '<legend class="visually-hidden">Recipe tags</legend>'+Object.entries(groups).map(([name,tags])=>`<div class="filter-category"><h3>${name}</h3><div class="filter-category-tags">${tags.map(t=>`<label><input type="checkbox" data-tag="${esc(t)}"> ${esc(t)}</label>`).join('')}</div></div>`).join('');
}
function setup(d){baseCatalog=d;data=customRecipeCatalog(d,personalEdits);zip=data.pricing.zipCodes.includes(context.zip)?context.zip:(data.pricing.zipCodes[0]||'');$('#zip').innerHTML=zip?data.pricing.zipCodes.map(z=>`<option value="${z}">${z}</option>`).join(''):'<option value="">No pricing ZIPs loaded</option>';$('#zip').value=zip;$('#zip').disabled=!zip;$('#tag').innerHTML=filterTagMarkup(data);notice('');switchContext();}
function restoreControls(){
 document.documentElement.dataset.theme=state.theme;applyAppearance();applyBoxOpacity();restoreMealTree();document.querySelectorAll('input[name=theme]').forEach(el=>el.checked=el.value===state.theme);for(const id of ['groupByStore','showPrices','checkedToBottom','keepAwake'])$('#'+id).checked=state[id];syncWakeLock();$('#search').value=state.search;$('#starredOnly').checked=state.starredOnly;
 document.querySelectorAll('[data-tag]').forEach(el=>el.checked=state.tags.includes(el.dataset.tag));
}
function macroSection(r){
 const result=mealNutrition(r,state.portions,data.ingredients),format=n=>n===null?'N/A':Math.round(n).toLocaleString('en-US');
 const pair=(total,i)=>`${format(result.perServing[i])} / ${format(total)}${total===null?'':i===3?' kcal':' g'}`;
 const portion=result.servings===null?`${Number(result.batches.toFixed(2))} ${result.batches===1?'batch':'batches'}`:`${Number(result.servings.toFixed(2))} ${result.servings===1?'serving':'servings'}`;
 const changed=data.ingredients.some(i=>i.recipeId===r.id&&Object.hasOwn(personalEdits.ingredients,i.id)&&personalEdits.ingredients[i.id].unit===i.unit&&(!sameAmount(personalEdits.ingredients[i.id].quantity,i.quantity)||!sameAmount(personalEdits.ingredients[i.id].quantityMax,i.quantityMax)));
 return `<details class="recipe-section macros" data-disclosure="${esc(r.id)}:macros"><summary>Macros</summary><div class="section-content"><div class="macro-heading"><strong>${result.kind==='Unavailable'?'Nutrition unavailable':result.partial?'Recorded meal subtotal':'Entire planned meal'}</strong><span>${esc(portion)}</span></div><p class="macro-pair-label" title="${esc(result.kind+': '+result.note+(changed?' Original recipe quantities; personal edits are not included.':''))}">Per serving / total cooked <span aria-hidden="true" class="macro-info">ⓘ</span></p><dl class="macro-grid">${result.values.map((v,i)=>`<div><dt>${['Protein','Carbohydrates','Fat','Calories'][i]}</dt><dd>${pair(v,i)}</dd></div>`).join('')}</dl></div></details>`;
}
function applyBoxOpacity(){
 const value=75;
 document.documentElement.style.setProperty('--box-opacity',value+'%');
 if(state)state.boxOpacity=value;
}
function restoreMealTree(){
 const enabled=state?.mealTree??false;
 $('#mealTree').checked=enabled;$('#treeTab').hidden=false;$('#startMealTree').setAttribute('aria-pressed',String(enabled));
}
function portionPicker(recipe,value,tree=false){const label=recipe.servings>0?'Servings':'Batches';return `<div class="portion">${label} <button type="button" class="portion-number" ${tree?'data-tree-portion':'data-portion'}="${esc(recipe.id)}" aria-haspopup="dialog" aria-expanded="false" aria-label="${label} for ${esc(recipe.name)}"><span>${esc(value)}</span><span class="quantity-chevron" aria-hidden="true">⌄</span></button></div>`;}
function portionControl(r){return portionPicker(r,state.portions[r.id]??(r.servings>0?r.servings:1));}
function starButton(r){const starred=state.favorites.includes(r.id);return `<button type="button" class="btn secondary card-star" data-star="${esc(r.id)}" aria-pressed="${starred}" aria-label="${starred?'Unstar':'Star'} ${esc(r.name)}" title="${starred?'Unstar':'Star'}">${starred?'★':'☆'}</button>`;}
function thumbnail(r){return `<img class="recipe-thumbnail" src="${r.imageStatus==='placeholder'?'images/recipe-placeholder.svg':'images/'+encodeURIComponent(r.id)+'.jpg'}" alt="" width="64" height="64" loading="lazy" decoding="async">`;}
function cards(list){return list.length?list.map(r=>`<article data-recipe="${esc(r.id)}" class="card meal-card ${state.selected.includes(r.id)?'selected':''}"><button class="recipe-open" data-preview="${esc(r.id)}">${thumbnail(r)}<span><span class="meal-title">${esc(presetRecipeName(r))}</span><span class="meta">${r.prepMinutes==null?'':`Prep ${esc(r.prepMinutes)} min`}</span></span></button><div class="browse-card-actions">${state.graveyard.includes(r.id)?`<button class="btn secondary" data-resurrect="${esc(r.id)}">Resurrect</button>`:`<button class="btn secondary add-meal" data-add="${esc(r.id)}" aria-pressed="${state.selected.includes(r.id)}" aria-label="${state.selected.includes(r.id)?'Remove':'Add'} ${esc(r.name)}">${state.selected.includes(r.id)?'Remove':'Add'}</button>`}${state.graveyard.includes(r.id)?'':starButton(r)}</div></article>`).join(''):'<div class="empty">No matching recipes. <button class="btn secondary" data-reset-search>Clear filters</button></div>';}
function browseResults(){return filterRecipes(data,state.search,state.tags,state).filter(r=>!state.starredOnly||state.favorites.includes(r.id));}
function weekEdges(){
 const selected=new Set(state.selected),active=new Set(activeTransfers(personalData(),state).map(t=>t.edge.id)),treeLinks=new Set((state.prepTransfers||[]).filter(t=>t.ingredientId==='@tree-edge:'+t.edgeId).map(t=>t.edgeId));
 return (data.transformations?.edges||[]).filter(e=>(treeLinks.has(e.id)||active.has(e.id))&&selected.has(e.parent_id)&&selected.has(e.daughter_id)&&!state.graveyard.includes(e.parent_id)&&!state.graveyard.includes(e.daughter_id)).map(e=>({...e,required:active.has(e.id)}));
}
function cookingOrder(ids,edges){
 const result=[],remaining=[...ids];
 while(remaining.length){const i=remaining.findIndex(id=>!edges.some(e=>e.required&&e.daughter_id===id&&remaining.includes(e.parent_id)));if(i<0)return [...result,...remaining];result.push(remaining.splice(i,1)[0]);}return result;
}
function weekOrder(){return cookingOrder(state.selected.filter(id=>!state.graveyard.includes(id)&&data.recipes.some(r=>r.id===id)),weekEdges());}
function missingIngredients(){const known=new Set(data.ingredients.map(i=>i.recipeId));return state.selected.filter(id=>!known.has(id)).map(id=>data.recipes.find(r=>r.id===id)).filter(Boolean);}
function weeklyCards(){const order=weekOrder(),edges=weekEdges();if(!order.length)return '<div class="empty">Your week is empty. <button class="btn" data-go="browse">Choose meals</button></div>';
 return '<div class="week-schedule"><svg class="week-connections" aria-hidden="true"></svg>'+order.map((id,index)=>{
 const r=data.recipes.find(r=>r.id===id),incoming=edges.filter(e=>e.daughter_id===id),names=incoming.map(e=>`${e.required?'Prepared with':'Meal tree: from'} ${presetRecipeName(data.recipes.find(r=>r.id===e.parent_id))}`);
 return `<div class="week-slot" data-week-id="${esc(id)}"><button type="button" class="week-position" data-week-handle="${esc(id)}" aria-label="Meal ${index+1}: ${esc(r.name)}. Drag to reorder, or use up and down arrow keys. Delete removes meal." title="Drag to reorder; arrow keys move; Delete removes">${index+1}<span class="week-grip" aria-hidden="true"><svg width="12" height="12" viewBox="0 0 12 12" fill="currentColor"><circle cx="4" cy="2" r="1"/><circle cx="8" cy="2" r="1"/><circle cx="4" cy="6" r="1"/><circle cx="8" cy="6" r="1"/><circle cx="4" cy="10" r="1"/><circle cx="8" cy="10" r="1"/></svg></span></button><article class="card week-row" data-week-swipe="${esc(id)}" tabindex="0" aria-label="${esc(r.name)}; swipe left or press Delete to remove"><button class="recipe-open" data-preview="${esc(r.id)}">${thumbnail(r)}<span><span class="meal-title">${esc(presetRecipeName(r))}</span>${names.length?`<span class="small week-relation">${esc(names.join(' · '))}</span>`:''}${!data.ingredients.some(i=>i.recipeId===id)?'<span class="small week-relation">Ingredients unavailable</span>':''}</span></button>${portionControl(r)}</article></div>`;
 }).join('')+'</div>';
}
function drawWeekConnections(){
 const schedule=$('#weeklyGrid .week-schedule');if(!schedule||!state||!schedule.clientWidth)return;const svg=schedule.querySelector('svg'),box=schedule.getBoundingClientRect();
 const slots=new Map([...schedule.querySelectorAll('.week-slot')].map(el=>[el.dataset.weekId,el.querySelector('.week-position').getBoundingClientRect()]));
 const edges=weekEdges().filter(e=>slots.has(e.parent_id)&&slots.has(e.daughter_id));svg.setAttribute('viewBox',`0 0 ${box.width} ${box.height}`);
 svg.innerHTML='<defs><marker id="week-connection-arrow" viewBox="0 0 9 9" markerWidth="9" markerHeight="9" refX="8" refY="4.5" markerUnits="userSpaceOnUse" orient="auto"><polygon points="0,0 9,4.5 0,9" class="week-arrowhead"/></marker></defs>'+edges.map((e,i)=>{const a=slots.get(e.parent_id),b=slots.get(e.daughter_id),x1=a.left-box.left-2,x2=b.left-box.left-2,y1=a.top+a.height/2-box.top,y2=b.top+b.height/2-box.top,lane=4+(i%3)*6;return `<path class="${e.required?'required':'possible'}" d="M${x1},${y1} H${lane} V${y2} H${x2}" marker-end="url(#week-connection-arrow)"/>`;}).join('');
}
function reorderWeek(id,target){
 if(!state||editSession)return false;const before=weekOrder(),from=before.indexOf(id);if(from<0||from===target)return false;const next=[...before];next.splice(from,1);next.splice(Math.max(0,Math.min(target,next.length)),0,id);
 if(weekEdges().some(e=>e.required&&next.indexOf(e.parent_id)>next.indexOf(e.daughter_id))){weekFeedback('Cook the mother before its reserved-ingredient daughter.');return false;}
 const prior=[...state.selected];dismissFeedback();state.selected=next;save({moved:id});recordUndo('week',{before:prior,after:[...next]});render();weekFeedback('Cooking order updated.');return true;
}
function weekFeedback(message){const el=$('#weekActionStatus');el.textContent=message;clearTimeout(weekFeedback.timer);weekFeedback.timer=setTimeout(()=>{el.textContent='';},4200);}

const viewCache=new Map();
function htmlView(selector,html){
 if(viewCache.get(selector)===html)return;
 const el=$(selector);if(selector==='#shoppingList'){closeQuantityDropdown();closeShoppingSource();clearShoppingSwipe();}if(selector==='#weeklyGrid')clearShoppingSwipe();if(overflowAnchor&&el.contains(overflowAnchor))closeOverflowDropdown();const open=[...el.querySelectorAll('details[open]')].map(d=>d.dataset.disclosure||d.querySelector('summary')?.textContent);
 el.innerHTML=html;viewCache.set(selector,html);
 for(const d of el.querySelectorAll('details'))if(open.includes(d.dataset.disclosure||d.querySelector('summary')?.textContent))d.open=true;
}
function gridView(selector,list){htmlView(selector,cards(list));}
let shoppingMemo={};
const customShoppingPlan='[["@custom-shopping-v1",1]]', removalPrefix='@removed:',customPrefix='@custom:',customBasePrefix='@custom-base:';
function customItems(){
 return Object.entries(personalEdits.shopping[customShoppingPlan]||{}).flatMap(([key,v])=>{
  if(!key.startsWith(customPrefix))return [];
  try{const [id,name,cost]=JSON.parse(key.slice(customPrefix.length));if(typeof name!=='string'||!name||typeof id!=='string'||!Number.isFinite(v.quantity)||v.quantity<=0||!(cost===null||Number.isFinite(cost)&&cost>=0))return [];
   return [{key,foodId:key,name,quantity:v.quantity,baseQuantity:personalEdits.shopping[customShoppingPlan]?.[customBasePrefix+key]?.quantity??v.quantity,unit:v.unit,optional:false,custom:true,reason:'Manually added item',offer:cost===null?null:{chain:'Custom items',storeId:'custom',source:'Manually entered total cost',quantity:v.quantity,unit:v.unit,packages:1,useCost:cost,purchaseCost:cost}}];
  }catch{return [];}
 });
}
function allRecipeShopping(){const original=new Map(aggregate(data,state.selected,state.portions).map(i=>[i.key,i]));return shopping(personalData(),state,zip,shoppingOverrides()).map(i=>({...i,recipeQuantityEdited:!original.has(i.key)||!sameAmount(i.baseQuantity,original.get(i.key).quantity)}));}
function customIsRemoved(i){return Object.hasOwn(personalEdits.shopping[customShoppingPlan]||{},removalPrefix+i.key);}
function removedShopping(){const overrides=shoppingOverrides();return allRecipeShopping().filter(i=>Object.hasOwn(overrides,removalPrefix+i.key)).concat(customItems().filter(customIsRemoved));}
function currentShopping(){
 const signature=JSON.stringify([state.selected,state.portions,state.stores,zip]);
 if(shoppingMemo.data!==data||shoppingMemo.edits!==personalEdits||shoppingMemo.signature!==signature){
  const overrides=shoppingOverrides(),items=allRecipeShopping().filter(i=>!Object.hasOwn(overrides,removalPrefix+i.key)).concat(customItems().filter(i=>!customIsRemoved(i)));
  shoppingMemo={data,edits:personalEdits,signature,items};
 }return shoppingMemo.items;
}
const undoLimit=200;
function undoKey(scope){return 'recipePlanner:undo:v1:'+scope+':'+encodeURIComponent(activeAccount?.id||'');}
const undoMemory={shopping:[],week:[]};let undoOwner=null;
function historyFor(scope){if(!activeAccount)return [];if(undoOwner!==activeAccount.id){undoOwner=activeAccount.id;for(const name of ['shopping','week']){try{const raw=JSON.parse(plannerStorage().getItem(undoKey(name))||'[]');undoMemory[name]=Array.isArray(raw)?raw.slice(-undoLimit):[];}catch{undoMemory[name]=[];}}}return undoMemory[scope];}
function persistUndo(scope){try{plannerStorage().setItem(undoKey(scope),JSON.stringify(undoMemory[scope]));}catch{/* session history remains available */}}
function recordUndo(scope,entry){const stack=historyFor(scope);stack.push(entry);if(stack.length>undoLimit)stack.shift();persistUndo(scope);updateShoppingUndo();}
function dropUndo(scope){historyFor(scope).pop();persistUndo(scope);updateShoppingUndo();}
function updateShoppingUndo(){for(const [scope,id] of [['shopping','undoShopping'],['week','undoWeek']]){const b=$('#'+id),n=historyFor(scope).length;if(b){b.disabled=!n||!!editSession;b.title=n?`Undo (${n} changes available)`:'Nothing to undo';}}}
function commitShoppingEdit(next,plan){
 const before=personalEdits.shopping[plan]||{},after=next.shopping[plan]||{};
 const changes=[...new Set([...Object.keys(before),...Object.keys(after)])].filter(k=>!syncEqual(before[k]??null,after[k]??null)).map(k=>({key:k,before:before[k]??null,after:after[k]??null}));
 if(!changes.length)return;
 savePersonal(next);recordUndo('shopping',{plan,changes});
}
function undoShoppingAction(){
 const u=historyFor('shopping').at(-1);if(!u||editSession)return;
 if(u.check){if(zip!==u.zip){shoppingFeedback('Switch back to the pricing area where this item was checked.');return;}if(!!state.checked[u.key]!==u.after){dropUndo('shopping');shoppingFeedback('Item changed elsewhere; skipped that undo.');return;}state.checked={...state.checked,[u.key]:u.before};save({strict:true});}
 else{const next=JSON.parse(JSON.stringify(personalEdits)),entries={...(next.shopping[u.plan]||{})};
 if(u.changes.some(c=>!syncEqual(entries[c.key]??null,c.after))){dropUndo('shopping');shoppingFeedback('Item changed elsewhere; skipped that undo.');return;}
 for(const c of u.changes){if(c.before===null)delete entries[c.key];else entries[c.key]=c.before;}
 if(Object.keys(entries).length)next.shopping[u.plan]=entries;else delete next.shopping[u.plan];
 try{savePersonal(next,{strict:true});}catch(e){shoppingFeedback(e.message);return;}}
 dropUndo('shopping');render();shoppingFeedback('Shopping change undone.');
}
function undoWeekAction(){const u=historyFor('week').at(-1);if(!u||editSession)return;if(!syncEqual(state.selected,u.after)||u.beforeTransfers&&!syncEqual(state.prepTransfers,u.afterTransfers)||u.beforePortions&&!syncEqual(state.portions,u.afterPortions)||u.beforeChecked&&(zip!==u.zip||!syncEqual(state.checked,u.afterChecked))){dropUndo('week');weekFeedback('Week changed elsewhere; skipped that undo.');return;}state.selected=[...u.before];if(u.beforeTransfers)state.prepTransfers=u.beforeTransfers.map(t=>({...t}));if(u.beforeChecked)state.checked={...u.beforeChecked};if(u.beforePortions)state.portions={...u.beforePortions};save({strict:true});dropUndo('week');dismissFeedback();render();updatePreview();weekFeedback('Week change undone.');}
$('#undoWeek').onclick=undoWeekAction;

function shoppingFeedback(message){const el=$('#shoppingActionStatus');el.textContent=message;clearTimeout(shoppingFeedback.timer);shoppingFeedback.timer=setTimeout(()=>{el.textContent='';},3500);}
$('#undoShopping').onclick=undoShoppingAction;
function changeShopping(item,restore=false){
 if(!state||!item||editSession)return;
 const next=JSON.parse(JSON.stringify(personalEdits)),plan=item.custom?customShoppingPlan:personalPlanKey(data,state),entries={...(next.shopping[plan]||{})};
 if(restore)delete entries[removalPrefix+item.key];else entries[removalPrefix+item.key]={quantity:0,unit:'removed'};
 if(Object.keys(entries).length)next.shopping[plan]=entries;else delete next.shopping[plan];
 try{commitShoppingEdit(next,plan);render();shoppingFeedback(restore?'Item restored.':'Item removed.');}catch(e){shoppingFeedback(e.message);}
}
$('#customShoppingForm').onsubmit=e=>{
 e.preventDefault();if(!state||editSession)return;
 const name=$('#customItemName').value.trim(),quantity=Number($('#customItemQty').value),unit=$('#customItemUnit').value.trim()||'count',raw=$('#customItemCost').value,cost=raw===''?null:Number(raw);
 if(!name||!Number.isFinite(quantity)||quantity<=0||quantity>1e9||cost!==null&&(!Number.isFinite(cost)||cost<0||cost>1e9)){notice('Enter an item, a positive quantity, and a valid optional total cost.');return;}
 const next=JSON.parse(JSON.stringify(personalEdits)),entries={...(next.shopping[customShoppingPlan]||{})},key=customPrefix+JSON.stringify([crypto.randomUUID(),name,cost]);entries[key]={quantity,unit};next.shopping[customShoppingPlan]=entries;
 try{commitShoppingEdit(next,customShoppingPlan);e.target.reset();closeCustomShopping(true);render();shoppingFeedback('Item added.');}catch(error){shoppingFeedback(error.message);}
};
function closeCustomShopping(focus=false){const d=$('#customShoppingDetails');d.open=false;$('#addShopping').setAttribute('aria-expanded','false');if(focus)$('#addShopping').focus({preventScroll:true});}
$('#addShopping').onclick=()=>{const d=$('#customShoppingDetails');if(d.open){closeCustomShopping();return;}closeQuantityDropdown();d.open=true;$('#addShopping').setAttribute('aria-expanded','true');$('#customItemName').focus({preventScroll:true});};
$('#cancelCustomShopping').onclick=()=>closeCustomShopping(true);
$('#shopping').addEventListener('click',e=>{
 const b=e.target.closest('[data-remove-shopping],[data-restore-shopping]');if(!b||!state||editSession)return;
 if(b.hasAttribute('data-remove-shopping'))changeShopping(currentShopping()[Number(b.dataset.removeShopping)]);
 else changeShopping(removedShopping()[Number(b.dataset.restoreShopping)],true);
});
let previewId=null,previewOpener=null;
function openPreview(id,opener){
 if(!activeAccount||!state)return;const r=data.recipes.find(r=>r.id===id);if(!r)return;previewId=id;previewOpener=opener;
 $('#previewTitle').textContent=r.name;const foods=new Map(data.foods.map(f=>[f.id,f.name]));
 $('#previewBody').innerHTML=`${thumbnail(r)}<p class="preview-note">${r.prepMinutes==null?'':`Prep ${esc(r.prepMinutes)} min · `}${r.cookMinutes==null?'':`Cook ${esc(r.cookMinutes)} min`}</p><div class="dialog-actions"><div class="preview-primary-actions"><button id="previewSelect" class="btn"></button><button id="previewStar" class="btn secondary card-star" data-star="${esc(r.id)}" aria-label="Star recipe"></button></div>${portionControl(r)}</div><div class="tags">${recipeTags(data,r,state).map(t=>`<span class="tag">${esc(t)}</span>`).join('')}</div>${editableRecipeSection(r,'ingredients','Ingredients','<ul id="previewIngredients"></ul>')}${editableRecipeSection(r,'method','Method',methodMarkup(r))}${macroSection(r)}<p class="small">${esc(r.notes||'')}</p><div class="preview-footer"><span class="preview-source">${safeLink(r.sourceUrl,esc(r.sourceName||sourceSite(r.sourceUrl)))}</span><button class="btn secondary grave-button" data-bury="${esc(r.id)}" title="Send recipe to graveyard" aria-label="Send ${esc(r.name)} to the recipe graveyard"><svg viewBox="0 0 16 16" width="32" height="32" aria-hidden="true" shape-rendering="crispEdges"><path fill="currentColor" d="M5 1h6v1h2v2h1v10h1v2H1v-2h1V4h1V2h2z"/><path fill="var(--card)" d="M7 4h2v2h2v2H9v4H7V8H5V6h2z"/></svg></button></div>`;
 updatePreview();$('#recipePreview').showModal();$('#selectionFeedback').hidden=true;$('#dialogFeedback').hidden=true;$('#previewTitle').focus();
}
function updatePreview(){if(!previewId)return;const r=data.recipes.find(r=>r.id===previewId),foods=new Map(data.foods.map(f=>[f.id,f.name]));
 const macrosOpen=$('#previewBody .macros').open;
 $('#previewBody .macros').outerHTML=macroSection(r);
 $('#previewBody .macros').open=macrosOpen;
 const buried=state.graveyard.includes(r.id);$('#previewSelect').textContent=buried?'Resurrect recipe':state.selected.includes(previewId)?'Remove':'Add';$('#previewSelect').disabled=!!editSession;$('#previewBody .tags').innerHTML=recipeTags(data,r,state).map(t=>`<span class="tag">${esc(t)}</span>`).join('');$('#previewBody [data-bury]').hidden=buried;
 $('#previewSelect').setAttribute('aria-pressed',String(state.selected.includes(previewId)));
 if(editSession?.section!=='ingredients')$('#previewIngredients').innerHTML=ingredientMarkup(r);if(editSession?.section!=='method')$('#previewMethod').outerHTML=methodMarkup(r);$('#previewStar').textContent=state.favorites.includes(r.id)?'★':'☆';$('#previewStar').setAttribute('aria-pressed',String(state.favorites.includes(r.id)));$('#previewStar').setAttribute('aria-label',state.favorites.includes(r.id)?'Unstar recipe':'Star recipe');const portion=$('#previewBody [data-portion]');if(portion)portion.firstElementChild.textContent=state.portions[r.id]??(r.servings>0?r.servings:1);
}
$('#closePreview').onclick=()=>{if(discardPersonalEdit())$('#recipePreview').close();};
$('#recipePreview').addEventListener('cancel',e=>{if(!discardPersonalEdit())e.preventDefault();});
$('#recipePreview').addEventListener('close',()=>{if(editSession?.section!=='shopping')editSession=null;previewId=null;if(previewOpener?.isConnected)previewOpener.focus({preventScroll:true});else document.querySelector(`[data-preview="${previewOpener?.dataset.preview}"]`)?.focus({preventScroll:true});});
document.addEventListener('click',e=>{const preview=e.target.closest('[data-preview]');if(preview)openPreview(preview.dataset.preview,preview);if(e.target.closest('#previewSelect')&&!editSession){if(state.graveyard.includes(previewId)){state.graveyard=state.graveyard.filter(id=>id!==previewId);save();render();updatePreview();}else toggleMeal(previewId);}});

function render(){
 renderMealTree();
 htmlView('#presetGrid',presetCards());
 $('#saveMealSet').disabled=!state.selected.length;
 htmlView('#graveyardGrid',data.recipes.filter(r=>state.graveyard.includes(r.id)).map(r=>`<article class="card"><div class="meal-top">${thumbnail(r)}<h3>${esc(r.name)}</h3></div><button class="btn" data-resurrect="${esc(r.id)}">Resurrect recipe</button></article>`).join('')||'<div class="empty">No recipes in the graveyard.</div>');
 refreshFilterPanel();updateDock();
 $('#available').textContent=activeRecipes(data,state).length;$('#selectedCount').textContent=state.selected.length;
 const found=browseResults();$('#resultCount').textContent=`${found.length} recipes`;
 gridView('#recipeGrid',found);htmlView('#weeklyGrid',weeklyCards());requestAnimationFrame(drawWeekConnections);updateShoppingUndo();$('#weekSummary').textContent=`${state.selected.length} meals`;
 const stores=new Map(data.pricing.prices.filter(p=>p.zip===zip).map(p=>[p.storeId,p.chain]));htmlView('#stores','<legend>Include these stores when comparing prices</legend>'+([...stores].map(([id,chain])=>`<label><input type="checkbox" data-store="${esc(id)}" ${state.stores.includes(id)?'checked':''}> ${esc(chain)}</label>`).join('')||'<p class="small">No store prices loaded for this ZIP.</p>'));
 const items=currentShopping(),t=totals(items);for(const [id,val] of [['useCost',t.use],['packageCost',t.purchase]]){const el=$('#'+id);el.closest('.metric').hidden=!state.showPrices;el.textContent=!state.showPrices?'':!items.length?'—':t.known?money(val):t.unknown?'Unavailable':money(0);}
 
 renderShopping(items);

}
document.addEventListener('change',e=>{if(!state)return;const el=e.target;if(el.dataset.portion&&el.tagName==='SELECT'){const n=Number(el.value);if(!Number.isInteger(n)||n<1||n>1000||!el.validity.valid){notice('Choose a whole-number serving or batch count.');const r=data.recipes.find(r=>r.id===el.dataset.portion);el.value=state.portions[r.id]??(r.servings>0?r.servings:1);return;}state.portions[el.dataset.portion]=n;notice('');save();render();updatePreview();}else if(el.dataset.tag){state.tags=[...document.querySelectorAll('[data-tag]:checked')].map(x=>x.dataset.tag);save();render();}else if(el.dataset.select){const id=el.dataset.select;state.selected=el.checked?[...new Set([...state.selected,id])]:state.selected.filter(x=>x!==id);save();render();}else if(el.dataset.store){const id=el.dataset.store;state.stores=el.checked?[...state.stores,id]:state.stores.filter(x=>x!==id);save();render();}else if(el.dataset.check){const key=el.dataset.check;recordUndo('shopping',{check:true,zip,key,before:!!state.checked[key],after:el.checked});state.checked={...state.checked,[key]:el.checked};save();updateShoppingUndo();if(state.checkedToBottom){renderShopping(currentShopping());[...document.querySelectorAll('#shoppingList [data-check]')].find(x=>x.dataset.check===el.dataset.check)?.focus({preventScroll:true});}else{el.closest('.shopping-item')?.classList.toggle('collected-item',el.checked);viewCache.delete('#shoppingList');}} });
document.addEventListener('click',e=>{const b=e.target.closest('[data-star]');if(!b||!state)return;const id=b.dataset.star;state.favorites=state.favorites.includes(id)?state.favorites.filter(x=>x!==id):[...state.favorites,id];save();render();updatePreview();});
$('#search').oninput=()=>{if(state){state.search=$('#search').value;save();const found=browseResults();$('#resultCount').textContent=`${found.length} recipes`;gridView('#recipeGrid',found);}};
document.querySelectorAll('input[name=theme]:not(:disabled)').forEach(el=>el.onchange=()=>{if(state&&el.checked){state.theme=el.value;restoreControls();save();}});
for(const id of ['groupByStore','showPrices','checkedToBottom','keepAwake'])$('#'+id).onchange=()=>{if(!state)return;state[id]=$('#'+id).checked;save();if(id==='keepAwake')syncWakeLock();else{closeShoppingSource();render();}};
$('#resetFilters').onclick=()=>{if(state){state.search='';state.tags=[];state.starredOnly=false;restoreControls();save();render();}};
$('#zip').onchange=()=>{if(!discardPersonalEdit()){$('#zip').value=zip;return;}closeQuantityDropdown();closeShoppingSource();zip=$('#zip').value;context.zip=zip;switchContext();saveActiveZip();};
$('#tabs').onclick=e=>{const b=e.target.closest('[data-tab]');if(b)goToView(b.dataset.tab);};
$('#clear').onclick=()=>{if(state&&confirm('Clear weekly selections and shopping checkmarks?')){dismissFeedback();const before=[...state.selected],beforeTransfers=state.prepTransfers.map(t=>({...t})),beforeChecked={...state.checked};state.selected=[];state.prepTransfers=[];state.checked={};save();recordUndo('week',{before,after:[],beforeTransfers,afterTransfers:[],beforeChecked,afterChecked:{},zip});render();}};
$('#loadFiles').onclick=async()=>{try{const r=$('#recipeFile').files[0],p=$('#priceFile').files[0];if(!r||!p)throw Error('Choose both JSON files.');setup(validate(JSON.parse(await r.text()),JSON.parse(await p.text()),$('#conversionFile').files[0]?JSON.parse(await $('#conversionFile').files[0].text()):data?.conversions,data?.transformations));}catch(e){notice(e.message);}};

let wakeLock=null,wakePending=false,wakeGeneration=0;
function wakeMessage(text){const el=$('#wakeStatus');el.textContent=text;el.hidden=!text;}
async function syncWakeLock(){
 const wanted=!!state?.keepAwake&&!document.hidden;
 if(!wanted){wakeGeneration++;const old=wakeLock;wakeLock=null;if(old)try{await old.release();}catch{}if(!state?.keepAwake)wakeMessage('');return;}
 if(!navigator.wakeLock?.request){wakeMessage('Screen wake lock is unavailable in this browser or context.');return;}
 if(wakeLock&&!wakeLock.released){wakeMessage('Screen awake while the app is visible.');return;}
 if(wakePending)return;
 wakePending=true;const generation=wakeGeneration;
 try{
  const lock=await navigator.wakeLock.request('screen');
  if(generation!==wakeGeneration||!state?.keepAwake||document.hidden){await lock.release();return;}
  wakeLock=lock;wakeMessage('Screen awake while the app is visible.');
  lock.addEventListener('release',()=>{if(wakeLock===lock){wakeLock=null;if(state?.keepAwake&&!document.hidden)wakeMessage('Screen wake lock was released by the browser. Reopen the app or toggle this setting to retry.');}});
 }catch{if(generation===wakeGeneration)wakeMessage('Screen wake lock could not be acquired. Check browser permissions and power settings.');}
 finally{wakePending=false;if(generation!==wakeGeneration&&state?.keepAwake&&!document.hidden)syncWakeLock();}
}
document.addEventListener('visibilitychange',syncWakeLock);
window.addEventListener('pageshow',syncWakeLock);
window.addEventListener('pagehide',()=>{wakeGeneration++;const old=wakeLock;wakeLock=null;if(old)old.release().catch(()=>{});});

let lastSelection=null,feedbackTimer;
function dismissFeedback(){clearTimeout(feedbackTimer);lastSelection=null;$('#selectionFeedback').hidden=true;$('#dialogFeedback').hidden=true;}
function selectionMessage(message){clearTimeout(feedbackTimer);feedbackTimer=setTimeout(dismissFeedback,1750);$('#feedbackText').textContent=message;$('#dialogFeedbackText').textContent=message;$('#selectionFeedback').hidden=$('#recipePreview').open;$('#dialogFeedback').hidden=!$('#recipePreview').open;}
function pruneMealLinks(id){const links=new Set((data.transformations?.edges||[]).filter(e=>e.parent_id===id||e.daughter_id===id).map(e=>e.id));state.prepTransfers=(state.prepTransfers||[]).filter(t=>!links.has(t.edgeId));}
function toggleMeal(id){
 if(!state||editSession||state.graveyard.includes(id))return;const r=data.recipes.find(r=>r.id===id);if(!r)return;
 const wasSelected=state.selected.includes(id);lastSelection={id,wasSelected,owner:state,zip};
 const before=[...state.selected],beforeTransfers=state.prepTransfers.map(t=>({...t}));state.selected=wasSelected?state.selected.filter(x=>x!==id):[...state.selected,id];if(wasSelected)pruneMealLinks(id);save();recordUndo('week',{before,after:[...state.selected],beforeTransfers,afterTransfers:state.prepTransfers.map(t=>({...t}))});render();updatePreview();
 selectionMessage(wasSelected?'Removed':'Added');
 if(!wasSelected)document.querySelectorAll('[data-add]').forEach(b=>{if(b.dataset.add===id){b.classList.remove('just-added');requestAnimationFrame(()=>b.classList.add('just-added'));}});
}
function undoSelection(){if(lastSelection&&lastSelection.owner===state&&lastSelection.zip===zip)undoWeekAction();else dismissFeedback();}
function updateDock(){
 if(lastSelection&&(lastSelection.owner!==state||lastSelection.zip!==zip))dismissFeedback();
 const n=state.selected.length,items=currentShopping(),t=totals(items);$('#dockCount').textContent=n?`${n} ${n===1?'meal':'meals'} in your week`:'Your week starts here';
 $('#dockCost').textContent=items.length?(state.showPrices?(t.known?`${money(t.purchase)} package subtotal`:t.unknown?'Package subtotal unavailable':'$0.00 package subtotal'):''):(n?'Selected recipes have no recorded shopping ingredients.':'Add a recipe to build your plan.');
 document.querySelectorAll('[data-go="shopping"]').forEach(b=>b.disabled=false);
}
function moveIndicator(){const b=$('#tabs button.active');if(!b)return;const el=$('#navIndicator');el.style.width=b.offsetWidth+'px';el.style.height=b.offsetHeight+'px';el.style.transform=`translate(${b.offsetLeft}px,${b.offsetTop}px)`;el.classList.add('ready');el.classList.add('flowing');clearTimeout(moveIndicator.timer);moveIndicator.timer=setTimeout(()=>el.classList.remove('flowing'),280);}
let currentView='browse';const viewScroll=new Map();
function goToView(name){
 if(!document.getElementById(name))return;if(name!==currentView&&editSession?.section==='shopping'&&!discardPersonalEdit())return;
 if(name!==currentView){closeShoppingSource();closeFilterDropdown();closeOverflowDropdown();closeQuantityDropdown();closeCustomShopping();clearShoppingSwipe();}viewScroll.set(currentView,window.scrollY);currentView=name;
 document.querySelectorAll('main>section').forEach(el=>el.classList.toggle('active',el.id===name));
 const primary=name==='presets'?'weekly':name==='graveyard'?'browse':name;
 document.querySelectorAll('#tabs button').forEach(el=>{const active=el.dataset.tab===primary;el.classList.toggle('active',active);el.setAttribute('aria-pressed',String(active));});
 document.body.classList.toggle('tree-planning',name==='meal-tree');dismissFeedback();moveIndicator();
 requestAnimationFrame(()=>window.scrollTo({top:viewScroll.get(name)||0,behavior:'instant'}));
}
document.addEventListener('click',e=>{const add=e.target.closest('[data-add]');if(add)toggleMeal(add.dataset.add);if(e.target.closest('[data-undo]'))undoSelection();if(e.target.closest('[data-dismiss-feedback]'))dismissFeedback();const go=e.target.closest('[data-go]');if(go)goToView(go.dataset.go);});
$('#recipePreview').addEventListener('close',()=>{if(lastSelection){$('#selectionFeedback').hidden=false;$('#dialogFeedback').hidden=true;}});
window.addEventListener('resize',moveIndicator);if(window.ResizeObserver)new ResizeObserver(moveIndicator).observe($('#tabs'));
if(document.fonts)document.fonts.ready.then(moveIndicator);requestAnimationFrame(moveIndicator);


// Both custom dropdowns live at body level, above sticky navigation and cards.
function positionDropdown(panel,anchor,width){
 const rect=anchor.getBoundingClientRect(),gap=8,viewport=window.visualViewport;
 const vw=viewport?.width||window.innerWidth,vh=viewport?.height||window.innerHeight;
 const leftEdge=viewport?.offsetLeft||0,topEdge=viewport?.offsetTop||0;
 const w=Math.min(width,vw-16);panel.style.width=w+'px';panel.style.maxHeight='';
 const natural=panel.scrollHeight,below=topEdge+vh-rect.bottom-gap,above=rect.top-topEdge-gap;
 const opensBelow=below>=Math.min(natural,180)||below>=above;
 const available=Math.max(0,opensBelow?below:above),height=Math.min(natural,available);
 panel.style.maxHeight=available+'px';
 panel.style.left=Math.max(leftEdge+8,Math.min(rect.left, leftEdge+vw-w-8))+'px';
 panel.style.top=Math.max(topEdge+8,opensBelow?rect.bottom+gap:rect.top-gap-height)+'px';
}
function closeFilterDropdown(focus=false){
 const panel=$('#filterPanel'),toggle=$('#filterToggle');if(panel.hidden)return;
 panel.hidden=true;toggle.setAttribute('aria-expanded','false');if(focus)toggle.focus({preventScroll:true});
}
(()=>{
 const panel=$('#filterPanel'),inner=$('#filterInner'),toggle=$('#filterToggle');document.body.appendChild(panel);panel.classList.add('floating-dropdown');
 const position=()=>{if(!panel.hidden)positionDropdown(panel,toggle,Math.max(300,Math.min(460,$('.filters').clientWidth)));};
 toggle.addEventListener('click',()=>{if(!panel.hidden){closeFilterDropdown();return;}closeOverflowDropdown();panel.hidden=false;toggle.setAttribute('aria-expanded','true');position();panel.querySelector('button[aria-pressed=true]')?.focus({preventScroll:true});});
 document.querySelectorAll('[data-filter-pane]').forEach(b=>b.addEventListener('click',()=>{const name=b.dataset.filterPane;document.querySelectorAll('[data-filter-pane]').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));document.querySelectorAll('[data-pane]').forEach(x=>{x.hidden=x.dataset.pane!==name;});panel.dataset.mode=name;position();}));
 document.addEventListener('click',e=>{if(!panel.hidden&&!panel.contains(e.target)&&!toggle.contains(e.target))closeFilterDropdown();});
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!panel.hidden){e.preventDefault();closeFilterDropdown(true);}});
 document.addEventListener('click',e=>{const b=e.target.closest('[data-remove-tag]');if(!b||!state)return;state.tags=state.tags.filter(t=>t!==b.dataset.removeTag);restoreControls();save();render();const next=$('#selectedTagChips button');(next||document.querySelector('[data-filter-pane="selected"]')).focus();position();});
 if(window.ResizeObserver)new ResizeObserver(position).observe(inner);window.addEventListener('resize',position);window.visualViewport?.addEventListener('resize',position);
 // Keep the dropdown fixed while the page scrolls.
})();
let overflowAnchor=null,overflowDropdown=null;
function closeOverflowDropdown(focus=false){
 if(!overflowDropdown)return;overflowDropdown.remove();overflowDropdown=null;
 if(overflowAnchor){overflowAnchor.closest('details')?.removeAttribute('open');overflowAnchor.setAttribute('aria-expanded','false');if(focus&&overflowAnchor.isConnected)overflowAnchor.focus({preventScroll:true});}overflowAnchor=null;
}
document.addEventListener('click',e=>{
 const anchor=e.target.closest('.overflow-menu > summary');if(!anchor)return;e.preventDefault();
 if(overflowAnchor===anchor){closeOverflowDropdown();return;}closeOverflowDropdown();closeFilterDropdown();
 overflowAnchor=anchor;anchor.setAttribute('aria-expanded','true');anchor.closest('details').open=true;
 const menu=document.createElement('div');menu.className='floating-dropdown overflow-dropdown';menu.setAttribute('role','group');menu.setAttribute('aria-label',anchor.getAttribute('aria-label')||'Options');
 for(const original of anchor.closest('details').querySelectorAll(':scope > button')){const button=original.cloneNode(true);button.removeAttribute('id');if(original.id==='clear')button.dataset.clearWeek='true';menu.appendChild(button);}
 document.body.appendChild(menu);overflowDropdown=menu;positionDropdown(menu,anchor,210);menu.querySelector('button')?.focus({preventScroll:true});
});
document.addEventListener('click',e=>{if(overflowDropdown&&!overflowDropdown.contains(e.target)&&!overflowAnchor?.contains(e.target))closeOverflowDropdown();});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&overflowDropdown){e.preventDefault();closeOverflowDropdown(true);}});
document.addEventListener('click',e=>{if(!overflowDropdown?.contains(e.target))return;if(e.target.closest('[data-clear-week]'))$('#clear').click();closeOverflowDropdown();});
window.addEventListener('resize',()=>{if(overflowDropdown&&overflowAnchor)positionDropdown(overflowDropdown,overflowAnchor,210);});
// Keep the dropdown fixed while the page scrolls.
function refreshFilterPanel(){
 $('#filterBadge').textContent=String(state.tags.length);htmlView('#selectedTagChips',state.tags.length?state.tags.map(t=>`<button class="remove-tag" data-remove-tag="${esc(t)}" aria-label="Remove ${esc(t)} filter">${esc(t)} <span aria-hidden="true">×</span></button>`).join(''):'<p class="small">No tags selected. Choose a cuisine or cooking style in All tags.</p>');
}


document.querySelectorAll('#tabs button').forEach(b=>b.setAttribute('aria-pressed',String(b.classList.contains('active'))));
document.querySelector('.settings').hidden=location.protocol!=='file:';
let dataLoadError='';
const dataReady=loadData().then(d=>d).catch(e=>{dataLoadError=e.message;return null;});


// One responsive picture remains mounted across the opening screen and planner.
const backdropImage=$('#backgroundImage'),backdropMobile=$('#backgroundMobile'),reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
function syncBackground(){
 const animate=(state?.backgroundMotion??true)&&!reducedMotion.matches&&!document.hidden;
 const extension=animate?'gif':'png';
 const season=state?.theme==='autumn'?'autumn':'winter';
 const desktop='assets/'+season+'-desktop.'+extension,mobile='assets/'+season+'-iphone.'+extension;
 // Do not reassign unchanged URLs: clicking proceed must not restart the GIF.
 if(backdropMobile.getAttribute('srcset')!==mobile)backdropMobile.setAttribute('srcset',mobile);
 if(backdropImage.getAttribute('src')!==desktop)backdropImage.setAttribute('src',desktop);

}
function applyAppearance(){
 document.documentElement.dataset.appearance=state.appearance;

 syncBackground();
}
syncBackground();
reducedMotion.addEventListener('change',syncBackground);document.addEventListener('visibilitychange',syncBackground);
let revealTimers=[],screenBusy=false;
const gentleDuration=()=>reducedMotion.matches?0:125;
function revealWelcome(){
 revealTimers.forEach(clearTimeout);revealTimers=[];
 $('#welcomeStatus').textContent='';
 ['startBrowse','startMealTree','startPreset'].forEach(id=>{const button=$('#'+id);button.disabled=false;button.classList.add('ready');});
 restoreMealTree();
}
async function changeScreen(home){
 if(!activeAccount||!state||screenBusy)return;screenBusy=true;
 const outgoing=home?$('#plannerApp'):$('#welcome'),incoming=home?$('#welcome'):$('#plannerApp');
 outgoing.inert=true;outgoing.classList.add('screen-leaving');
 await new Promise(resolve=>setTimeout(resolve,gentleDuration()));
 outgoing.hidden=true;outgoing.classList.remove('screen-leaving');
 incoming.classList.add('screen-entering');incoming.hidden=false;incoming.inert=false;
 if(home){window.scrollTo({top:0,behavior:'instant'});revealWelcome();}
 else{revealTimers.forEach(clearTimeout);goToView('browse');syncBackground();}
 requestAnimationFrame(()=>requestAnimationFrame(()=>incoming.classList.remove('screen-entering')));
 if(home){$('#welcome').setAttribute('tabindex','-1');$('#welcome').focus({preventScroll:true});}
 else{$('h1').focus({preventScroll:true});requestAnimationFrame(moveIndicator);}
 screenBusy=false;
}
$('#startBrowse').onclick=()=>changeScreen(false);
$('#startPreset').onclick=async()=>{await changeScreen(false);goToView('presets');};
$('#startMealTree').onclick=async()=>{
 if(!state){$('#welcomeStatus').textContent='Recipe data is still loading. Please try again.';return;}
 state.mealTree=true;restoreMealTree();save();renderMealTree();await changeScreen(false);goToView('meal-tree');
};
$('#mealTree').onchange=()=>{if(state){state.mealTree=$('#mealTree').checked;restoreMealTree();save();renderMealTree();if(!state.mealTree&&$('#meal-tree').classList.contains('active'))goToView('browse');}};
$('#goHome').onclick=()=>{closeSettings(false);dismissFeedback();changeScreen(true);};
let settingsClosing=false,returnSettingsFocus=true;
function closeSettings(returnFocus=true){
 if(settingsClosing||!$('#plannerSettings').open)return;
 settingsClosing=true;returnSettingsFocus=returnFocus;$('#plannerSettings').classList.add('dialog-leaving');
 setTimeout(()=>{$('#plannerSettings').close();$('#plannerSettings').classList.remove('dialog-leaving');settingsClosing=false;},gentleDuration());
}
$('#openSettings').onclick=()=>{if(discardPersonalEdit()){closeFilterDropdown();closeOverflowDropdown();closeQuantityDropdown();closeCustomShopping();closeShoppingSource();$('#plannerSettings').showModal();}};
$('#logout').onclick=()=>signOut();
$('#welcomeLogout').onclick=()=>signOut();
$('#closeSettings').onclick=()=>closeSettings();
$('#plannerSettings').addEventListener('click',e=>{for(const group of $('#plannerSettings').querySelectorAll('.setting-group[open]'))if(!group.contains(e.target))group.open=false;});
$('#plannerSettings').addEventListener('cancel',e=>{e.preventDefault();closeSettings();});
$('#plannerSettings').addEventListener('close',()=>{closeTutorial();if(returnSettingsFocus&&!$('#plannerApp').hidden)$('#openSettings').focus({preventScroll:true});});
// Lock the background at its current scroll offset while any modal is open.
let modalScroll=null;
function updateModalScrollLock(){const open=!!document.querySelector('dialog[open]');if(open&&modalScroll===null){modalScroll=window.scrollY;document.body.style.setProperty('--modal-scroll-y',-modalScroll+'px');document.documentElement.classList.add('modal-scroll-lock');}else if(!open&&modalScroll!==null){const y=modalScroll;modalScroll=null;document.documentElement.classList.remove('modal-scroll-lock');document.body.style.removeProperty('--modal-scroll-y');window.scrollTo({top:y,behavior:'instant'});}}
for(const dialog of document.querySelectorAll('dialog')){new MutationObserver(updateModalScrollLock).observe(dialog,{attributes:true,attributeFilter:['open']});dialog.addEventListener('close',updateModalScrollLock);}
const tutorialSteps=[
 ['Find meals','Browse or search by recipe and ingredient. Open Filters to narrow by cuisine or cooking style. Tap a card for ingredients, directions and servings.','Choose a recipe','<div class="demo-card"><b>Chicken shawarma</b><button type="button" data-demo="add">Add</button></div>','Tap Add in the example.'],
 ['Build a meal family','Choose a mother in Meal Tree, then one or more compatible daughters. In Preparation, select ingredients to reserve. Review portions and commit the family.','One preparation, two meals','<div class="demo-family"><span>1 · Mother</span><span class="demo-line">↓</span><span>2 · Daughter</span></div>','Solid connections in My Week indicate reserved preparation; dashed lines suggest possible reuse.'],
 ['Set your cooking order','Numbered slots in My Week show cooking order. Drag a number with a mouse, or press and drag it on a phone. Keyboard: focus a number and use arrow keys. Mothers with reserved ingredients must come first.','Try changing the order','<div class="demo-order"><span>1 · Pasta</span><span>2 · Tacos</span><button type="button" data-demo="order">Swap meals</button></div>','Swipe a meal left to remove it. Undo restores it to its original position.'],
 ['Adjust your portions','Tap Servings or Batches, scroll to a whole number, and tap the number or outside the picker. Ingredients and shopping totals scale together.','Example: 4 servings','<div class="demo-card"><span data-demo-portions>4 servings</span><button type="button" data-demo="portions">Double</button></div>','Preparation quantities are shown on the mother; daughters indicate what to reserve.'],
 ['Build your shopping list','The list aggregates ingredients across selected meals. Tap + to add any extra item; name and quantity are required, unit and price are optional.','Try adding an item','<div class="demo-card"><span data-demo-shopping>Apples</span><button type="button" data-demo="shopping" aria-label="Add item">+</button></div>','Tap an existing quantity and scroll the wheel. Save to update the list.'],
 ['Remove and undo','Swipe left on a shopping row or weekly meal. A short swipe reveals Remove; a longer swipe deletes. The Undo button reverses several changes, newest first, even after reopening on the same device.','Practice without changing your plan','<div class="demo-card"><span data-demo-delete>Milk</span><button type="button" data-demo="delete">Remove</button><button type="button" data-demo="undo">Undo</button></div>','Keyboard: focus a row and press Delete.'],
 ['Edit a recipe','Open a recipe, expand Ingredients or Method, then tap the pencil. Edit, select Done to save, Reset to restore the original, or Cancel to discard changes.','Personal edits','<div class="demo-card"><span data-demo-method>Roast 20 min</span><button type="button" data-demo="method">Edit</button></div>','Ingredient edits update the shopping list; method text is personal and is not automatically recalculated.'],
 ['Settings and sync','Change the season or open Pricing and stores for optional beta estimates. The cloud icon shows pending, saved or failed sync. Your account data syncs; undo history is kept on this device.','You’re ready','<div class="demo-family"><span>Browse → My Week → Shopping</span></div>','Return to Settings or tap Done.']
];
let tutorialStep=0;
function renderTutorial(){const [title,text,example,markup,tip]=tutorialSteps[tutorialStep];$('#tutorialProgress').textContent=`${tutorialStep+1} / ${tutorialSteps.length}`;$('#tutorialTitle').textContent=title;$('#tutorialText').textContent=text;$('#tutorialExampleTitle').textContent=example;$('#tutorialExample').innerHTML=markup;$('#tutorialTip').textContent=tip;$('#tutorialMeter').value=tutorialStep+1;$('#tutorialMeter').max=tutorialSteps.length;$('#tutorialPrev').disabled=tutorialStep===0;$('#tutorialNext').textContent=tutorialStep===tutorialSteps.length-1?'Done':'Next';$('#tutorialTitle').focus({preventScroll:true});}
$('#tutorialExample').addEventListener('click',e=>{const b=e.target.closest('[data-demo]');if(!b)return;const root=$('#tutorialExample');switch(b.dataset.demo){case'add':b.textContent=b.textContent==='Add'?'Remove':'Add';break;case'order':{const [a,c]=root.querySelectorAll('span');const temp=a.textContent.slice(4);a.textContent='1 · '+c.textContent.slice(4);c.textContent='2 · '+temp;break;}case'portions':{const t=root.querySelector('[data-demo-portions]');t.textContent=t.textContent==='4 servings'?'8 servings':'4 servings';break;}case'shopping':root.querySelector('[data-demo-shopping]').textContent='Apples · Bananas';break;case'delete':root.querySelector('[data-demo-delete]').textContent='Item removed';break;case'undo':root.querySelector('[data-demo-delete]').textContent='Milk';break;case'method':{const t=root.querySelector('[data-demo-method]');t.textContent=t.textContent==='Roast 20 min'?'Roast 25 min':'Roast 20 min';break;}}});

function closeTutorial(){const d=$('#plannerSettings');d.classList.remove('tutorial-active');$('#tutorialPanel').hidden=true;}
$('#openTutorial').onclick=()=>{tutorialStep=0;$('#plannerSettings').classList.add('tutorial-active');$('#tutorialPanel').hidden=false;renderTutorial();};
$('#tutorialBack').onclick=()=>{closeTutorial();$('#openTutorial').focus({preventScroll:true});};
$('#tutorialPrev').onclick=()=>{if(tutorialStep>0){tutorialStep--;renderTutorial();}};
$('#tutorialNext').onclick=()=>{if(tutorialStep===tutorialSteps.length-1){closeTutorial();$('#openTutorial').focus({preventScroll:true});}else{tutorialStep++;renderTutorial();}};
$('#plannerSettings').addEventListener('click',e=>{if(e.target!==e.currentTarget)return;const r=e.currentTarget.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)closeSettings();});

$('#saveMealSet').onclick=()=>{
 if(!state?.selected.length)return;
 const name=prompt('Name this preset:');if(!name?.trim())return;
 state.mealSets.push({id:Date.now().toString(36)+'-'+Math.random().toString(36).slice(2),name:name.trim().slice(0,100),prepTransfers:(state.prepTransfers||[]).map(x=>({...x})),selected:[...state.selected],portions:Object.fromEntries(state.selected.filter(id=>state.portions[id]).map(id=>[id,state.portions[id]]))});
 save();render();goToView('presets');notice('Preset saved.');
};
$('#generateWeek').onclick=()=>{if(!state)return;if(state.selected.length&&!confirm('Replace this week with six randomly selected meals?'))return;dismissFeedback();generateWeek(data,state);save();render();};
document.addEventListener('click',e=>{const button=e.target.closest('[data-load-preset]');if(!button||!state)return;const set=state.mealSets[Number(button.dataset.loadPreset)];if(!set)return;if(state.selected.length&&!confirm('Replace this week with '+set.name+'?'))return;dismissFeedback();loadMealSet(data,state,set);save();render();goToView('weekly');notice('Loaded '+set.name+'.'+(state.selected.length<set.selected.length?' Unavailable or buried recipes were skipped.':''));});
document.addEventListener('click',e=>{
 const bury=e.target.closest('[data-bury]'),resurrect=e.target.closest('[data-resurrect]');if(!state)return;
 if(bury){if(!discardPersonalEdit())return;const id=bury.dataset.bury;dismissFeedback();pruneMealLinks(id);buryRecipe(state,id);previewId=null;$('#recipePreview').close();save();render();goToView('graveyard');notice('Recipe moved to the graveyard. You can resurrect it here.');}
 if(resurrect){state.graveyard=state.graveyard.filter(id=>id!==resurrect.dataset.resurrect);save();render();notice('Recipe resurrected.');}
});

function presetCards(){
 const available=new Map(activeRecipes(data,state).map(r=>[r.id,r]));
 return state.mealSets.map((set,index)=>{
  const recipes=set.selected.map(id=>available.get(id)).filter(Boolean),skipped=set.selected.length-recipes.length;
  return `<article class="card"><h3>${esc(set.name)}</h3><ul>${recipes.map(r=>`<li>${esc(presetRecipeName(r))}</li>`).join('')}</ul>${skipped?`<p class="small">${skipped} unavailable or buried ${skipped===1?'recipe is':'recipes are'} skipped.</p>`:''}<button class="btn" data-load-preset="${index}" ${recipes.length?'':'disabled'}>Use preset for this week</button><div class="preset-actions"><button class="btn secondary" data-edit-preset="${index}" data-preset-action="rename">Rename</button><button class="btn secondary" data-edit-preset="${index}" data-preset-action="update" ${state.selected.length?'':'disabled'}>Update from weekly selection</button><button class="btn secondary" data-edit-preset="${index}" data-preset-action="delete">Delete</button></div></article>`;
 }).join('')||'<div class="empty">No presets yet.</div>';
}

function editPreset(index,action){
 if(!state)return;
 const preset=state.mealSets[index];if(!preset)return;
 if(action==='rename'){
  const name=prompt('Rename this preset:',preset.name);if(!name?.trim())return;
  preset.name=name.trim().slice(0,100);
 }else if(action==='update'){
  if(!state.selected.length)return;
  if(!confirm('Replace the meals and portions in '+preset.name+' with your current weekly selection?'))return;
  preset.selected=[...state.selected];preset.prepTransfers=(state.prepTransfers||[]).map(x=>({...x}));
  preset.portions=Object.fromEntries(state.selected.map(id=>{const recipe=data.recipes.find(r=>r.id===id);return [id,state.portions[id]??(recipe?.servings>0?recipe.servings:1)];}));
 }else if(action==='delete'){
  if(!confirm('Delete the preset '+preset.name+'? Your weekly selection will stay as it is.'))return;
  state.mealSets.splice(index,1);
 }else return;
 save();render();notice(action==='delete'?'Preset deleted.':action==='rename'?'Preset renamed.':'Preset updated.');
}
document.addEventListener('click',e=>{const button=e.target.closest('[data-edit-preset]');if(button)editPreset(Number(button.dataset.editPreset),button.dataset.presetAction);});

function amountText(quantity,sourceUnit,foodId,decimal=false){
 const a=displayAmount(quantity,sourceUnit,foodId,data.conversions);
 return `${a.quantity===null?'N/A':decimal?a.quantity.toFixed(1):fraction(a.quantity)} ${a.unit}`;
}
function shoppingAmount(item){if(item.quantity===null)return 'Unspecified';if(item.custom)return personalText(shoppingQuantity(item.quantity),true)+' '+esc(item.unit);const a=shoppingDisplayAmount(item,personalData(),state),changed=item.quantityEdited||item.recipeQuantityEdited;return personalText(`${a.estimated||item.estimatedUnspecified?'≈ ':''}${shoppingQuantity(a.quantity)}`,changed)+' '+esc(a.unit);}
function componentMarkup(recipe,rows,renderRow){
 return groupRecipeIngredients(recipe,rows).map(group=>`<li class="ingredient-component"><h4>${esc(group.name)}</h4><ul>${group.items.map(renderRow).join('')}</ul></li>`).join('');
}
function ingredientMarkup(recipe){
 const foods=new Map(data.foods.map(f=>[f.id,f]));
 const originalRows=new Map(preparationRows(data,state,recipe).map(i=>[i.id,i]));
 const editedData=personalData();
 return componentMarkup(recipe,preparationRows(editedData,state,recipe),row=>{
  const food=foods.get(row.foodId),rangeUnit=displayAmount(row.quantityMax??row.quantity,row.unit,row.foodId,data.conversions).unit,main={...(convertAmount(row.quantity,row.unit,rangeUnit,row.foodId,data.conversions)||{quantity:null}),unit:rangeUnit};
  const upper=row.quantityMax!=null?convertAmount(row.quantityMax,row.unit,main.unit,row.foodId,data.conversions):null;
  const amount=`${row.estimated?'≈ ':''}${main.quantity===null?'Unspecified':fraction(main.quantity)}${upper?'–'+fraction(upper.quantity):''}`;
  const baseline=originalRows.get(row.id),changed=!baseline||!sameAmount(row.quantity,baseline.quantity)||!sameAmount(row.quantityMax,baseline.quantityMax);
  const amountMarkup=personalText(amount,changed)+' '+esc(main.unit),name=food?.name||row.foodId;
  if(row.reservedFrom)return `<li class="ingredient-row reserved-ingredient">${foodIcon(food)}<strong>Use ${amountMarkup} reserved ${esc(name)}</strong><span class="prep-note">Prepared with ${esc(presetRecipeName(data.recipes.find(r=>r.id===row.reservedFrom)))}. Do not prepare again.</span></li>`;
  if(!row.extras.length)return `<li class="ingredient-row">${foodIcon(food)}<span>${amountMarkup} ${esc(name)}</span></li>`;
  const original=editedData.ingredients.find(i=>i.id===row.id),raw=data.ingredients.find(i=>i.id===row.id),base=original?.quantity==null?null:original.quantity*scaleFor(recipe,state.portions);
  const own=original?`Use ${personalText(base===null?'an unspecified amount':amountText(base,original.unit,row.foodId)+(original.quantityMax!=null?'–'+amountText(original.quantityMax*scaleFor(recipe,state.portions),original.unit,row.foodId):''),raw&&!sameAmount(raw.quantity,original.quantity))} for this meal`:'For another meal';
  const reserve=row.extras.map(x=>{const old=baseline?.extras.find(y=>y.daughterId===x.daughterId&&y.foodId===x.foodId);return `Reserve <strong>${personalText(amountText(x.quantity,x.unit,x.foodId),!old||!sameAmount(x.quantity,old.quantity))}</strong> for ${esc(presetRecipeName(data.recipes.find(r=>r.id===x.daughterId)))}`;}).join(' · ');
  return `<li class="ingredient-row prep-extra">${foodIcon(food)}<strong>${row.extras.some(x=>x.cookedTarget)?'Cooked reserve target:':'Prepare'} ${amountMarkup} ${esc(name)}</strong><span class="prep-note">${own} · ${reserve}</span>${row.extras.some(x=>x.cookedTarget)?'<span class="prep-note">Raw quantity needs a cooking yield.</span>':''}</li>`;
 })||'<li>Ingredients unavailable. Open the original recipe source before shopping or cooking.</li>';
}
function ingredientEditMarkup(recipe){
 const foods=new Map(data.foods.map(f=>[f.id,f]));const base=new Map(data.ingredients.filter(i=>i.recipeId===recipe.id).map(i=>[i.id,i]));
 const factor=scaleFor(recipe,state.portions),scaled=n=>n==null?null:n*factor;
 return `<li class="personal-edit-hint">Editing as ${esc(activeAccount?.name||'')}. Quantities for the selected portions, before any shared preparation. Enter numbers, fractions or ranges.</li>`+componentMarkup(recipe,personalData().ingredients.filter(i=>i.recipeId===recipe.id),i=>{
  const original=base.get(i.id),value=rangeInputText(scaled(i.quantity),scaled(i.quantityMax)),originalText=rangeInputText(scaled(original.quantity),scaled(original.quantityMax)),name=foods.get(i.foodId)?.name||i.foodId;
  return `<li class="ingredient-row personal-ingredient-editor">${foodIcon(foods.get(i.foodId))}<label class="personal-quantity-label"><span>${esc(name)}</span><span class="personal-quantity-field"><input type="text" class="personal-quantity-input" data-personal-ingredient="${esc(i.id)}" data-initial="${esc(value)}" data-original="${esc(originalText)}" value="${esc(value)}" placeholder="Unspecified" aria-label="Quantity of ${esc(name)}"><span>${esc(i.unit)}</span></span></label><button type="button" class="personal-reset-button" data-personal-reset-field aria-label="Reset ${esc(name)} quantity">Reset</button></li>`;
 });
}
let treeZoom=1;
const compactTree=matchMedia('(max-width: 600px)');
function renderTreeOverview(){
 if(!data||!state)return;
 const live=new Map(activeRecipes(data,state).map(r=>[r.id,r]));
 const {families,isolated}=layoutMealFamilies(data.transformations,live.keys(),compactTree.matches),selected=new Set(treeDraftIds(treeDraft));
 const scrolls=new Map([...document.querySelectorAll('.tree-family-viewport')].map(el=>[el.dataset.family,[el.scrollLeft,el.scrollTop]]));
 const kind=e=>['direct','strong','conditional'].includes(e.confidence)?e.confidence:'conditional';
 const graphs=families.map((family,index)=>{
  const {id,nodes,paths,width,height}=family,markerId=k=>`family-${id}-arrow-${k}`;
  const markers=['direct','strong','conditional'].map(k=>`<marker id="${markerId(k)}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="5" markerHeight="5" orient="auto"><path class="tree-arrow ${k}" d="M0 0L10 5L0 10Z"/></marker>`).join('');
  const lines=paths.map(({edge:e,d})=>`<path class="tree-edge ${kind(e)}" data-edge-id="${esc(e.id)}" d="${esc(d)}" marker-end="url(#${markerId(kind(e))})"><title>${esc(e.parent+' → '+e.daughter+': '+e.reused_component+' ('+e.confidence+')')}</title></path>`).join('');
  const cards=nodes.map(n=>{const r=live.get(n.id),name=presetRecipeName(r);return `<div class="tree-graph-node" data-graph-recipe="${esc(n.id)}" data-draft-selected="${selected.has(n.id)}" style="left:${n.x}px;top:${n.y}px;width:${n.w}px;height:${n.h}px" title="${esc(name)}">${thumbnail(r)}<span>${esc(name)}</span></div>`;}).join('');
  return `<details class="tree-family" data-disclosure="tree:family:${esc(id)}"><summary class="tree-family-heading"><span class="tree-family-name">Family ${index+1}</span><span>${nodes.length} meals · ${paths.length} paths</span></summary><div class="tree-family-viewport" data-family="${id}" tabindex="0" aria-label="Family ${index+1} graph; scroll to see all meals"><div class="tree-graph-size" style="width:${width*treeZoom}px;height:${height*treeZoom}px"><div class="tree-graph-canvas" style="width:${width}px;height:${height}px;transform:scale(${treeZoom})"><svg class="tree-family-paths" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="${paths.length} directed meal transformation relationships"><defs>${markers}</defs>${lines}</svg>${cards}</div></div></div></details>`;
 }).join('');
 const unlinked=isolated.length?`<details class="tree-unlinked" data-disclosure="tree:unlinked"><summary>Recipes without connections (${isolated.length})</summary><ul>${isolated.map(id=>live.get(id)).sort((a,b)=>presetRecipeName(a).localeCompare(presetRecipeName(b))).map(r=>`<li>${esc(presetRecipeName(r))}</li>`).join('')}</ul></details>`:'';
 htmlView('#mealTreeGraph',graphs||unlinked?graphs+unlinked:'<div class="empty">No meal transformation data available.</div>');
 for(const el of document.querySelectorAll('.tree-family-viewport'))if(scrolls.has(el.dataset.family)){[el.scrollLeft,el.scrollTop]=scrolls.get(el.dataset.family);}
 $('#treeZoomReset').textContent=`${Math.round(treeZoom*100)}%`;$('#treeZoomOut').disabled=treeZoom<=.6;$('#treeZoomIn').disabled=treeZoom>=1.6;
}
compactTree.addEventListener('change',()=>{if($('#treeOverview').open)renderTreeOverview();});
let treeDraft=newTreeDraft(),treeDraftOwner=null;
function treePortion(recipe){return portionPicker(recipe,treeDraft.portions[recipe.id]??(recipe.servings>0?recipe.servings:1),true);}
function treeRecipeCard(recipe,kind){
 const selected=kind==='mother'?treeDraft.motherId===recipe.id:treeDraft.daughters.includes(recipe.id);
 return `<article class="card tree-choice ${selected?'chosen':''}"><button class="tree-recipe-button" data-tree-${kind}="${esc(recipe.id)}" aria-pressed="${selected}">${thumbnail(recipe)}<span>${esc(presetRecipeName(recipe))}</span></button>${selected?treePortion(recipe):''}</article>`;
}
function treeLiveEdges(){const live=new Set(activeRecipes(data,state).map(r=>r.id));return (data.transformations?.edges||[]).filter(e=>live.has(e.parent_id)&&live.has(e.daughter_id));}
function renderMealTree(){
 if(!data||!state)return;
 if(treeDraftOwner!==state){treeDraftOwner=state;treeDraft=newTreeDraft();}
 const live=new Map(activeRecipes(data,state).map(r=>[r.id,r])),edges=treeLiveEdges();
 if(treeDraft.motherId&&!live.has(treeDraft.motherId))treeDraft=newTreeDraft();
 treeDraft.daughters=treeDraft.daughters.filter(id=>edges.some(e=>e.parent_id===treeDraft.motherId&&e.daughter_id===id));
 const ids=treeDraftIds(treeDraft),mother=live.get(treeDraft.motherId),draftState={selected:ids,graveyard:state.graveyard,prepTransfers:treeDraft.prepTransfers},transfers=activeTransfers(personalData(),draftState);
 let content='';
 if(treeDraft.step===1){
  const parents=new Set(edges.map(e=>e.parent_id)),query=treeDraft.search.toLowerCase();
  const recipes=[...live.values()].filter(r=>parents.has(r.id)&&presetRecipeName(r).toLowerCase().includes(query));
  content=`<div class="tree-stage-header tree-stage-search"><h3 data-tree-heading>Choose a mother meal</h3><label class="tree-search">Find a recipe<span class="tree-search-field"><svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4 4"/></svg><input id="treeSearch" type="search" value="${esc(treeDraft.search)}" placeholder="Search mother meals" autocomplete="off"></span></label></div><div class="tree-choice-grid">${recipes.map(r=>treeRecipeCard(r,'mother')).join('')||'<p class="empty">No matching mother meals.</p>'}</div>`;
 }else if(mother&&treeDraft.step===2){
  const daughters=edges.filter(e=>e.parent_id===mother.id).map(e=>live.get(e.daughter_id));
  content=`<div class="tree-mother card">${thumbnail(mother)}<div><span class="small">Mother meal</span><h3>${esc(presetRecipeName(mother))}</h3>${treePortion(mother)}</div></div><div class="tree-stage-header"><h3 data-tree-heading>Choose daughter meals</h3></div><div class="tree-choice-grid">${daughters.map(r=>treeRecipeCard(r,'daughter')).join('')}</div>`;
 }else if(mother&&treeDraft.step===3){
  content='<div class="tree-stage-header"><h3 data-tree-heading>Prepare together</h3><p class="small">Choose what to reserve for each daughter meal. These choices are optional.</p></div>'+treeDraft.daughters.map(id=>{
   const recipe=live.get(id),edge=edges.find(e=>e.parent_id===mother.id&&e.daughter_id===id),candidates=transferCandidates(personalData(),edge);
   return `<article class="card tree-preparation"><h4>${esc(presetRecipeName(recipe))}</h4><div class="tree-ingredients">${candidates.map(i=>{
    const checked=transfers.some(t=>t.ingredient.id===i.id&&t.edge.id===edge.id);
    const quantity=i.quantity===null?null:Math.max(i.quantity,i.quantityMax||0)*scaleFor(recipe,treeDraft.portions);
    return `<label><input type="checkbox" data-draft-edge="${esc(edge.id)}" data-draft-ingredient="${esc(i.id)}" ${checked?'checked':''} ${i.available?'':'disabled'}> ${esc(i.name)}${!i.available?' (quantity unavailable)':''}</label>${checked?`<p class="prep-note">${i.cookedTarget?'Reserve a cooked target of':'Prepare'} <strong>${esc(amountText(quantity,i.unit,i.foodId))} ${esc(i.name)}</strong> ${i.cookedTarget?'':'extra '}with the mother meal.${i.cookedTarget?' Raw quantity needs a cooking yield.':''}</p>`:''}`;
   }).join('')||'<p class="small">No ingredients available for shared preparation.</p>'}</div><details class="tree-prep-details" data-disclosure="draft:${esc(edge.id)}"><summary>Preparation details</summary><p class="small">${esc(edge.adaptation)}</p><p class="small">Relationship: ${esc(edge.confidence)}. Retain the daughter’s listed ingredients and cuts. Shopping quantities stay unchanged.</p><p>${safeLink(recipe.sourceUrl,'Recipe source')}</p></details></article>`;
  }).join('');
 }else if(mother&&treeDraft.step===4){
  content=`<div class="tree-stage-header"><h3 data-tree-heading>Review your meal family</h3></div><div class="tree-review card">${ids.map(id=>{const recipe=live.get(id);return `<div class="tree-review-row">${thumbnail(recipe)}<div>${esc(presetRecipeName(recipe))}${treePortion(recipe)}</div></div>`;}).join('')}</div><p class="small">Add this family when you’re ready. Duplicate meals keep the higher portion count.</p>`;
 }
 htmlView('#treeGuide',content);
 document.querySelectorAll('[data-tree-step]').forEach(el=>{const n=Number(el.dataset.treeStep),current=n===treeDraft.step,done=n<treeDraft.step;el.classList.toggle('current',current);el.classList.toggle('complete',done);el.querySelector('.tree-step-number').textContent=done?'✓':String(n);if(current)el.setAttribute('aria-current','step');else el.removeAttribute('aria-current');el.setAttribute('aria-label',el.querySelector('.tree-step-name').textContent+(done?' (completed)':''));});
 $('#treeDraftSummary').textContent=ids.length?`${ids.length} ${ids.length===1?'meal':'meals'} selected · ${transfers.length} ${transfers.length===1?'ingredient':'ingredients'} prepared together`:'Choose a mother meal to begin';
 $('#treeBack').hidden=treeDraft.step===1;$('#treeClear').disabled=!mother;
 $('#treeDraftSummary').closest('.tree-draft-bar').hidden=treeDraft.step===1&&!mother;
 $('#treeNext').hidden=treeDraft.step===4;$('#treeNext').disabled=!mother||(treeDraft.step===2&&!treeDraft.daughters.length);
 $('#treeNext').textContent=treeDraft.step===3?'Review':'Continue';
 $('#treeCommit').hidden=treeDraft.step!==4;$('#treeCommit').textContent=`Add ${ids.length} ${ids.length===1?'meal':'meals'} to week`;
 if($('#treeOverview').open)renderTreeOverview();
}
function focusTreeGuide(){const heading=$('#treeGuide [data-tree-heading]')||$('#treeGuide h3');if(heading){heading.tabIndex=-1;heading.focus({preventScroll:true});heading.scrollIntoView({block:'nearest',behavior:reducedMotion.matches?'instant':'smooth'});}}
$('#treeOverview').addEventListener('toggle',()=>{if($('#treeOverview').open)renderTreeOverview();});
$('#treeZoomIn').onclick=()=>{treeZoom=Math.min(1.6,Math.round((treeZoom+.2)*10)/10);renderTreeOverview();};
$('#treeZoomOut').onclick=()=>{treeZoom=Math.max(.6,Math.round((treeZoom-.2)*10)/10);renderTreeOverview();};
$('#treeZoomReset').onclick=()=>{treeZoom=1;renderTreeOverview();};
$('#treeBack').onclick=()=>{treeDraft.step=Math.max(1,treeDraft.step-1);renderMealTree();focusTreeGuide();};
$('#treeNext').onclick=()=>{if($('#treeNext').disabled)return;treeDraft.step=Math.min(4,treeDraft.step+1);renderMealTree();focusTreeGuide();};
$('#treeClear').onclick=()=>{treeDraft=newTreeDraft();renderMealTree();focusTreeGuide();};
$('#treeCommit').onclick=()=>{
 if(treeDraft.step!==4)return;
 try{const before=[...state.selected],beforeTransfers=state.prepTransfers.map(t=>({...t})),beforePortions={...state.portions};const count=commitTreeDraft(personalData(),state,treeDraft);dismissFeedback();save();recordUndo('week',{before,after:[...state.selected],beforeTransfers,afterTransfers:state.prepTransfers.map(t=>({...t})),beforePortions,afterPortions:{...state.portions}});treeDraft=newTreeDraft();render();updatePreview();goToView('weekly');notice(`${count} meals merged into your week. Duplicate meals kept the higher portion count.`);}catch(error){notice(error.message);}
};
document.addEventListener('click',e=>{
 const mother=e.target.closest('[data-tree-mother]'),daughter=e.target.closest('[data-tree-daughter]');if(!state)return;
 if(mother){chooseTreeMother(treeDraft,mother.dataset.treeMother);renderMealTree();focusTreeGuide();}
 if(daughter){const id=daughter.dataset.treeDaughter;toggleTreeDaughter(treeDraft,id);renderMealTree();document.querySelector(`[data-tree-daughter="${id}"]`)?.focus({preventScroll:true});}
});
document.addEventListener('input',e=>{if(e.target.id!=='treeSearch')return;const position=e.target.selectionStart;treeDraft.search=e.target.value;renderMealTree();$('#treeSearch').focus({preventScroll:true});try{$('#treeSearch').setSelectionRange(position,position);}catch{}});
document.addEventListener('change',e=>{
 const el=e.target;
 if(el.dataset.treePortion&&el.tagName==='SELECT'){const n=Number(el.value);if(!el.validity.valid||!Number.isInteger(n)||n<1||n>1000){el.reportValidity();const recipe=data.recipes.find(r=>r.id===el.dataset.treePortion);el.value=treeDraft.portions[recipe.id]??(recipe.servings>0?recipe.servings:1);return;}treeDraft.portions[el.dataset.treePortion]=n;renderMealTree();document.querySelector(`[data-tree-portion="${el.dataset.treePortion}"]`)?.focus({preventScroll:true});}
 if(el.dataset.draftIngredient){treeDraft.prepTransfers=treeDraft.prepTransfers.filter(t=>t.ingredientId!==el.dataset.draftIngredient);if(el.checked)treeDraft.prepTransfers.push({edgeId:el.dataset.draftEdge,ingredientId:el.dataset.draftIngredient});renderMealTree();document.querySelector(`[data-draft-ingredient="${el.dataset.draftIngredient}"]`)?.focus({preventScroll:true});}
});

function editRoot(section){if(section==='shopping')return $('#shopping');return [...document.querySelectorAll('#previewBody .recipe-section')].find(el=>el.dataset.disclosure===previewId+':'+section)?.parentElement;}
function editError(message){const el=editRoot(editSession?.section)?.querySelector('.personal-edit-error');if(el){el.textContent=message;el.hidden=!message;}else notice(message);}
function renderEditControls(section){const root=editRoot(section);if(!root)return;const label=section==='shopping'?'shopping quantities':section;const old=root.querySelector(':scope > .personal-edit-controls');if(old)old.outerHTML=editControls(section,label);else if(section==='shopping')$('#shoppingEditHeader').innerHTML=editControls(section,label);}
function restoreRecipeEditing(section){if(!previewId)return;const recipe=data.recipes.find(r=>r.id===previewId);const root=editRoot(section);if(!root)return;if(section==='ingredients')$('#previewIngredients').innerHTML=ingredientMarkup(recipe);else $('#previewMethod').outerHTML=methodMarkup(recipe);root.querySelector('.personal-edit-error')?.remove();renderEditControls(section);$('#previewBody [data-portion]').disabled=false;$('#previewSelect').disabled=false;$('#previewStar').disabled=false;}
function discardPersonalEdit(){if(!editSession)return true;if(!confirm('Discard unfinished personal edits?'))return false;endPersonalEdit();return true;}
function endPersonalEdit(){if(!editSession)return;const section=editSession.section;editSession=null;if(section==='shopping'){renderShopping(currentShopping());}else restoreRecipeEditing(section);editRoot(section)?.querySelector('[data-personal-toggle]')?.focus({preventScroll:true});}
function startPersonalEdit(section){
 if(editSession){if(editSession.section===section){finishPersonalEdit();return;}if(!discardPersonalEdit())return;}
 if(section==='shopping'){
  const items=currentShopping();if(!items.length)return;dismissFeedback();
  editSession={section,plan:personalPlanKey(data,state),items};renderShopping(items);$('#shoppingList input[data-personal-shopping]')?.focus({preventScroll:true});return;
 }
 if(!previewId)return;const recipe=data.recipes.find(r=>r.id===previewId),root=editRoot(section);if(!root)return;dismissFeedback();
 editSession={section,recipeId:recipe.id,factor:scaleFor(recipe,state.portions)};
 root.querySelector('details').open=true;renderEditControls(section);
 $('#previewBody [data-portion]').disabled=true;$('#previewSelect').disabled=true;$('#previewStar').disabled=true;
 if(section==='ingredients')$('#previewIngredients').innerHTML=ingredientEditMarkup(recipe);
 else {const value=personalMethod(recipe,personalEdits);$('#previewMethod').innerHTML=`<p class="personal-edit-hint">Editing as ${esc(activeAccount?.name||'')}.</p><textarea class="personal-method-input" id="personalMethodInput" rows="7" maxlength="20000" data-original="${esc(originalMethod(recipe))}" aria-label="Personal recipe method"></textarea>`;$('#personalMethodInput').value=value;}
 root.querySelector('details').insertAdjacentHTML('beforeend','<p class="personal-edit-error" role="alert" hidden></p>');
 root.querySelector('input,textarea')?.focus({preventScroll:true});
}
function finishPersonalEdit(){
 if(!editSession)return true;
 const session=editSession,section=session.section,next=JSON.parse(JSON.stringify(personalEdits));
 try{
  if(section==='method'){
   const r=data.recipes.find(r=>r.id===session.recipeId),text=$('#personalMethodInput').value;
   if(text.length>20000)throw Error('Method text must be under 20,000 characters.');
   if(text===originalMethod(r))delete next.methods[r.id];else next.methods[r.id]=text;
  }else if(section==='ingredients'){
   const original=new Map(data.ingredients.filter(i=>i.recipeId===session.recipeId).map(i=>[i.id,i]));
   for(const field of $('#previewIngredients').querySelectorAll('[data-personal-ingredient]')){
    const row=original.get(field.dataset.personalIngredient);if(!row)continue;
    if(field.value===field.dataset.original){delete next.ingredients[row.id];continue;}
    if(field.value===field.dataset.initial)continue;
    try{const value=parsePersonalRange(field.value);const q=value.quantity==null?null:value.quantity/session.factor, max=value.quantityMax==null?null:value.quantityMax/session.factor;if(q>1e9||max>1e9)throw Error('Quantity is too large.');if(sameAmount(q,row.quantity)&&sameAmount(max,row.quantityMax))delete next.ingredients[row.id];else next.ingredients[row.id]={quantity:q,quantityMax:max,unit:row.unit};}catch(e){field.focus();throw Error(`${field.getAttribute('aria-label')}: ${e.message}`);}
   }
  }else{
   if(session.plan!==personalPlanKey(data,state))throw Error('The meal plan has changed. Cancel and reopen shopping edits.');
   const overrides={...(next.shopping[session.plan]||{})};
   for(const field of $('#shoppingList').querySelectorAll('[data-personal-shopping]')){
    const item=session.items[Number(field.dataset.personalShopping)];if(!item)continue;
    if(field.value===field.dataset.original){delete overrides[item.key];continue;}
    if(field.value===field.dataset.initial)continue;
    try{const {quantity}=parsePersonalRange(field.value,{range:false});if(quantity===null){delete overrides[item.key];continue;}const c=convertAmount(quantity,field.dataset.unit,item.unit,item.foodId,data.conversions);if(!c||!Number.isFinite(c.quantity)||c.quantity>1e9)throw Error('Quantity cannot be converted to the shopping unit.');if(sameAmount(c.quantity,item.baseQuantity))delete overrides[item.key];else overrides[item.key]={quantity:c.quantity,unit:item.unit};}catch(e){field.focus();throw Error(`${item.name}: ${e.message}`);}
   }
   if(Object.keys(overrides).length)next.shopping[session.plan]=overrides;else delete next.shopping[session.plan];
  }
  savePersonal(next);endPersonalEdit();render();updatePreview();return true;
 }catch(e){editError(e.message);return false;}
}
document.addEventListener('click',e=>{
 const b=e.target.closest('[data-personal-toggle],[data-personal-reset-section],[data-personal-reset-field],[data-personal-cancel]');if(!b||!state)return;
 if(b.hasAttribute('data-personal-toggle')){startPersonalEdit(b.dataset.personalToggle);return;}
 if(!editSession)return;
 if(b.hasAttribute('data-personal-cancel')){endPersonalEdit();return;}
 if(b.hasAttribute('data-personal-reset-section')){for(const input of editRoot(editSession.section).querySelectorAll('[data-original]'))input.value=input.dataset.original;editError('');return;}
 const input=b.closest('.personal-ingredient-editor,.shopping-item')?.querySelector('[data-original]');if(input){input.value=input.dataset.original;editError('');input.focus();}
});
function shoppingEditField(item,index){
 const source=personalData(),display=shoppingDisplayAmount(item,source,state),base=shoppingDisplayAmount({...item,quantity:item.baseQuantity},source,state);
 // Use the current displayed unit for both values, including when the display-unit threshold changes.
 const original=item.baseQuantity===null?null:convertAmount(item.baseQuantity,item.unit,display.unit,item.foodId,data.conversions)?.quantity;
 const initial=numberInputText(display.quantity),originalText=numberInputText(original??(item.baseQuantity===null?null:base.unit===display.unit?base.quantity:null));
 return `<span class="personal-quantity-field"><input type="text" class="personal-quantity-input" data-personal-shopping="${index}" data-unit="${esc(display.unit)}" data-initial="${esc(initial)}" data-original="${esc(originalText)}" value="${esc(initial)}" placeholder="Unspecified" aria-label="Shopping quantity of ${esc(item.name)}"><span>${esc(display.unit)}</span><button type="button" class="personal-reset-button" data-personal-reset-field aria-label="Reset ${esc(item.name)} shopping quantity">Reset</button></span>`;
}
function shoppingPrice(item,field){
 if(item.quantity===0)return money(0);
 const p=item.offer,n=p?.[field];if(!Number.isFinite(n)||n<0)return '—';
 return `${p.priceEstimated||p.estimatedConversion||item.estimatedConversion?'≈ ':''}${money(n)}`;
}
function shoppingRow(item,index,editing){
 const id=shoppingCheckId(item),checked=!!state.checked[id];
 return `<tr class="shopping-item${checked&&!editing?' collected-item':''}" data-shopping-index="${index}" tabindex="0" aria-label="${esc(item.name)}; swipe left or press Delete to remove"><th scope="row"><div class="shopping-name"><label class="shopping-check"><input type="checkbox" data-check="${esc(id)}" ${checked?'checked':''} ${editing?'disabled':''} aria-label="Collected ${esc(item.name)}"></label><button type="button" class="item-name shopping-product" data-shopping-source aria-haspopup="dialog" aria-expanded="false" aria-controls="shoppingSourcePopover" title="${esc(item.estimatedUnspecified?'Estimated shopping quantity: source recipe did not specify an amount':'Recipes and store reference')}">${esc(item.name)}${!state.groupByStore&&item.optional?' <small>(optional)</small>':''}${!state.groupByStore&&item.quantity===0?' <small>(no purchase)</small>':''}</button></div></th><td class="shopping-amount-cell">${editing&&!item.custom?shoppingEditField(item,index):`<button type="button" class="shopping-quantity-button" data-shopping-quantity="${index}" aria-expanded="false" aria-haspopup="dialog" aria-label="Change quantity of ${esc(item.name)}">${shoppingAmount(item)}<span aria-hidden="true" class="quantity-chevron">⌄</span></button>`}</td>${state.showPrices?`<td class="shopping-cost">${shoppingPrice(item,'useCost')}</td><td class="shopping-cost">${shoppingPrice(item,'purchaseCost')}</td>`:''}</tr>`;
}
let quantityAnchor=null,quantityContext=null;
const quantityPanel=$('#shoppingQuantityDropdown');
function closeQuantityDropdown(focus=false){if(!quantityAnchor)return;quantityPanel.hidden=true;clearTimeout(wheelTimer);wheelGeneration++;quantityAnchor.setAttribute('aria-expanded','false');if(focus&&quantityAnchor.isConnected)quantityAnchor.focus({preventScroll:true});quantityAnchor=null;quantityContext=null;if(quantityPanel.parentElement!==document.body)document.body.appendChild(quantityPanel);}
let wheelValues=[],wheelIndex=0,wheelTimer=null,wheelGeneration=0,wheelStep=1,wheelStart=0,wheelMin=0,wheelMax=Infinity;
// Sub-unit shopping amounts step in multiples of their displayed quantity.
// Keep the wheel at two decimal places, with 0.01 as the smallest positive step.
function wheelModel(n,portion=false){const q=Number.isFinite(n)?Math.max(0,n):1,integer=Number.isInteger(q)||Math.abs(q-Math.round(q))<1e-9,step=portion||integer?1:q>0&&q<1?Math.max(0.01,Number(q.toFixed(2))):0.25,min=portion?1:0,index=Math.max(min,Math.round(q/step)),start=Math.max(min,index-50),end=Math.max(start+100,index+50);return {step,index,min,start,end};}
function drawQuantityWheel(start,end,selected){end=Math.min(end,wheelMax);start=Math.max(wheelMin,Math.min(start,end));wheelStart=start;wheelValues=Array.from({length:end-start+1},(_,i)=>Number(((start+i)*wheelStep).toFixed(2)));wheelIndex=Math.max(0,Math.min(wheelValues.length-1,selected-start));const wheel=$('#quantityWheel');wheel.innerHTML=wheelValues.map((v,i)=>`<button type="button" role="option" tabindex="-1" id="wheel-option-${i}" data-wheel-index="${i}" aria-selected="false">${esc(shoppingQuantity(v))}</button>`).join('');setWheelIndex(wheelIndex);}
function buildQuantityWheel(n,custom,portion=false){clearTimeout(wheelTimer);wheelGeneration++;wheelMax=portion?1000:Infinity;const m=wheelModel(portion?Math.max(1,Math.min(1000,Math.round(n||1))):n,portion);wheelStep=m.step;wheelMin=m.min;drawQuantityWheel(m.start,m.end,m.index);}
function setWheelIndex(index){wheelIndex=Math.max(0,Math.min(wheelValues.length-1,index));const wheel=$('#quantityWheel');for(const b of wheel.querySelectorAll('[aria-selected=true]'))b.setAttribute('aria-selected','false');const b=wheel.children[wheelIndex];if(b){b.setAttribute('aria-selected','true');wheel.setAttribute('aria-activedescendant',b.id);$('#shoppingQuantityValue').value=String(wheelValues[wheelIndex]);$('#quantityWheelCurrent').textContent=shoppingQuantity(wheelValues[wheelIndex]);}}
function centerQuantityWheel(){const wheel=$('#quantityWheel'),b=wheel.children[wheelIndex];if(b)wheel.scrollTop=b.offsetTop-wheel.clientHeight/2+b.offsetHeight/2;}
function stepWheel(delta){const selected=wheelStart+wheelIndex+delta;if(selected<wheelMin||selected>wheelMax)return;if(selected<wheelStart||selected>=wheelStart+wheelValues.length){const start=Math.max(wheelMin,selected-50);drawQuantityWheel(start,start+100,selected);}else setWheelIndex(selected-wheelStart);centerQuantityWheel();}
$('#quantityWheel').addEventListener('scroll',()=>{if(!quantityContext)return;const generation=wheelGeneration,wheel=$('#quantityWheel'),first=wheel.firstElementChild;if(!first)return;const index=Math.round((wheel.scrollTop+wheel.clientHeight/2-first.offsetTop-first.offsetHeight/2)/first.offsetHeight);setWheelIndex(index);clearTimeout(wheelTimer);wheelTimer=setTimeout(()=>{if(!quantityContext||generation!==wheelGeneration)return;if(wheelIndex>=wheelValues.length-2||wheelIndex<=1&&wheelStart>wheelMin){const selected=wheelStart+wheelIndex,start=Math.max(wheelMin,selected-50);drawQuantityWheel(start,start+100,selected);centerQuantityWheel();}},140);});
$('#quantityWheel').addEventListener('click',e=>{const b=e.target.closest('[data-wheel-index]');if(b){setWheelIndex(Number(b.dataset.wheelIndex));applyShoppingQuantity();}});
$('#quantityWheel').addEventListener('keydown',e=>{if(['ArrowUp','ArrowDown','PageUp','PageDown'].includes(e.key)){e.preventDefault();stepWheel(({ArrowUp:-1,ArrowDown:1,PageUp:-5,PageDown:5})[e.key]);}else if(e.key==='Enter'){e.preventDefault();applyShoppingQuantity();}});
$('#wheelLess').onclick=()=>stepWheel(-1);$('#wheelMore').onclick=()=>stepWheel(1);

function presentQuantityDropdown(anchor,value,custom,portion=false){
 const modal=anchor.closest('dialog[open]');(modal||document.body).appendChild(quantityPanel);
 quantityPanel.hidden=false;anchor.setAttribute('aria-expanded','true');$('#resetShoppingQuantity').hidden=portion;buildQuantityWheel(value,custom,portion);$('#shoppingQuantityError').textContent='';
 positionDropdown(quantityPanel,anchor,260);requestAnimationFrame(()=>{if(quantityAnchor===anchor){centerQuantityWheel();$('#quantityWheel').focus({preventScroll:true});}});
}
function openQuantityDropdown(anchor){
 if(quantityAnchor===anchor){applyShoppingQuantity();return;}if(quantityAnchor&&!applyShoppingQuantity(false,true))return;closeCustomShopping();closeShoppingSource();
 const item=currentShopping()[Number(anchor.dataset.shoppingQuantity)];if(!item)return;
 const a=item.custom?{quantity:item.quantity,unit:item.unit}:shoppingDisplayAmount(item,personalData(),state);
 quantityAnchor=anchor;quantityContext={kind:'shopping',key:item.key,plan:item.custom?customShoppingPlan:personalPlanKey(data,state),account:activeAccount.id,unit:a.unit,zip,initial:a.quantity};
 $('#shoppingQuantityName').textContent=item.name;$('#shoppingQuantityUnit').textContent=a.unit||'count';$('#resetShoppingQuantity').disabled=false;presentQuantityDropdown(anchor,a.quantity,item.custom);
}
function openPortionDropdown(anchor){
 if(quantityAnchor===anchor){applyShoppingQuantity();return;}if(quantityAnchor&&!applyShoppingQuantity(false,true))return;
 const tree=anchor.hasAttribute('data-tree-portion'),id=tree?anchor.dataset.treePortion:anchor.dataset.portion,recipe=data.recipes.find(r=>r.id===id);if(!recipe)return;
 const value=(tree?treeDraft.portions:state.portions)[id]??(recipe.servings>0?recipe.servings:1);
 quantityAnchor=anchor;quantityContext={kind:tree?'tree':'portion',id,account:activeAccount.id,initial:value};$('#shoppingQuantityName').textContent=recipe.servings>0?'Servings':'Batches';$('#shoppingQuantityUnit').textContent=recipe.servings>0?'servings':'batches';presentQuantityDropdown(anchor,value,true,true);
}
function applyShoppingQuantity(reset=false,deferRender=false){
 const c=quantityContext;if(!c)return true;if(c.account!==activeAccount?.id){closeQuantityDropdown();return false;}
 const quantity=Number($('#shoppingQuantityValue').value);
 try{
  if(c.kind!=='shopping'){
   if(!Number.isInteger(quantity)||quantity<1||quantity>1000)throw Error('Choose a whole number from 1 to 1000.');
   const changed=quantity!==c.initial;if(changed){if(c.kind==='tree')treeDraft.portions[c.id]=quantity;else{state.portions[c.id]=quantity;save();}}
   const focus=quantityAnchor;closeQuantityDropdown();if(changed){const refresh=()=>{if(c.account!==activeAccount?.id)return;if(c.kind==='tree')renderMealTree();else{render();updatePreview();}};if(deferRender)setTimeout(refresh,0);else refresh();}else if(!deferRender&&focus?.isConnected)focus.focus({preventScroll:true});return true;
  }
  if(c.zip!==zip){closeQuantityDropdown();return false;}
  const item=currentShopping().find(i=>i.key===c.key);if(!item||(!item.custom&&personalPlanKey(data,state)!==c.plan)){closeQuantityDropdown();return false;}
  if(!Number.isFinite(quantity)||quantity<0)throw Error('Enter a valid quantity.');
  if(!reset&&c.initial!==null&&sameAmount(quantity,c.initial)){closeQuantityDropdown();return true;}
  const next=JSON.parse(JSON.stringify(personalEdits)),entries={...(next.shopping[c.plan]||{})};
  if(reset){if(item.custom)entries[item.key]={quantity:item.baseQuantity,unit:item.unit};else delete entries[item.key];}
  else if(item.custom&&quantity===0)entries[removalPrefix+item.key]={quantity:0,unit:'removed'};else if(item.custom){if(!Object.hasOwn(entries,customBasePrefix+item.key))entries[customBasePrefix+item.key]={quantity:item.quantity,unit:item.unit};entries[item.key]={quantity,unit:item.unit};}else{const converted=convertAmount(quantity,c.unit,item.unit,item.foodId,data.conversions);if(!converted||!Number.isFinite(converted.quantity)||converted.quantity>1e9)throw Error('Quantity cannot be converted.');if(sameAmount(converted.quantity,item.baseQuantity))delete entries[item.key];else entries[item.key]={quantity:converted.quantity,unit:item.unit};}
  if(Object.keys(entries).length)next.shopping[c.plan]=entries;else delete next.shopping[c.plan];
  commitShoppingEdit(next,c.plan);closeQuantityDropdown();const refresh=()=>{if(c.account!==activeAccount?.id)return;render();shoppingFeedback(reset?'Quantity reset.':'Quantity updated.');};if(deferRender)setTimeout(refresh,0);else refresh();return true;
 }catch(e){$('#shoppingQuantityError').textContent=e.message;return false;}
}
$('#shoppingQuantityForm').onsubmit=e=>{e.preventDefault();applyShoppingQuantity();};
$('#closeShoppingQuantity').onclick=()=>applyShoppingQuantity();
$('#resetShoppingQuantity').onclick=()=>applyShoppingQuantity(true);
$('#shoppingList').addEventListener('click',e=>{const b=e.target.closest('[data-shopping-quantity]');if(b)openQuantityDropdown(b);});
document.addEventListener('click',e=>{const b=e.target.closest('[data-portion],[data-tree-portion]');if(b?.tagName==='BUTTON')openPortionDropdown(b);});
// Commit before the outside action changes account, view, plan, or DOM. Re-render after its event handlers.
document.addEventListener('click',e=>{
 if(!quantityAnchor||quantityPanel.contains(e.target)||quantityAnchor.contains(e.target))return;
 const target=e.target.closest('[data-shopping-quantity],[data-portion],[data-tree-portion],[data-shopping-source]');
 // If opening another picker or the ingredient details, render the committed
 // state first, then locate the new control. A deferred render could otherwise
 // dismiss a newly opened popup or invalidate its row index.
 if(target){
  const shoppingRow=target.closest('[data-shopping-index]'),key=shoppingRow?currentShopping()[Number(shoppingRow.dataset.shoppingIndex)]?.key:null;
  const kind=target.hasAttribute('data-shopping-source')?'source':target.hasAttribute('data-shopping-quantity')?'shopping':target.hasAttribute('data-tree-portion')?'tree':'portion';
  const id=target.dataset.treePortion||target.dataset.portion,preview=!!target.closest('#recipePreview');
  e.preventDefault();e.stopImmediatePropagation();if(!applyShoppingQuantity())return;
  if(key){const index=currentShopping().findIndex(i=>i.key===key),row=index>=0?document.querySelector(`#shoppingList [data-shopping-index="${index}"]`):null;if(!row)return;if(kind==='source')showShoppingSource(row);else{const button=row.querySelector('[data-shopping-quantity]');if(button)openQuantityDropdown(button);}return;}
  const scope=preview?$('#recipePreview'):document.querySelector(kind==='tree'?'#meal-tree':'#weeklyGrid');const button=scope&&[...scope.querySelectorAll(kind==='tree'?'[data-tree-portion]':'[data-portion]')].find(b=>(b.dataset.treePortion||b.dataset.portion)===id);if(button)openPortionDropdown(button);return;
 }
 if(!applyShoppingQuantity(false,true)){e.preventDefault();e.stopImmediatePropagation();}
},true);
// Left swipe shared by shopping items and weekly meals. Only the active row moves.
let swipe=null,swipedRow=null,swipeDelete=null,suppressShoppingClickUntil=0;
function clearShoppingSwipe(){if(swipedRow){swipedRow.style.removeProperty('--swipe-x');swipedRow.classList.remove('swipe-revealed','swipe-tracking');swipedRow=null;}swipeDelete?.remove();swipeDelete=null;}
function removeSwipeRow(row){if(row.dataset.weekSwipe){if(state.selected.includes(row.dataset.weekSwipe))toggleMeal(row.dataset.weekSwipe);}else changeShopping(currentShopping()[Number(row.dataset.shoppingIndex)]);}
function paintSwipe(row,rect,dx,revealed=false){const width=Math.min(rect.width,Math.max(0,dx));row.style.setProperty('--swipe-x',-width+'px');if(!swipeDelete){swipeDelete=document.createElement('button');swipeDelete.type='button';swipeDelete.className='swipe-delete-action';swipeDelete.textContent='Remove';swipeDelete.addEventListener('click',e=>{e.stopPropagation();const target=swipedRow;clearShoppingSwipe();if(target)removeSwipeRow(target);});document.body.appendChild(swipeDelete);}
 Object.assign(swipeDelete.style,{left:(rect.right-width)+'px',top:rect.top+'px',width:width+'px',height:rect.height+'px',pointerEvents:revealed?'auto':'none'});swipeDelete.tabIndex=revealed?0:-1;}
function finishShoppingSwipe(e,cancel=false){if(!swipe||swipe.id!==e.pointerId)return;const g=swipe;swipe=null;if(!g.dragging)return;g.row.classList.remove('swipe-tracking');suppressShoppingClickUntil=performance.now()+350;if(cancel){clearShoppingSwipe();return;}const threshold=Math.min(g.rect.width*.65,Math.max(115,g.rect.width*.48));if(g.dx>=threshold){clearShoppingSwipe();removeSwipeRow(g.row);return;}if(g.dx>=42){g.row.classList.add('swipe-revealed');paintSwipe(g.row,g.rect,Math.min(80,g.rect.width),true);}else clearShoppingSwipe();}
for(const list of [$('#shoppingList'),$('#weeklyGrid')]){
 list.addEventListener('pointerdown',e=>{if(!e.isPrimary||e.button!==0||e.target.closest('input,a,select,textarea,label,.week-position,button:not(.shopping-product):not(.recipe-open)'))return;const row=e.target.closest('.shopping-item,.week-row');if(!row||editSession)return;clearShoppingSwipe();swipe={id:e.pointerId,row,x:e.clientX,y:e.clientY,dx:0,dragging:false,rect:row.getBoundingClientRect()};});
 list.addEventListener('pointermove',e=>{if(!swipe||swipe.id!==e.pointerId)return;const dx=swipe.x-e.clientX,dy=e.clientY-swipe.y;if(!swipe.dragging){if(Math.abs(dy)>12&&Math.abs(dy)>Math.abs(dx)){swipe=null;return;}if(dx<12||dx<Math.abs(dy)*1.35)return;swipe.dragging=true;swipedRow=swipe.row;swipe.row.classList.add('swipe-tracking');try{list.setPointerCapture(e.pointerId);}catch{}}swipe.dx=Math.max(0,Math.min(dx,swipe.rect.width));paintSwipe(swipe.row,swipe.rect,swipe.dx);if(e.cancelable)e.preventDefault();});
 list.addEventListener('pointerup',e=>finishShoppingSwipe(e));list.addEventListener('pointercancel',e=>finishShoppingSwipe(e,true));list.addEventListener('click',e=>{if(performance.now()<suppressShoppingClickUntil){e.preventDefault();e.stopImmediatePropagation();}},true);
 list.addEventListener('keydown',e=>{if(e.key==='Delete'&&!e.target.closest('input,textarea,select')){const row=e.target.closest('.shopping-item,.week-row')||e.target.closest('.week-slot')?.querySelector('.week-row');if(row){e.preventDefault();removeSwipeRow(row);}}});
}
document.addEventListener('pointerdown',e=>{if(swipedRow&&!swipedRow.contains(e.target)&&!swipeDelete?.contains(e.target))clearShoppingSwipe();});
window.addEventListener('scroll',()=>{if(!swipe?.dragging)clearShoppingSwipe();},true);window.addEventListener('resize',clearShoppingSwipe);
// Drag numbered handle with mouse, or press-and-drag on touch. Keyboard arrows are equivalent.
let weekDrag=null;
const weekGrid=$('#weeklyGrid');
function beginWeekDrag(g){
 if(g.active)return;g.active=true;clearTimeout(g.timer);g.slot.classList.add('week-dragging');g.slot.setAttribute('aria-grabbed','true');
 const rect=g.slot.getBoundingClientRect(),ghost=g.slot.cloneNode(true);ghost.className='week-slot week-drag-ghost';ghost.inert=true;ghost.setAttribute('aria-hidden','true');ghost.removeAttribute('data-week-id');ghost.querySelectorAll('[id]').forEach(el=>el.removeAttribute('id'));
 ghost.style.width=rect.width+'px';ghost.style.left=rect.left+'px';ghost.style.top=rect.top+'px';g.offset=g.start-rect.top;g.ghost=ghost;document.body.appendChild(ghost);navigator.vibrate?.(10);updateWeekDrag(g);
}
function updateWeekDrag(g){
 if(!g.active)return;g.ghost.style.top=(g.y-g.offset)+'px';
 const slots=[...weekGrid.querySelectorAll('.week-slot')].filter(el=>el!==g.slot);let index=slots.findIndex(el=>{const r=el.getBoundingClientRect();return g.y<r.top+r.height/2;});if(index<0)index=slots.length;g.target=index;
 weekGrid.querySelectorAll('.week-drop-before,.week-drop-after').forEach(el=>el.classList.remove('week-drop-before','week-drop-after'));
 if(slots[index])slots[index].classList.add('week-drop-before');else slots.at(-1)?.classList.add('week-drop-after');
}
function weekDragScroll(){const g=weekDrag;if(!g?.active)return;const v=g.y>innerHeight-70?Math.min(18,(g.y-innerHeight+70)/3):g.y<70?-Math.min(18,(70-g.y)/3):0;if(v){window.scrollBy(0,v);updateWeekDrag(g);}g.raf=requestAnimationFrame(weekDragScroll);}
weekGrid.addEventListener('pointerdown',e=>{const handle=e.target.closest('[data-week-handle]');if(!handle||e.button!==0||!e.isPrimary||editSession)return;clearShoppingSwipe();const slot=handle.closest('.week-slot');const g=weekDrag={id:e.pointerId,recipe:handle.dataset.weekHandle,slot,handle,start:e.clientY,y:e.clientY,active:false,target:weekOrder().indexOf(handle.dataset.weekHandle)};try{handle.setPointerCapture(e.pointerId);}catch{}if(e.pointerType!=='mouse')g.timer=setTimeout(()=>{if(weekDrag===g){beginWeekDrag(g);g.raf=requestAnimationFrame(weekDragScroll);}},180);});
weekGrid.addEventListener('pointermove',e=>{const g=weekDrag;if(!g||g.id!==e.pointerId)return;g.y=e.clientY;if(!g.active&&Math.abs(g.y-g.start)<7)return;if(!g.active){beginWeekDrag(g);g.raf=requestAnimationFrame(weekDragScroll);}updateWeekDrag(g);if(e.cancelable)e.preventDefault();});
function endWeekDrag(e,cancel=false){const g=weekDrag;if(!g||g.id!==e.pointerId)return;clearTimeout(g.timer);cancelAnimationFrame(g.raf||0);weekDrag=null;g.ghost?.remove();g.slot.classList.remove('week-dragging');g.slot.removeAttribute('aria-grabbed');weekGrid.querySelectorAll('.week-drop-before,.week-drop-after').forEach(el=>el.classList.remove('week-drop-before','week-drop-after'));if(g.active&&!cancel){reorderWeek(g.recipe,g.target);[...weekGrid.querySelectorAll('[data-week-handle]')].find(el=>el.dataset.weekHandle===g.recipe)?.focus({preventScroll:true});}}
weekGrid.addEventListener('pointerup',e=>endWeekDrag(e));weekGrid.addEventListener('pointercancel',e=>endWeekDrag(e,true));weekGrid.addEventListener('lostpointercapture',e=>endWeekDrag(e,true));
weekGrid.addEventListener('keydown',e=>{const h=e.target.closest('[data-week-handle]');if(!h||!['ArrowUp','ArrowDown','Home','End'].includes(e.key))return;e.preventDefault();const ids=weekOrder(),id=h.dataset.weekHandle,index=ids.indexOf(id),next=e.key==='Home'?0:e.key==='End'?ids.length-1:index+(e.key==='ArrowUp'?-1:1);if(next>=0&&next<ids.length&&reorderWeek(id,next))[...weekGrid.querySelectorAll('[data-week-handle]')].find(el=>el.dataset.weekHandle===id)?.focus({preventScroll:true});});
if(window.ResizeObserver)new ResizeObserver(drawWeekConnections).observe(weekGrid);window.addEventListener('resize',drawWeekConnections);

function summaryCost(total,field){return total.known||!total.unknown?money(total[field]):'N/A';}
function renderShopping(items){
 const incomplete=missingIngredients(),warning=$('#shoppingIngredientWarning');warning.hidden=!incomplete.length;warning.textContent=incomplete.length?'Ingredients unavailable for '+incomplete.map(r=>presetRecipeName(r)).join(', ')+'. Shopping quantities and costs exclude these meals.':'';
 const editing=editSession?.section==='shopping';
 // A live draft must not be overwritten by an unrelated re-render.
 if(editing&&$('#shoppingList').querySelector('[data-personal-shopping]'))return;
 const removed=removedShopping();const restore=$('#removedShopping');restore.hidden=!removed.length;restore.querySelector('summary').textContent=`Removed items (${removed.length})`;restore.querySelector('[data-removed-list]').innerHTML=removed.map((i,n)=>`<li>${esc(i.name)} <button type="button" class="btn secondary" data-restore-shopping="${n}" ${editing?'disabled':''}>Restore</button></li>`).join('');$('#customShoppingDetails').hidden=editing;$('#addShopping').disabled=!!editing;
 const total=totals(items),show=state.showPrices;
 $('#shoppingTotal').hidden=!show||!items.length;
 $('#shoppingUseTotal').textContent=show?summaryCost(total,'use'):'';$('#shoppingPurchaseTotal').textContent=show?summaryCost(total,'purchase'):'';
 // Keep the totals honest without a separate explanatory line or dangling asterisks.
 $('#shoppingUseLabel').textContent=total.unknown||incomplete.length?'Priced use subtotal':'Week’s use subtotal';$('#shoppingPurchaseLabel').textContent=total.unknown||incomplete.length?'Priced store total':'Grocery store total';
 const totalsTitle='Estimated cost of required items with available prices';$('#shoppingTotal').title=totalsTitle;
 $('#shoppingUseTotal').setAttribute('aria-label',totalsTitle+' for weekly use: '+$('#shoppingUseTotal').textContent);$('#shoppingPurchaseTotal').setAttribute('aria-label',totalsTitle+' at checkout: '+$('#shoppingPurchaseTotal').textContent);
 $('#shoppingEditHeader').innerHTML='';updateShoppingUndo();
 $('#shoppingEditHint').hidden=!editing;if(editing)$('#shoppingEditHint').textContent=`Editing as ${activeAccount?.name||''}. Shopping changes apply to this meal and portion combination only. Reset restores the quantity calculated from your recipes.`;$('#shoppingEditError').hidden=true;$('#shoppingEditError').textContent='';
 const indices=new Map(items.map((item,index)=>[item.key,index]));
 const headings=`<thead><tr><th scope="col">Product</th><th scope="col">Amount to use</th>${show?'<th scope="col" title="Estimated cost of the amount used this week">Week’s use cost</th><th scope="col" title="Estimated checkout cost for whole packages">Store cost</th>':''}</tr></thead>`;
 const bodies=shoppingGroups(items,data.foods,state).map(group=>{
  const t=totals(group.rows),subtotal=field=>summaryCost(t,field),description=t.unknown?'Estimated subtotal for priced required items':'Estimated subtotal for required items';
  return `<tbody><tr class="shopping-store-heading"><th scope="rowgroup" colspan="2"><span class="shopping-group-name">${group.category?foodIcon({category:group.category}):''}${esc(group.name)}</span></th>${show?`<td class="shopping-cost" title="${description}">${subtotal('use')}</td><td class="shopping-cost" title="${description}">${subtotal('purchase')}</td>`:''}</tr>${group.rows.map(i=>shoppingRow(i,indices.get(i.key),editing)).join('')}</tbody>`;
 }).join('');
 htmlView('#shoppingList',items.length?`<div class="list-card compact-shopping${editing?' shopping-editing':''}${show?'':' prices-hidden'}"><table class="shopping-table" aria-label="Shopping list grouped by ${state.groupByStore?'store':'category'}"><colgroup><col class="shopping-col-product"><col class="shopping-col-amount">${show?'<col class="shopping-col-cost"><col class="shopping-col-cost">':''}</colgroup>${headings}${bodies}</table></div>`:'<div class="empty">Your shopping list is empty. <button class="btn" data-go="browse">Choose meals</button></div>');
}
// Source data can contain prose, an embedded URL, a bare URL, or an estimate with no URL.
function shoppingSourceMarkup(source){
 if(!source)return 'No product source recorded.';
 return String(source).split(/(https?:\/\/[^\s<>"']+)/gi).map((part,index)=>{
  if(index%2===0)return esc(part);
  const url=part.replace(/[.,;]+$/,''),suffix=part.slice(url.length);
  return (safeLink(url,'source')||esc(url))+esc(suffix);
 }).join('');
}
function shoppingSourceWithoutPrice(source){
 const links=String(source||'').match(/https?:\/\/[^\s<>"']+/gi)||[];
 return links.length?links.map(url=>safeLink(url.replace(/[.,;]+$/,''),'source')).filter(Boolean).join(' · '):'No product link recorded.';
}
let shoppingSourceAnchor=null;
function closeShoppingSource(restoreFocus=false){
 const popup=$('#shoppingSourcePopover');if(!popup||popup.hidden)return;
 popup.hidden=true;
 if(shoppingSourceAnchor){shoppingSourceAnchor.setAttribute('aria-expanded','false');if(restoreFocus&&shoppingSourceAnchor.isConnected)shoppingSourceAnchor.focus({preventScroll:true});}
 shoppingSourceAnchor=null;
}
function showShoppingSource(row,x,y){
 if(!state||!row)return;
 const items=editSession?.section==='shopping'?editSession.items:currentShopping(),item=items[Number(row.dataset.shoppingIndex)];if(!item)return;
 closeShoppingSource();
 let popup=$('#shoppingSourcePopover');
 if(!popup){popup=document.createElement('div');popup.id='shoppingSourcePopover';popup.className='shopping-source-popover';popup.setAttribute('role','dialog');popup.setAttribute('aria-labelledby','shoppingSourceTitle');popup.hidden=true;document.body.appendChild(popup);}
 const p=item.offer;
 const required=[...(item.recipes||[])].map(id=>data.recipes.find(r=>r.id===id)).filter(Boolean);
 const links=required.length?`<ul class="shopping-used-in" aria-label="Recipes using this ingredient">${required.map(r=>`<li><button type="button" class="shopping-recipe-link" data-source-recipe="${esc(r.id)}">${esc(presetRecipeName(r))}</button></li>`).join('')}</ul>`:'';
 const url=String(p?.source||'').match(/https?:\/\/[^\s<>"']+/i)?.[0]?.replace(/[.,;]+$/,'');
 let store='';if(p&&p.storeId!=='custom'){
  let label=p.chain,actual=false;if(url){try{const host=new URL(url).hostname.replace(/^www\./,'');const labels={'kroger.com':'Kroger','aldi.us':'ALDI','walmart.com':'Walmart','business.walmart.com':'Walmart','traderjoes.com':"Trader Joe’s",'publix.com':'Publix','ralphs.com':'Ralphs','heb.com':'H-E-B','meijer.com':'Meijer','target.com':'Target','shop.dicksmarket.com':"Dick’s Market",'bls.gov':'BLS'};label=labels[host]||host;actual=true;}catch{}}
  const approx=p.priceEstimated||p.estimatedConversion||!actual;
  store=`<div class="shopping-store-link" title="${esc(approx?'Price or package estimate; retailer reference is not a verified local offer':'Recorded retailer reference; branch price and stock unverified')}">${approx?'≈ ':''}${actual?safeLink(url,esc(label)):esc(label||'Estimated')}</div>`;
 }
 popup.innerHTML=`<div class="shopping-source-heading"><strong id="shoppingSourceTitle">${esc(item.name)}</strong><button type="button" data-close-shopping-source aria-label="Close product source">×</button></div>${links}${store}`;
 shoppingSourceAnchor=row.querySelector('[data-shopping-source]');shoppingSourceAnchor?.setAttribute('aria-expanded','true');
 const anchor=shoppingSourceAnchor?.getBoundingClientRect()||row.getBoundingClientRect();
 const left=Number.isFinite(x)?x:anchor.left,top=Number.isFinite(y)?y:anchor.bottom;
 popup.style.left='0px';popup.style.top='0px';popup.hidden=false;
 const bounds=popup.getBoundingClientRect();
 popup.style.left=Math.max(8,Math.min(left,window.innerWidth-bounds.width-8))+'px';
 popup.style.top=Math.max(8,Math.min(top,window.innerHeight-bounds.height-8))+'px';
 (popup.querySelector('a')||popup.querySelector('[data-close-shopping-source]'))?.focus({preventScroll:true});
}
// Desktop context-click anywhere on a shopping row. Normal product-name activation also
// exposes the same source on touchscreens and via keyboard, without adding a visible column.
document.addEventListener('contextmenu',e=>{
 const row=e.target.closest('#shoppingList .shopping-item');if(!row||e.target.closest('input[data-personal-shopping],[data-personal-reset-field]'))return;
 e.preventDefault();showShoppingSource(row,e.clientX||e.clientY?e.clientX:undefined,e.clientX||e.clientY?e.clientY:undefined);
});
document.addEventListener('click',e=>{
 const sourceRecipe=e.target.closest('[data-source-recipe]');if(sourceRecipe){const opener=shoppingSourceAnchor;closeShoppingSource();openPreview(sourceRecipe.dataset.sourceRecipe,opener);return;}
 const close=e.target.closest('[data-close-shopping-source]');if(close){closeShoppingSource(true);return;}
 const button=e.target.closest('[data-shopping-source]');if(!button)return;
 if(button===shoppingSourceAnchor){closeShoppingSource(true);return;}
 showShoppingSource(button.closest('.shopping-item'));
});
document.addEventListener('click',e=>{if(!e.target.closest('#shoppingSourcePopover,[data-shopping-source]'))closeShoppingSource();if($('#customShoppingDetails').open&&!e.target.closest('#customShoppingDetails,#addShopping'))closeCustomShopping();if(swipedRow&&!swipedRow.contains(e.target))clearShoppingSwipe();for(const p of document.querySelectorAll('.sync-popover:not([hidden])'))if(!p.parentElement.contains(e.target)){p.hidden=true;p.previousElementSibling.setAttribute('aria-expanded','false');}});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&shoppingSourceAnchor){e.preventDefault();closeShoppingSource(true);}});
window.addEventListener('resize',()=>{const p=$('#shoppingSourcePopover');if(p&&!p.hidden){p.style.left=Math.max(8,Math.min(parseFloat(p.style.left)||8,window.innerWidth-p.offsetWidth-8))+'px';p.style.top=Math.max(8,Math.min(parseFloat(p.style.top)||8,window.innerHeight-p.offsetHeight-8))+'px';}});
// Scrolling is not a dismissal gesture. Fixed popovers remain available until a tap or Escape.
const repositionQuantity=()=>{if(quantityAnchor)positionDropdown(quantityPanel,quantityAnchor,260);};window.addEventListener('resize',repositionQuantity);window.visualViewport?.addEventListener('resize',repositionQuantity);
document.addEventListener('keydown',e=>{if(e.key==='Escape'){if(quantityAnchor){e.preventDefault();applyShoppingQuantity();}else if($('#customShoppingDetails').open)closeCustomShopping(true);else clearShoppingSwipe();}});
$('#starredOnly').onchange=()=>{if(!state)return;state.starredOnly=$('#starredOnly').checked;save();render();};
$('#openGraveyard').onclick=()=>{closeSettings(false);goToView('graveyard');};
$('#backFromGraveyard').onclick=()=>goToView('browse');
document.addEventListener('click',e=>{if(e.target.closest('[data-reset-search]'))$('#resetFilters').click();});



// The login gate runs only after all UI listeners and state declarations are initialized.
let authMode='',authBusy=false,plannerAuth=null;
function authMessage(message,informational=false){const el=$('#authMessage');el.textContent=message;el.hidden=!message;el.dataset.kind=informational?'info':'error';el.setAttribute('role',informational?'status':'alert');}
function authService(){
 if(!plannerAuth){
  plannerAuth=createPlannerAuth(globalThis.MEAL_PLANNER_SUPABASE);
  // A remembered session can be changed by another tab. Do not display an
  // old user's planner under a newly selected account. Refresh the gate instead.
  const check=()=>{if(activeAccount&&!authBusy&&plannerAuth.storage.userId()!==activeAccount.id)window.location.reload();};
  plannerAuth.watch(()=>setTimeout(check,0));
  window.addEventListener('storage',e=>{if(plannerAuth.storage.mode==='remember'&&(e.key===plannerAuth.storageKey||e.key===null))check();});
 }
 return plannerAuth;
}
function setPasswordVisible(visible){
 const input=$('#authPassword'),button=$('#revealPassword');input.type=visible?'text':'password';button.setAttribute('aria-pressed',String(visible));button.setAttribute('aria-label',visible?'Hide password':'Show password');button.title=visible?'Hide password':'Show password';
}
$('#revealPassword').onclick=()=>setPasswordVisible($('#authPassword').type==='password');
function chooseAuthMode(mode){
 authMode=mode;$('#authChoices').hidden=!!mode;$('#authForm').hidden=!mode;
 $('#authTitle').textContent=mode==='signup'?'Create your profile':mode==='login'?'Welcome back':'Good meals. A simpler week.';
 $('#authUsername').value='';$('#authPassword').value='';$('#authPassword').autocomplete=mode==='signup'?'new-password':'current-password';
 const minimum=plannerAuth?.minimum??Math.max(SUPABASE_MIN_PASSWORD,Number(globalThis.MEAL_PLANNER_SUPABASE?.minPasswordLength)||SUPABASE_MIN_PASSWORD);
 $('#authPassword').minLength=mode==='signup'?minimum:1;$('#authPassword').placeholder=mode==='signup'?`At least ${minimum} characters`:'';
 $('#authRemember').checked=false;$('#authSubmit').textContent=mode==='signup'?'Sign up':'Log in';setPasswordVisible(false);authMessage('');
 if(mode)$('#authUsername').focus({preventScroll:true});else $('#chooseLogin').focus({preventScroll:true});
}
let loadingTimer=null;
function transitionLoading(loading){
 const screen=$('#transitionLoading');clearTimeout(loadingTimer);
 if(loading){document.body.dataset.loading='true';screen.hidden=false;screen.classList.remove('show-indicator');loadingTimer=setTimeout(()=>screen.classList.add('show-indicator'),350);}
 else{delete document.body.dataset.loading;screen.hidden=true;screen.classList.remove('show-indicator');const target=activeAccount?(!$('#welcome').hidden?$('#welcome'):$('#plannerApp')):$('#authScreen');if(target&&!target.hidden){target.classList.add('transition-arrive');requestAnimationFrame(()=>requestAnimationFrame(()=>target.classList.remove('transition-arrive')));}}
}
function setAuthBusy(busy){authBusy=busy;for(const el of $('#authScreen').querySelectorAll('button,input,select'))el.disabled=busy;$('#authSubmit').textContent=busy?'Please wait…':authMode==='signup'?'Sign up':'Log in';$('#chooseGuest').textContent=busy?'Please wait…':'Continue as guest';transitionLoading(busy);if(!busy&&!activeAccount&&!$('#authScreen').hidden)(authMode?$('#authUsername'):$('#chooseLogin')).focus({preventScroll:true});}
// Synchronization status is independent of the existing recipe-data notices.
let syncActionBusy=false;
function displaySyncStatus({pending=0,recovery=0,conflicts=0,cloudHistory=0,serverRevision=0,legacy=false,issue='',error='',running=false}={}){
 const status=error||conflicts||legacy?'attention':pending||running?'pending':'ready';
 const text=error?'Cloud sync paused: '+error:pending?`${pending} change${pending===1?'':'s'} waiting to sync`:running?'Synchronizing':legacy?'Sync active · migration 15 required for collaboration':conflicts?'Synced · some edits retained in recovery':'Synced';
 for(const id of ['welcomeSync','plannerSync']){
  const el=$('#'+id);if(!el)continue;el.hidden=!plannerSync;el.dataset.status=status;
  const button=el.querySelector('[data-sync-toggle]');button.setAttribute('aria-label',text);button.title=text;
  el.querySelector('[data-sync-message]').textContent=text+(cloudHistory?` · ${cloudHistory} merged or recovered cloud edits.`:'')+(recovery?' · Browser recovery available.':'')+(issue?' · '+issue:'');
  for(const b of el.querySelectorAll('[data-sync-retry],[data-sync-recovery],[data-sync-repair]'))b.disabled=syncActionBusy;
  el.querySelector('[data-sync-retry]').hidden=false;el.querySelector('[data-sync-recovery]').hidden=false;el.querySelector('[data-sync-repair]').hidden=false;
 }
}
for(const button of document.querySelectorAll('[data-sync-toggle]'))button.onclick=()=>{const panel=button.nextElementSibling;panel.hidden=!panel.hidden;button.setAttribute('aria-expanded',String(!panel.hidden));};
function downloadSyncBackup(value){const blob=new Blob([JSON.stringify(value,null,2)],{type:'application/json'}),a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='meal-planner-sync-recovery.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);}
async function exportSyncRecovery(){
 const sync=plannerSync;if(!sync||syncActionBusy)return;syncActionBusy=true;sync.status();
 const backup={format:2,exportedAt:new Date().toISOString(),local:sync.recover(),browserSnapshot:sync.localBackup(),live:{state,personalEdits,zip}};
 try{backup.cloud=await sync.cloudRecovery();}catch(e){backup.cloudError=e.message||'Cloud history unavailable';}
 finally{downloadSyncBackup(backup);syncActionBusy=false;sync.status();}
}
async function forceSyncNow(){const sync=plannerSync;if(!sync||syncActionBusy)return;if(recipeEditor.open||editSession||quantityContext){notice('Finish editing before forcing sync.');return;}
 syncActionBusy=true;sync.status();try{if(syncUnsaved)save();if(syncUnsaved)throw Error('Browser storage is unavailable. Export recovery data first.');await sync.forceSync();}catch(e){notice(e.message);}finally{syncActionBusy=false;sync.status();}}
async function repairSyncNow(){const sync=plannerSync;if(!sync||syncActionBusy)return;if(recipeEditor.open||editSession||quantityContext){notice('Finish editing before repairing sync.');return;}
 if(!confirm('Repair sync? Pending browser edits will be backed up and quarantined, not uploaded. Your current account will reload from Supabase. Keep the recovery file.'))return;
 syncActionBusy=true;sync.status();transitionLoading(true);const priorUnsaved=syncUnsaved,priorShared=sharedPlan;
 try{downloadSyncBackup({format:2,exportedAt:new Date().toISOString(),local:sync.recover(),browserSnapshot:sync.localBackup(),live:{state,personalEdits,zip}});syncUnsaved=false;sharedPlan=null;await sync.repair();if(plannerSync===sync){syncHydrate(baseCatalog,true);switchContext();notice('Sync repaired. Pending edits retained in recovery.');}}
 catch(e){syncUnsaved=priorUnsaved;sharedPlan=priorShared;notice('Repair failed: '+e.message);}finally{transitionLoading(false);syncActionBusy=false;sync.status();}
}
for(const el of document.querySelectorAll('[data-sync-retry]'))el.onclick=forceSyncNow;
for(const el of document.querySelectorAll('[data-sync-recovery]'))el.onclick=exportSyncRecovery;
for(const el of document.querySelectorAll('[data-sync-repair]'))el.onclick=repairSyncNow;
function syncCanApply(){return !recipeEditor.open&&!syncUnsaved&&!editSession&&!screenBusy&&!weekDrag&&!swipe?.dragging&&!quantityContext&&!document.activeElement?.matches('input:not([type=checkbox]):not([type=radio]),textarea,select,[contenteditable=true]');}
function syncHydrate(d,initial=false){
 if(!plannerSync||!activeAccount||activeAccount.anonymous)return;
 if(!initial&&!syncCanApply()){syncDeferred=true;return;}
 syncDeferred=false;
 const oldZip=zip,oldState=state,oldPersonal=personalEdits;
 const snapshot=plannerSync.snapshot(''),profile=snapshot.profile;
 const incoming=snapshot.personal;
 const catalogChanged=!syncEqual(oldPersonal.customRecipes||{},incoming.customRecipes||{});
 if(initial||catalogChanged){baseCatalog=d;data=customRecipeCatalog(d,incoming);if(!initial)$('#tag').innerHTML=filterTagMarkup(data);}

 const nextZip=d.pricing.zipCodes.includes(profile?.active_zip)?profile.active_zip:(d.pricing.zipCodes[0]||'');
 // Refresh every available ZIP cache so context changes are synchronous and do not
 // overwrite remote values with old local preferences.
 for(const z of new Set([...d.pricing.zipCodes,'',...plannerSync.zipCodes()])){
  const remote=plannerSync.snapshot(z).state;
  const ids=new Set(data.recipes.map(r=>r.id));for(const k of ['selected','favorites'])remote[k]=remote[k].filter(id=>ids.has(id));
  syncZipCache.set(z,remote);write(z,activeAccount.id,remote,plannerStorage());plannerSync.showZip(z,remote);
 }
 if(plannerSync.hasZip(''))sharedPlan=nextZip?sharedFrom(syncZipCache.get('')):clean(syncZipCache.get(''));
 else if(!sharedPlan){
  sharedPlan=nextZip?sharedFrom(syncZipCache.get(nextZip)||clean({})):clean(syncZipCache.get(nextZip)||{});
  plannerSync.initializeShared(sharedPlan);
 }
 write('',activeAccount.id,sharedPlan,plannerStorage());plannerStorage().setItem(sharedMarker(),'1');
 personalEdits=incoming;
 writePersonalEdits(activeAccount.id,personalEdits,plannerStorage());plannerSync.showPersonal(personalEdits);plannerSync.showProfile(profile);
 context={zip:nextZip,household:activeAccount.id};remember(nextZip,activeAccount.id,plannerStorage());
 if(initial)return;
 const next=nextZip?withShared(clean(syncZipCache.get(nextZip))):clean(sharedPlan);
 // No needless DOM rebuilds or loss of an in-progress meal-tree draft.
 if(!catalogChanged&&oldZip===nextZip&&syncEqual(oldState,next)&&syncEqual(oldPersonal,personalEdits)){personalEdits=oldPersonal;return;}
 zip=nextZip;$('#zip').value=zip;state=next;
 if(treeDraftOwner===oldState)treeDraftOwner=state;
 personalMemo={};shoppingMemo={};restoreControls();render();if(previewId&&!data.recipes.some(r=>r.id===previewId))$('#recipePreview').close();else updatePreview();
}
function syncRefreshVisible(){if(plannerSync&&!document.hidden)plannerSync.refresh().catch(()=>{});}
window.addEventListener('online',syncRefreshVisible);window.addEventListener('focus',syncRefreshVisible);document.addEventListener('visibilitychange',syncRefreshVisible);
document.addEventListener('focusout',()=>{if(syncDeferred)setTimeout(()=>{if(plannerSync&&syncCanApply())plannerSync.refresh().catch(()=>{});},0);});
async function activateAccount(account){
 const d=await dataReady;if(!d)throw Error('Recipe data could not be loaded. '+dataLoadError);
 if(account.anonymous)guestPlannerStorage.clear();
 if(plannerSync){await plannerSync.stop();plannerSync=null;}
 syncZipCache.clear();syncUnsaved=false;syncDeferred=false;
 sharedPlan=null;activeAccount=account;household=account.id;context=last(household,plannerStorage());personalEdits=readPersonalEdits(account.id,plannerStorage());personalMemo={};shoppingMemo={};editSession=null;treeZoom=1;viewScroll.clear();viewCache.clear();
 if(!account.anonymous){
  const sync=createPlannerSync({db:authService().client,account,initialZip:d.pricing.zipCodes[0]||'',allowedZips:d.pricing.zipCodes,onStatus:displaySyncStatus,onRemote:()=>{if(plannerSync===sync&&state)syncHydrate(d);},confirmImport:()=>false});
  plannerSync=sync;
  try{await sync.start();syncHydrate(d,true);}catch(e){await sync.stop();plannerSync=null;activeAccount=null;sharedPlan=null;household='';context={};state=undefined;personalEdits=emptyPersonalEdits();displaySyncStatus();throw Error('Could not initialize cloud data. Verify database migrations and permissions, then reload to retry. '+e.message);}
 }else displaySyncStatus();
 $('#accountName').textContent=account.name;$('#welcomeAccountName').textContent=account.name;
 setup(d);plannerSync?.status();goToView('browse');$('#authForm').reset();$('#authPassword').value='';$('#authScreen').hidden=true;$('#authScreen').inert=true;$('#welcome').hidden=false;$('#welcome').inert=false;revealWelcome();$('#welcome').setAttribute('tabindex','-1');$('#welcome').focus({preventScroll:true});window.scrollTo(0,0);
}
async function signOut(){
 if(!activeAccount||screenBusy||authBusy||!discardPersonalEdit())return;
 if(syncUnsaved&&!confirm('An edit could not be stored locally. Retry synchronization first if possible. Log out anyway?'))return;
 authBusy=true;transitionLoading(true);$('#logout').disabled=true;$('#welcomeLogout').disabled=true;
 let warning='';
 try{
  if(plannerSync){try{await plannerSync.refresh();}catch{}if(plannerSync.pending&&!confirm('Some changes have not reached Supabase. They are saved in this browser and will retry when you log in here again. Log out anyway?'))return;await plannerSync.stop();plannerSync=null;displaySyncStatus();}
  warning=await authService().signOut();
 }catch(error){notice('Could not clear the saved login. '+error.message);return;}
 finally{authBusy=false;transitionLoading(false);$('#logout').disabled=false;$('#welcomeLogout').disabled=false;}
 revealTimers.forEach(clearTimeout);dismissFeedback();closeFilterDropdown();closeOverflowDropdown();closeShoppingSource();
 if(recipeEditor.open){newRecipeDraft=null;recipeEditor.close();}if($('#recipePreview').open)$('#recipePreview').close();if($('#plannerSettings').open)$('#plannerSettings').close();
 $('#plannerApp').hidden=true;$('#plannerApp').inert=true;$('#welcome').hidden=true;$('#welcome').inert=true;
 guestPlannerStorage.clear();syncZipCache.clear();syncUnsaved=false;syncDeferred=false;activeAccount=null;sharedPlan=null;household='';context={};state=undefined;personalEdits=emptyPersonalEdits();data=baseCatalog;personalMemo={};shoppingMemo={};editSession=null;previewId=null;previewOpener=null;treeDraft=newTreeDraft();treeDraftOwner=null;viewCache.clear();viewScroll.clear();
 // Remove the previous account's displayed material before revealing the login screen.
 for(const id of ['previewBody','previewTitle','recipeGrid','weeklyGrid','presetGrid','graveyardGrid','shoppingList','shoppingEditHeader','treeGuide','mealTreeGraph','selectedTagChips','stores','accountName','welcomeAccountName','shoppingSourcePopover','shoppingEditHint','weekSummary','status','resultCount','treeDraftSummary','dockCount','dockCost','feedbackText','dialogFeedbackText'])$('#'+id).textContent='';
 for(const id of ['useCost','packageCost','shoppingUseTotal','shoppingPurchaseTotal','available','selectedCount','filterBadge'])$('#'+id).textContent='—';
 undoOwner=null;undoMemory.shopping=[];undoMemory.week=[];updateShoppingUndo();closeQuantityDropdown();clearShoppingSwipe();$('#search').value='';$('#customShoppingForm').reset();closeCustomShopping();$('#removedShopping').open=false;for(const el of document.querySelectorAll('.sync-popover'))el.hidden=true;for(const el of document.querySelectorAll('[data-sync-toggle]'))el.setAttribute('aria-expanded','false');document.querySelectorAll('#plannerSettings details').forEach(el=>el.open=false);document.querySelectorAll('#tag input').forEach(el=>el.checked=false);
 $('#authScreen').hidden=false;$('#authScreen').inert=false;document.documentElement.dataset.theme='winter';syncBackground();syncWakeLock();chooseAuthMode('');if(warning)authMessage(warning);
}
$('#chooseLogin').onclick=()=>chooseAuthMode('login');$('#chooseSignup').onclick=()=>chooseAuthMode('signup');$('#authBack').onclick=()=>chooseAuthMode('');
$('#authForm').onsubmit=async e=>{
 e.preventDefault();if(authBusy||!authMode)return;
 const username=$('#authUsername').value,password=$('#authPassword').value,rememberMe=$('#authRemember').checked;
 const mode=authMode;authMessage('');setAuthBusy(true);
 try{
  const service=authService();
  const account=mode==='signup'?await service.signUp(username,password,rememberMe):await service.signIn(username,password,rememberMe);
  await activateAccount(account);
 }catch(error){authMessage(error.message||'Login failed.');}finally{$('#authPassword').value='';setPasswordVisible(false);setAuthBusy(false);}
};
$('#chooseGuest').onclick=async()=>{
 if(authBusy)return;authMessage('');setAuthBusy(true);
 try{await activateAccount(await authService().guest());}catch(error){authMessage(error.message||'Guest sign-in failed.');}finally{setAuthBusy(false);}
};
// QR login: the fragment is decoded locally; credentials never become query parameters.
function consumePlannerQr(){
 const params=new URLSearchParams(window.location.hash.slice(1));
 if(!params.has('u')&&!params.has('p'))return null;
 // Remove the credential-bearing fragment before any authentication request.
 try{window.history.replaceState(window.history.state,'',window.location.pathname+window.location.search);}
 catch{return {error:'Could not clear the QR login link safely. Open the planner in a new browser tab and scan again.'};}
 if(params.getAll('u').length!==1||params.getAll('p').length!==1)return {error:'Invalid QR login link. Both a username and password are required.'};
 const username=params.get('u'),password=params.get('p');
 try{cloudUsername(username);}catch{return {error:'Invalid username in the QR login link.'};}
 if(!password||[...password].length>256)return {error:'Invalid password in the QR login link.'};
 return {username,password,prefillOnly:params.get('mode')==='fill'};
}
async function submitPlannerQr(qr){
 if(authBusy){window.alert('The planner is processing another login. Please scan the QR code again when it is ready.');return;}
 // A same-tab scan must not discard a signed-in user's unfinished edits.
 if(activeAccount){
  if(qr.error){window.alert(qr.error);return;}
  if(!window.confirm('Log out of the current account and sign in using this QR code?'))return;
  await signOut();
  if(activeAccount||authBusy)return;
 }
 chooseAuthMode('login');
 if(qr.error){authMessage(qr.error);return;}
 $('#authUsername').value=qr.username;
 $('#authPassword').value=qr.password;
 $('#authRemember').checked=true;
 if(!$('#authForm').checkValidity()){$('#authPassword').value='';authMessage('The QR login credentials do not meet the login form requirements.');return;}
 // Fill-only QR links wait for an explicit click on Log in.
 if(qr.prefillOnly){authMessage('Login details filled. Tap Log in to continue.',true);return;}
 // Legacy QR links still use the normal automatic sign-in path.
 $('#authForm').requestSubmit();
}
// On a fresh page, an explicit QR login takes priority over a saved session.
(async()=>{
 const qr=consumePlannerQr();
 if(qr){transitionLoading(false);await submitPlannerQr(qr);return;}
 setAuthBusy(true);try{const account=await authService().restore();if(account)await activateAccount(account);}catch(error){authMessage(error.message||'Saved login unavailable.');}finally{setAuthBusy(false);}
})();
// Browsers may navigate to a fragment without reloading an already open page.
window.addEventListener('hashchange',()=>{const qr=consumePlannerQr();if(qr)void submitPlannerQr(qr);});

// A draft is isolated from the saved catalog until the complete form validates.
const recipeEditor=$('#customRecipeDialog'),recipeForm=$('#customRecipeForm');
let newRecipeDraft=null;
const recipeQuantityChoices=[.125,.25,1/3,.5,2/3,.75,1,1.25,1.5,1.75,2,2.5,3,3.5,4,4.5,5,6,7,8,9,10,12,15,16,20,24,30,32,40,48,50,60,64,75,100,125,150,200,250,300,400,500,750,1000];
function recipeUnitChoices(foodId){
 const canonical=['count','tsp','tbsp','cup','oz','lb','g','kg','ml','l','fl oz'];
 const extra=[...data.ingredients.filter(i=>i.foodId===foodId).map(i=>i.unit),...data.conversions.conversions.filter(c=>c.foodId===foodId).flatMap(c=>[c.fromUnit,c.toUnit]),...data.pricing.prices.filter(p=>p.foodId===foodId).map(p=>p.unit)];
 const units=[...new Set([...canonical,...extra].filter(u=>u&&u.length<=40))];
 return units;
}
function defaultRecipeUnit(foodId){const units=data.ingredients.filter(i=>i.foodId===foodId&&i.quantity>0&&i.unit).map(i=>i.unit),counts=new Map();for(const u of units)counts.set(u,(counts.get(u)||0)+1);return [...counts].sort((a,b)=>b[1]-a[1])[0]?.[0]||'count';}
function recipeSearchFoods(query){const words=query.toLowerCase().trim().split(/\s+/).filter(Boolean);return data.foods.filter(f=>words.every(w=>`${f.name} ${f.id}`.toLowerCase().includes(w))).sort((a,b)=>a.name.localeCompare(b.name)).slice(0,60);}
function renderRecipeFoodResults(){
 const q=$('#recipeFoodSearch').value,results=recipeSearchFoods(q);$('#recipeFoodResults').hidden=!q.trim();
 $('#recipeFoodResults').innerHTML=results.length?results.map(f=>`<button type="button" data-new-food="${esc(f.id)}">${esc(f.name)}</button>`).join(''):'<p class="small">No matching food in the database.</p>';
}
function renderRecipeEditorRows(){
 const names=new Map(data.foods.map(f=>[f.id,f.name]));
 $('#newRecipeIngredients').innerHTML=newRecipeDraft.rows.length?newRecipeDraft.rows.map((r,i)=>{
  const selected=recipeQuantityChoices.find(n=>sameAmount(n,r.quantity)),custom=selected===undefined;
  const units=recipeUnitChoices(r.foodId);if(!units.includes(r.unit))units.push(r.unit);
  return `<div class="recipe-editor-row" data-new-row="${i}"><div class="recipe-editor-food"><strong>${esc(names.get(r.foodId)||r.foodId)}</strong><button type="button" class="recipe-editor-remove" data-remove-new-food="${i}" aria-label="Remove ${esc(names.get(r.foodId)||r.foodId)}">×</button></div><div class="recipe-editor-measures"><label>Quantity<select data-new-quantity aria-label="Quantity for ${esc(names.get(r.foodId)||r.foodId)}">${recipeQuantityChoices.map(n=>`<option value="${n}" ${selected===n?'selected':''}>${fraction(n)}</option>`).join('')}<option value="other" ${custom?'selected':''}>Other…</option></select></label>${custom?`<label>Custom amount<input data-new-amount type="number" min="0.000001" max="1000000000" step="any" inputmode="decimal" value="${esc(r.quantity)}" required></label>`:''}<label>Unit<select data-new-unit aria-label="Unit for ${esc(names.get(r.foodId)||r.foodId)}">${units.map(u=>`<option value="${esc(u)}" ${u===r.unit?'selected':''}>${esc(u==='count'?'count / each':u)}</option>`).join('')}</select></label></div></div>`;
 }).join(''):'<p class="small recipe-editor-empty">Search the food database to add ingredients.</p>';
}
function recipeAvailableTags(){return [...new Map(data.recipes.flatMap(r=>r.tags||[]).filter(t=>!['mother','daughter','graveyard'].includes(t.toLowerCase())).sort((a,b)=>a.localeCompare(b)).map(t=>[t.toLowerCase(),t])).values()];}
function renderRecipeEditorTags(){
 $('#newRecipeTags').innerHTML=newRecipeDraft.tags.map((t,i)=>`<button class="remove-tag" type="button" data-remove-new-tag="${i}" aria-label="Remove ${esc(t)}">${esc(t)} <span aria-hidden="true">×</span></button>`).join('');
 const q=$('#recipeTagSearch').value.trim().toLowerCase(),options=recipeAvailableTags().filter(t=>t.toLowerCase().includes(q)&&!newRecipeDraft.tags.some(v=>v.toLowerCase()===t.toLowerCase()));
 $('#recipeTagOptions').innerHTML=options.slice(0,60).map(t=>`<button type="button" class="recipe-tag-option" data-new-tag="${esc(t)}">${esc(t)}</button>`).join('');
}
function addRecipeEditorTag(value){const tag=value.trim(),key=tag.toLowerCase();if(!tag)return;if(tag.length>60||['mother','daughter','graveyard'].includes(key)){ $('#customRecipeError').textContent='Choose a tag of 60 characters or fewer; Mother, Daughter and Graveyard are automatic.';return; }if(newRecipeDraft.tags.length>=40){$('#customRecipeError').textContent='Use at most 40 tags.';return;}const canonical=recipeAvailableTags().find(t=>t.toLowerCase()===key)||tag;if(!newRecipeDraft.tags.some(t=>t.toLowerCase()===key))newRecipeDraft.tags.push(canonical);$('#recipeTagSearch').value='';$('#customRecipeError').textContent='';renderRecipeEditorTags();}
function openRecipeEditor(){
 if(!activeAccount||!state||!data||recipeEditor.open)return;
 if(!discardPersonalEdit())return;
 closeFilterDropdown();closeShoppingSource();if(quantityAnchor&&!applyShoppingQuantity())return;
 recipeForm.reset();newRecipeDraft={id:'C-'+crypto.randomUUID(),account:activeAccount.id,rows:[],tags:[],counter:0};
 $('#customRecipeError').textContent='';$('#customRecipeAvailability').textContent=activeAccount.anonymous?'Guest recipes last only for this guest session.':plannerSync?.supportsCustomRecipes?'Recipes are private to your account and synchronize across devices.':'Apply the v4.5.17 custom recipes Supabase migration before saving.';
 $('#saveCustomRecipe').disabled=!activeAccount.anonymous&&!plannerSync?.supportsCustomRecipes;
 renderRecipeEditorRows();renderRecipeEditorTags();renderRecipeFoodResults();recipeEditor.showModal();$('#customRecipeName').focus({preventScroll:true});
}
function recipeDraftChanged(){return !!(newRecipeDraft&&(newRecipeDraft.rows.length||newRecipeDraft.tags.length||['customRecipeName','customRecipeMethod','customRecipeSource','customRecipeUrl'].some(id=>$('#'+id).value.trim())||$('#customRecipeServings').value!=='4'));}
function closeRecipeEditor(){if(recipeDraftChanged()&&!confirm('Discard this unsaved recipe?'))return;recipeEditor.close();}
$('#addRecipe').onclick=openRecipeEditor;$('#closeCustomRecipe').onclick=closeRecipeEditor;$('#cancelCustomRecipe').onclick=closeRecipeEditor;
recipeEditor.addEventListener('cancel',e=>{e.preventDefault();closeRecipeEditor();});
recipeEditor.addEventListener('close',()=>{newRecipeDraft=null;recipeForm.reset();$('#newRecipeIngredients').textContent='';$('#newRecipeTags').textContent='';$('#recipeFoodResults').textContent='';$('#recipeTagOptions').textContent='';$('#customRecipeError').textContent='';$('#addRecipe').focus({preventScroll:true});if(syncDeferred)syncRefreshVisible();});
$('#recipeFoodSearch').oninput=renderRecipeFoodResults;
$('#recipeFoodSearch').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();$('#recipeFoodResults [data-new-food]')?.click();}});
$('#recipeFoodResults').onclick=e=>{const b=e.target.closest('[data-new-food]');if(!b||!newRecipeDraft)return;if(newRecipeDraft.rows.length>=200){$('#customRecipeError').textContent='Use at most 200 ingredients.';return;}const foodId=b.dataset.newFood;newRecipeDraft.rows.push({id:newRecipeDraft.id+':'+String(++newRecipeDraft.counter).padStart(3,'0'),foodId,quantity:1,unit:defaultRecipeUnit(foodId)});$('#recipeFoodSearch').value='';renderRecipeFoodResults();renderRecipeEditorRows();$('#recipeFoodSearch').focus({preventScroll:true});};
$('#newRecipeIngredients').addEventListener('change',e=>{const el=e.target,rowEl=el.closest('[data-new-row]'),row=rowEl&&newRecipeDraft?.rows[Number(rowEl.dataset.newRow)];if(!row)return;if(el.hasAttribute('data-new-quantity')){if(el.value==='other'){// Use a separate numeric input for unusual quantities.
 const label=document.createElement('label');label.textContent='Custom amount';const input=document.createElement('input');Object.assign(input,{type:'number',min:'0.000001',max:'1000000000',step:'any',inputMode:'decimal',value:String(row.quantity),required:true});input.setAttribute('data-new-amount','');label.appendChild(input);rowEl.querySelector('[data-new-amount]')?.closest('label').remove();el.closest('label').after(label);input.focus();}else{row.quantity=Number(el.value);rowEl.querySelector('[data-new-amount]')?.closest('label').remove();}}else if(el.hasAttribute('data-new-unit'))row.unit=el.value;});
$('#newRecipeIngredients').addEventListener('input',e=>{const el=e.target,rowEl=el.closest('[data-new-row]'),row=rowEl&&newRecipeDraft?.rows[Number(rowEl.dataset.newRow)];if(row&&el.hasAttribute('data-new-amount'))row.quantity=el.value===''?null:Number(el.value);});
$('#newRecipeIngredients').onclick=e=>{const b=e.target.closest('[data-remove-new-food]');if(b&&newRecipeDraft){newRecipeDraft.rows.splice(Number(b.dataset.removeNewFood),1);renderRecipeEditorRows();}};
$('#recipeTagSearch').oninput=renderRecipeEditorTags;
$('#recipeTagSearch').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();addRecipeEditorTag(e.target.value);}});
$('#addRecipeTag').onclick=()=>addRecipeEditorTag($('#recipeTagSearch').value);
$('#recipeTagOptions').onclick=e=>{const b=e.target.closest('[data-new-tag]');if(b)addRecipeEditorTag(b.dataset.newTag);};
$('#newRecipeTags').onclick=e=>{const b=e.target.closest('[data-remove-new-tag]');if(b&&newRecipeDraft){newRecipeDraft.tags.splice(Number(b.dataset.removeNewTag),1);renderRecipeEditorTags();}};
recipeForm.onsubmit=e=>{
 e.preventDefault();if(!newRecipeDraft||!activeAccount||newRecipeDraft.account!==activeAccount.id)return;
 try{
  if(!activeAccount.anonymous&&!plannerSync?.supportsCustomRecipes)throw Error('Apply the custom recipes database migration first.');
  if(!newRecipeDraft.rows.length)throw Error('Add at least one ingredient from the food database.');
  const sourceUrl=$('#customRecipeUrl').value.trim(),sourceName=$('#customRecipeSource').value.trim()||(sourceUrl?sourceSite(sourceUrl):'');
  const definition=cleanCustomRecipe(newRecipeDraft.id,{name:$('#customRecipeName').value,servings:Number($('#customRecipeServings').value),instructions:$('#customRecipeMethod').value,sourceUrl,sourceName,tags:newRecipeDraft.tags,ingredients:newRecipeDraft.rows});
  if(!definition)throw Error('Check the name, servings, positive ingredient quantities, method and source URL. A source name requires a valid HTTP(S) URL.');
  const foods=new Set(data.foods.map(f=>f.id));if(definition.ingredients.some(i=>!foods.has(i.foodId)))throw Error('An ingredient is no longer available in the food database.');
  const id=newRecipeDraft.id,next={...personalEdits,customRecipes:{...(personalEdits.customRecipes||{}),[id]:definition}};
  savePersonal(next);data=customRecipeCatalog(baseCatalog,personalEdits);personalMemo={};shoppingMemo={};
  $('#tag').innerHTML=filterTagMarkup(data);restoreControls();render();
  newRecipeDraft=null;recipeEditor.close();const opener=[...$('#recipeGrid').querySelectorAll('[data-preview]')].find(b=>b.dataset.preview===id);openPreview(id,opener||$('#addRecipe'));
 }catch(error){$('#customRecipeError').textContent=error.message;}
};
