import fs from 'node:fs';
import {validate} from '../../js/data.js';
import {shopping,convertAmount} from '../../js/shopping.js';
const read=n=>JSON.parse(fs.readFileSync(new URL('../../data/'+n+'.json',import.meta.url),'utf8'));
const raw=read('recipes'),pricing=read('prices'),conversions=read('food_conversions'),graph=read('meal_transformations');
const data=validate(raw,pricing,conversions,graph), ids=JSON.parse(process.argv[2]||'[]');
const missing=[],estimates=[],checks={recipes:0,storeContexts:0,ingredientPurchases:0};
for(const id of ids){
 const recipe=data.recipes.find(r=>r.id===id);if(!recipe)throw Error('Unknown recipe '+id);checks.recipes++;
 for(const zip of pricing.zipCodes){
  const stores=[...new Set(pricing.prices.filter(p=>p.zip===zip).map(p=>p.storeId))];
  for(const store of stores){checks.storeContexts++;for(const item of shopping(data,{selected:[id],portions:{},stores:[store]},zip)){
   if(item.optional||item.quantity===0)continue;checks.ingredientPurchases++;
   if(!item.offer)missing.push({recipeId:id,zip,store,foodId:item.foodId,name:item.name,quantity:item.quantity,unit:item.unit,reason:item.reason});
   else if(item.offer.priceEstimated||item.offer.estimatedConversion||item.estimatedConversion)estimates.push({recipeId:id,zip,store,foodId:item.foodId});
  }}
 }
}
console.log(JSON.stringify({checks,missing,estimatedCount:estimates.length}));
