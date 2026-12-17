// Display metadata only: categories do not change quantities, nutrition or prices.
export function foodCategory(food){return ['fruit','vegetable','grain','protein','spice','misc'].includes(food?.category)?food.category:'misc';}
export function normalizeTags(tags){
 const result=[],seen=new Set();
 for(const tag of Array.isArray(tags)?tags:[]){if(typeof tag!=='string')continue;for(let part of tag.split(/\s*\/\s*/)){
  part=part.replace(/-inspired/gi,'').trim();if(!part||part.toLowerCase()==='general')continue;
  if(part.toLowerCase()==='greek')part='Mediterranean';
  const key=part.toLowerCase();if(!seen.has(key)){seen.add(key);result.push(part);}
 }}return result;
}
export function sortFoodItems(items,foods,view){
 const order=view==='shopping'?['fruit','vegetable','grain','protein','spice','misc']:['spice','protein','vegetable','fruit','grain','misc'];
 const byId=new Map(foods.map(f=>[f.id,f]));
 return [...items].sort((a,b)=>{const fa=byId.get(a.foodId),fb=byId.get(b.foodId);return order.indexOf(foodCategory(fa))-order.indexOf(foodCategory(fb))||String(fa?.name||a.name||'').localeCompare(String(fb?.name||b.name||''),'en',{sensitivity:'base'});});
}
export function presetRecipeName(recipe){
 return recipe.name.replace(/\s*\|\s*[^|]+$/,'').replace(/\s+[–—-]\s+(?:Budget Bytes|Half[- ]Baked Harvest|Serious Eats|Anova(?: Culinary)?|Nourished Kitchen|Veggie Desserts)\s*$/i,'').trim();
}
// Filled silhouettes on a 16 x 16 grid; currentColor keeps every symbol monochrome.
export function foodIcon(food){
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
