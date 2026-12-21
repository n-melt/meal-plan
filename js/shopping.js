import {scaleFor} from './recipes.js';
import {foodCategory,sortFoodItems} from './food-types.js';
const aliases={g:['mass',1],gram:['mass',1],grams:['mass',1],kg:['mass',1000],kilogram:['mass',1000],oz:['mass',28.349523125],ounce:['mass',28.349523125],ounces:['mass',28.349523125],lb:['mass',453.59237],lbs:['mass',453.59237],pound:['mass',453.59237],pounds:['mass',453.59237],ml:['volume',1],l:['volume',1000],tsp:['volume',4.92892159375],teaspoon:['volume',4.92892159375],teaspoons:['volume',4.92892159375],tbsp:['volume',14.78676478125],tablespoon:['volume',14.78676478125],tablespoons:['volume',14.78676478125],cup:['volume',236.5882365],cups:['volume',236.5882365],'fl oz':['volume',29.5735295625],count:['count',1],each:['count',1],whole:['count',1]};
export function unit(u){const s=String(u||'').trim().toLowerCase();return aliases[s]||['unit:'+s,1];}
const numeric=x=>typeof x==='number'&&Number.isFinite(x)&&x>0;
function aggregateLegacy(data,ids,portions={}){const names=new Map(data.foods.map(f=>[f.id,f.name])), groups=new Map();for(const i of data.ingredients.filter(i=>ids.includes(i.recipeId)&&names.get(i.foodId)?.trim().toLowerCase()!=='water')){if(i.quantity===0&&!(i.quantityMax>0))continue;const [dimension,factor]=unit(i.unit), optional=/optional/i.test(i.use||'');const known=numeric(i.quantity)||(i.quantity===0&&numeric(i.quantityMax)), qty=known?Math.max(i.quantity,numeric(i.quantityMax)?i.quantityMax:0)*factor*scaleFor((data.recipes||[]).find(r=>r.id===i.recipeId)||{id:i.recipeId},portions):null;const k=JSON.stringify([i.foodId,dimension,optional,known?'known':i.id]);if(!groups.has(k))groups.set(k,{key:k,foodId:i.foodId,name:names.get(i.foodId),dimension,quantity:known?0:null,unit:dimension==='mass'?'g':dimension==='volume'?'ml':dimension==='count'?'count':i.unit,optional,notes:[],recipes:new Set()});const g=groups.get(k);if(known)g.quantity+=qty;g.notes.push(i.sourceIngredient||i.note||'');g.recipes.add(i.recipeId);}return [...groups.values()].sort((a,b)=>a.name.localeCompare(b.name));}
function priceItemLegacy(item,prices,stores=[]){if(item.optional||item.quantity===null)return {...item,offer:null};const offers=prices.filter(p=>p.foodId===item.foodId&&(!stores.length||stores.includes(p.storeId))&&unit(p.unit)[0]===item.dimension&&numeric(p.quantity)&&typeof p.price==='number'&&Number.isFinite(p.price)&&p.price>=0).map(p=>{const size=p.quantity*unit(p.unit)[1];const packages=Math.ceil(item.quantity/size-1e-10);return {...p,packages,purchaseCost:packages*p.price,useCost:item.quantity/size*p.price};}).sort((a,b)=>a.purchaseCost-b.purchaseCost||a.useCost-b.useCost||String(b.checkedAt).localeCompare(String(a.checkedAt)));return {...item,offer:offers[0]||null};}
export function shopping(data,state,zip,overrides={}){const prices=data.pricing.prices.filter(p=>p.zip===zip);return aggregate(data,state.selected,state.portions).map(i=>{const v=Object.hasOwn(overrides,i.key)?overrides[i.key]:null;const baseQuantity=i.quantity;const adjusted=v&&v.unit===i.unit?{...i,quantity:v.quantity}:i;const priced=adjusted.quantity===0?{...adjusted,offer:null,reason:'No purchase needed'}:priceItem(adjusted,prices,state.stores,data.conversions);return {...priced,baseQuantity,quantityEdited:adjusted.quantity!==baseQuantity};});}
export function totals(items){const required=items.filter(i=>!i.optional&&i.quantity!==0),known=required.filter(i=>i.offer);return {use:known.reduce((s,i)=>s+i.offer.useCost,0),purchase:known.reduce((s,i)=>s+i.offer.purchaseCost,0),unknown:required.length-known.length,known:known.length};}

const normalizeUnit=u=>{const s=String(u||'').trim().toLowerCase().replace(/\./g,'');return ({grams:'g',gram:'g',kilograms:'kg',kilogram:'kg',ounces:'oz',ounce:'oz',pounds:'lb',pound:'lb',lbs:'lb',milliliters:'ml',milliliter:'ml',liters:'l',liter:'l',teaspoons:'tsp',teaspoon:'tsp',tablespoons:'tbsp',tablespoon:'tbsp',cups:'cup',cloves:'clove',ribs:'rib',bulbs:'bulb',heads:'head',bunches:'bunch',slices:'slice',sprigs:'sprig',each:'count',whole:'count'})[s]||s;};
const conversionCache=new WeakMap();
export function convertAmount(quantity,from,to,foodId,table){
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
export function purchaseIdentity(foodId){return purchaseRules[foodId]?.id||foodId;}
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
export function aggregate(data,ids,portions={}){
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
export function priceItem(item,prices,stores=[],conversions){
 if(!conversions)return priceItemLegacy(item,prices,stores);
 if(item.optional)return {...item,offer:null,reason:'Optional ingredient excluded'};
 if(item.quantity===null)return {...item,offer:null,reason:'Recipe quantity is unspecified'};
 const candidates=prices.filter(p=>p.foodId===item.foodId&&(!stores.length||stores.includes(p.storeId))&&numeric(p.quantity)&&Number.isFinite(p.price)&&p.price>=0);
 const offers=candidates.flatMap(p=>{const c=purchasePriceConversion(p,item,conversions);if(!c||!(c.quantity>0))return [];const packages=Math.ceil(item.quantity/c.quantity-1e-10);return [{...p,packages,purchaseCost:packages*p.price,useCost:item.quantity/c.quantity*p.price,estimatedConversion:!!(c.estimated||item.estimatedConversion),priceEstimated:!!(p.priceEstimated||p.packageEstimated||!/^(ONLINE_SAME_CHAIN)/.test(p.source||''))}];}).sort((a,b)=>a.purchaseCost-b.purchaseCost||a.useCost-b.useCost||String(b.checkedAt).localeCompare(String(a.checkedAt)));
 return {...item,offer:offers[0]||null,reason:offers.length?'':candidates.length?'Package size or ingredient conversion needed':'No price for the selected stores'};
}


// Changing grouping or price visibility never changes an item's purchase identity.
export function shoppingCheckId(item){const p=item.offer;return JSON.stringify([item.key,item.quantity,p?.storeId,p?.source,p?.quantity,p?.unit]);}
export function shoppingGroups(items,foods,state){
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

