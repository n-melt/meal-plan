import fs from 'node:fs';
import {convertAmount} from '../../js/shopping.js';
const read=n=>JSON.parse(fs.readFileSync(new URL('../../data/'+n+'.json',import.meta.url),'utf8'));
const db=read('recipes'),profiles=read('food_nutrients').foods,conversions=read('food_conversions');
const ids=JSON.parse(process.argv[2]||'[]'),out={},keys=['proteinG','carbsG','fatG','calories'];
for(const id of ids){
 const r=db.recipes.find(r=>r.id===id);if(!r||r.macros)continue;
 const rows=db.ingredients.filter(i=>i.recipeId===id),included=rows.filter(i=>i.use!=='Optional'),totals=Object.fromEntries(keys.map(k=>[k,0])),ingredients=[];let complete=included.length>0;
 for(const i of included){
  const p=profiles[i.foodId];
  // Do not apply a purchasing yield to nutrition. Explicit edibleFraction must
  // refer to the recipe's original measurement state, with a reviewer rationale.
  if(!p||!(i.quantity>0)||i.quantityMax!=null||!(p.edibleFraction>0&&p.edibleFraction<=1)||!p.stateNote){complete=false;break;}
  const g=convertAmount(i.quantity,i.unit,'g',i.foodId,conversions);if(!g||!(g.quantity>0)){complete=false;break;}
  const mass=g.quantity*p.edibleFraction,contribution=Object.fromEntries(keys.map(k=>[k,mass*p[k]/100]));keys.forEach(k=>totals[k]+=contribution[k]);ingredients.push({ingredientId:i.id,foodId:i.foodId,grams:g.quantity,edibleFraction:p.edibleFraction,sourceUrl:p.sourceUrl,assumption:p.stateNote,estimatedConversion:g.estimated,contribution});
 }
 if(!complete||!keys.every(k=>Number.isFinite(totals[k])&&totals[k]>=0))continue;
 const e=4*totals.proteinG+4*totals.carbsG+9*totals.fatG,c=totals.calories;if(!(c>0&&Math.abs(e/c-1)<=.2))continue;
 const macro=Object.fromEntries(keys.map(k=>[k,totals[k]]));out[id]={...macro,basis:'perBatch',sourceUrl:r.sourceUrl,status:'ingredient-estimate',sourceServings:r.servings,sourceMethod:'Reviewed per-100-g ingredient profiles',note:'Calculated from original ingredient identities and quantities; no cooking losses or discarded marinade corrections. Optional ingredients excluded.',estimation:{batchIngredientTotals:totals,ingredients,referenceUrl:ingredients[0].sourceUrl}};
}
console.log(JSON.stringify(out));
