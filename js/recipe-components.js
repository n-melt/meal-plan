import {recipeComponentNames} from './catalog-policy.js';
// Component headings inferred from the stored recipe methods and ingredient order.
// Stable ingredient IDs keep duplicated ingredients in their respective components.
// Display-only: never split, duplicate, or modify ingredient quantities.
export function groupRecipeIngredients(recipe,rows){
 const groups=new Map();
 // Preserve source order within a component; newly reserved ingredients go last.
 const ordered=[...rows].sort((a,b)=>a.extraOnly!==b.extraOnly?(a.extraOnly?1:-1):String(a.id).localeCompare(String(b.id)));
 for(const row of ordered){
  const name=row.extraOnly?'Shared preparation for other meals':row.component||recipeComponentNames[row.id]||(row.use==='Serving accompaniment'?'To serve':row.use==='Optional'?'Optional ingredients':'Main ingredients');
  if(!groups.has(name))groups.set(name,[]);groups.get(name).push(row);
 }
 return [...groups].map(([name,items])=>({name,items}));
}
