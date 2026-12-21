// Generated from modular sources by tools/build_browser_bundle.py
(()=>{
// food-types.js
// Display metadata only: categories do not change quantities, nutrition or prices.
function foodCategory(food){return ['fruit','vegetable','grain','protein','spice','misc'].includes(food?.category)?food.category:'misc';}
function normalizeTags(tags){
 const result=[],seen=new Set();
 for(const tag of Array.isArray(tags)?tags:[]){if(typeof tag!=='string')continue;for(let part of tag.split(/\s*\/\s*/)){
  part=part.replace(/-inspired/gi,'').trim();if(!part||part.toLowerCase()==='general')continue;
  if(part.toLowerCase()==='greek')part='Mediterranean';
  const key=part.toLowerCase();if(!seen.has(key)){seen.add(key);result.push(part);}
 }}return result;
}
function sortFoodItems(items,foods,view){
 const order=view==='shopping'?['fruit','vegetable','grain','protein','spice','misc']:['spice','protein','vegetable','fruit','grain','misc'];
 const byId=new Map(foods.map(f=>[f.id,f]));
 return [...items].sort((a,b)=>{const fa=byId.get(a.foodId),fb=byId.get(b.foodId);return order.indexOf(foodCategory(fa))-order.indexOf(foodCategory(fb))||String(fa?.name||a.name||'').localeCompare(String(fb?.name||b.name||''),'en',{sensitivity:'base'});});
}
function presetRecipeName(recipe){
 return recipe.name.replace(/\s*\|\s*[^|]+$/,'').replace(/\s+[–—-]\s+(?:Budget Bytes|Half[- ]Baked Harvest|Serious Eats|Anova(?: Culinary)?|Nourished Kitchen|Veggie Desserts)\s*$/i,'').trim();
}
// Filled silhouettes on a 16 x 16 grid; currentColor keeps every symbol monochrome.
function foodIcon(food){
 const type=foodCategory(food),paths={
 spice:'M11 0h2v2h-1v2h2v4h-1v2h-2v2H8v1H5v1H1v-2h3v-1h2V9h1V6h2V4h2V2h-1V1h1z',
 fruit:'M8 1h2v3h2v1h2v2h1v5h-1v2h-2v1H9v-1H7v1H4v-1H2v-2H1V7h1V5h2V4h3v1h1V3H6V1h2z',
 vegetable:'M10 0h2v3h1V1h2v3h-2v1h3v2h-4v1h-1v2H9v2H7v2H5v1H2v-3h1v-2h1V8h2V6h2V5h2V3H9V1h1z',
 protein:'M3 6h2V4h3V3h5v1h2v2h1V4h2V2h2V1h2v2h-1v2h-2v2h2V6h2V4h2v2h1v2h-2v2h-4v2h1v3h-2v2H5v-1H3v-2H2V9h1z M1 16h2v2h20v-2h2v3h-2v2H3v-2H1z',
 grain:'M7 0h2v3h1V2h3v3h-2v1H9v2h1V7h3v3h-2v1H9v5H7v-5H5v-1H3V7h3v1h1V6H5V5H3V2h3v1h1z',
 misc:'M5 0h6v2h-1v3h1v2h1v3h1v12h-1v1H4v-1H3V10h1V7h1V5h1V2H5z M7 3v3H6v3H5v12h6V9h-1V6H9V3z'
 };
 const label={spice:'Spice',fruit:'Fruit',vegetable:'Vegetable',protein:'Protein',grain:'Grain',misc:'Miscellaneous'}[type];
 return `<svg class="food-type-icon" viewBox="${type==='protein'?'0 0 26 24':type==='misc'?'0 0 16 24':'0 0 16 16'}" role="img" aria-label="${label}" shape-rendering="crispEdges"><title>${label}</title><path fill="currentColor" fill-rule="evenodd" d="${paths[type]}"/></svg>`;
}

// data.js
function validate(recipes, prices, conversions = globalThis.MEAL_PLANNER_DATA?.food_conversions, transformations = globalThis.MEAL_PLANNER_DATA?.meal_transformations) {
 if(recipes.schemaVersion!==1 || !Array.isArray(recipes.recipes)||!Array.isArray(recipes.ingredients)||!Array.isArray(recipes.foods)) throw Error('Invalid recipes JSON. Run the workbook converter.');
 if(prices.schemaVersion!==1||!Array.isArray(prices.zipCodes)||prices.zipCodes.length>6||!Array.isArray(prices.prices)) throw Error('Invalid prices JSON; at most six ZIP codes are supported.');
 const ids=new Set(recipes.recipes.map(r=>r.id)), foods=new Set(recipes.foods.map(f=>f.id));
 if(ids.size!==recipes.recipes.length||foods.size!==recipes.foods.length) throw Error('Duplicate database IDs.');
 for(const i of recipes.ingredients) if(!ids.has(i.recipeId)||!foods.has(i.foodId)) throw Error('Ingredient references an unknown ID.');
 for(const x of prices.prices) if(!(foods.has(x.foodId)||x.foodId==='P_RAW_BACON')||!prices.zipCodes.includes(x.zip)||!(x.quantity>0)||!(x.price>=0)||!Number.isFinite(x.price)) throw Error('Invalid price or Food ID.');
 if(new Set(prices.zipCodes).size!==prices.zipCodes.length||prices.zipCodes.some(z=>!/^\d{5}$/.test(z))) throw Error('ZIP codes must be unique five-digit strings.');
 const water=new Set(recipes.foods.filter(f=>f.name.trim().toLowerCase()==='water').map(f=>f.id));
 if(!conversions||conversions.schemaVersion!==1||!Array.isArray(conversions.conversions))throw Error('Conversion data missing. Rebuild the browser bundle or load food_conversions.json.');
 for(const c of conversions.conversions)if(!(c.factor>0)||!Number.isFinite(c.factor)||!c.fromUnit||!c.toUnit||(c.foodId!=='*'&&!foods.has(c.foodId)))throw Error('Invalid ingredient conversion.');
 return {...recipes, transformations:transformations||{nodes:[],edges:[]}, foods:recipes.foods.map(f=>({...f,category:foodCategory(f)})), conversions, recipes:recipes.recipes.map(r=>({...r,tags:normalizeTags(r.tags),macros:r.macros||(globalThis.MEAL_PLANNER_DATA?.recipe_nutrition?.recipes?.[r.id]?.sourceUrl===r.sourceUrl?globalThis.MEAL_PLANNER_DATA.recipe_nutrition.recipes[r.id]:undefined),notes:(r.notes||'').replace("Concise method summary; source link contains full directions and notes. Quantities are for the source batch.",'').trim()})), ingredients:recipes.ingredients.filter(i=>!water.has(i.foodId)), pricing:prices};
}
async function loadData(){if(window.MEAL_PLANNER_DATA)return validate(window.MEAL_PLANNER_DATA.recipes,window.MEAL_PLANNER_DATA.prices,window.MEAL_PLANNER_DATA.food_conversions);const [r,p,c,t]=await Promise.all(['recipes','prices','food_conversions','meal_transformations'].map(async n=>{const res=await fetch(`data/${n}.json`,{cache:'no-store'});if(!res.ok)throw Error(`Could not load ${n}.json`);return res.json();}));return validate(r,p,c,t);}


// preferences.js
const key=(zip,household)=>'recipePlanner:v1:'+encodeURIComponent(zip||'unpriced')+':'+encodeURIComponent(household);
const empty=()=>({selected:[],graveyard:[],mealSets:[],favorites:[],stores:[],checked:{},portions:{},theme:'winter',groupByStore:true,showPrices:true,keepAwake:false,checkedToBottom:false,appearance:'16bit',backgroundMotion:true,boxOpacity:75,mealTree:true,starredOnly:false,prepTransfers:[],tags:[],search:''});
function clean(x){if(!x||typeof x!=='object')throw Error('Invalid preferences');const s=empty();for(const k of ['selected','favorites','stores','graveyard']){if(x[k]!==undefined&&!Array.isArray(x[k]))throw Error('Invalid preferences');s[k]=[...new Set((x[k]||[]).filter(v=>typeof v==='string'))];}if(x.checked&&typeof x.checked==='object'&&!Array.isArray(x.checked))s.checked=Object.fromEntries(Object.entries(x.checked).filter(([k,v])=>typeof v==='boolean'));for(const [id,n] of Object.entries(x.portions||{}))if(typeof n==='number'&&Number.isFinite(n)&&n>0&&n<=1000)s.portions[id]=n;
if(['autumn','winter'].includes(x.theme))s.theme=x.theme;
for(const k of ['groupByStore','showPrices','keepAwake','checkedToBottom'])if(typeof x[k]==='boolean')s[k]=x[k];
s.appearance='16bit';s.backgroundMotion=true;
// Box opacity is fixed; older saved/imported values are normalized to 75%.
s.boxOpacity=75;
if(typeof x.mealTree==='boolean')s.mealTree=x.mealTree;
s.starredOnly=x.starredOnly===true;
s.tags=normalizeTags(x.tags);
s.search=typeof x.search==='string'?x.search:'';
s.selected=s.selected.filter(id=>!s.graveyard.includes(id));
s.mealSets=Array.isArray(x.mealSets)?x.mealSets.filter(m=>m&&typeof m.name==='string'&&m.name.trim()&&Array.isArray(m.selected)).map((m,i)=>({id:typeof m.id==='string'?m.id:String(i),name:m.name.trim().slice(0,100),prepTransfers:cleanTransfers(m.prepTransfers),selected:[...new Set(m.selected.filter(id=>typeof id==='string'))],portions:Object.fromEntries(Object.entries(m.portions||{}).filter(([id,n])=>typeof n==='number'&&Number.isFinite(n)&&n>0&&n<=1000))})):[];
s.prepTransfers=cleanTransfers(x.prepTransfers);
return s;}
function read(zip,h,storage=globalThis.localStorage){try{return clean(JSON.parse(storage.getItem(key(zip,h))||'{}'));}catch{return empty();}}
function write(zip,h,s,storage=globalThis.localStorage){try{storage.setItem(key(zip,h),JSON.stringify(s));return true;}catch{return false;}}
const contextKey=h=>'recipePlanner:context'+(h&&h!=='default'?':'+encodeURIComponent(h):'');
function last(h,storage=globalThis.localStorage){try{return JSON.parse(storage.getItem(contextKey(h)))||{};}catch{return {};}}
function remember(zip,household,storage=globalThis.localStorage){try{storage.setItem(contextKey(household),JSON.stringify({zip,household}));}catch{}}

function serializePreferences(zip,state){return 'window.MEAL_PLANNER_PREFERENCES = '+JSON.stringify({schemaVersion:2,zip,preferences:clean(state)},null,2)+';\n';}
function parsePreferences(text){
 const payload=text.trim().replace(/^window\.MEAL_PLANNER_PREFERENCES\s*=\s*/,'').replace(/;\s*$/,'');
 const x=JSON.parse(payload);
 if(![1,2].includes(x.schemaVersion))throw Error('Unsupported preferences version.');
 return {zip:typeof x.zip==='string'?x.zip:'',preferences:clean(x.preferences)};
}


function cleanTransfers(value){const seen=new Set();return (Array.isArray(value)?value:[]).filter(x=>x&&typeof x.edgeId==='string'&&typeof x.ingredientId==='string'&&!seen.has(x.ingredientId)&&seen.add(x.ingredientId)).map(x=>({edgeId:x.edgeId,ingredientId:x.ingredientId}));}

// recipes.js
function selectedRecipes(data,state){return activeRecipes(data,state).filter(r=>state.selected.includes(r.id));}
// Structural roles use the complete graph, including temporarily buried recipes.
function recipeTags(data,recipe,state={}){
 const edges=data.transformations?.edges||[],tags=[...(recipe.tags||[])];
 if(edges.some(e=>e.parent_id===recipe.id))tags.push('Mother');
 if(edges.some(e=>e.daughter_id===recipe.id))tags.push('Daughter');
 if((state.graveyard||[]).includes(recipe.id))tags.push('Graveyard');
 return [...new Set(tags)];
}
// Search and selected tags form a union: any matching keyword OR tag qualifies.
// Buried recipes are only discoverable when the Graveyard tag is selected.
function filterRecipes(data,search,tags=[],state={}){
 const words=search.toLowerCase().trim().split(/\s+/).filter(Boolean);
 tags=(Array.isArray(tags)?tags:[tags]).filter(Boolean).map(t=>t.toLowerCase());
 const names=new Map(data.foods.map(f=>[f.id,f.name]));
 return (tags.includes('graveyard')?data.recipes:activeRecipes(data,state)).filter(r=>{
  const derived=recipeTags(data,r,state);
  const hay=[r.name,...derived,...data.ingredients.filter(i=>i.recipeId===r.id).map(i=>names.get(i.foodId))].join(' ').toLowerCase();
  return (!words.length&&!tags.length)||words.some(w=>hay.includes(w))||tags.some(t=>derived.some(rt=>rt.toLowerCase()===t));
 });
}
function scaleFor(recipe,portions={}){
 const target=portions[recipe.id];
 return typeof target==='number'&&Number.isFinite(target)&&target>0 ? target/(recipe.servings>0?recipe.servings:1) : 1;
}


function activeRecipes(data,state){return data.recipes.filter(r=>!(state.graveyard||[]).includes(r.id));}
function buryRecipe(state,id){state.graveyard=[...new Set([...state.graveyard,id])];state.selected=state.selected.filter(x=>x!==id);state.checked={};}
function loadMealSet(data,state,set){const ids=new Set(activeRecipes(data,state).map(r=>r.id));state.selected=set.selected.filter(id=>ids.has(id));for(const id of state.selected){if(set.portions[id])state.portions[id]=set.portions[id];else delete state.portions[id];}state.prepTransfers=(set.prepTransfers||[]).map(x=>({...x}));state.checked={};}
function generateWeek(data,state,random=Math.random){const pool=activeRecipes(data,state).map(r=>r.id);for(let i=pool.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[pool[i],pool[j]]=[pool[j],pool[i]];}state.selected=pool.slice(0,6);state.prepTransfers=[];state.checked={};}

// shopping.js
const aliases={g:['mass',1],gram:['mass',1],grams:['mass',1],kg:['mass',1000],kilogram:['mass',1000],oz:['mass',28.349523125],ounce:['mass',28.349523125],ounces:['mass',28.349523125],lb:['mass',453.59237],lbs:['mass',453.59237],pound:['mass',453.59237],pounds:['mass',453.59237],ml:['volume',1],l:['volume',1000],tsp:['volume',4.92892159375],teaspoon:['volume',4.92892159375],teaspoons:['volume',4.92892159375],tbsp:['volume',14.78676478125],tablespoon:['volume',14.78676478125],tablespoons:['volume',14.78676478125],cup:['volume',236.5882365],cups:['volume',236.5882365],'fl oz':['volume',29.5735295625],count:['count',1],each:['count',1],whole:['count',1]};
function unit(u){const s=String(u||'').trim().toLowerCase();return aliases[s]||['unit:'+s,1];}
const numeric=x=>typeof x==='number'&&Number.isFinite(x)&&x>0;
function aggregateLegacy(data,ids,portions={}){const names=new Map(data.foods.map(f=>[f.id,f.name])), groups=new Map();for(const i of data.ingredients.filter(i=>ids.includes(i.recipeId)&&names.get(i.foodId)?.trim().toLowerCase()!=='water')){if(i.quantity===0&&!(i.quantityMax>0))continue;const [dimension,factor]=unit(i.unit), optional=/optional/i.test(i.use||'');const known=numeric(i.quantity)||(i.quantity===0&&numeric(i.quantityMax)), qty=known?Math.max(i.quantity,numeric(i.quantityMax)?i.quantityMax:0)*factor*scaleFor((data.recipes||[]).find(r=>r.id===i.recipeId)||{id:i.recipeId},portions):null;const k=JSON.stringify([i.foodId,dimension,optional,known?'known':i.id]);if(!groups.has(k))groups.set(k,{key:k,foodId:i.foodId,name:names.get(i.foodId),dimension,quantity:known?0:null,unit:dimension==='mass'?'g':dimension==='volume'?'ml':dimension==='count'?'count':i.unit,optional,notes:[],recipes:new Set()});const g=groups.get(k);if(known)g.quantity+=qty;g.notes.push(i.sourceIngredient||i.note||'');g.recipes.add(i.recipeId);}return [...groups.values()].sort((a,b)=>a.name.localeCompare(b.name));}
function priceItemLegacy(item,prices,stores=[]){if(item.optional||item.quantity===null)return {...item,offer:null};const offers=prices.filter(p=>p.foodId===item.foodId&&(!stores.length||stores.includes(p.storeId))&&unit(p.unit)[0]===item.dimension&&numeric(p.quantity)&&typeof p.price==='number'&&Number.isFinite(p.price)&&p.price>=0).map(p=>{const size=p.quantity*unit(p.unit)[1];const packages=Math.ceil(item.quantity/size-1e-10);return {...p,packages,purchaseCost:packages*p.price,useCost:item.quantity/size*p.price};}).sort((a,b)=>a.purchaseCost-b.purchaseCost||a.useCost-b.useCost||String(b.checkedAt).localeCompare(String(a.checkedAt)));return {...item,offer:offers[0]||null};}
function shopping(data,state,zip,overrides={}){const prices=data.pricing.prices.filter(p=>p.zip===zip);return aggregate(data,state.selected,state.portions).map(i=>{const v=Object.hasOwn(overrides,i.key)?overrides[i.key]:null;const baseQuantity=i.quantity;const adjusted=v&&v.unit===i.unit?{...i,quantity:v.quantity}:i;const priced=adjusted.quantity===0?{...adjusted,offer:null,reason:'No purchase needed'}:priceItem(adjusted,prices,state.stores,data.conversions);return {...priced,baseQuantity,quantityEdited:adjusted.quantity!==baseQuantity};});}
function totals(items){const required=items.filter(i=>!i.optional&&i.quantity!==0),known=required.filter(i=>i.offer);return {use:known.reduce((s,i)=>s+i.offer.useCost,0),purchase:known.reduce((s,i)=>s+i.offer.purchaseCost,0),unknown:required.length-known.length,known:known.length};}

const normalizeUnit=u=>{const s=String(u||'').trim().toLowerCase().replace(/\./g,'');return ({grams:'g',gram:'g',kilograms:'kg',kilogram:'kg',ounces:'oz',ounce:'oz',pounds:'lb',pound:'lb',lbs:'lb',milliliters:'ml',milliliter:'ml',liters:'l',liter:'l',teaspoons:'tsp',teaspoon:'tsp',tablespoons:'tbsp',tablespoon:'tbsp',cups:'cup',cloves:'clove',ribs:'rib',bulbs:'bulb',heads:'head',bunches:'bunch',slices:'slice',sprigs:'sprig',each:'count',whole:'count'})[s]||s;};
const conversionCache=new WeakMap();
function convertAmount(quantity,from,to,foodId,table){
 if(!Number.isFinite(quantity))return null;
 from=normalizeUnit(from);to=normalizeUnit(to);if(from===to)return {quantity,estimated:false};
 if(!table||!Array.isArray(table.conversions))return null;
 let cache=conversionCache.get(table);if(!cache){cache=new Map();conversionCache.set(table,cache);}
 const key=JSON.stringify([foodId,from,to]);let result=cache.get(key);
 if(result===undefined){
  const graph=new Map();const edge=(a,b,f,e)=>{if(!graph.has(a))graph.set(a,[]);graph.get(a).push({to:b,factor:f,estimated:e});};
  for(const x of table.conversions){if(x.foodId!=='*'&&x.foodId!==foodId)continue;const a=normalizeUnit(x.fromUnit),b=normalizeUnit(x.toUnit);if(!(x.factor>0)||a===b)continue;const e=x.classification!=='exact';edge(a,b,x.factor,e);edge(b,a,1/x.factor,e);}
  // Try exact paths first, then ingredient estimates. Never use another food's density.
  result=null;
  for(const allowEstimate of [false,true]){const queue=[{to:from,factor:1,estimated:false}],seen=new Set([from]);while(queue.length){const cur=queue.shift();if(cur.to===to){result=cur;break;}for(const next of graph.get(cur.to)||[]){if((!allowEstimate&&next.estimated)||seen.has(next.to))continue;seen.add(next.to);queue.push({to:next.to,factor:cur.factor*next.factor,estimated:cur.estimated||next.estimated});}}if(result)break;}
  cache.set(key,result);
 }
 return result?{quantity:quantity*result.factor,estimated:result.estimated}:null;
}
// v4.5.12: recipe Food IDs remain immutable. Canonical purchase IDs are the
// existing retail-priced food IDs, except P_RAW_BACON (no raw price is recorded).
// Do not use these purchase substitutions for nutrition or preparation transfers.
const purchaseRules=Object.freeze({
 F0022:{id:'F0027',factor:.70,note:'Bone-in breast to boneless breast (estimated edible yield)'},
 F0023:{id:'F0029',factor:.57,note:'Drumstick to boneless thigh (estimated edible yield)'},
 F0024:{id:'F0027',factor:.60,note:'Mixed bone-in chicken to boneless breast (estimated edible yield)'},
 F0025:{id:'F0029',factor:.50,note:'Bone-in thigh to boneless thigh (estimated edible yield)'},
 F0026:{id:'F0027'},F0028:{id:'F0027'},F0048:{id:'F0027'},F0052:{id:'F0027',note:'Cut breast into tenders'},
 F0050:{id:'F0029',factor:.54,note:'Leg to boneless thigh (estimated edible yield)'},
 F0051:{id:'F0027',note:'Mixed chicken to boneless breast; unspecified cuts estimated',factor:.60},
 F0053:{id:'F0029',note:'Generic thigh to boneless thigh; assumed boneless unless recipe specifies bone-in'},
 F0064:{id:'F0027',factor:1/.75,note:'Cooked chicken to raw breast (estimated cooking yield)'},
 F0137:{id:'F0027',note:'Grind or mince breast for ground chicken'},
 F0292:{id:'F0027',factor:.60,note:'Whole chicken to boneless breast (estimated edible yield; no carcass for stock)'},
 F0263:{id:'F0198'},F0031:{id:'F0167'},F0042:{id:'F0220'},F0060:{id:'F0123'},F0283:{id:'F0061'},
 F0210:{id:'F0124'},F0212:{id:'F0211'},F0037:{id:'F0089'},F0290:{id:'F0171'},F0190:{id:'F0103'},
 F0038:{id:'F0189'},F0281:{id:'F0189'},F0204:{id:'F0205'},F0215:{id:'F0299'},F0285:{id:'F0299'},F0132:{id:'F0156',note:'Use Kalamata olives when suitable'},
 F0162:{id:'F0161',kind:'juice',yieldMl:45,wholeGrams:120,note:'Juice fresh lemons; assumed 45 mL juice per lemon'},
 F0164:{id:'F0161',note:'Cut lemon into wedges; unspecified quantity remains unspecified'},
 F0170:{id:'F0169',kind:'juice',yieldMl:30,wholeGrams:67,note:'Juice fresh limes; assumed 30 mL juice per lime'},
 F0195:{id:'F0194',kind:'zest',note:'Zest fresh orange; assumed 1 tbsp per orange, at least one per stated whole-orange requirement'},
 F0019:{id:'F0020',note:'Grind peppercorns'},F0136:{id:'F0002',note:'Grind allspice berries'},
 F0039:{id:'F0040',factor:1/.75,note:'Shell and grind cardamom pods (estimated 75% seed yield)'},
 F0229:{id:'F0220',note:'Roast raw cashews'},
 F0066:{id:'F0154',factor:1/2.7,note:'Cook dry jasmine rice (estimated cooked-to-dry mass ratio 2.7)'},
 F0067:{id:'F0171',factor:1/2.7,note:'Cook dry long-grain rice (estimated cooked-to-dry mass ratio 2.7)'},
 F0070:{id:'F0171',factor:1/2.7,note:'Cook dry white rice (estimated cooked-to-dry mass ratio 2.7)'},
 F0068:{id:'F0196',factor:1/3.07,note:'Cook dry orzo (USDA Food Buying Guide: about 3.07 lb cooked per lb dry)'},
 F0065:{id:'F0071',note:'Cook fresh corn'},F0062:{id:'P_RAW_BACON',kind:'bacon',note:'One raw slice per cooked slice; regular bacon slice weight estimated'},
 F0228:{id:'F0221',note:'Roast fresh red bell pepper'},F0232:{id:'F0221',note:'Roast fresh red bell pepper'}
});
// USDA AMS standard raw bone-in yields: whole legs 54% boneless parts,
// thighs 50%, drums 57%. Other factors are editable household estimates.
// https://www.ams.usda.gov/sites/default/files/media/QAD%20635%20-%20Standard%20Yield.pdf
// https://foodbuyingguide.fns.usda.gov/files/Reports/USDA_FBG_Section4_GrainsYieldTable.pdf
// Explicit fallback for items without an existing per-count conversion; values
// are approximate household planning weights, not measured package weights.
const purchaseCountGrams=Object.freeze({F0002:.15,F0040:.20,F0071:90,F0228:150,F0232:150,F0292:1800});
function purchaseIdentity(foodId){return purchaseRules[foodId]?.id||foodId;}
function purchaseConvert(q,from,to,id,table){
 const actual=convertAmount(q,from,to,id,table);if(actual)return actual;
 const g=purchaseCountGrams[id],a=normalizeUnit(from),b=normalizeUnit(to);
 if(g&&a==='count'){const c=convertAmount(q*g,'g',to,id,table);if(c)return {...c,estimated:true};}
 if(g&&b==='count'){const c=convertAmount(q,from,'g',id,table);if(c)return {quantity:c.quantity/g,estimated:true};}
 return null;
}
// Shopping-only assumptions, not changes to recipe ingredients or nutrition.
const unspecifiedPurchaseGrams = Object.freeze({"F0020": 0.2, "F0235": 2, "F0239": 0.75, "F0160": 0.75, "F0105": 20, "F0180": 5, "F0205": 15, "F0171": 60, "F0188": 60, "F0007": 10, "F0154": 60, "F0108": 0.5, "F0166": 25, "F0183": 3, "F0149": 30, "F0079": 0.2, "F0192": 25, "F0201": 15, "F0208": 60, "F0274": 50, "F0111": 2, "F0006": 37.5, "F0109": 3, "F0191": 20, "F0202": 50, "F0207": 30, "F0059": 3, "F0075": 15, "F0169": 17, "F0266": 1, "F0148": 5, "F0219": 25, "F0251": 30, "F0161": 30, "F0211": 40, "F0246": 10, "F0199": 10, "F0045": 20});
const purchaseUnitGrams = Object.freeze({"F0010": {"count": 150}, "F0030": {"head": 300, "count": 300}, "F0034": {"head": 200, "count": 200}, "F0058": {"count": 20}, "F0079": {"pinch": 0.15}, "F0080": {"can": 396.89332375}, "F0112": {"slice": 2}, "F0121": {"head": 200, "count": 200}, "F0123": {"can": 396.89332375}, "F0135": {"count": 15}, "F0160": {"pinch": 0.5}, "F0234": {"head": 400, "count": 400}, "F0276": {"can": 425.242846875}, "F0286": {"can": 439.4176084375}, "F0293": {"package": 340}, "P_RAW_BACON": {"slice": 28.349523125}});
function purchasePriceConversion(p,item,conversions){
 const g=purchaseUnitGrams[item.foodId]?.[normalizeUnit(item.unit)];
 // Prefer product-specific pack mass over count-to-count conversion: a bunch is not a stalk.
 if(p.purchaseGrams>0){
  if(g)return {quantity:p.purchaseGrams/g,estimated:true};
  const c=convertAmount(p.purchaseGrams,'g',item.unit,item.foodId,conversions);
  if(c)return {...c,estimated:!!(c.estimated||p.packageEstimated)};
  if(item.unit===p.unit)return {quantity:p.quantity,estimated:!!p.packageEstimated};
 }
 const exact=purchaseConvert(p.quantity,p.unit,item.unit,item.foodId,conversions);if(exact)return exact;
 if(g){const c=convertAmount(p.quantity,p.unit,'g',item.foodId,conversions);if(c)return {quantity:c.quantity/g,estimated:true};}
 return null;
}
function purchaseIngredient(i,recipe,portions,data,foodNames){
 const sourceId=i.foodId,rule=purchaseRules[sourceId],foodId=purchaseIdentity(sourceId),sourceName=foodNames.get(sourceId),name=foodId==='F0027'?'Chicken breast':foodId==='F0029'?'Chicken thighs':foodId==='P_RAW_BACON'?'Raw bacon':foodNames.get(foodId)||sourceName;
 const optional=/optional/i.test(i.use||''),known=numeric(i.quantity)||(i.quantity===0&&numeric(i.quantityMax));
 const q=known?Math.max(i.quantity,numeric(i.quantityMax)?i.quantityMax:0)*scaleFor(recipe||{id:i.recipeId},portions):null;
 const base={foodId,name,optional,sourceFoodIds:[sourceId],notes:[i.sourceIngredient||i.note||''],purchaseNotes:rule?.note?[rule.note]:[],recipes:new Set([i.recipeId]),estimatedConversion:false};
 if(q===null){
  const per=unspecifiedPurchaseGrams[foodId];
  if(!optional&&per>0){const servings=portions[recipe?.id]??(recipe?.servings>0?recipe.servings:4);return {...base,dimension:'mass',unit:'g',quantity:per*servings,estimatedConversion:true,estimatedUnspecified:true,purchaseNotes:[...base.purchaseNotes,'Recipe quantity unspecified; shopping estimate '+per+' g per serving (4-serving default for recipes without serving count)']};}
  return {...base,dimension:'unknown',unit:'',quantity:null};
 }
 const [dimension,factor]=unit(i.unit);let amount=null,estimated=false;
 if(rule?.kind==='bacon'&&normalizeUnit(i.unit)==='slice')return {...base,dimension:'unit:slice',unit:'slice',quantity:q,estimatedConversion:true};
 if(rule?.kind==='juice'){
  const ml=convertAmount(q,i.unit,'ml',sourceId,data.conversions);if(ml){amount=ml.quantity/rule.yieldMl*rule.wholeGrams;estimated=true;}
 }else if(rule?.kind==='zest'){
  const tbsp=convertAmount(q,i.unit,'tbsp',sourceId,data.conversions);if(tbsp){const statedWhole=/from\s+1\s+orange/i.test(i.sourceIngredient||'');amount=Math.max(tbsp.quantity,statedWhole?scaleFor(recipe,portions):0)*140;estimated=true;}
 }else{
  // Existing recipe-specific density/count estimates are preferable to the canonical product's density.
  const mass=purchaseConvert(q,i.unit,'g',sourceId,data.conversions);
  if(mass){amount=mass.quantity;estimated=mass.estimated;
   // If the original source gives a package weight for a counted chicken cut,
   // use that weight rather than the generic per-piece database estimate.
   if(dimension==='count'&&/^F00(?:22|25|48|51|53)$/.test(sourceId)){
    const text=i.sourceIngredient||'',m=text.match(/(?:about\s+)?(\d+(?:\.\d+)?)\s*(?:pounds?|lbs?\.?|[- ]pound)\b/i);
    if(m&&i.quantity>0&&!(/thighs/i.test(text)&&/drumsticks/i.test(text))){amount=Number(m[1])*453.59237*q/i.quantity;estimated=/about/i.test(text);}
   }
  }else if(sourceId==='F0051'&&dimension==='count'){amount=q*1800;estimated=true;}
  else if(rule&&dimension==='count'){
   const fallback=purchaseConvert(q,i.unit,'g',foodId,data.conversions);if(fallback){amount=fallback.quantity;estimated=true;}
  }
  if(amount!==null&&rule?.factor){amount*=rule.factor;estimated=true;}
  if(amount!==null&&sourceId==='F0053'){if(/bone[- ]in/i.test(i.sourceIngredient||'')){amount*=.50;estimated=true;}else if(dimension==='count'&&!/\d+(?:\.\d+)?\s*(?:pounds?|lbs?\.?)\b/i.test(i.sourceIngredient||'')){amount=q*120;estimated=true;}}
  if(amount!==null&&sourceId==='F0194'&&dimension==='volume'){amount/=.73;estimated=true;base.purchaseNotes.push('Orange slices converted to whole fruit using estimated 73% edible yield');}
 }
 if(amount!==null&&Number.isFinite(amount))return {...base,dimension:'mass',unit:'g',quantity:amount,estimatedConversion:estimated};
 // Never silently compare incompatible units or invent a yield. Keep that quantity
 // visible, with no price when a compatible retail package cannot be converted.
 if(rule&&rule.factor&&dimension!=='mass')base.purchaseNotes.push('A compatible yield conversion is unavailable; review this amount manually');
 return {...base,dimension,unit:dimension==='mass'?'g':dimension==='volume'?'ml':dimension==='count'?'count':i.unit,quantity:q*factor,estimatedConversion:!!rule};
}
function aggregate(data,ids,portions={}){
 if(!data.conversions)return aggregateLegacy(data,ids,portions);
 const groups=new Map(),selected=new Set(ids),foodNames=new Map(data.foods.map(f=>[f.id,f.name])),recipes=new Map(data.recipes.map(r=>[r.id,r]));
 for(const i of data.ingredients){
  if(!selected.has(i.recipeId)||foodNames.get(i.foodId)?.trim().toLowerCase()==='water'||i.quantity===0&&!(i.quantityMax>0))continue;
  const item=purchaseIngredient(i,recipes.get(i.recipeId),portions,data,foodNames);
  // Retain the original key for unchanged foods, including legacy unspecified rows.
  // Mapped unspecified ingredients share a separate row rather than being priced as zero.
  const changed=item.foodId!==i.foodId||Object.values(purchaseRules).some(r=>r.id===item.foodId);
  const rawKey=JSON.stringify([i.foodId,unit(i.unit)[0],item.optional,i.id]);
  const key=JSON.stringify([item.foodId,item.quantity===null?(changed?'unknown':unit(i.unit)[0]):item.dimension,item.optional,item.quantity===null?(changed?'purchase-v1:unspecified':rawKey):(changed?'purchase-v1:known':'known')]);
  if(!groups.has(key))groups.set(key,{...item,key,notes:[],purchaseNotes:[],sourceFoodIds:[],recipes:new Set(),quantity:item.quantity===null?null:0});
  const g=groups.get(key);if(item.quantity!==null)g.quantity+=item.quantity;
  g.estimatedConversion=!!(g.estimatedConversion||item.estimatedConversion);g.estimatedUnspecified=!!(g.estimatedUnspecified||item.estimatedUnspecified);g.notes.push(...item.notes);g.purchaseNotes.push(...item.purchaseNotes);g.sourceFoodIds.push(...item.sourceFoodIds);item.recipes.forEach(id=>g.recipes.add(id));
 }
 return [...groups.values()].map(i=>({...i,sourceFoodIds:[...new Set(i.sourceFoodIds)],purchaseNotes:[...new Set(i.purchaseNotes)]})).sort((a,b)=>a.name.localeCompare(b.name));
}
function priceItem(item,prices,stores=[],conversions){
 if(!conversions)return priceItemLegacy(item,prices,stores);
 if(item.optional)return {...item,offer:null,reason:'Optional ingredient excluded'};
 if(item.quantity===null)return {...item,offer:null,reason:'Recipe quantity is unspecified'};
 const candidates=prices.filter(p=>p.foodId===item.foodId&&(!stores.length||stores.includes(p.storeId))&&numeric(p.quantity)&&Number.isFinite(p.price)&&p.price>=0);
 const offers=candidates.flatMap(p=>{const c=purchasePriceConversion(p,item,conversions);if(!c||!(c.quantity>0))return [];const packages=Math.ceil(item.quantity/c.quantity-1e-10);return [{...p,packages,purchaseCost:packages*p.price,useCost:item.quantity/c.quantity*p.price,estimatedConversion:!!(c.estimated||item.estimatedConversion),priceEstimated:!!(p.priceEstimated||p.packageEstimated||!/^(ONLINE_SAME_CHAIN)/.test(p.source||''))}];}).sort((a,b)=>a.purchaseCost-b.purchaseCost||a.useCost-b.useCost||String(b.checkedAt).localeCompare(String(a.checkedAt)));
 return {...item,offer:offers[0]||null,reason:offers.length?'':candidates.length?'Package size or ingredient conversion needed':'No price for the selected stores'};
}


// Changing grouping or price visibility never changes an item's purchase identity.
function shoppingCheckId(item){const p=item.offer;return JSON.stringify([item.key,item.quantity,p?.storeId,p?.source,p?.quantity,p?.unit]);}
function shoppingGroups(items,foods,state){
 const byId=new Map(foods.map(f=>[f.id,f])),groups=new Map(),byStore=state.groupByStore!==false;
 const categoryOrder=['fruit','vegetable','grain','protein','spice','misc'];
 const labels={fruit:'Fruit',vegetable:'Vegetables',grain:'Grains',protein:'Protein',spice:'Spices',misc:'Miscellaneous'};
 for(const item of items){
  const category=item.foodId==='P_RAW_BACON'?'protein':foodCategory(byId.get(item.foodId));
  const key=byStore?(item.optional?'Optional':item.quantity===0?'No purchase needed':item.offer?.chain||'Unassigned store'):category;
  if(!groups.has(key))groups.set(key,{key,name:byStore?key:labels[key],category:byStore?null:category,rows:[]});
  groups.get(key).rows.push(item);
 }
 const result=[...groups.values()];if(!byStore)result.sort((a,b)=>categoryOrder.indexOf(a.key)-categoryOrder.indexOf(b.key));
 return result.map(group=>{
  const sorted=sortFoodItems(group.rows,foods,'shopping');
  const checked=item=>!!state.checked?.[shoppingCheckId(item)];
  return {...group,rows:state.checkedToBottom?[...sorted.filter(i=>!checked(i)),...sorted.filter(checked)]:sorted};
 });
}


// meal-tree.js

function displayAmount(quantity,sourceUnit,foodId,table){
 if(!Number.isFinite(quantity))return {quantity:null,unit:sourceUnit,estimated:false};
 const dimension=unit(sourceUnit)[0];let target=sourceUnit;
 if(dimension==='volume'){
  const tsp=convertAmount(quantity,sourceUnit,'tsp',foodId,table);
  if(tsp)target=tsp.quantity>12+1e-9?'cup':tsp.quantity>2+1e-9?'tbsp':'tsp';
 }else if(dimension==='mass'){
  const oz=convertAmount(quantity,sourceUnit,'oz',foodId,table);
  if(oz)target=oz.quantity>24+1e-9?'lb':'oz';
 }
 return {...(convertAmount(quantity,sourceUnit,target,foodId,table)||{quantity,estimated:false}),unit:target};
}

function transferCandidates(data,edge){
 const foods=new Map(data.foods.map(f=>[f.id,f]));
 const parents=data.ingredients.filter(i=>i.recipeId===edge.parent_id),parentFood=new Set(parents.map(i=>i.foodId));
 const component=edge.reused_component.toLowerCase();
 const chicken=name=>/chicken/.test(name)&&!/(broth|stock)/.test(name);
 const hasChicken=parents.some(i=>chicken(foods.get(i.foodId)?.name||''));
 return data.ingredients.filter(i=>i.recipeId===edge.daughter_id).filter(i=>{
  const f=foods.get(i.foodId),name=f?.name||'';
  if(component.includes('chicken')&&hasChicken&&chicken(name))return true;
  const terms=[['potato',/potato/],['carrot',/carrot/],['broccoli',/broccoli/],['orzo',/orzo/],['pepper',/bell pepper/],['onion',/onion/],['feta',/feta/],['cashew',/cashew/]];
  if(terms.some(([word,match])=>component.includes(word)&&match.test(name)&&parents.some(p=>match.test(foods.get(p.foodId)?.name||''))))return true;
  if(parentFood.has(i.foodId)&&((component.includes('vegetables')&&f?.category==='vegetable')||(component.includes('toppings')&&['vegetable','fruit'].includes(f?.category))||(component.includes('sauce')&&f?.category!=='protein'&&f?.category!=='grain'&&!/(broth|stock)/.test(name))))return true;
  return false;
 }).map(i=>({...i,name:foods.get(i.foodId)?.name||i.foodId,available:Number.isFinite(i.quantity)&&Math.max(i.quantity,i.quantityMax||0)>0,cookedTarget:/^cooked /.test(foods.get(i.foodId)?.name||'')}));
}

function activeTransfers(data,state){
 const live=new Set(state.selected.filter(id=>!state.graveyard?.includes(id))),seen=new Set(),result=[];
 for(const choice of state.prepTransfers||[]){
  const edge=data.transformations?.edges.find(e=>e.id===choice.edgeId);
  if(!edge||!live.has(edge.parent_id)||!live.has(edge.daughter_id)||seen.has(choice.ingredientId))continue;
  const ingredient=transferCandidates(data,edge).find(i=>i.id===choice.ingredientId&&i.available);
  if(!ingredient)continue;seen.add(ingredient.id);result.push({edge,ingredient});
 }return result;
}

// Move preparation only. Original ingredient data, shopping and meal macros are untouched.
function preparationRows(data,state,recipe){
 const factor=scaleFor(recipe,state.portions),transfers=activeTransfers(data,state);
 const rows=data.ingredients.filter(i=>i.recipeId===recipe.id).map(i=>({...i,quantity:i.quantity===null?null:i.quantity*factor,quantityMax:i.quantityMax?i.quantityMax*factor:null,extras:[],reservedFrom:null}));
 for(const {edge,ingredient} of transfers){
  if(edge.daughter_id===recipe.id){const row=rows.find(i=>i.id===ingredient.id);if(row)row.reservedFrom=edge.parent_id;}
 }
 for(const {edge,ingredient} of transfers){
  if(edge.parent_id!==recipe.id)continue;
  const daughter=data.recipes.find(r=>r.id===edge.daughter_id);
  const quantity=Math.max(ingredient.quantity,ingredient.quantityMax||0)*scaleFor(daughter,state.portions);
  const extra={daughterId:edge.daughter_id,quantity,unit:ingredient.unit,foodId:ingredient.foodId,cookedTarget:ingredient.cookedTarget};
  const target=rows.find(i=>i.foodId===ingredient.foodId&&!i.reservedFrom&&Number.isFinite(i.quantity));
  const converted=target?convertAmount(quantity,ingredient.unit,target.unit,ingredient.foodId,data.conversions):null;
  if(target&&converted){target.quantity+=converted.quantity;if(target.quantityMax)target.quantityMax+=converted.quantity;target.estimated=target.estimated||converted.estimated;target.extras.push(extra);}
  else rows.push({...ingredient,id:'extra:'+ingredient.id,quantity,quantityMax:null,extras:[extra],reservedFrom:null,extraOnly:true});
 }
 return rows;
}

function shoppingDisplayAmount(item,data,state){
 if(item.quantity===null)return {quantity:null,unit:item.unit||'',estimated:!!item.estimatedConversion};
 const originals=data.ingredients.filter(i=>i.foodId===item.foodId&&state.selected.includes(i.recipeId)&&/optional/i.test(i.use||'')===item.optional);
 const dimensions=new Set(originals.map(i=>unit(i.unit)[0]));
 const consolidated=item.sourceFoodIds?.some(id=>id!==item.foodId)||item.purchaseNotes?.length;
 const source=!consolidated&&dimensions.size===1&&originals.length?originals[0].unit:item.unit;
 const converted=convertAmount(item.quantity,item.unit,source,item.foodId,data.conversions);
 const result=displayAmount(converted?converted.quantity:item.quantity,converted?source:item.unit,item.foodId,data.conversions);
 return {...result,estimated:result.estimated||!!item.estimatedConversion};
}

function newTreeDraft(){return {motherId:null,daughters:[],portions:{},prepTransfers:[],step:1,search:''};}
function treeDraftIds(draft){return draft.motherId?[draft.motherId,...draft.daughters]:[];}
function chooseTreeMother(draft,id){if(draft.motherId!==id){draft.motherId=id;draft.daughters=[];draft.portions={};draft.prepTransfers=[];}draft.step=2;}
function toggleTreeDaughter(draft,id){draft.daughters=draft.daughters.includes(id)?draft.daughters.filter(x=>x!==id):[...draft.daughters,id];draft.prepTransfers=draft.prepTransfers.filter(t=>t.edgeId!==draft.motherId+'>'+id);}
function commitTreeDraft(data,state,draft){
 const live=new Map(data.recipes.filter(r=>!state.graveyard?.includes(r.id)).map(r=>[r.id,r]));
 if(!live.has(draft.motherId))throw Error('Choose an available mother meal.');
 const daughters=draft.daughters.filter(id=>live.has(id)&&data.transformations.edges.some(e=>e.parent_id===draft.motherId&&e.daughter_id===id));
 if(daughters.length!==draft.daughters.length)throw Error('A selected daughter is no longer available. Please review the selection.');
 const ids=[...new Set([draft.motherId,...daughters])];
 const planned=Object.fromEntries(ids.map(id=>{const r=live.get(id),n=draft.portions[id]??(r.servings>0?r.servings:1);if(!Number.isFinite(n)||n<.25||n>1000||n*4%1)throw Error('Use portions from 0.25 to 1000 in quarter steps.');return [id,n];}));
 const draftState={selected:ids,graveyard:state.graveyard||[],prepTransfers:draft.prepTransfers};
 const transfers=activeTransfers(data,draftState).map(({edge,ingredient})=>({edgeId:edge.id,ingredientId:ingredient.id}));
 for(const id of ids){const recipe=live.get(id),existing=state.selected.includes(id)?state.portions[id]??(recipe.servings>0?recipe.servings:1):0;state.portions[id]=Math.max(existing,planned[id]);}
 state.selected=[...new Set([...state.selected,...ids])];
 const daughterIngredients=new Set(data.ingredients.filter(i=>daughters.includes(i.recipeId)).map(i=>i.id));
 const markers=data.transformations.edges.filter(e=>e.parent_id===draft.motherId&&daughters.includes(e.daughter_id)).map(e=>({edgeId:e.id,ingredientId:'@tree-edge:'+e.id}));
 const replaced=new Set(markers.map(m=>m.ingredientId));
 state.prepTransfers=[...(state.prepTransfers||[]).filter(t=>!daughterIngredients.has(t.ingredientId)&&!replaced.has(t.ingredientId)),...transfers,...markers];
 return ids.length;
}

// Compact, connected-family layouts. Use the original graph columns and row order,
// retain every live edge, and route longer paths through separate lanes above nodes.
function layoutMealFamilies(graph,liveIds,compact=false){
 const live=new Set(liveIds),nodes=(graph?.nodes||[]).filter(n=>live.has(n.id)),byId=new Map(nodes.map(n=>[n.id,n]));
 const edges=(graph?.edges||[]).filter(e=>byId.has(e.parent_id)&&byId.has(e.daughter_id));
 const adjacency=new Map(nodes.map(n=>[n.id,new Set()]));
 for(const e of edges){adjacency.get(e.parent_id).add(e.daughter_id);adjacency.get(e.daughter_id).add(e.parent_id);}
 const seen=new Set(),families=[],isolated=[];
 for(const node of nodes){
  if(seen.has(node.id))continue;
  const ids=new Set([node.id]),queue=[node.id];seen.add(node.id);
  while(queue.length){for(const id of adjacency.get(queue.pop()))if(!seen.has(id)){seen.add(id);ids.add(id);queue.push(id);}}
  if(ids.size===1&&!adjacency.get(node.id).size){isolated.push(node.id);continue;}
  const members=nodes.filter(n=>ids.has(n.id)),links=edges.filter(e=>ids.has(e.parent_id)&&ids.has(e.daughter_id));
  const columns=[...new Set(members.map(n=>n.x))].sort((a,b)=>a-b),rank=new Map(columns.map((x,i)=>[x,i]));
  const w=compact?108:172,h=compact?120:90,gapX=compact?32:72,gapY=compact?16:19,pad=8;
  const groups=columns.map(x=>members.filter(n=>n.x===x).sort((a,b)=>a.y-b.y||a.id.localeCompare(b.id)));
  const longLinks=links.filter(e=>rank.get(byId.get(e.daughter_id).x)-rank.get(byId.get(e.parent_id).x)!==1);
  const top=pad+longLinks.length*12+(longLinks.length?8:0),rows=Math.max(...groups.map(g=>g.length));
  const bodyHeight=rows*h+(rows-1)*gapY,width=2*pad+columns.length*w+(columns.length-1)*gapX,height=top+bodyHeight+pad;
  const positions=groups.flatMap((g,col)=>g.map((n,i)=>({id:n.id,col,x:pad+col*(w+gapX),y:top+(bodyHeight-(g.length*h+(g.length-1)*gapY))/2+i*(h+gapY),w,h})));
  const coords=new Map(positions.map(n=>[n.id,n]));
  const paths=links.map(e=>{
   const a=coords.get(e.parent_id),b=coords.get(e.daughter_id),x1=a.x+a.w,y1=a.y+a.h/2,x2=b.x-3,y2=b.y+b.h/2;
   if(b.col===a.col+1){const m=(x1+x2)/2;return {edge:e,d:`M ${x1} ${y1} C ${m} ${y1}, ${m} ${y2}, ${x2} ${y2}`};}
   // Long paths bypass all intermediate cards. Current source is a left-to-right DAG.
   const index=longLinks.indexOf(e),lane=pad+index*12,spread=.26+.38*index/Math.max(1,longLinks.length-1),ax=x1+gapX*spread,bx=x2-gapX*spread;
   return {edge:e,d:`M ${x1} ${y1} C ${ax} ${y1}, ${ax} ${y1}, ${ax} ${y1-10} L ${ax} ${lane+6} Q ${ax} ${lane}, ${ax+6} ${lane} L ${bx-6} ${lane} Q ${bx} ${lane}, ${bx} ${lane+6} L ${bx} ${y2-10} C ${bx} ${y2}, ${bx} ${y2}, ${x2} ${y2}`};
  });
  families.push({id:members[0].id,nodes:positions,paths,width,height});
 }
 families.sort((a,b)=>b.nodes.length-a.nodes.length||a.id.localeCompare(b.id));
 return {families,isolated};
}

// personal-edits.js
// Personal overrides are deliberately separate from exported/shared plan preferences.
const personalPrefix='recipePlanner:personal:v1:';
const defaultProfile={id:'default',name:'Default'};
const emptyPersonalEdits=()=>({ingredients:{},methods:{},shopping:{}});
const personalObject=x=>x&&typeof x==='object'&&!Array.isArray(x)?x:{};
const validAmount=x=>x===null||(typeof x==='number'&&Number.isFinite(x)&&x>=0&&x<=1e9);
function sameAmount(a,b){return a===b||(typeof a==='number'&&typeof b==='number'&&Math.abs(a-b)<=1e-10*Math.max(1,Math.abs(a),Math.abs(b)));}
function cleanPersonalEdits(raw){
 const out=emptyPersonalEdits(),x=personalObject(raw);
 for(const [id,v] of Object.entries(personalObject(x.ingredients)))if(v&&typeof v.unit==='string'&&validAmount(v.quantity)&&validAmount(v.quantityMax)&&(v.quantityMax===null||(v.quantity!==null&&v.quantityMax>=v.quantity)))Object.defineProperty(out.ingredients,id,{value:{quantity:v.quantity,quantityMax:v.quantityMax,unit:v.unit},writable:true,enumerable:true,configurable:true});
 for(const [id,v] of Object.entries(personalObject(x.methods)))if(typeof v==='string'&&v.length<=20000)Object.defineProperty(out.methods,id,{value:v,writable:true,enumerable:true,configurable:true});
 for(const [plan,items] of Object.entries(personalObject(x.shopping))){const cleanItems={};for(const [id,v] of Object.entries(personalObject(items)))if(v&&typeof v.unit==='string'&&validAmount(v.quantity)&&v.quantity!==null)Object.defineProperty(cleanItems,id,{value:{quantity:v.quantity,unit:v.unit},writable:true,enumerable:true,configurable:true});if(Object.keys(cleanItems).length)Object.defineProperty(out.shopping,plan,{value:cleanItems,writable:true,enumerable:true,configurable:true});}
 return out;
}
function readPersonalProfiles(storage){try{storage??=globalThis.localStorage;const x=JSON.parse(storage.getItem(personalPrefix+'profiles')||'{}'),profiles=[defaultProfile,...(Array.isArray(x.profiles)?x.profiles:[]).filter(p=>p&&typeof p.id==='string'&&/^p-[a-z0-9-]+$/i.test(p.id)&&typeof p.name==='string'&&p.name.trim()).map(p=>({id:p.id,name:p.name.slice(0,60)}))];return {profiles,active:profiles.some(p=>p.id===x.active)?x.active:'default'};}catch{return {profiles:[defaultProfile],active:'default'};}}
function writePersonalProfiles(value,storage){try{storage??=globalThis.localStorage;storage.setItem(personalPrefix+'profiles',JSON.stringify(value));return true;}catch{return false;}}
function readPersonalEdits(id,storage){try{storage??=globalThis.localStorage;return cleanPersonalEdits(JSON.parse(storage.getItem(personalPrefix+'edits:'+encodeURIComponent(id))||'{}'));}catch{return emptyPersonalEdits();}}
function writePersonalEdits(id,edits,storage){try{storage??=globalThis.localStorage;storage.setItem(personalPrefix+'edits:'+encodeURIComponent(id),JSON.stringify(cleanPersonalEdits(edits)));return true;}catch{return false;}}
function personalRecipeData(source,edits){return {...source,ingredients:source.ingredients.map(i=>{const v=Object.hasOwn(edits.ingredients,i.id)?edits.ingredients[i.id]:null;return v&&v.unit===i.unit?{...i,quantity:v.quantity,quantityMax:v.quantityMax}:i;})};}
function originalMethod(recipe){return recipe.instructions||'Instructions unavailable in workbook.';}
function personalMethod(recipe,edits){return Object.hasOwn(edits.methods,recipe.id)?edits.methods[recipe.id]:originalMethod(recipe);}
// A shopping override belongs to a particular recipe/portion combination, not the recipe database.
function personalPlanKey(data,state){return JSON.stringify([...new Set(state.selected)].sort().map(id=>{const recipe=data.recipes.find(r=>r.id===id);return [id,state.portions[id]??(recipe?.servings>0?recipe.servings:1)];}));}
function numberInputText(n){return n===null||n===undefined?'':String(Number(n.toPrecision(9)));}
function rangeInputText(q,max){return numberInputText(q)+(max!==null&&max!==undefined?' – '+numberInputText(max):'');}
function parseOneAmount(text){
 const t=text.trim();let n;
 if(/^(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(t))n=Number(t);
 else {const m=t.match(/^(?:(\d+)\s+)?(\d+)\s*\/\s*(\d+)$/);if(!m||Number(m[3])===0)throw Error('Enter a nonnegative number or fraction, such as 1.5 or 1 1/2.');n=Number(m[1]||0)+Number(m[2])/Number(m[3]);}
 if(!validAmount(n))throw Error('Enter a quantity between 0 and 1,000,000,000.');return n;
}
function parsePersonalRange(text,{range=true,blank=true}={}){
 const t=String(text).trim();if(!t&&blank)return {quantity:null,quantityMax:null};
 const parts=t.replace(/(\d)-(?=\d)/g,'$1–').split(/\s*[–—]\s*|\s+-\s+/);
 if(parts.length>2||(!range&&parts.length>1))throw Error(range?'Enter one quantity or a range, such as 1–2.':'Enter a single quantity.');
 const quantity=parseOneAmount(parts[0]),quantityMax=parts.length===2?parseOneAmount(parts[1]):null;
 if(quantityMax!==null&&quantityMax<quantity)throw Error('The upper quantity must be at least the lower quantity.');
 return {quantity,quantityMax};
}
// Token LCS preserves unchanged words and punctuation. Only new/replacement text is handwritten.
function methodDiff(original,modified){
 if(original===modified)return [{text:original,edited:false}];
 const tokenize=s=>s.match(/\s+|[\p{L}\p{N}]+(?:['’][\p{L}\p{N}]+)*|[^\s]/gu)||[];
 const a=tokenize(original),b=tokenize(modified),width=b.length+1;
 const dp=new Uint32Array((a.length+1)*width);
 for(let i=a.length-1;i>=0;i--)for(let j=b.length-1;j>=0;j--)dp[i*width+j]=a[i]===b[j]?1+dp[(i+1)*width+j+1]:Math.max(dp[(i+1)*width+j],dp[i*width+j+1]);
 const same=new Set();let i=0,j=0;while(i<a.length&&j<b.length){if(a[i]===b[j]){same.add(j);i++;j++;}else if(dp[(i+1)*width+j]>=dp[i*width+j+1])i++;else j++;}
 const runs=[];b.forEach((text,k)=>{const edited=!same.has(k),prev=runs.at(-1);if(prev&&prev.edited===edited)prev.text+=text;else runs.push({text,edited});});return runs;
}

// accounts.js
// Local-only account gate for the static/offline planner. Not server authentication.
// Never store plaintext passwords. Web Crypto requires a secure browser context.
const accountPrefix='recipePlanner:auth:v1:';
const accountIterations=600000;
const accountEncoder=new TextEncoder();
const accountHex=bytes=>Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
function accountBytes(hex){if(typeof hex!=='string'||!(/^(?:[0-9a-f]{2})+$/i).test(hex))throw Error('Invalid saved credentials.');return Uint8Array.from(hex.match(/../g),h=>parseInt(h,16));}
function accountCrypto(crypto){if(!crypto?.subtle||!crypto?.getRandomValues)throw Error('Password protection requires Web Crypto. Open the planner over HTTPS or localhost in a supported browser.');return crypto;}
function accountUsername(input){const name=String(input??'').trim();if(!/^[\p{L}\p{N}_.-]{3,40}$/u.test(name))throw Error('Use 3–40 letters, numbers, dots, underscores or hyphens for your username.');return {name,key:name.normalize('NFKC').toLowerCase()};}
function accountRegistry(storage){const raw=storage.getItem(accountPrefix+'accounts');if(raw===null)return [];const parsed=JSON.parse(raw);if(!Array.isArray(parsed)||parsed.some(x=>!x||typeof x.id!=='string'||typeof x.name!=='string'||typeof x.key!=='string'||typeof x.hash!=='string'||typeof x.salt!=='string'||!Number.isInteger(x.iterations)||x.iterations<100000||x.iterations>2000000))throw Error('Saved account data is invalid. It has not been overwritten.');return parsed;}
function localAccounts(storage=globalThis.localStorage){return accountRegistry(storage).map(({id,name,legacyProfile,importedPlan})=>({id,name,legacyProfile,importedPlan:!!importedPlan}));}
async function accountPasswordHash(password,salt,iterations,crypto){const material=await crypto.subtle.importKey('raw',accountEncoder.encode(password),'PBKDF2',false,['deriveBits']);return accountHex(new Uint8Array(await crypto.subtle.deriveBits({name:'PBKDF2',salt:accountBytes(salt),iterations,hash:'SHA-256'},material,256)));}
// Copy, never move, old anonymous data. Legacy shared plan preferences may be
// imported only once; distinct personal-edit profiles can each be claimed once.
function importableLegacyProfiles(storage=globalThis.localStorage){
 const accounts=localAccounts(storage),legacyKey='recipePlanner:personal:v1:profiles';
 let legacy={};try{legacy=JSON.parse(storage.getItem(legacyKey)||'{}')||{};}catch{}
 const profiles=[{id:'default',name:'Default'},...(Array.isArray(legacy.profiles)?legacy.profiles:[]).filter(p=>p&&/^p-[a-z0-9-]+$/i.test(p.id)&&typeof p.name==='string')];
 const hasPlan=Array.from({length:storage.length},(_,i)=>storage.key(i)).some(k=>k?.startsWith('recipePlanner:v1:')&&k.endsWith(':default'));
 return profiles.filter(p=>!accounts.some(a=>a.legacyProfile===p.id)&&(storage.getItem('recipePlanner:personal:v1:edits:'+encodeURIComponent(p.id))!==null||(p.id==='default'&&(hasPlan||storage.getItem(legacyKey)!==null))||p.id!=='default')).map(p=>({...p,active:p.id===(legacy.active||'default')}));
}
function copyLegacyAccount(storage,account,accounts){
 if(!account.legacyProfile)return;
 const old=storage.getItem('recipePlanner:personal:v1:edits:'+encodeURIComponent(account.legacyProfile));
 if(old!==null)storage.setItem('recipePlanner:personal:v1:edits:'+encodeURIComponent(account.id),old);
 if(!accounts.some(a=>a.importedPlan)){
  const keys=Array.from({length:storage.length},(_,i)=>storage.key(i));
  for(const key of keys)if(key?.startsWith('recipePlanner:v1:')&&key.endsWith(':default'))storage.setItem(key.slice(0,-'default'.length)+encodeURIComponent(account.id),storage.getItem(key));
  const context=storage.getItem('recipePlanner:context');if(context!==null)storage.setItem('recipePlanner:context:'+encodeURIComponent(account.id),context);
  account.importedPlan=true;
 }
}
async function createLocalAccount(username,password,{legacyProfile='',storage=globalThis.localStorage,crypto=globalThis.crypto}={}){
 const {name,key}=accountUsername(username);crypto=accountCrypto(crypto);
 if(typeof password!=='string'||password.length<8||password.length>256)throw Error('Choose a password between 8 and 256 characters.');
 if(accountRegistry(storage).some(a=>a.key===key))throw Error('That username is already in use on this browser.');
 const salt=accountHex(crypto.getRandomValues(new Uint8Array(16))),id='p-'+accountHex(crypto.getRandomValues(new Uint8Array(16)));
 const hash=await accountPasswordHash(password,salt,accountIterations,crypto),accounts=accountRegistry(storage);
 if(accounts.some(a=>a.key===key))throw Error('That username is already in use on this browser.');
 if(legacyProfile&&!importableLegacyProfiles(storage).some(p=>p.id===legacyProfile))throw Error('That previous profile is no longer available for import.');
 const account={id,name,key,salt,hash,iterations:accountIterations,legacyProfile:legacyProfile||null,importedPlan:false};
 copyLegacyAccount(storage,account,accounts);
 storage.setItem(accountPrefix+'accounts',JSON.stringify([...accounts,account]));
 return {id,name};
}
async function verifyLocalAccount(username,password,{storage=globalThis.localStorage,crypto=globalThis.crypto}={}){
 crypto=accountCrypto(crypto);
 const invalid=()=>Error('Incorrect username or password.');
 let key;try{key=accountUsername(username).key;}catch{throw invalid();}
 if(typeof password!=='string'||!password||password.length>256)throw invalid();
 const account=accountRegistry(storage).find(a=>a.key===key);
 if(!account)throw invalid();
 const hash=await accountPasswordHash(password,account.salt,account.iterations,crypto);
 let mismatch=hash.length^account.hash.length;for(let i=0;i<hash.length;i++)mismatch|=hash.charCodeAt(i)^account.hash.charCodeAt(i);if(mismatch)throw invalid();
 return {id:account.id,name:account.name};
}
function saveLocalSession(account,rememberMe,{storage=globalThis.localStorage,session=globalThis.sessionStorage}={}){
 // The saved identifier unlocks this browser only. It is not an authentication token.
 if(rememberMe){storage.setItem(accountPrefix+'remember',account.id);session.removeItem(accountPrefix+'session');}
 else{session.setItem(accountPrefix+'session',account.id);storage.removeItem(accountPrefix+'remember');}
}
function readLocalSession({storage=globalThis.localStorage,session=globalThis.sessionStorage}={}){
 const id=session.getItem(accountPrefix+'session')||storage.getItem(accountPrefix+'remember');
 if(!id)return null;const a=accountRegistry(storage).find(a=>a.id===id);return a?{id:a.id,name:a.name}:null;
}
function clearLocalSession({storage=globalThis.localStorage,session=globalThis.sessionStorage}={}){session.removeItem(accountPrefix+'session');storage.removeItem(accountPrefix+'remember');}

// supabase-auth.js
// Supabase authentication for the static planner. The SDK owns password verification,
// tokens and token refresh. Existing local account code is used ONLY for migration.

const SUPABASE_MIN_PASSWORD = 6;
const cloudStoragePrefix = 'recipePlanner:supabase:v1:';
const migrationPrefix = 'recipePlanner:supabase:migration:v1:';

function createMemoryStorage(){
 const values=new Map();
 return {get length(){return values.size;},key:i=>[...values.keys()][i]??null,
  getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,String(v)),removeItem:k=>values.delete(k),clear:()=>values.clear()};
}

function cloudUsername(input){
 const name=String(input??'').trim();
 if(!/^[\p{L}\p{N}_.-]{3,40}$/u.test(name))throw Error('Use 3–40 letters, numbers, dots, underscores or hyphens for your username.');
 return {name,key:name.normalize('NFKC').toLowerCase()};
}

// A stable, case-insensitive 64-character hex local part supports the existing
// Unicode username policy without invalid email punctuation or ambiguous escaping.
// This hashes a username, NOT a password. Passwords go to Supabase unchanged.
async function usernameAlias(input,domain,crypto=globalThis.crypto){
 const {key}=cloudUsername(input);
 if(!crypto?.subtle)throw Error('Username authentication requires HTTPS or localhost and Web Crypto.');
 const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(key));
 return Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('')+'@'+domain.toLowerCase();
}

function createAuthStorage(storageKey,persistent,tab){
 const memory=createMemoryStorage();
 let mode=tab.getItem(storageKey)?'tab':persistent.getItem(storageKey)?'remember':'tab';
 const selected=()=>mode==='remember'?persistent:mode==='tab'?tab:memory;
 const keys=[storageKey,storageKey+'-code-verifier',storageKey+'-user'];
 const clear=()=>{for(const store of [persistent,tab,memory])for(const k of keys)store.removeItem(k);};
 return {
  get mode(){return mode;},
  getItem:k=>selected().getItem(k),setItem:(k,v)=>selected().setItem(k,v),removeItem:k=>selected().removeItem(k),
  reset(next='tab'){
   if(!['tab','remember','guest'].includes(next))throw Error('Invalid session storage mode.');
   clear();memory.clear();mode=next;
  },
  userId(){try{return JSON.parse(selected().getItem(storageKey)||'null')?.user?.id??null;}catch{return null;}}
 };
}

function cloudAccount(user){
 if(!user?.id)throw Error('Supabase did not return an authenticated user.');
 if(user.is_anonymous)return {id:user.id,name:'Guest',anonymous:true};
 const name=typeof user.user_metadata?.username==='string'?user.user_metadata.username.trim():'';
 return {id:user.id,name:name||'Account',anonymous:false};
}

function friendlyAuthError(error){
 const code=error?.code;
 if(code==='invalid_credentials')return Error('Incorrect username or password.');
 if(code==='user_already_exists'||code==='email_exists')return Error('That username is already in use. Choose another or log in.');
 if(code==='email_address_invalid'||code==='validation_failed'&&/email/i.test(error.message||''))return Error('Supabase rejected the internal username alias. Check the configured alias domain and email provider settings.');
 if(code==='email_address_not_authorized'||code==='email_not_confirmed')return Error('Check that Confirm email is disabled in Supabase. No email address is required.');
 if(code==='anonymous_provider_disabled')return Error('Guest sign-in is disabled in Supabase. Enable anonymous sign-ins.');
 if(code==='weak_password')return Error(error.message||'The password does not meet the Supabase password settings.');
 return Error(error?.message||'Supabase authentication failed.');
}

function createPlannerAuth(config,{
 createClient=globalThis.supabase?.createClient,persistent=globalThis.localStorage,
 tab=globalThis.sessionStorage,crypto=globalThis.crypto
}={}){
 if(!config?.projectUrl||/YOUR_PROJECT_REF/i.test(config.projectUrl))throw Error('Supabase is not configured. Enter your Project URL in js/supabase-config.js.');
 let url;try{url=new URL(config.projectUrl);}catch{throw Error('Invalid Supabase Project URL.');}
 if(url.protocol!=='https:'||!url.hostname.endsWith('.supabase.co')||url.pathname!=='/'||url.search||url.hash)throw Error('Use the HTTPS Supabase Project URL (not the GitHub Pages Site URL).');
 if(!config.publishableKey?.startsWith('sb_publishable_'))throw Error('A Supabase publishable API key is required.');
 if(!/^[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?\.[a-z]{2,}$/i.test(config.aliasDomain||''))throw Error('Configure the internal username alias domain.');
 if(typeof createClient!=='function')throw Error('Could not load Supabase. Check your internet connection and reload the page.');
 const minimum=Math.max(SUPABASE_MIN_PASSWORD,Number(config.minPasswordLength)||SUPABASE_MIN_PASSWORD);
 const storageKey=cloudStoragePrefix+url.hostname;
 const storage=createAuthStorage(storageKey,persistent,tab);
 const client=createClient(url.origin,config.publishableKey,{auth:{storage,storageKey,persistSession:true,autoRefreshToken:true,detectSessionInUrl:false}});
 const alias=username=>usernameAlias(username,config.aliasDomain,crypto);
 function checkPassword(password,signup){
  if(typeof password!=='string'||!password||[...password].length>256)throw Error('Enter a valid password (maximum 256 characters).');
  if(signup&&[...password].length<minimum)throw Error(`Choose a password of at least ${minimum} characters.`);
 }
 async function adopt(result,guest=false){
  if(result.error){storage.reset();throw friendlyAuthError(result.error);}
  if(!result.data?.session||!result.data?.user){storage.reset();throw Error('No authenticated session was returned. Disable Confirm email in Supabase, then try again.');}
  const account=cloudAccount(result.data.user);
  if(account.anonymous!==guest){storage.reset();throw Error('Unexpected Supabase account type. Please try again.');}
  return account;
 }
 return {
  client,storage,storageKey,minimum,
  async signUp(username,password,rememberMe=false){
   const {name}=cloudUsername(username);checkPassword(password,true);const email=await alias(name);
   storage.reset(rememberMe?'remember':'tab');
   return adopt(await client.auth.signUp({email,password,options:{data:{username:name},emailRedirectTo:config.siteUrl}}));
  },
  async signIn(username,password,rememberMe=false){
   checkPassword(password,false);const email=await alias(username);
   storage.reset(rememberMe?'remember':'tab');
   return adopt(await client.auth.signInWithPassword({email,password}));
  },
  async guest(){
   storage.reset('guest');
   return adopt(await client.auth.signInAnonymously(),true);
  },
  async restore(){
   const {data,error}=await client.auth.getSession();
   if(error){if(error.name==='AuthSessionMissingError'){storage.reset();return null;}throw friendlyAuthError(error);}
   if(!data?.session)return null;
   // Never restore anonymous users across page lifetimes, even if old tokens exist.
   if(data.session.user?.is_anonymous){storage.reset();return null;}
   const checked=await client.auth.getUser();
   if(checked.error){if(checked.error.name==='AuthSessionMissingError'||[401,403].includes(checked.error.status)){storage.reset();return null;}throw friendlyAuthError(checked.error);}
   if(!checked.data?.user||checked.data.user.is_anonymous||checked.data.user.id!==data.session.user?.id){storage.reset();return null;}
   return cloudAccount(checked.data.user);
  },
  async signOut(){
   let warning='';
   try{const {error}=await client.auth.signOut({scope:'local'});if(error)warning='Signed out on this browser, but server-side session revocation could not be confirmed.';}
   catch{warning='Signed out on this browser, but server-side session revocation could not be confirmed.';}
   storage.reset();return warning;
  },
  // Avoid calling async auth methods within the SDK event callback.
  watch(onChange){return client.auth.onAuthStateChange((event)=>{if(event==='SIGNED_OUT'||event==='SIGNED_IN'||event==='TOKEN_REFRESHED')onChange();}).data.subscription;}
 };
}

// Explicit, one-time copy of browser-local v4.5.5 profiles. Password hashes and
// old login identifiers are never uploaded, and old data is never deleted.
function cloudImportChoices(storage=globalThis.localStorage){
 const used=id=>storage.getItem(migrationPrefix+id)!==null;
 return [
  ...localAccounts(storage).filter(p=>!used('local:'+p.id)).map(p=>({value:'local:'+p.id,name:p.name+' (v4.5.5 account)'})),
  ...importableLegacyProfiles(storage).filter(p=>!used('legacy:'+p.id)).map(p=>({value:'legacy:'+p.id,name:p.name+' (earlier profile)'}))
 ];
}

async function prepareCloudImport(selection,username,password,storage=globalThis.localStorage){
 if(!selection)return null;
 if(!cloudImportChoices(storage).some(p=>p.value===selection))throw Error('That previous profile is no longer available for import.');
 const split=selection.indexOf(':'),kind=selection.slice(0,split),id=selection.slice(split+1);
 if(kind==='local'){
  let local;try{local=await verifyLocalAccount(username,password,{storage});}catch{throw Error('To import a v4.5.5 account, use its original username and password. Otherwise select Start fresh.');}
  if(local.id!==id)throw Error('The selected local account does not match these credentials.');
 }
 return {selection,kind,id};
}

function copyCloudImport(source,account,storage=globalThis.localStorage){
 if(!source||account.anonymous)return;
 const marker=migrationPrefix+source.selection;
 if(storage.getItem(marker)!==null)return;
 const destination=encodeURIComponent(account.id);
 const copy=(from,to,transform=x=>x)=>{const value=storage.getItem(from);if(value!==null&&storage.getItem(to)===null)storage.setItem(to,transform(value));};
 copy('recipePlanner:personal:v1:edits:'+encodeURIComponent(source.id),'recipePlanner:personal:v1:edits:'+destination);
 const sharedMarker=migrationPrefix+'legacy-default-plan';
 // Earlier non-account profiles share a single default plan. Preserve the old
 // first-import-only rule; v4.5.5 accounts each already have their own plans.
 const copyPlan=source.kind==='local'||(!localAccounts(storage).some(a=>a.importedPlan)&&storage.getItem(sharedMarker)===null);
 if(copyPlan){
  const planId=source.kind==='local'?source.id:'default',suffix=':'+encodeURIComponent(planId);
  const keys=Array.from({length:storage.length},(_,i)=>storage.key(i));
  for(const key of keys)if(key?.startsWith('recipePlanner:v1:')&&key.endsWith(suffix))copy(key,key.slice(0,-suffix.length)+':'+destination);
  const oldContext='recipePlanner:context'+(planId==='default'?'':':'+encodeURIComponent(planId));
  copy(oldContext,'recipePlanner:context:'+destination,value=>JSON.stringify({...JSON.parse(value),household:account.id}));
  if(source.kind!=='local')storage.setItem(sharedMarker,account.id);
 }
 storage.setItem(marker,account.id);
}

// supabase-sync.js
// Meal Planner 4.5.7: RLS-protected per-account synchronization.
// Reuse the existing Supabase Auth client. Never call this for a guest.
// Reuse the existing exported parser without requiring a new export in personal-edits.js.
const syncCleanPersonal=input=>readPersonalEdits('sync-validation',{getItem:()=>JSON.stringify(input)});

const syncTables={profiles:['user_id'],preferences:['user_id','zip_code'],favorites:['user_id','zip_code','recipe_id'],graveyard:['user_id','zip_code','recipe_id'],meal_selections:['user_id','zip_code','recipe_id'],meal_presets:['user_id','zip_code','preset_id'],preparation_transfers:['user_id','zip_code','ingredient_id'],shopping_checkmarks:['user_id','zip_code','check_id'],shopping_overrides:['user_id','plan_key','item_key'],recipe_ingredient_edits:['user_id','ingredient_id'],recipe_method_edits:['user_id','recipe_id'],browse_filters:['user_id','zip_code']};
const syncCopy=x=>JSON.parse(JSON.stringify(x));
function syncCanonical(x){if(Array.isArray(x))return x.map(syncCanonical);if(x&&typeof x==='object')return Object.fromEntries(Object.keys(x).sort().map(k=>[k,syncCanonical(x[k])]));return x;}
const syncEqual=(a,b)=>JSON.stringify(syncCanonical(a))===JSON.stringify(syncCanonical(b));
const syncKey=(table,row)=>JSON.stringify([table,...syncTables[table].map(k=>row[k])]);
function syncValues(row){if(!row)return null;const {created_at,updated_at,revision,plan_hash,...values}=row;return values;}
const syncMap=entries=>new Map(entries.map(({table,row})=>[syncKey(table,row),{table,row}]));
const syncOrder=(a,b)=>a.position-b.position||JSON.stringify(a).localeCompare(JSON.stringify(b));
const syncZip=z=>typeof z==='string'&&(/^[0-9]{5}$/.test(z)||z==='');
function plannerZipRows(user_id,zip_code,input){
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
function plannerPersonalRows(user_id,input){
 const e=syncCleanPersonal(input),rows=[],add=(table,values)=>rows.push({table,row:{user_id,...values}});
 for(const [ingredient_id,v] of Object.entries(e.ingredients))add('recipe_ingredient_edits',{ingredient_id,quantity:v.quantity,quantity_max:v.quantityMax,unit:v.unit});
 for(const [recipe_id,method] of Object.entries(e.methods))add('recipe_method_edits',{recipe_id,method});
 for(const [plan_key,items] of Object.entries(e.shopping))for(const [item_key,v] of Object.entries(items))add('shopping_overrides',{plan_key,item_key,quantity:v.quantity,unit:v.unit});
 return rows;
}
function plannerDecode(entries,zip){
 const all=t=>entries.filter(x=>x.table===t).map(x=>x.row), scoped=t=>all(t).filter(r=>r.zip_code===zip),p=scoped('preferences')[0],f=scoped('browse_filters')[0];
 const m=scoped('meal_selections');
 const state=clean({...p&&{theme:p.theme,stores:p.stores,groupByStore:p.group_by_store,showPrices:p.show_prices,keepAwake:p.keep_awake,checkedToBottom:p.checked_to_bottom,mealTree:p.meal_tree},...f&&{tags:f.tags,search:f.search,starredOnly:f.starred_only},favorites:scoped('favorites').sort(syncOrder).map(r=>r.recipe_id),graveyard:scoped('graveyard').sort(syncOrder).map(r=>r.recipe_id),selected:m.filter(r=>r.selected).sort((a,b)=>a.selected_position-b.selected_position||a.recipe_id.localeCompare(b.recipe_id)).map(r=>r.recipe_id),portions:Object.fromEntries(m.filter(r=>r.portion!==null).map(r=>[r.recipe_id,r.portion])),mealSets:scoped('meal_presets').sort(syncOrder).map(r=>({id:r.preset_id,name:r.name,selected:r.selected_recipe_ids,portions:r.portions,prepTransfers:r.prep_transfers})),prepTransfers:scoped('preparation_transfers').sort(syncOrder).map(r=>({ingredientId:r.ingredient_id,edgeId:r.edge_id})),checked:Object.fromEntries(scoped('shopping_checkmarks').map(r=>[r.check_id,r.is_checked]))});
 const plans=new Map();for(const r of all('shopping_overrides')){if(!plans.has(r.plan_key))plans.set(r.plan_key,[]);plans.get(r.plan_key).push([r.item_key,{quantity:r.quantity,unit:r.unit}]);}
 const personal=syncCleanPersonal({ingredients:Object.fromEntries(all('recipe_ingredient_edits').map(r=>[r.ingredient_id,{quantity:r.quantity,quantityMax:r.quantity_max,unit:r.unit}])),methods:Object.fromEntries(all('recipe_method_edits').map(r=>[r.recipe_id,r.method])),shopping:Object.fromEntries([...plans].map(([k,v])=>[k,Object.fromEntries(v)]))});
 return {state,personal,profile:all('profiles')[0]||null};
}
// Diff only the UI snapshot that the user actually saw, not the newest server snapshot.
function plannerDiff(previous,next,virtual=new Set()){
 const a=syncMap(previous),b=syncMap(next),ops=[];
 for(const key of new Set([...a.keys(),...b.keys()])){
  const old=a.get(key),now=b.get(key);if(syncEqual(old?.row??null,now?.row??null))continue;
  ops.push({table:(now||old).table,before:virtual.has(key)?null:old?.row??null,after:now?.row??null});
 }return ops;
}
// Three-way merge. Changes to disjoint fields of an existing row can coexist.
// A conflicting row is left intact remotely and the original local operation is archived.
function plannerMerge(op,remote){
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
async function syncFetchAll(db,id){
 const pages=await Promise.all(Object.entries(syncTables).map(async([table,keys])=>{
  const rows=[];let offset=0;
  for(;;){let q=db.from(table).select('*').eq('user_id',id);for(const k of keys)q=q.order(k==='plan_key'?'plan_hash':k);const page=syncThrow(await q.range(offset,offset+499));if(!page.length)break;rows.push(...page);offset+=page.length;}
  return rows.map(row=>({table,row}));
 }));return pages.flat();
}
function createPlannerSync({db,account,storage=globalThis.localStorage,onStatus=()=>{},onRemote=()=>{},confirmImport=()=>false,initialZip='',allowedZips=[]}){
 if(account.anonymous)throw Error('Guest data cannot be synchronized.');
 const id=account.id,prefix='recipePlanner:sync:v1:'+encodeURIComponent(id)+':',journalPrefix=prefix+'op:',archivePrefix=prefix+'recovery:',validZips=new Set([...allowedZips,'']),keys=()=>Array.from({length:storage.length},(_,i)=>storage.key(i)).filter(Boolean),unique=()=>globalThis.crypto.randomUUID(),readJson=k=>JSON.parse(storage.getItem(k)||'null');
 let rows=[],baselines=new Map(),virtuals=new Map(),closed=false,running=null,timer=null,poll=null,channel=null,started=false,dirty=0,lastError='',sequence=0;
 const status=()=>{const archives=keys().filter(k=>k.startsWith(archivePrefix));onStatus({pending:keys().filter(k=>k.startsWith(journalPrefix)).length,recovery:archives.length,conflicts:archives.filter(k=>!k.endsWith('initial-browser-backup')).length,error:lastError,running:!!running});};
 const archive=(kind,value,key=unique())=>storage.setItem(archivePrefix+key,JSON.stringify({kind,at:new Date().toISOString(),...value}));
 const queued=()=>keys().filter(k=>k.startsWith(journalPrefix)).sort().map(k=>[k,readJson(k)]).filter(([,v])=>v);
 function enqueue(ops){if(!ops.length)return;const key=journalPrefix+String(Date.now()).padStart(16,'0')+'-'+String(sequence++).padStart(8,'0')+'-'+unique();storage.setItem(key,JSON.stringify(ops));dirty++;schedule();status();}
 function displayBaseline(scope,entries){baselines.set(scope,syncCopy(entries));const known=syncMap(rows);virtuals.set(scope,new Set(entries.filter(e=>!known.has(syncKey(e.table,e.row))).map(e=>syncKey(e.table,e.row))));}
 function capture(scope,next){if(closed)throw Error('Synchronization is closed.');const old=baselines.get(scope)||[],v=virtuals.get(scope)||new Set();const ops=plannerDiff(old,next,v);enqueue(ops);const changed=new Set(ops.map(o=>syncKey(o.table,o.after||o.before)));baselines.set(scope,syncCopy(next));virtuals.set(scope,new Set([...v].filter(k=>!changed.has(k))));}
 function localSnapshot(){const suffix=':'+encodeURIComponent(id),zips=new Set();for(const k of keys())if(k.startsWith('recipePlanner:v1:')&&k.endsWith(suffix)){const z=decodeURIComponent(k.slice('recipePlanner:v1:'.length,-suffix.length));if(syncZip(z)||z==='unpriced')zips.add(z==='unpriced'?'':z);}
  const personal=readPersonalEdits(id,storage),context=last(id,storage),states=Object.fromEntries([...zips].map(z=>[z,read(z,id,storage)]));return {states,personal,context};}
 function localEntries(local){return [...Object.entries(local.states).flatMap(([z,s])=>plannerZipRows(id,z,s)),...plannerPersonalRows(id,local.personal)];}
 function schedule(delay=300){if(closed||!started)return;clearTimeout(timer);timer=setTimeout(()=>{refresh().catch(()=>{});},delay);}
 async function drain(){
  // Same-origin tabs share the durable journal. Web Locks serialize their writes when available.
  const work=async()=>{for(const [key,original] of queued()){
   let ops=readJson(key)||[];while(ops.length&&!closed){const op=ops[0];if(!syncTables[op.table]||(op.after||op.before)?.user_id!==id)throw Error('Invalid synchronization journal.');
    const result=await syncApply(db,op);if(result.decision.kind==='conflict')archive('concurrent-edit',{operation:op,server:result.current},key.slice(journalPrefix.length)+'-'+ops.length);
    ops=ops.slice(1);if(ops.length)storage.setItem(key,JSON.stringify(ops));else storage.removeItem(key);
   }
  }};
  if(globalThis.navigator?.locks)await navigator.locks.request(prefix+'writer',work);else await work();
 }
 async function refresh(){if(closed)return;if(running)return running;
  running=(async()=>{try{await drain();const generation=dirty;const fresh=await syncFetchAll(db,id);if(closed)return;if(dirty!==generation||queued().length){schedule();return;}rows=fresh;lastError='';onRemote();}
   catch(e){lastError=e.message||'Database synchronization failed.';throw e;}
   finally{running=null;status();}})();status();return running;
 }
 async function start(){
  rows=await syncFetchAll(db,id);
  if(!storage.getItem(prefix+'initialized')){
   const local=localSnapshot(),entries=localEntries(local);const hasLocal=entries.length>0;
   if(hasLocal){if(!storage.getItem(archivePrefix+'initial-browser-backup'))archive('pre-sync-browser-data',local,'initial-browser-backup');
    if(!rows.length&&!queued().length&&confirmImport())enqueue(entries.map(e=>({table:e.table,before:null,after:e.row})));
   }
   // Stage the profile in the same durable journal before marking initialization.
   if(!rows.some(e=>e.table==='profiles')&&!queued().some(([,ops])=>ops.some(o=>o.table==='profiles'))){
    const z=syncZip(local.context.zip)&&validZips.has(local.context.zip)?local.context.zip:initialZip;
    enqueue([{table:'profiles',before:null,after:{user_id:id,username:account.name,active_zip:z}}]);
   }
   storage.setItem(prefix+'initialized','1');
  }else if(!rows.some(e=>e.table==='profiles')&&!queued().some(([,ops])=>ops.some(o=>o.table==='profiles'))){enqueue([{table:'profiles',before:null,after:{user_id:id,username:account.name,active_zip:initialZip}}]);}
  await drain();rows=await syncFetchAll(db,id);started=true;
  try{await db.realtime.setAuth();if(closed)return;channel=db.channel('meal-planner:user:'+id,{config:{private:true}}).on('broadcast',{event:'planner_changed'},()=>schedule(450)).subscribe(s=>{if(s==='SUBSCRIBED')schedule(100);});}catch{/* API polling remains active */}
  poll=setInterval(()=>{if(!globalThis.document?.hidden)schedule(0);},60000);status();
 }
 function recover(){return keys().filter(k=>k.startsWith(archivePrefix)||k.startsWith(journalPrefix)).map(k=>({key:k,value:readJson(k)}));}
 return {start,refresh,snapshot:z=>plannerDecode(rows,z),hasZip:z=>rows.some(e=>e.table==='preferences'&&e.row.zip_code===z),initializeShared(s){const scope='zip:';const actual=rows.filter(e=>e.row.zip_code==='').map(e=>({table:e.table,row:syncValues(e.row)}));displayBaseline(scope,actual);capture(scope,plannerZipRows(id,'',s));},zipCodes:()=>[...new Set(rows.map(e=>e.row.zip_code).filter(syncZip))],
  showZip(z,s){displayBaseline('zip:'+z,plannerZipRows(id,z,s));},ensureZip(z,s){if(!baselines.has('zip:'+z))displayBaseline('zip:'+z,plannerZipRows(id,z,s));},showPersonal(e){displayBaseline('personal',plannerPersonalRows(id,e));},showProfile(p){displayBaseline('profile',p?[{table:'profiles',row:syncValues(p)}]:[]);},
  saveZip(z,s){capture('zip:'+z,plannerZipRows(id,z,s));},savePersonal(e){capture('personal',plannerPersonalRows(id,e));},saveProfile(z){if(!validZips.has(z))throw Error('Invalid ZIP.');capture('profile',[{table:'profiles',row:{user_id:id,username:account.name,active_zip:z}}]);},
  recover,status,async stop(){closed=true;clearTimeout(timer);clearInterval(poll);if(channel)try{await db.removeChannel(channel);}catch{}if(running)try{await running;}catch{}},
  get pending(){return queued().reduce((n,[,ops])=>n+ops.length,0);}};
}

// recipe-components.js
// Component headings inferred from the stored recipe methods and ingredient order.
// Stable ingredient IDs keep duplicated ingredients in their respective components.
// Display-only: never split, duplicate, or modify ingredient quantities.
const componentRanges={
 R001:[[1,6,'Chicken and seasoning']],
 R002:[[7,23,'Chicken stew'],[24,24,'Garnish']],
 R003:[[25,28,'Vegetables'],[29,36,'Shared oil and seasoning'],[37,37,'Chicken']],
 R004:[[38,45,'Roasted vegetables'],[46,54,'Seasoned chicken']],
 R005:[[55,62,'Stir-fry sauce'],[63,69,'Chicken and vegetables']],
 R006:[[70,80,'Pesto chicken and vegetables']],
 R007:[[81,89,'Chicken and rice soup'],[90,91,'Egg-lemon mixture'],[92,94,'Seasoning and garnish']],
 R008:[[95,102,'Fajita seasoning'],[103,107,'Chicken and peppers'],[108,110,'To serve']],
 R009:[[111,126,'Chicken and gravy'],[127,135,'Dumplings']],
 R010:[[136,143,'Chicken and adobo marinade']],
 R011:[[144,150,'Spice mixture'],[151,157,'Chicken tikka masala'],[158,159,'To serve']],
 R012:[[160,165,'Chicken cutlets'],[166,172,'Marsala mushroom sauce']],
 R013:[[173,175,'Lemon-pepper chicken'],[176,180,'Orzo and feta']],
 R014:[[181,190,'Breaded chicken'],[191,193,'Sauce and topping']],
 R015:[[194,202,'Chicken and yogurt marinade']],
 R016:[[203,211,'Shawarma chicken and marinade'],[212,215,'Yogurt sauce'],[216,220,'Wraps and vegetables']],
 R017:[[221,228,'Glazed chicken']],
 R018:[[229,230,'Smoked chicken']],
 R019:[[231,238,'Chimichurri'],[239,240,'Chicken'],[241,246,'Roasted vegetables'],[247,247,'To serve']],
 R020:[[248,260,'Creamy pesto chicken pasta']],
 R021:[[261,268,'Chicken and vegetables'],[269,271,'Pan sauce']],
 R022:[[272,274,'Jerk chicken'],[275,283,'Creamy pasta'],[284,285,'To serve']],
 R023:[[286,298,'Jerk marinade'],[299,299,'Chicken'],[300,301,'Smoking aromatics']],
 R024:[[302,308,'Chicken and teriyaki marinade']],
 R025:[[309,309,'Shared oil'],[310,316,'Marinated chicken'],[317,317,'Potato fries'],[318,325,'Wraps and toppings'],[326,331,'Pistachio goddess sauce']],
 R026:[[332,342,'Chicken Marbella and marinade'],[344,344,'To serve']],
 R027:[[345,352,'Chipotle-honey chicken']],
 R029:[[353,357,'Coconut pomegranate rice'],[358,374,'Thai peanut chicken curry'],[375,375,'To serve']],
 R030:[[376,383,'Chicken and marinade'],[384,387,'Stir-fry aromatics'],[388,388,'To serve']],
 R031:[[389,393,'Chicken and marinade'],[394,398,'Kung pao sauce'],[400,406,'Stir-fry and peanuts']],
 R032:[[407,415,'Sesame-orange dressing'],[416,417,'Crispy wontons'],[418,425,'Chicken salad']],
 R033:[[426,434,'Dressing'],[435,443,'Wraps and filling']],
 R034:[[444,457,'Chicken meatballs and shared seasonings'],[458,459,'Tomato sauce'],[460,460,'Spaghetti']],
 R035:[[461,471,'Chicken and marinade'],[472,484,'Curry sauce and vegetables'],[485,485,'Rice']],
 R036:[[486,492,'Seasoned fries'],[493,500,'Chicken meatballs'],[501,504,'Pita bowls and toppings'],[505,509,'Avocado sauce']],
 R037:[[510,519,'Chicken souvlaki'],[520,526,'Bowls and accompaniments'],[527,531,'Garlic fries']],
 R038:[[532,541,'Yogurt-marinated chicken'],[542,546,'Cucumber-avocado salad'],[547,552,'Bowls and toppings'],[553,558,'Tahini sauce']],
 R039:[[559,567,'Seasoned chicken'],[568,571,'Kale salad'],[572,573,'To serve'],[574,579,'Tahini-feta sauce']],
 R040:[[580,590,'Lemon chicken'],[591,597,'Bowls and toppings'],[598,599,'Sizzled mint oil'],[600,605,'Goddess yogurt sauce']],
 R041:[[606,615,'Shared dressing and marinade'],[616,616,'Chicken'],[617,625,'Orzo bowls and toppings']],
 R042:[[626,632,'Chicken tinga filling'],[633,637,'Taquitos and toppings'],[638,643,'Lime-avocado crema']],
 R043:[[644,653,'Avocado ranch'],[654,664,'Fajita wraps and filling']],
 R044:[[665,672,'Chicken enchilada base'],[673,679,'Street corn filling and tortillas'],[680,685,'Finishing toppings']],
 R045:[[686,698,'Salsa verde chicken'],[699,703,'Tacos and toppings']],
 R046:[[704,707,'Chicken'],[708,725,'Spiced rice and aromatics'],[727,731,'Toasted nuts and raisins'],[732,733,'To serve']],
 R047:[[734,746,'Spiced chicken and potatoes'],[747,748,'To serve']],
 R048:[[749,758,'Chicken broth and aromatics'],[759,768,'Chicken meatballs'],[769,769,'To serve']],
 R049:[[770,780,'Mango-cucumber salad'],[781,785,'Crispy chicken'],[786,788,'Chili garlic butter'],[789,789,'Rice']],
 R050:[[790,799,'Thai green curry'],[800,800,'To serve']],
 R051:[[801,807,'Cucumber pickle'],[808,813,'Thai yellow chicken curry']],
 R052:[[814,821,'Southern Thai dry curry'],[822,823,'To serve']],
 R053:[[824,827,'Coconut pomegranate rice'],[828,837,'Pumpkin chicken curry'],[838,840,'Chili garlic butter']],
 R054:[[841,846,'Spiced cashews and shared oil/honey'],[847,858,'Sesame basil chicken and sauce'],[859,859,'Rice']],
 R055:[[860,865,'Honey-mustard dressing'],[866,866,'Chicken'],[867,870,'Croutons and vegetables']],
 R056:[[871,881,'Marinated chicken and shared seasonings'],[882,887,'Butter chicken sauce'],[888,889,'To serve']],
 R057:[[890,899,'Marinated chicken and shared seasonings'],[900,908,'Butternut squash sauce']],
 R058:[[909,911,'Cashew-cilantro sauce and shared onion'],[912,916,'Chicken curry']],
 R059:[[917,931,'Pumpkin butter chicken'],[932,934,'Sesame finish'],[935,936,'To serve'],[937,939,'Spiced brown butter']],
 R060:[[940,950,'Teriyaki chicken and sauce'],[951,952,'Rice and eggs'],[953,957,'Quick-pickled vegetables']],
 R061:[[958,963,'Chicken and teriyaki sauce']],
 R063:[[964,971,'Turmeric chicken and bok choy'],[972,978,'Coconut curry broth'],[979,979,'Noodles'],[980,982,'To serve']],
 R064:[[983,995,'Sweet Thai basil chicken'],[996,997,'Rice and mango']],
 R065:[[998,1003,'Seasoned chicken and shared oil'],[1004,1007,'Black pepper glaze'],[1008,1008,'Rice noodles'],[1009,1013,'Stir-fry vegetables and finish'],[1014,1016,'Garlic noodle sauce']],
 R066:[[1017,1019,'Naan dough']],
 R067:[[1020,1038,'Lemony pesto chicken noodle soup'],[1039,1041,'Garnish']],
 R068:[[1042,1053,'Garam masala chicken curry']],
 R069:[[1054,1070,'White chicken chili'],[1071,1074,'To serve']]
};
function groupRecipeIngredients(recipe,rows){
 const groups=new Map();
 // Preserve source order within a component; newly reserved ingredients go last.
 const ordered=[...rows].sort((a,b)=>a.extraOnly!==b.extraOnly?(a.extraOnly?1:-1):String(a.id).localeCompare(String(b.id)));
 for(const row of ordered){
  const number=/^I(\d+)$/.exec(row.id)?.[1],range=number&&componentRanges[recipe.id]?.find(([start,end])=>Number(number)>=start&&Number(number)<=end);
  const name=row.extraOnly?'Shared preparation for other meals':range?.[2]||(row.use==='Serving accompaniment'?'To serve':row.use==='Optional'?'Optional ingredients':'Main ingredients');
  if(!groups.has(name))groups.set(name,[]);groups.get(name).push(row);
 }
 return [...groups].map(([name,items])=>({name,items}));
}

// nutrition.js
// Nutrition audit 4.5.4. Keep source nutrition intact; never combine calories from
// one calculation with protein/carbs/fat from another for the same displayed meal.
const macroKeys=['proteinG','carbsG','fatG','calories'];
const isNutrient=n=>typeof n==='number'&&Number.isFinite(n)&&n>=0;
const completeMacros=m=>m&&macroKeys.every(k=>isNutrient(m[k]));
const energyConsistent=m=>completeMacros(m)&&(m.calories===0?m.proteinG+m.carbsG+m.fatG===0:Math.abs((4*m.proteinG+4*m.carbsG+9*m.fatG)/m.calories-1)<=0.2);
const sumMacroRows=(base,rows)=>Object.fromEntries(macroKeys.map((k,i)=>[k,(base?.[k]||0)+rows.reduce((s,row)=>s+row[1]*row[2][i]/100,0)]));
// Explicit estimates for two audited exceptions. Weight assumptions are in grams
// of edible food; nutrient order P, C, F, kcal per 100 g. Most values reuse the
// archived USDA SR28 ingredient references in recipe_nutrition.json. Additional
// references: USDA NDB 28307 (naan), 01293 (Greek yogurt), 12152 (pistachios).
// Shawarma: publisher explicitly excludes sides; add recorded wrap and sauce.
const auditedMealExceptions={
 R016:{url:'https://www.budgetbytes.com/chicken-shawarma/',base:{proteinG:112,carbsG:8,fatG:12,calories:624},rows:[
  ['Greek yogurt sauce (3/4 cup)',184,[9,3.98,5,97]],['garlic',1,[6.36,33.06,.5,149]],['dill (fresh proxy, tiny quantity)',.3,[3.46,7.02,1.12,43]],['romaine (half head)',313,[1.23,3.29,.3,17]],['cucumber (half medium)',100,[.65,3.63,.11,15]],['Roma tomatoes (2)',124,[.88,3.89,.2,18]],['red onion (quarter)',28,[1.1,9.34,.1,40]],['naan (4 x 90 g)',360,[9.62,50.43,5.65,291]]],note:'Includes chicken, yogurt sauce, vegetables and four naan (90 g each). Generic ingredient weights; bread size and yogurt fat content vary.'},
 R025:{url:'https://www.halfbakedharvest.com/greek-goddess-chicken-lettuce-wraps/',rows:[
  ['olive oil (4 tbsp)',54,[0,0,100,884]],['chicken breast proxy (1 lb)',453.592,[22.5,0,2.62,120]],['garlic (3 cloves)',9,[6.36,33.06,.5,149]],['paprika (1 tbsp)',7,[14.14,53.99,12.89,282]],['fresh oregano (basil proxy)',10,[3.15,2.65,.64,23]],['lemon (edible portion)',58,[1.1,9.32,.3,29]],['potatoes (2 medium)',350,[2.14,18.07,.08,79]],['lettuce (romaine proxy)',160,[1.23,3.29,.3,17]],['Persian cucumbers (2)',140,[.65,3.63,.11,15]],['avocado (one edible portion)',150,[1.96,8.64,15.41,167]],['olives (1/3 cup; ripe canned proxy)',45,[.84,6.26,10.68,115]],['pistachios (1/2 cup)',61.5,[21.05,28.28,45.82,572]],['lemon juice (2 tbsp)',30.5,[.35,6.9,.24,22]],['fresh basil (1 cup)',24,[3.15,2.65,.64,23]]],note:'Recalculated because the stored publisher calories and macros disagreed. Includes chicken, fries, vegetables and goddess sauce; optional pitas/jalapeño and unmeasured toppings excluded. Generic weights; no adjustment for discarded marinade.'}
};
// Further plausibility audit: ingredient weights, raw/cooked basis and edible yield.
// USDA SR28 additions: milk NDB 01077, raisins 09297, pine nuts 12147.
Object.assign(auditedMealExceptions, {
 "R005": {
  "url": "https://www.budgetbytes.com/chicken-stir-fry/",
  "rows": [
   [
    "chicken breast (1.5 lb)",
    680.4,
    [
     22.5,
     0.0,
     2.62,
     120.0
    ]
   ],
   [
    "soy sauce (1/3 cup)",
    85,
    [
     10.51,
     5.57,
     0.1,
     60.0
    ]
   ],
   [
    "brown sugar (3 tbsp)",
    39,
    [
     0.12,
     98.09,
     0.0,
     380.0
    ]
   ],
   [
    "sesame oil (2 tsp)",
    9,
    [
     0.0,
     0.0,
     100.0,
     884.0
    ]
   ],
   [
    "garlic (2 cloves)",
    6,
    [
     6.36,
     33.06,
     0.5,
     149.0
    ]
   ],
   [
    "ginger (2 tsp)",
    4,
    [
     1.82,
     17.77,
     0.75,
     80.0
    ]
   ],
   [
    "cornstarch (1.5 tbsp)",
    12,
    [
     0.26,
     91.27,
     0.05,
     381.0
    ]
   ],
   [
    "sriracha (chili paste proxy)",
    5,
    [
     0.9,
     5.1,
     0.1,
     21.0
    ]
   ],
   [
    "broccoli (3/4 lb)",
    340.2,
    [
     2.82,
     6.64,
     0.37,
     34.0
    ]
   ],
   [
    "carrots (2)",
    122,
    [
     0.93,
     9.58,
     0.24,
     41.0
    ]
   ],
   [
    "bell pepper",
    119,
    [
     0.99,
     6.03,
     0.3,
     31.0
    ]
   ],
   [
    "small onion",
    70,
    [
     1.1,
     9.34,
     0.1,
     40.0
    ]
   ],
   [
    "green onions (2)",
    30,
    [
     1.83,
     7.34,
     0.19,
     32.0
    ]
   ],
   [
    "cooking oil (3 tbsp; olive oil proxy)",
    40.5,
    [
     0.0,
     0.0,
     100.0,
     884.0
    ]
   ]
  ],
  "note": "Recalculated because recorded protein was below the estimated protein in 1.5 lb chicken alone. Includes all quantified sauce, chicken and vegetables; no unlisted rice."
 },
 "R031": {
  "url": "https://www.seriouseats.com/gong-bao-ji-ding-sichuan-kung-pow-chicken-recipe",
  "rows": [
   [
    "chicken breast",
    340,
    [
     22.5,
     0.0,
     2.62,
     120.0
    ]
   ],
   [
    "soy sauce (20 ml)",
    22,
    [
     10.51,
     5.57,
     0.1,
     60.0
    ]
   ],
   [
    "cornstarch",
    7,
    [
     0.26,
     91.27,
     0.05,
     381.0
    ]
   ],
   [
    "Shaoxing wine (20 ml; wine proxy)",
    20,
    [
     0.07,
     2.61,
     0.0,
     85.0
    ]
   ],
   [
    "Chinkiang vinegar (30 ml; vinegar proxy)",
    30,
    [
     0.0,
     0.04,
     0.0,
     18.0
    ]
   ],
   [
    "honey (1 tbsp)",
    21,
    [
     0.3,
     82.4,
     0.0,
     304.0
    ]
   ],
   [
    "vegetable oil (45 ml; oil proxy)",
    40.5,
    [
     0.0,
     0.0,
     100.0,
     884.0
    ]
   ],
   [
    "dried chiles and peppercorns (spice proxy)",
    5,
    [
     12.01,
     56.63,
     17.27,
     318.0
    ]
   ],
   [
    "garlic (4 cloves)",
    12,
    [
     6.36,
     33.06,
     0.5,
     149.0
    ]
   ],
   [
    "ginger",
    10,
    [
     1.82,
     17.77,
     0.75,
     80.0
    ]
   ],
   [
    "scallions (6)",
    90,
    [
     1.83,
     7.34,
     0.19,
     32.0
    ]
   ],
   [
    "roasted peanuts",
    150,
    [
     24.35,
     21.26,
     49.66,
     587.0
    ]
   ]
  ],
  "note": "Recalculated from the 340 g chicken and 150 g peanuts, plus sauce and aromatics. Generic wine, oil and spice proxies."
 },
 "R047": {
  "url": "https://www.seriouseats.com/musakhan-chicken-and-potatoes-recipe-11817701",
  "rows": [
   [
    "bone-in chicken legs (1.3 kg; 68% edible meat and skin proxy)",
    884,
    [
     18.6,
     0.0,
     15.06,
     215.0
    ]
   ],
   [
    "potatoes",
    907,
    [
     2.14,
     18.07,
     0.08,
     79.0
    ]
   ],
   [
    "olive oil (90 ml)",
    81,
    [
     0.0,
     0.0,
     100.0,
     884.0
    ]
   ],
   [
    "onions",
    454,
    [
     1.1,
     9.34,
     0.1,
     40.0
    ]
   ],
   [
    "ground spices including sumac (generic spice proxy)",
    20,
    [
     14.29,
     55.83,
     14.01,
     325.0
    ]
   ],
   [
    "fresh oregano",
    6,
    [
     3.15,
     2.65,
     0.64,
     23.0
    ]
   ]
  ],
  "note": "Recalculated because published carbohydrate exceeded what the recorded potatoes and onions plausibly provide. Assumes 68% edible chicken weight; includes quantified spices; unmeasured yogurt/lemon and extra sumac excluded."
 },
 "R035": {
  "url": "https://www.seriouseats.com/jamaican-curry-chicken-recipe-7371772",
  "rows": [
   [
    "bone-in chicken (1.6 kg; 68% edible meat and skin proxy)",
    1088,
    [
     18.6,
     0.0,
     15.06,
     215.0
    ]
   ],
   [
    "lime",
    67,
    [
     0.7,
     10.54,
     0.2,
     30.0
    ]
   ],
   [
    "turmeric",
    6,
    [
     9.68,
     67.14,
     3.25,
     312.0
    ]
   ],
   [
    "garlic (3 cloves)",
    9,
    [
     6.36,
     33.06,
     0.5,
     149.0
    ]
   ],
   [
    "chiles (2; chili proxy)",
    10,
    [
     0.9,
     5.1,
     0.1,
     21.0
    ]
   ],
   [
    "curry powder (2 tbsp)",
    13,
    [
     14.29,
     55.83,
     14.01,
     325.0
    ]
   ],
   [
    "allspice (generic spice proxy)",
    3,
    [
     14.29,
     55.83,
     14.01,
     325.0
    ]
   ],
   [
    "ginger (2 tsp)",
    4,
    [
     1.82,
     17.77,
     0.75,
     80.0
    ]
   ],
   [
    "thyme",
    5,
    [
     5.56,
     24.45,
     1.68,
     101.0
    ]
   ],
   [
    "oil (60 ml)",
    54,
    [
     0.0,
     0.0,
     100.0,
     884.0
    ]
   ],
   [
    "onion",
    237,
    [
     1.1,
     9.34,
     0.1,
     40.0
    ]
   ],
   [
    "coconut milk (113 ml)",
    113,
    [
     2.02,
     2.81,
     21.33,
     197.0
    ]
   ]
  ],
  "note": "Recalculated from the bone-in chicken with an assumed 68% edible fraction. Unmeasured rice, chutney, plantains and avocado, optional carrot/potato, and additional coconut milk excluded."
 },
 "R010": {
  "url": "https://www.budgetbytes.com/chicken-adobo/",
  "rows": [
   [
    "bone-in chicken (4 lb; 68% edible meat and skin proxy)",
    1233.7716,
    [
     18.6,
     0.0,
     15.06,
     215.0
    ]
   ],
   [
    "soy sauce (1/2 cup)",
    128,
    [
     10.51,
     5.57,
     0.1,
     60.0
    ]
   ],
   [
    "apple cider vinegar (1/2 cup)",
    120,
    [
     0.0,
     0.93,
     0.0,
     21.0
    ]
   ],
   [
    "vegetable oil (2 tbsp)",
    27,
    [
     0.0,
     0.0,
     100.0,
     884.0
    ]
   ],
   [
    "honey (2 tbsp)",
    42,
    [
     0.3,
     82.4,
     0.0,
     304.0
    ]
   ],
   [
    "garlic (2 cloves)",
    6,
    [
     6.36,
     33.06,
     0.5,
     149.0
    ]
   ],
   [
    "peppercorns (1 tbsp)",
    7,
    [
     10.39,
     63.95,
     3.26,
     251.0
    ]
   ]
  ],
  "note": "Recalculated using an assumed 68% edible fraction for bone-in chicken. Includes sauce ingredients; discarded marinade, bones and cooking losses affect actual nutrition."
 },
 "R015": {
  "url": "https://www.budgetbytes.com/greek-marinated-chicken/",
  "rows": [
   [
    "bone-in chicken (3.5 lb; 68% edible meat and skin proxy)",
    1079.5476,
    [
     18.6,
     0.0,
     15.06,
     215.0
    ]
   ],
   [
    "yogurt (1 cup)",
    245,
    [
     3.47,
     4.66,
     3.25,
     61.0
    ]
   ],
   [
    "olive oil (2 tbsp)",
    27,
    [
     0.0,
     0.0,
     100.0,
     884.0
    ]
   ],
   [
    "garlic (4 cloves)",
    12,
    [
     6.36,
     33.06,
     0.5,
     149.0
    ]
   ],
   [
    "oregano (1/2 tbsp)",
    1.5,
    [
     9.0,
     68.92,
     4.28,
     265.0
    ]
   ],
   [
    "lemon",
    58,
    [
     1.1,
     9.32,
     0.3,
     29.0
    ]
   ],
   [
    "black pepper",
    0.6,
    [
     10.39,
     63.95,
     3.26,
     251.0
    ]
   ],
   [
    "parsley (1/4 bunch)",
    15,
    [
     2.97,
     6.33,
     0.79,
     36.0
    ]
   ]
  ],
  "note": "Recalculated using the recorded 3.5 lb chicken weight (source range 3.5–4 lb) and an assumed 68% edible fraction. Includes marinade as prepared; discarded marinade is not subtracted."
 },
 "R034": {
  "url": "https://www.seriouseats.com/spaghetti-and-parmesan-chicken-meatballs-recipe-11799003",
  "rows": [
   [
    "chicken stock (30 ml)",
    30,
    [
     1.36,
     0.38,
     0.0,
     7.0
    ]
   ],
   [
    "white bread (pita proxy)",
    85,
    [
     9.1,
     55.7,
     1.2,
     275.0
    ]
   ],
   [
    "whole milk (75 ml)",
    76,
    [
     3.15,
     4.8,
     3.25,
     61
    ]
   ],
   [
    "parmesan",
    42,
    [
     35.75,
     3.22,
     25.83,
     392.0
    ]
   ],
   [
    "egg",
    50,
    [
     12.56,
     0.72,
     9.51,
     143.0
    ]
   ],
   [
    "parsley",
    15,
    [
     2.97,
     6.33,
     0.79,
     36.0
    ]
   ],
   [
    "basil",
    20,
    [
     3.15,
     2.65,
     0.64,
     23.0
    ]
   ],
   [
    "olive oil (60 ml)",
    54,
    [
     0.0,
     0.0,
     100.0,
     884.0
    ]
   ],
   [
    "garlic",
    20,
    [
     6.36,
     33.06,
     0.5,
     149.0
    ]
   ],
   [
    "pepper flakes",
    1,
    [
     12.01,
     56.63,
     17.27,
     318.0
    ]
   ],
   [
    "ground chicken",
    454,
    [
     17.44,
     0.04,
     8.1,
     143.0
    ]
   ],
   [
    "onion",
    226,
    [
     1.1,
     9.34,
     0.1,
     40.0
    ]
   ],
   [
    "crushed tomatoes (3 x 14 oz; canned tomato proxy)",
    1190.7,
    [
     0.79,
     3.47,
     0.25,
     16.0
    ]
   ],
   [
    "dry spaghetti",
    454,
    [
     13.04,
     74.67,
     1.51,
     371.0
    ]
   ]
  ],
  "note": "Recalculated because the archived carbohydrate total was below the estimated carbohydrate in 454 g dry pasta alone. Includes measured Parmesan; extra cheese and optional gelatin excluded."
 },
 "R046": {
  "url": "https://www.seriouseats.com/kabsa-spiced-chicken-and-rice-11878672",
  "rows": [
   [
    "bone-in chicken (2.5 lb total; 68% edible meat and skin proxy)",
    771.1064000000001,
    [
     18.6,
     0.0,
     15.06,
     215.0
    ]
   ],
   [
    "ghee (4 tsp; oil proxy)",
    18,
    [
     0.0,
     0.0,
     100.0,
     884.0
    ]
   ],
   [
    "onion",
    283,
    [
     1.1,
     9.34,
     0.1,
     40.0
    ]
   ],
   [
    "garlic (5 cloves)",
    15,
    [
     6.36,
     33.06,
     0.5,
     149.0
    ]
   ],
   [
    "ginger (2 1/4 tsp)",
    4.5,
    [
     1.82,
     17.77,
     0.75,
     80.0
    ]
   ],
   [
    "tomato paste (3 tbsp)",
    48,
    [
     4.32,
     18.91,
     0.47,
     82.0
    ]
   ],
   [
    "mixed ground spices (generic spice proxy)",
    18,
    [
     14.29,
     55.83,
     14.01,
     325.0
    ]
   ],
   [
    "tomatoes",
    255,
    [
     0.88,
     3.89,
     0.2,
     18.0
    ]
   ],
   [
    "carrot",
    170,
    [
     0.93,
     9.58,
     0.24,
     41.0
    ]
   ],
   [
    "dry basmati rice",
    400,
    [
     7.13,
     79.95,
     0.66,
     365.0
    ]
   ],
   [
    "olive oil (30 ml)",
    27,
    [
     0.0,
     0.0,
     100.0,
     884.0
    ]
   ],
   [
    "raisins",
    45,
    [
     3.39,
     79.52,
     0.46,
     302
    ]
   ],
   [
    "almonds",
    35,
    [
     21.15,
     21.55,
     49.93,
     579.0
    ]
   ],
   [
    "pine nuts",
    25,
    [
     13.69,
     13.08,
     68.37,
     673
    ]
   ]
  ],
  "note": "Recalculated because published carbohydrate was below the estimated carbohydrate in 400 g dry rice alone. Uses the combined chicken weight once; assumes 68% edible fraction. Optional daqoos and yogurt excluded."
 }
});

function mealNutrition(recipe,portions={},ingredients=[]){
 const m=recipe.macros||{},factor=scaleFor(recipe,portions),yieldCount=typeof m.sourceServings==='number'&&m.sourceServings>0?m.sourceServings:(!m.sourceYield&&recipe.servings>0?recipe.servings:null);
 const exception=auditedMealExceptions[recipe.id],estimate=m.estimation?.batchIngredientTotals;
 let batch=null,kind='Unavailable',note='Nutrition or recipe yield unavailable.',reference=null;
 if(exception&&exception.url===recipe.sourceUrl){batch=sumMacroRows(exception.base,exception.rows);kind='Ingredient estimate';note=exception.note;reference='https://fdc.nal.usda.gov/download-datasets/';}
 else if(completeMacros(estimate)){
  batch=estimate;kind='Ingredient estimate';note='All four values use the same archived USDA ingredient calculation. Generic weights, brands and cooking losses can change actual nutrition.';reference=m.estimation.referenceUrl;
 }else if(completeMacros(m)&&energyConsistent(m)){
  const multiplier=m.basis==='perBatch'?1:m.basis==='perServing'?yieldCount:null;
  if(multiplier){batch=Object.fromEntries(macroKeys.map(k=>[k,m[k]*multiplier]));kind='Publisher estimate';note='Publisher values scaled to the complete recorded recipe yield; ingredient-level coverage has not been independently confirmed.';reference=m.sourceUrl;}
 }else if(completeMacros(m)){note='Recorded calories and macronutrients fail the approximate energy consistency check. Reliable totals are unavailable.';}
 const sides=ingredients.filter(i=>i.recipeId===recipe.id&&i.quantity==null&&(i.use==='Serving accompaniment'||/\b(?:rice|pita|naan|flatbread|tortillas?|for serving|to serve)\b/i.test(i.sourceIngredient||'')));
 const impliedUnmeasuredSide=recipe.id==='R051';
 const excluded=m.estimation?.ingredients?.filter(i=>/excluded/i.test(i.assumption||''))||[];
 const optional=ingredients.filter(i=>i.recipeId===recipe.id&&i.use==='Optional');
 const partial=!!batch&&(sides.length>0||impliedUnmeasuredSide||excluded.some(i=>!/optional/i.test(i.assumption||''))||recipe.id==='R025');
 if(batch&&(sides.length||impliedUnmeasuredSide))note+=' Unmeasured serving accompaniments are not reliably included.';
 if(batch&&optional.length&&!exception)note+=kind==='Ingredient estimate'?' Optional items and alternative ingredients may be excluded.':' Publisher coverage of optional items may vary.';
 if(batch&&m.note&&!exception)note+=' '+m.note;
 if(batch&&!energyConsistent(batch)){batch=null;kind='Unavailable';note='Calculated totals fail the approximate energy consistency check; reliable totals unavailable.';}
 const servings=recipe.servings>0?recipe.servings*factor:yieldCount?yieldCount*factor:null;
 const values=macroKeys.map(k=>batch?batch[k]*factor:null);
 return {values,perServing:values.map(v=>v!==null&&servings>0?v/servings:null),kind,note,reference,partial:partial&&!!batch,servings,batches:factor};
}

// display.js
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
let data,state,context={},zip='',household='',activeAccount=null;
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
function savePersonal(next){
 if(!activeAccount)throw Error('Log in first.');
 if(plannerSync)plannerSync.savePersonal(next);
 if(!writePersonalEdits(activeAccount.id,next,plannerStorage())&&!plannerSync)throw Error('Browser storage is unavailable. Your edits have not been saved.');
 personalEdits=next;
}

function notice(s){$('#status').textContent=s;}
function save(){
 if(!activeAccount)return;
 try{
  const next=zip?sharedFrom(state):clean(state);
  // The legacy ZIP rows retain their original meal selections; only ZIP-scoped
  // settings/checkmarks are updated there. All new meal changes go to the shared scope.
  const oldZipState=zip?(syncZipCache.get(zip)||read(zip,household,plannerStorage())):null;
  const local=zip?clean({...state,...Object.fromEntries(sharedFields.map(k=>[k,oldZipState[k]]))}):null;
  if(plannerSync){
   if(!syncEqual(sharedPlan,next))plannerSync.saveZip('',next);
   if(zip)plannerSync.saveZip(zip,local);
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
function setup(d){data=d;zip=data.pricing.zipCodes.includes(context.zip)?context.zip:(data.pricing.zipCodes[0]||'');$('#zip').innerHTML=zip?data.pricing.zipCodes.map(z=>`<option value="${z}">${z}</option>`).join(''):'<option value="">No pricing ZIPs loaded</option>';$('#zip').value=zip;$('#zip').disabled=!zip;$('#tag').innerHTML=filterTagMarkup(data);notice('');switchContext();}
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
function thumbnail(r){return `<img class="recipe-thumbnail" src="images/${encodeURIComponent(r.id)}.jpg" alt="" width="64" height="64" loading="lazy" decoding="async">`;}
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
 const prior=[...state.selected];dismissFeedback();state.selected=next;save();recordUndo('week',{before:prior,after:[...next]});render();weekFeedback('Cooking order updated.');return true;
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
const customShoppingPlan='[["@custom-shopping-v1",1]]', removalPrefix='@removed:',customPrefix='@custom:';
function customItems(){
 return Object.entries(personalEdits.shopping[customShoppingPlan]||{}).flatMap(([key,v])=>{
  if(!key.startsWith(customPrefix))return [];
  try{const [id,name,cost]=JSON.parse(key.slice(customPrefix.length));if(typeof name!=='string'||!name||typeof id!=='string'||!Number.isFinite(v.quantity)||v.quantity<=0||!(cost===null||Number.isFinite(cost)&&cost>=0))return [];
   return [{key,foodId:key,name,quantity:v.quantity,baseQuantity:v.quantity,unit:v.unit,optional:false,custom:true,reason:'Manually added item',offer:cost===null?null:{chain:'Custom items',storeId:'custom',source:'Manually entered total cost',quantity:v.quantity,unit:v.unit,packages:1,useCost:cost,purchaseCost:cost}}];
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
 if(u.check){if(zip!==u.zip){shoppingFeedback('Switch back to the pricing area where this item was checked.');return;}if(!!state.checked[u.key]!==u.after){dropUndo('shopping');shoppingFeedback('Item changed elsewhere; skipped that undo.');return;}state.checked={...state.checked,[u.key]:u.before};save();}
 else{const next=JSON.parse(JSON.stringify(personalEdits)),entries={...(next.shopping[u.plan]||{})};
 if(u.changes.some(c=>!syncEqual(entries[c.key]??null,c.after))){dropUndo('shopping');shoppingFeedback('Item changed elsewhere; skipped that undo.');return;}
 for(const c of u.changes){if(c.before===null)delete entries[c.key];else entries[c.key]=c.before;}
 if(Object.keys(entries).length)next.shopping[u.plan]=entries;else delete next.shopping[u.plan];
 try{savePersonal(next);}catch(e){shoppingFeedback(e.message);return;}}
 dropUndo('shopping');render();shoppingFeedback('Shopping change undone.');
}
function undoWeekAction(){const u=historyFor('week').at(-1);if(!u||editSession)return;if(!syncEqual(state.selected,u.after)||u.beforeTransfers&&!syncEqual(state.prepTransfers,u.afterTransfers)||u.beforePortions&&!syncEqual(state.portions,u.afterPortions)||u.beforeChecked&&(zip!==u.zip||!syncEqual(state.checked,u.afterChecked))){dropUndo('week');weekFeedback('Week changed elsewhere; skipped that undo.');return;}state.selected=[...u.before];if(u.beforeTransfers)state.prepTransfers=u.beforeTransfers.map(t=>({...t}));if(u.beforeChecked)state.checked={...u.beforeChecked};if(u.beforePortions)state.portions={...u.beforePortions};save();dropUndo('week');dismissFeedback();render();updatePreview();weekFeedback('Week change undone.');}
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
 $('#previewBody').innerHTML=`${thumbnail(r)}<p class="preview-note">${r.prepMinutes==null?'':`Prep ${esc(r.prepMinutes)} min · `}${r.cookMinutes==null?'':`Cook ${esc(r.cookMinutes)} min`}</p><div class="dialog-actions">${portionControl(r)}<div class="preview-primary-actions"><button id="previewSelect" class="btn"></button><button id="previewStar" class="btn secondary card-star" data-star="${esc(r.id)}" aria-label="Star recipe"></button></div></div><div class="tags">${recipeTags(data,r,state).map(t=>`<span class="tag">${esc(t)}</span>`).join('')}</div>${editableRecipeSection(r,'ingredients','Ingredients','<ul id="previewIngredients"></ul>')}${editableRecipeSection(r,'method','Method',methodMarkup(r))}${macroSection(r)}<p class="small">${esc(r.notes||'')}</p><div class="preview-footer"><span class="preview-source">${safeLink(r.sourceUrl,sourceSite(r.sourceUrl))}</span><button class="btn secondary grave-button" data-bury="${esc(r.id)}" title="Send recipe to graveyard" aria-label="Send ${esc(r.name)} to the recipe graveyard"><svg viewBox="0 0 16 16" width="32" height="32" aria-hidden="true" shape-rendering="crispEdges"><path fill="currentColor" d="M5 1h6v1h2v2h1v10h1v2H1v-2h1V4h1V2h2z"/><path fill="var(--card)" d="M7 4h2v2h2v2H9v4H7V8H5V6h2z"/></svg></button></div>`;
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
 ['startBrowse','startMealTree','startPreset'].forEach((id,index)=>{
  const button=$('#'+id);button.disabled=true;button.classList.remove('ready');
  revealTimers.push(setTimeout(()=>{button.disabled=false;button.classList.add('ready');},(index+1)*500));
 });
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
function wheelModel(n,portion=false){const q=Number.isFinite(n)?Math.max(0,n):1,integer=Number.isInteger(q)||Math.abs(q-Math.round(q))<1e-9,step=portion||integer?1:0.25,min=portion?1:0,index=Math.max(min,Math.round(q/step)),start=Math.max(min,index-50),end=Math.max(start+100,index+50);return {step,index,min,start,end};}
function drawQuantityWheel(start,end,selected){end=Math.min(end,wheelMax);start=Math.max(wheelMin,Math.min(start,end));wheelStart=start;wheelValues=Array.from({length:end-start+1},(_,i)=>(start+i)*wheelStep);wheelIndex=Math.max(0,Math.min(wheelValues.length-1,selected-start));const wheel=$('#quantityWheel');wheel.innerHTML=wheelValues.map((v,i)=>`<button type="button" role="option" tabindex="-1" id="wheel-option-${i}" data-wheel-index="${i}" aria-selected="false">${esc(shoppingQuantity(v))}</button>`).join('');setWheelIndex(wheelIndex);}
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
 quantityPanel.hidden=false;anchor.setAttribute('aria-expanded','true');buildQuantityWheel(value,custom,portion);$('#shoppingQuantityError').textContent='';
 positionDropdown(quantityPanel,anchor,260);requestAnimationFrame(()=>{if(quantityAnchor===anchor){centerQuantityWheel();$('#quantityWheel').focus({preventScroll:true});}});
}
function openQuantityDropdown(anchor){
 if(quantityAnchor===anchor){applyShoppingQuantity();return;}if(quantityAnchor&&!applyShoppingQuantity(false,true))return;closeCustomShopping();closeShoppingSource();
 const item=currentShopping()[Number(anchor.dataset.shoppingQuantity)];if(!item)return;
 const a=item.custom?{quantity:item.quantity,unit:item.unit}:shoppingDisplayAmount(item,personalData(),state);
 quantityAnchor=anchor;quantityContext={kind:'shopping',key:item.key,plan:item.custom?customShoppingPlan:personalPlanKey(data,state),account:activeAccount.id,unit:a.unit,zip,initial:a.quantity};
 $('#shoppingQuantityName').textContent=item.name;$('#shoppingQuantityUnit').textContent=a.unit||'count';presentQuantityDropdown(anchor,a.quantity,item.custom);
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
  if(c.initial!==null&&sameAmount(quantity,c.initial)){closeQuantityDropdown();return true;}
  const next=JSON.parse(JSON.stringify(personalEdits)),entries={...(next.shopping[c.plan]||{})};
  if(item.custom&&quantity===0)entries[removalPrefix+item.key]={quantity:0,unit:'removed'};else if(item.custom)entries[item.key]={quantity,unit:item.unit};else{const converted=convertAmount(quantity,c.unit,item.unit,item.foodId,data.conversions);if(!converted||!Number.isFinite(converted.quantity)||converted.quantity>1e9)throw Error('Quantity cannot be converted.');if(sameAmount(converted.quantity,item.baseQuantity))delete entries[item.key];else entries[item.key]={quantity:converted.quantity,unit:item.unit};}
  if(Object.keys(entries).length)next.shopping[c.plan]=entries;else delete next.shopping[c.plan];
  commitShoppingEdit(next,c.plan);closeQuantityDropdown();const refresh=()=>{if(c.account!==activeAccount?.id)return;render();shoppingFeedback('Quantity updated.');};if(deferRender)setTimeout(refresh,0);else refresh();return true;
 }catch(e){$('#shoppingQuantityError').textContent=e.message;return false;}
}
$('#shoppingQuantityForm').onsubmit=e=>{e.preventDefault();applyShoppingQuantity();};
$('#closeShoppingQuantity').onclick=()=>applyShoppingQuantity();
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
function setAuthBusy(busy){authBusy=busy;for(const el of $('#authScreen').querySelectorAll('button,input,select'))el.disabled=busy;$('#authSubmit').textContent=busy?'Please wait…':authMode==='signup'?'Sign up':'Log in';$('#chooseGuest').textContent=busy?'Please wait…':'Continue as guest';}
// Synchronization status is independent of the existing recipe-data notices.
function displaySyncStatus({pending=0,recovery=0,conflicts=0,error='',running=false}={}){
 const status=error||conflicts?'attention':pending||running?'pending':'ready';
 const text=error?'Cloud sync paused: '+error:conflicts?'Concurrent edit: server value retained':pending?'Changes waiting to sync':running?'Synchronizing':'Synced';
 for(const id of ['welcomeSync','plannerSync']){
  const el=$('#'+id);if(!el)continue;el.hidden=!plannerSync;el.dataset.status=status;
  const button=el.querySelector('[data-sync-toggle]');button.setAttribute('aria-label',text);button.title=text;
  el.querySelector('[data-sync-message]').textContent=text+(conflicts?' · Recovery data available.':recovery?' · Previous browser data available for recovery.':'');
  el.querySelector('[data-sync-retry]').hidden=!error&&!pending;el.querySelector('[data-sync-recovery]').hidden=!recovery&&!pending;
 }
}
for(const button of document.querySelectorAll('[data-sync-toggle]'))button.onclick=()=>{const panel=button.nextElementSibling;panel.hidden=!panel.hidden;button.setAttribute('aria-expanded',String(!panel.hidden));};
function exportSyncRecovery(){
 if(!plannerSync)return;
 const blob=new Blob([JSON.stringify(plannerSync.recover(),null,2)],{type:'application/json'}),a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='meal-planner-sync-recovery.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
}
for(const el of document.querySelectorAll('[data-sync-retry]'))el.onclick=()=>plannerSync?.refresh().catch(()=>{});
for(const el of document.querySelectorAll('[data-sync-recovery]'))el.onclick=exportSyncRecovery;
function syncCanApply(){return !syncUnsaved&&!editSession&&!screenBusy&&!weekDrag&&!swipe?.dragging&&!quantityContext&&!document.activeElement?.matches('input:not([type=checkbox]):not([type=radio]),textarea,select,[contenteditable=true]');}
function syncHydrate(d,initial=false){
 if(!plannerSync||!activeAccount||activeAccount.anonymous)return;
 if(!initial&&!syncCanApply()){syncDeferred=true;return;}
 syncDeferred=false;
 const oldZip=zip,oldState=state,oldPersonal=personalEdits;
 const profile=plannerSync.snapshot('').profile;
 const nextZip=d.pricing.zipCodes.includes(profile?.active_zip)?profile.active_zip:(d.pricing.zipCodes[0]||'');
 // Refresh every available ZIP cache so context changes are synchronous and do not
 // overwrite remote values with old local preferences.
 for(const z of new Set([...d.pricing.zipCodes,'',...plannerSync.zipCodes()])){
  const remote=plannerSync.snapshot(z).state;
  const ids=new Set(d.recipes.map(r=>r.id));for(const k of ['selected','favorites'])remote[k]=remote[k].filter(id=>ids.has(id));
  syncZipCache.set(z,remote);write(z,activeAccount.id,remote,plannerStorage());plannerSync.showZip(z,remote);
 }
 if(plannerSync.hasZip(''))sharedPlan=nextZip?sharedFrom(syncZipCache.get('')):clean(syncZipCache.get(''));
 else if(!sharedPlan){
  sharedPlan=nextZip?sharedFrom(syncZipCache.get(nextZip)||clean({})):clean(syncZipCache.get(nextZip)||{});
  plannerSync.initializeShared(sharedPlan);
 }
 write('',activeAccount.id,sharedPlan,plannerStorage());plannerStorage().setItem(sharedMarker(),'1');
 const remote=plannerSync.snapshot(nextZip);personalEdits=remote.personal;
 writePersonalEdits(activeAccount.id,personalEdits,plannerStorage());plannerSync.showPersonal(personalEdits);plannerSync.showProfile(profile);
 context={zip:nextZip,household:activeAccount.id};remember(nextZip,activeAccount.id,plannerStorage());
 if(initial)return;
 const next=nextZip?withShared(clean(syncZipCache.get(nextZip))):clean(sharedPlan);
 // No needless DOM rebuilds or loss of an in-progress meal-tree draft.
 if(oldZip===nextZip&&syncEqual(oldState,next)&&syncEqual(oldPersonal,personalEdits)){personalEdits=oldPersonal;return;}
 zip=nextZip;$('#zip').value=zip;state=next;
 if(treeDraftOwner===oldState)treeDraftOwner=state;
 personalMemo={};shoppingMemo={};restoreControls();render();updatePreview();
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
  try{await sync.start();syncHydrate(d,true);}catch(e){await sync.stop();plannerSync=null;activeAccount=null;sharedPlan=null;household='';context={};state=undefined;personalEdits=emptyPersonalEdits();displaySyncStatus();throw Error('Could not initialize cloud data. Verify the 12 database tables and permissions, then reload to retry. '+e.message);}
 }else displaySyncStatus();
 $('#accountName').textContent=account.name;$('#welcomeAccountName').textContent=account.name;
 setup(d);plannerSync?.status();goToView('browse');$('#authForm').reset();$('#authPassword').value='';$('#authScreen').hidden=true;$('#authScreen').inert=true;$('#welcome').hidden=false;$('#welcome').inert=false;revealWelcome();$('#welcome').setAttribute('tabindex','-1');$('#welcome').focus({preventScroll:true});window.scrollTo(0,0);
}
async function signOut(){
 if(!activeAccount||screenBusy||authBusy||!discardPersonalEdit())return;
 if(syncUnsaved&&!confirm('An edit could not be stored locally. Retry synchronization first if possible. Log out anyway?'))return;
 authBusy=true;$('#logout').disabled=true;$('#welcomeLogout').disabled=true;
 let warning='';
 try{
  if(plannerSync){try{await plannerSync.refresh();}catch{}if(plannerSync.pending&&!confirm('Some changes have not reached Supabase. They are saved in this browser and will retry when you log in here again. Log out anyway?'))return;await plannerSync.stop();plannerSync=null;displaySyncStatus();}
  warning=await authService().signOut();
 }catch(error){notice('Could not clear the saved login. '+error.message);return;}
 finally{authBusy=false;$('#logout').disabled=false;$('#welcomeLogout').disabled=false;}
 revealTimers.forEach(clearTimeout);dismissFeedback();closeFilterDropdown();closeOverflowDropdown();closeShoppingSource();
 if($('#recipePreview').open)$('#recipePreview').close();if($('#plannerSettings').open)$('#plannerSettings').close();
 $('#plannerApp').hidden=true;$('#plannerApp').inert=true;$('#welcome').hidden=true;$('#welcome').inert=true;
 guestPlannerStorage.clear();syncZipCache.clear();syncUnsaved=false;syncDeferred=false;activeAccount=null;sharedPlan=null;household='';context={};state=undefined;personalEdits=emptyPersonalEdits();personalMemo={};shoppingMemo={};editSession=null;previewId=null;previewOpener=null;treeDraft=newTreeDraft();treeDraftOwner=null;viewCache.clear();viewScroll.clear();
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
 if(qr){await submitPlannerQr(qr);return;}
 setAuthBusy(true);try{const account=await authService().restore();if(account)await activateAccount(account);}catch(error){authMessage(error.message||'Saved login unavailable.');}finally{setAuthBusy(false);}
})();
// Browsers may navigate to a fragment without reloading an already open page.
window.addEventListener('hashchange',()=>{const qr=consumePlannerQr();if(qr)void submitPlannerQr(qr);});

})();
