import {foodCategory,sortFoodItems} from './food-types.js';
import {scaleFor} from './recipes.js';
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
export function aggregate(data,ids,portions={}){
 if(!data.conversions)return aggregateLegacy(data,ids,portions);
 const groups=new Map();
 for(const item of aggregateLegacy(data,ids,portions)){
  const converted=item.quantity===null?null:convertAmount(item.quantity,item.unit,'g',item.foodId,data.conversions);
  const mapped=converted?{...item,quantity:converted.quantity,dimension:'mass',unit:'g',estimatedConversion:converted.estimated}:item;
  const key=JSON.stringify([mapped.foodId,mapped.dimension,mapped.optional,mapped.quantity===null?mapped.key:'known']);
  if(!groups.has(key))groups.set(key,{...mapped,key,notes:[],recipes:new Set(),quantity:mapped.quantity===null?null:0});
  const g=groups.get(key);if(mapped.quantity!==null)g.quantity+=mapped.quantity;g.estimatedConversion=!!(g.estimatedConversion||mapped.estimatedConversion);g.notes.push(...mapped.notes);mapped.recipes.forEach(id=>g.recipes.add(id));
 }
 return [...groups.values()].sort((a,b)=>a.name.localeCompare(b.name));
}
export function priceItem(item,prices,stores=[],conversions){
 if(!conversions)return priceItemLegacy(item,prices,stores);
 if(item.optional)return {...item,offer:null,reason:'Optional ingredient excluded'};
 if(item.quantity===null)return {...item,offer:null,reason:'Recipe quantity is unspecified'};
 const candidates=prices.filter(p=>p.foodId===item.foodId&&(!stores.length||stores.includes(p.storeId))&&numeric(p.quantity)&&Number.isFinite(p.price)&&p.price>=0);
 const offers=candidates.flatMap(p=>{const c=convertAmount(p.quantity,p.unit,item.unit,item.foodId,conversions);if(!c||!(c.quantity>0))return [];const packages=Math.ceil(item.quantity/c.quantity-1e-10);return [{...p,packages,purchaseCost:packages*p.price,useCost:item.quantity/c.quantity*p.price,estimatedConversion:!!(c.estimated||item.estimatedConversion)}];}).sort((a,b)=>a.purchaseCost-b.purchaseCost||a.useCost-b.useCost||String(b.checkedAt).localeCompare(String(a.checkedAt)));
 return {...item,offer:offers[0]||null,reason:offers.length?'':candidates.length?'Package size or ingredient conversion needed':'No price for the selected stores'};
}


// Changing grouping or price visibility never changes an item's purchase identity.
export function shoppingCheckId(item){const p=item.offer;return JSON.stringify([item.key,item.quantity,p?.storeId,p?.source,p?.quantity,p?.unit]);}
export function shoppingGroups(items,foods,state){
 const byId=new Map(foods.map(f=>[f.id,f])),groups=new Map(),byStore=state.groupByStore!==false;
 const categoryOrder=['fruit','vegetable','grain','protein','spice','misc'];
 const labels={fruit:'Fruit',vegetable:'Vegetables',grain:'Grains',protein:'Protein',spice:'Spices',misc:'Miscellaneous'};
 for(const item of items){
  const category=foodCategory(byId.get(item.foodId));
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
