import test from 'node:test';
import assert from 'node:assert/strict';
import {filterRecipes,scaleFor} from '../js/recipes.js';
import {aggregate} from '../js/shopping.js';
import {clean,serializePreferences,parsePreferences} from '../js/preferences.js';
const data={foods:[{id:'f',name:'Rice'},{id:'w',name:'water'}],recipes:[{id:'a',name:'Alpha',tags:['Fast'],servings:4},{id:'b',name:'Beta',tags:['Soup'],servings:null}],ingredients:[{id:'1',recipeId:'a',foodId:'f',quantity:200,unit:'g'},{id:'2',recipeId:'b',foodId:'f',quantity:100,unit:'g'},{id:'3',recipeId:'a',foodId:'w',quantity:2,unit:'cup'}]};
test('keywords and multiple tags are OR matches, including case-insensitive keywords',()=>{assert.equal(filterRecipes(data,'', ['Fast','Soup']).length,2);assert.equal(filterRecipes(data,'BETA',['Fast']).length,2);assert.equal(filterRecipes(data,'missing',[]).length,0);assert.equal(filterRecipes(data,'',[]).length,2);});
test('portion scaling and batch fallback aggregate without water',()=>{const rows=aggregate(data,['a','b'],{a:2,b:2});assert.equal(rows.length,1);assert.equal(rows[0].quantity,300);assert.equal(scaleFor(data.recipes[0],{}),1);assert.equal(scaleFor(data.recipes[0],{a:-2}),1);});
test('portable preferences round-trip and never execute imported JS',()=>{const state=clean({selected:['a'],portions:{a:2},theme:'winter',tags:['Fast'],search:'rice'});assert.deepEqual(parsePreferences(serializePreferences('12345',state)).preferences,state);assert.throws(()=>parsePreferences('window.MEAL_PLANNER_PREFERENCES = {}; alert(1);'));assert.equal(clean({portions:{a:-2,b:Infinity}}).portions.a,undefined);});
