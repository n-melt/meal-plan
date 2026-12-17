export function selectedRecipes(data,state){return activeRecipes(data,state).filter(r=>state.selected.includes(r.id));}
// Structural roles use the complete graph, including temporarily buried recipes.
export function recipeTags(data,recipe,state={}){
 const edges=data.transformations?.edges||[],tags=[...(recipe.tags||[])];
 if(edges.some(e=>e.parent_id===recipe.id))tags.push('Mother');
 if(edges.some(e=>e.daughter_id===recipe.id))tags.push('Daughter');
 if((state.graveyard||[]).includes(recipe.id))tags.push('Graveyard');
 return [...new Set(tags)];
}
// Search and selected tags form a union: any matching keyword OR tag qualifies.
// Buried recipes are only discoverable when the Graveyard tag is selected.
export function filterRecipes(data,search,tags=[],state={}){
 const words=search.toLowerCase().trim().split(/\s+/).filter(Boolean);
 tags=(Array.isArray(tags)?tags:[tags]).filter(Boolean).map(t=>t.toLowerCase());
 const names=new Map(data.foods.map(f=>[f.id,f.name]));
 return (tags.includes('graveyard')?data.recipes:activeRecipes(data,state)).filter(r=>{
  const derived=recipeTags(data,r,state);
  const hay=[r.name,...derived,...data.ingredients.filter(i=>i.recipeId===r.id).map(i=>names.get(i.foodId))].join(' ').toLowerCase();
  return (!words.length&&!tags.length)||words.some(w=>hay.includes(w))||tags.some(t=>derived.some(rt=>rt.toLowerCase()===t));
 });
}
export function scaleFor(recipe,portions={}){
 const target=portions[recipe.id];
 return typeof target==='number'&&Number.isFinite(target)&&target>0 ? target/(recipe.servings>0?recipe.servings:1) : 1;
}


export function activeRecipes(data,state){return data.recipes.filter(r=>!(state.graveyard||[]).includes(r.id));}
export function buryRecipe(state,id){state.graveyard=[...new Set([...state.graveyard,id])];state.selected=state.selected.filter(x=>x!==id);state.checked={};}
export function loadMealSet(data,state,set){const ids=new Set(activeRecipes(data,state).map(r=>r.id));state.selected=set.selected.filter(id=>ids.has(id));for(const id of state.selected){if(set.portions[id])state.portions[id]=set.portions[id];else delete state.portions[id];}state.prepTransfers=(set.prepTransfers||[]).map(x=>({...x}));state.checked={};}
export function generateWeek(data,state,random=Math.random){const pool=activeRecipes(data,state).map(r=>r.id);for(let i=pool.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[pool[i],pool[j]]=[pool[j],pool[i]];}state.selected=pool.slice(0,6);state.prepTransfers=[];state.checked={};}
