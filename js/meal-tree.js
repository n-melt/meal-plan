import {convertAmount,unit} from './shopping.js';
import {scaleFor} from './recipes.js';
export function displayAmount(quantity,sourceUnit,foodId,table){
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

export function transferCandidates(data,edge){
 const foods=new Map(data.foods.map(f=>[f.id,f]));
 const parents=data.ingredients.filter(i=>i.recipeId===edge.parent_id),parentFood=new Set(parents.map(i=>i.foodId));
 // New catalog relationships declare reviewed target rows explicitly. Legacy
 // edges retain the historical heuristics, but new edges do not infer transfers.
 if(Array.isArray(edge.transferIngredientIds)){
  const allowed=new Set(edge.transferIngredientIds);
  return data.ingredients.filter(i=>i.recipeId===edge.daughter_id&&allowed.has(i.id)).map(i=>({...i,name:foods.get(i.foodId)?.name||i.foodId,available:Number.isFinite(i.quantity)&&Math.max(i.quantity,i.quantityMax||0)>0,cookedTarget:/^cooked /.test(foods.get(i.foodId)?.name||'')}));
 }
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

export function activeTransfers(data,state){
 const live=new Set(state.selected.filter(id=>!state.graveyard?.includes(id))),seen=new Set(),result=[];
 for(const choice of state.prepTransfers||[]){
  const edge=data.transformations?.edges.find(e=>e.id===choice.edgeId);
  if(!edge||!live.has(edge.parent_id)||!live.has(edge.daughter_id)||seen.has(choice.ingredientId))continue;
  const ingredient=transferCandidates(data,edge).find(i=>i.id===choice.ingredientId&&i.available);
  if(!ingredient)continue;seen.add(ingredient.id);result.push({edge,ingredient});
 }return result;
}

// Move preparation only. Original ingredient data, shopping and meal macros are untouched.
export function preparationRows(data,state,recipe){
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

export function shoppingDisplayAmount(item,data,state){
 if(item.quantity===null)return {quantity:null,unit:item.unit||'',estimated:!!item.estimatedConversion};
 const originals=data.ingredients.filter(i=>i.foodId===item.foodId&&state.selected.includes(i.recipeId)&&/optional/i.test(i.use||'')===item.optional);
 const dimensions=new Set(originals.map(i=>unit(i.unit)[0]));
 const consolidated=item.sourceFoodIds?.some(id=>id!==item.foodId)||item.purchaseNotes?.length;
 const source=!consolidated&&dimensions.size===1&&originals.length?originals[0].unit:item.unit;
 const converted=convertAmount(item.quantity,item.unit,source,item.foodId,data.conversions);
 const result=displayAmount(converted?converted.quantity:item.quantity,converted?source:item.unit,item.foodId,data.conversions);
 return {...result,estimated:result.estimated||!!item.estimatedConversion};
}

export function newTreeDraft(){return {motherId:null,daughters:[],portions:{},prepTransfers:[],step:1,search:''};}
export function treeDraftIds(draft){return draft.motherId?[draft.motherId,...draft.daughters]:[];}
export function chooseTreeMother(draft,id){if(draft.motherId!==id){draft.motherId=id;draft.daughters=[];draft.portions={};draft.prepTransfers=[];}draft.step=2;}
export function toggleTreeDaughter(draft,id){draft.daughters=draft.daughters.includes(id)?draft.daughters.filter(x=>x!==id):[...draft.daughters,id];draft.prepTransfers=draft.prepTransfers.filter(t=>t.edgeId!==draft.motherId+'>'+id);}
export function commitTreeDraft(data,state,draft){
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
export function layoutMealFamilies(graph,liveIds,compact=false){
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

