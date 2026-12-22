import {purchaseRules,purchaseCountGrams,unspecifiedPurchaseGrams,purchaseUnitGrams,purchaseItems} from './catalog-policy.js';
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
// USDA AMS standard raw bone-in yields: whole legs 54% boneless parts,
// thighs 50%, drums 57%. Other factors are editable household estimates.
// https://www.ams.usda.gov/sites/default/files/media/QAD%20635%20-%20Standard%20Yield.pdf
// https://foodbuyingguide.fns.usda.gov/files/Reports/USDA_FBG_Section4_GrainsYieldTable.pdf
// Explicit fallback for items without an existing per-count conversion; values
// are approximate household planning weights, not measured package weights.
export function purchaseIdentity(foodId){return purchaseRules[foodId]?.id||foodId;}
function purchaseConvert(q,from,to,id,table){
 const actual=convertAmount(q,from,to,id,table);if(actual)return actual;
 const g=purchaseCountGrams[id],a=normalizeUnit(from),b=normalizeUnit(to);
 if(g&&a==='count'){const c=convertAmount(q*g,'g',to,id,table);if(c)return {...c,estimated:true};}
 if(g&&b==='count'){const c=convertAmount(q,from,'g',id,table);if(c)return {quantity:c.quantity/g,estimated:true};}
 return null;
}
// Shopping-only assumptions, not changes to recipe ingredients or nutrition.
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
 const sourceId=i.foodId,rule=purchaseRules[sourceId],foodId=purchaseIdentity(sourceId),sourceName=foodNames.get(sourceId),name=purchaseItems[foodId]?.name||foodNames.get(foodId)||sourceName;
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
  const changed=purchaseItems[item.foodId]?.keyMode==='purchase-v1';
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

