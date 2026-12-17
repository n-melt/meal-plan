import test from 'node:test';
import assert from 'node:assert/strict';
import {emptyPersonalEdits,cleanPersonalEdits,readPersonalProfiles,writePersonalProfiles,readPersonalEdits,writePersonalEdits,personalRecipeData,personalMethod,personalPlanKey,parsePersonalRange,methodDiff,sameAmount} from '../js/personal-edits.js';
import {shopping,totals,aggregate} from '../js/shopping.js';
import {preparationRows} from '../js/meal-tree.js';
import {empty,serializePreferences,parsePreferences} from '../js/preferences.js';

const fixture=()=>({recipes:[{id:'r1',name:'Recipe',servings:4,instructions:'Stir for 7 minutes. Rest.'},{id:'r2',name:'Other',servings:2,instructions:'Stir.'}],foods:[{id:'f',name:'Flour'}],ingredients:[{id:'i1',recipeId:'r1',foodId:'f',unit:'g',quantity:100,quantityMax:null,use:'Recipe ingredient'},{id:'i2',recipeId:'r2',foodId:'f',unit:'g',quantity:50,quantityMax:null,use:'Recipe ingredient'}],pricing:{prices:[{foodId:'f',zip:'37205',storeId:'a',chain:'Store',quantity:100,unit:'g',price:2}]}});
const stateFor=()=>({...empty(),selected:['r1','r2'],portions:{r1:8}});
const storage=()=>{const map=new Map();return {getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,String(v))};};

test('personal profiles and saved edits are isolated and survive new reads',()=>{
 const local=storage();assert.equal(readPersonalProfiles(local).active,'default');
 const profiles={profiles:[{id:'default',name:'Default'},{id:'p-other',name:'Other'}],active:'p-other'};
 assert.equal(writePersonalProfiles(profiles,local),true);assert.equal(readPersonalProfiles(local).active,'p-other');
 const edits=emptyPersonalEdits();edits.methods.r1='Personal instructions';edits.ingredients.i1={quantity:75,quantityMax:null,unit:'g'};edits.shopping['plan']={item:{quantity:1,unit:'g'}};
 assert.equal(writePersonalEdits('default',edits,local),true);
 assert.deepEqual(readPersonalEdits('default',local),edits);assert.deepEqual(readPersonalEdits('p-other',local),emptyPersonalEdits());
 assert.equal(writePersonalEdits('p-other',{...emptyPersonalEdits(),methods:{r1:'Other instructions'}},local),true);assert.equal(readPersonalEdits('default',local).methods.r1,'Personal instructions');
});

test('ingredient edit scales, aggregates, and reprices without changing original recipe data',()=>{
 const data=fixture(),state=stateFor(),edits=emptyPersonalEdits();edits.ingredients.i1={quantity:150,quantityMax:null,unit:'g'};
 const effective=personalRecipeData(data,edits),items=shopping(effective,state,'37205');
 assert.equal(preparationRows(effective,state,data.recipes[0])[0].quantity,300);
 assert.equal(items[0].quantity,350);assert.equal(items[0].offer.packages,4);assert.equal(totals(items).purchase,8);
 assert.equal(aggregate(data,state.selected,state.portions)[0].quantity,250);assert.equal(data.ingredients[0].quantity,100);
 delete edits.ingredients.i1;assert.equal(shopping(personalRecipeData(data,edits),state,'37205')[0].quantity,250);
});

test('shopping overrides use a separate plan-scoped absolute quantity and never back-propagate',()=>{
 const data=fixture(),state=stateFor(),edits=emptyPersonalEdits(),key=personalPlanKey(data,state);
 const base=shopping(data,state,'37205')[0];edits.shopping[key]={[base.key]:{quantity:500,unit:base.unit}};
 const changed=shopping(data,state,'37205',edits.shopping[key])[0];assert.equal(changed.quantity,500);assert.equal(changed.baseQuantity,250);assert.equal(changed.quantityEdited,true);assert.equal(changed.offer.purchaseCost,10);
 assert.equal(preparationRows(data,state,data.recipes[0])[0].quantity,200);
 const reversed={...state,selected:['r2','r1']};assert.equal(personalPlanKey(data,reversed),key);
 const scaled={...state,portions:{r1:4}};assert.notEqual(personalPlanKey(data,scaled),key);
 assert.equal(shopping(data,scaled,'37205',edits.shopping[personalPlanKey(data,scaled)])[0].quantity,150);
 assert.equal(shopping(data,state,'37205',{[base.key]:{quantity:0,unit:base.unit}})[0].reason,'No purchase needed');
 assert.equal(totals(shopping(data,state,'37205',{[base.key]:{quantity:0,unit:base.unit}})).unknown,0);
 delete edits.shopping[key][base.key];assert.equal(shopping(data,state,'37205',edits.shopping[key])[0].quantity,250);
});

test('range, unspecified and zero recipe quantities propagate with unchanged data',()=>{
 const data=fixture(),state=stateFor(),edits=emptyPersonalEdits();edits.ingredients.i1={quantity:50,quantityMax:125,unit:'g'};
 assert.equal(shopping(personalRecipeData(data,edits),state,'37205')[0].quantity,300);
 edits.ingredients.i1={quantity:0,quantityMax:null,unit:'g'};assert.equal(shopping(personalRecipeData(data,edits),state,'37205')[0].quantity,50);
 edits.ingredients.i1={quantity:null,quantityMax:null,unit:'g'};assert.equal(shopping(personalRecipeData(data,edits),state,'37205').filter(i=>i.quantity===null).length,1);
});

test('handwriting marks only new/replaced text and preserves unchanged content',()=>{
 const data=fixture(),edits=emptyPersonalEdits(),r=data.recipes[0],original=r.instructions;
 edits.methods.r1='Stir for 8 minutes. Rest.';
 const parts=methodDiff(original,personalMethod(r,edits));assert.equal(parts.map(x=>x.text).join(''),edits.methods.r1);assert.equal(parts.filter(x=>x.edited).map(x=>x.text).join(''),'8');
 assert.equal(methodDiff(original,original).some(x=>x.edited),false);
 delete edits.methods.r1;assert.equal(personalMethod(r,edits),original);
});

test('validated quantities, rounding tolerance and malformed saved edits',()=>{
 assert.deepEqual(parsePersonalRange('1 1/2 – 2 1/4'),{quantity:1.5,quantityMax:2.25});
 assert.deepEqual(parsePersonalRange(''),{quantity:null,quantityMax:null});assert.deepEqual(parsePersonalRange('0'),{quantity:0,quantityMax:null});
 for(const bad of ['-2','4–3','1/0','hello','Infinity'])assert.throws(()=>parsePersonalRange(bad));
 assert.throws(()=>parsePersonalRange('1-2',{range:false}));assert.equal(sameAmount(0.3,0.1+0.2),true);
 const x=cleanPersonalEdits({ingredients:{bad:{quantity:-1,quantityMax:null,unit:'g'}},shopping:{p:{bad:{quantity:null,unit:'g'}}}});assert.deepEqual(x,emptyPersonalEdits());
});

test('personal edits are not included in exported shared preferences',()=>{
 const state=stateFor();state.personalEdits={methods:{r1:'private'}};
 const payload=serializePreferences('37205',state);assert.ok(!payload.includes('private'));assert.ok(!Object.hasOwn(parsePreferences(payload).preferences,'personalEdits'));
});
