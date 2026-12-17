import test from 'node:test';
import assert from 'node:assert/strict';
import {clean,empty,serializePreferences,parsePreferences} from '../js/preferences.js';
import {recipeTags,filterRecipes,selectedRecipes} from '../js/recipes.js';
import {shoppingGroups,shoppingCheckId,totals} from '../js/shopping.js';
const data={recipes:[{id:'a',name:'Alpha',tags:['Fast']},{id:'b',name:'Beta',tags:['Soup']},{id:'c',name:'Gamma',tags:[]}],ingredients:[],foods:[],transformations:{edges:[{parent_id:'a',daughter_id:'b'},{parent_id:'b',daughter_id:'c'}]}};
test('general options preserve current shopping defaults and round-trip through preferences',()=>{
 const d=empty();assert.deepEqual([d.groupByStore,d.showPrices,d.checkedToBottom,d.keepAwake],[true,true,false,false]);
 const s=clean({groupByStore:false,showPrices:false,checkedToBottom:true,keepAwake:true,theme:'summer'});
 assert.equal(s.theme,'autumn');assert.equal(clean({theme:'spring'}).theme,'autumn');assert.equal(clean({theme:'winter'}).theme,'winter');
 assert.deepEqual(parsePreferences(serializePreferences('12345',s)).preferences,s);
 assert.equal(clean({groupByStore:'false'}).groupByStore,true);
});
test('mother and daughter tags can coexist; graveyard inclusion is explicit and never selects buried meals',()=>{
 const s={graveyard:['b'],selected:['a','b','c']};
 assert.deepEqual(recipeTags(data,data.recipes[1],s),['Soup','Mother','Daughter','Graveyard']);
 assert.deepEqual(filterRecipes(data,'',['Mother'],s).map(r=>r.id),['a']);
 assert.deepEqual(filterRecipes(data,'',['Daughter'],s).map(r=>r.id),['c']);
 assert.deepEqual(filterRecipes(data,'',['Graveyard'],s).map(r=>r.id),['b']);
 assert.deepEqual(filterRecipes(data,'',['Graveyard','Mother'],s).map(r=>r.id),['a','b']);
 assert.deepEqual(selectedRecipes(data,s).map(r=>r.id),['a','c']);
});
const foods=[{id:'a',name:'Apple',category:'fruit'},{id:'b',name:'Banana',category:'fruit'},{id:'c',name:'Carrot',category:'vegetable'},{id:'d',name:'Dill',category:'spice'}];
const offer=(chain,useCost,purchaseCost)=>({chain,storeId:chain,quantity:1,unit:'count',useCost,purchaseCost});
const items=[{key:'a',foodId:'a',quantity:2,offer:offer('A',1,2)},{key:'b',foodId:'b',quantity:1,offer:offer('A',2,3)},{key:'c',foodId:'c',quantity:1,offer:offer('B',3,4)},{key:'d',foodId:'d',quantity:1,offer:null,optional:true}];
test('category grouping and hiding prices preserve quantities, offer identity, and both totals',()=>{
 const original=JSON.stringify(items),state={groupByStore:false,showPrices:false};const groups=shoppingGroups(items,foods,state);
 assert.deepEqual(groups.map(g=>g.key),['fruit','vegetable','spice']);assert.equal(groups[0].category,'fruit');
 assert.deepEqual(totals(groups.flatMap(g=>g.rows)),totals(items));assert.equal(JSON.stringify(items),original);
 assert.deepEqual(shoppingGroups(items,foods,{groupByStore:true}).map(g=>g.key),['A','B','Optional']);
});
test('checked rows remain visible and move to the bottom only within their group',()=>{
 const checked={[shoppingCheckId(items[0])]:true};
 for(const groupByStore of [true,false]){
  assert.deepEqual(shoppingGroups(items,foods,{groupByStore,checked,checkedToBottom:false})[0].rows.map(r=>r.key),['a','b']);
  const groups=shoppingGroups(items,foods,{groupByStore,checked,checkedToBottom:true});assert.deepEqual(groups[0].rows.map(r=>r.key),['b','a']);assert.equal(groups.flatMap(g=>g.rows).length,4);
 }
});
