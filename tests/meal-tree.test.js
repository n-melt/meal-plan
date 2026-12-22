import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import {displayAmount,shoppingDisplayAmount,transferCandidates,activeTransfers,preparationRows} from '../js/meal-tree.js';
import {shopping} from '../js/shopping.js';import {clean,serializePreferences,parsePreferences} from '../js/preferences.js';import {loadMealSet} from '../js/recipes.js';
const read=name=>JSON.parse(fs.readFileSync(new URL('../data/'+name+'.json',import.meta.url)));
const data={...read('recipes'),conversions:read('food_conversions'),transformations:read('meal_transformations'),pricing:read('prices')};
test('strict display conversion boundaries use the supplied conversion table',()=>{
 for(const [q,u,expected,expectedUnit] of [[2,'tsp',2,'tsp'],[3,'tsp',1,'tbsp'],[4,'tbsp',4,'tbsp'],[5,'tbsp',5/16,'cup'],[24,'oz',24,'oz'],[25,'oz',25/16,'lb'],[48,'oz',3,'lb']]){const a=displayAmount(q,u,'F0001',data.conversions);assert.equal(a.unit,expectedUnit);assert(Math.abs(a.quantity-expected)<1e-8);}
 assert.equal(displayAmount(null,'tsp','F0001',data.conversions).quantity,null);
 assert.equal(displayAmount(25,'fl oz','F0001',data.conversions).unit,'cup');
});
test('graph preserves all 69 nodes and 56 classified edges',()=>{
 assert.ok(data.transformations.nodes.length>=69);assert.ok(data.transformations.edges.length>=56);
 const counts={};for(const e of data.transformations.edges){counts[e.confidence]=(counts[e.confidence]||0)+1;assert(e.path.d);assert(data.recipes.some(r=>r.id===e.parent_id));assert(data.recipes.some(r=>r.id===e.daughter_id));}assert.ok(counts.conditional>=14&&counts.strong>=36&&counts.direct>=6);
});
test('extra preparation scales with daughter portions; shopping and source data stay unchanged',()=>{
 const state=clean({selected:['R006','R020'],portions:{R020:8}}),edge=data.transformations.edges.find(e=>e.id==='R006>R020');
 const child=transferCandidates(data,edge).find(i=>i.foodId==='F0027');assert(child);
 const before=JSON.stringify(shopping(data,state,data.pricing.zipCodes[0]));const original=JSON.stringify(data.ingredients);
 state.prepTransfers=[{edgeId:edge.id,ingredientId:child.id}];
 const parent=data.recipes.find(r=>r.id==='R006'),daughter=data.recipes.find(r=>r.id==='R020');
 const row=preparationRows(data,state,parent).find(i=>i.foodId===child.foodId);
 const parentBase=data.ingredients.find(i=>i.recipeId==='R006'&&i.foodId===child.foodId).quantity;
 assert(Math.abs(row.quantity-parentBase-child.quantity*8/daughter.servings)<1e-9);assert.equal(row.extras.length,1);
 assert.equal(preparationRows(data,state,daughter).find(i=>i.id===child.id).reservedFrom,'R006');
 assert.equal(JSON.stringify(shopping(data,state,data.pricing.zipCodes[0])),before);assert.equal(JSON.stringify(data.ingredients),original);
 state.portions.R020=4;assert(preparationRows(data,state,parent).find(i=>i.foodId===child.foodId).quantity<row.quantity);
 state.graveyard=['R020'];assert.equal(activeTransfers(data,state).length,0);
});
test('different cuts move as distinct daughter ingredients; cooked amounts remain reserve targets',()=>{
 for(const pair of ['R003>R007','R001>R032']){
 const edge=data.transformations.edges.find(e=>e.id===pair),ingredient=transferCandidates(data,edge).find(i=>/chicken/.test(i.name));assert(ingredient);
 const state=clean({selected:[edge.parent_id,edge.daughter_id],prepTransfers:[{edgeId:pair,ingredientId:ingredient.id}]});
 const rows=preparationRows(data,state,data.recipes.find(r=>r.id===edge.parent_id));const row=rows.find(i=>i.extraOnly);assert(row);assert.equal(row.foodId,ingredient.foodId);assert.equal(row.quantity,Math.max(ingredient.quantity,ingredient.quantityMax||0));if(pair==='R001>R032')assert(row.extras[0].cookedTarget);
 }
});
test('one mother per daughter ingredient, persisted across preferences and presets',()=>{
 const edge=data.transformations.edges.find(e=>e.id==='R001>R032'),ingredient=transferCandidates(data,edge)[0];
 const state=clean({selected:['R001','R018','R032'],prepTransfers:[{edgeId:edge.id,ingredientId:ingredient.id},{edgeId:'R018>R032',ingredientId:ingredient.id}]});assert.equal(state.prepTransfers.length,1);
 assert.deepEqual(parsePreferences(serializePreferences('',state)).preferences.prepTransfers,state.prepTransfers);
 const set={selected:[...state.selected],portions:{},prepTransfers:[...state.prepTransfers]};loadMealSet(data,state,set);assert.deepEqual(state.prepTransfers,set.prepTransfers);state.prepTransfers[0].edgeId='changed';assert.notEqual(set.prepTransfers[0].edgeId,'changed');
});

test('shopping display restores volume units after aggregation without changing costs or quantities',()=>{
 const state=clean({selected:['R006','R020']});
 const items=shopping(data,state,data.pricing.zipCodes[0]);
 const before=JSON.stringify(items);
 for(const item of items){const display=shoppingDisplayAmount(item,data,state);assert(display.quantity===null||Number.isFinite(display.quantity));}
 assert.equal(JSON.stringify(items),before);
 const fixture={ingredients:[{recipeId:'a',foodId:'oil',unit:'tbsp'}],conversions:{conversions:[{foodId:'*',fromUnit:'tbsp',toUnit:'tsp',factor:3,classification:'exact'},{foodId:'*',fromUnit:'cup',toUnit:'tbsp',factor:16,classification:'exact'},{foodId:'oil',fromUnit:'tbsp',toUnit:'g',factor:14,classification:'estimated'}]}};
 const display=shoppingDisplayAmount({foodId:'oil',quantity:70,unit:'g',optional:false},fixture,{selected:['a']});assert.equal(display.unit,'cup');assert.equal(display.quantity,5/16);
});
test('multiple daughters reserve separate shares and inactive pairs stop contributing',()=>{
 const state=clean({selected:['R001','R007','R020'],prepTransfers:[{edgeId:'R001>R007',ingredientId:'I00086'},{edgeId:'R001>R020',ingredientId:'I00248'}]});
 const mother=data.recipes.find(r=>r.id==='R001');let rows=preparationRows(data,state,mother);assert.equal(rows.flatMap(r=>r.extras).length,2);
 state.selected=state.selected.filter(id=>id!=='R007');rows=preparationRows(data,state,mother);assert.equal(rows.flatMap(r=>r.extras).length,1);
 state.prepTransfers=[];rows=preparationRows(data,state,mother);assert.equal(rows.flatMap(r=>r.extras).length,0);
});
