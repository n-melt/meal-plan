import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import {newTreeDraft,chooseTreeMother,toggleTreeDaughter,commitTreeDraft,treeDraftIds} from '../js/meal-tree.js';import {clean} from '../js/preferences.js';
const read=n=>JSON.parse(fs.readFileSync(new URL('../data/'+n+'.json',import.meta.url))),data={...read('recipes'),transformations:read('meal_transformations')};
test('draft choices and portions do not mutate the week before commit',()=>{
 const state=clean({selected:['R006'],portions:{R006:10}}),before=JSON.stringify(state),draft=newTreeDraft();
 chooseTreeMother(draft,'R006');toggleTreeDaughter(draft,'R020');draft.portions.R006=2;draft.portions.R020=8;draft.prepTransfers=[{edgeId:'R006>R020',ingredientId:'I00248'}];assert.equal(JSON.stringify(state),before);assert.deepEqual(treeDraftIds(draft),['R006','R020']);
 commitTreeDraft(data,state,draft);assert.deepEqual(state.selected,['R006','R020']);assert.equal(state.portions.R006,10);assert.equal(state.portions.R020,8);assert.equal(state.prepTransfers.filter(t=>!t.ingredientId.startsWith('@tree-edge:')).length,1);assert.ok(state.prepTransfers.some(t=>t.ingredientId==='@tree-edge:R006>R020'));
 commitTreeDraft(data,state,draft);assert.equal(state.selected.length,2);assert.equal(state.portions.R006,10);
});
test('duplicate meals use the higher explicit or default portion count, never add them',()=>{
 const state=clean({selected:['R006','R020','R001'],portions:{R006:1,R020:20,R001:5}}),draft=newTreeDraft();chooseTreeMother(draft,'R006');toggleTreeDaughter(draft,'R020');draft.portions.R006=9;draft.portions.R020=3;
 commitTreeDraft(data,state,draft);assert.equal(state.portions.R006,9);assert.equal(state.portions.R020,20);assert.equal(state.portions.R001,5);assert.equal(state.selected.length,3);
 const normal=data.recipes.find(r=>r.id==='R006').servings;const defaults=clean({selected:['R006']});draft.portions.R006=.25;commitTreeDraft(data,defaults,draft);assert.equal(defaults.portions.R006,normal);
});
test('unselected stale portion preferences do not affect new tree additions',()=>{
 const state=clean({portions:{R006:99}}),draft=newTreeDraft();chooseTreeMother(draft,'R006');toggleTreeDaughter(draft,'R020');draft.portions.R006=2;commitTreeDraft(data,state,draft);assert.equal(state.portions.R006,2);
});
test('changing mother and removing a daughter clear dependent draft choices',()=>{
 const draft=newTreeDraft();chooseTreeMother(draft,'R006');toggleTreeDaughter(draft,'R020');draft.prepTransfers=[{edgeId:'R006>R020',ingredientId:'I00248'}];toggleTreeDaughter(draft,'R020');assert.equal(draft.prepTransfers.length,0);toggleTreeDaughter(draft,'R020');chooseTreeMother(draft,'R001');assert.deepEqual(draft.daughters,[]);assert.deepEqual(draft.portions,{});
});
test('invalid portions or archived recipes cannot partially commit',()=>{
 const state=clean({selected:['R001']}),before=JSON.stringify(state),draft=newTreeDraft();chooseTreeMother(draft,'R006');toggleTreeDaughter(draft,'R020');draft.portions.R020=NaN;assert.throws(()=>commitTreeDraft(data,state,draft));assert.equal(JSON.stringify(state),before);
 draft.portions.R020=4;state.graveyard=['R020'];const archived=JSON.stringify(state);assert.throws(()=>commitTreeDraft(data,state,draft));assert.equal(JSON.stringify(state),archived);
});
