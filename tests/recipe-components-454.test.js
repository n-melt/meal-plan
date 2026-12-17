import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {mealNutrition} from '../js/nutrition.js';
import {groupRecipeIngredients} from '../js/recipe-components.js';
const data=JSON.parse(fs.readFileSync(new URL('../data/recipes.json',import.meta.url)));
const recipe=id=>data.recipes.find(r=>r.id===id);
const rows=id=>data.ingredients.filter(i=>i.recipeId===id);
test('all 1064 recorded ingredient rows occur once, in stable recipe components',()=>{
 for(const r of data.recipes){const source=rows(r.id);const grouped=groupRecipeIngredients(r,source).flatMap(g=>g.items);assert.equal(grouped.length,source.length);assert.deepEqual(grouped.map(i=>i.id).sort(),source.map(i=>i.id).sort());}
});
test('dumplings and shawarma retain separate repeated ingredient entries',()=>{
 const dumplings=groupRecipeIngredients(recipe('R009'),rows('R009'));assert.deepEqual(dumplings.map(g=>g.name),['Chicken and gravy','Dumplings']);assert.ok(dumplings[0].items.some(i=>i.id==='I00118'));assert.ok(dumplings[1].items.some(i=>i.id==='I00127'));
 const shawarma=groupRecipeIngredients(recipe('R016'),rows('R016'));assert.deepEqual(shawarma.map(g=>g.name),['Shawarma chicken and marinade','Yogurt sauce','Wraps and vegetables']);assert.ok(shawarma[1].items.some(i=>i.id==='I00212'));
});
test('batch nutrition scales to the entire selected meal, not one portion',()=>{
 const r=recipe('R001');assert.deepEqual(mealNutrition(r,{},data.ingredients).values,[128,4,28,816]);assert.deepEqual(mealNutrition(r,{R001:8},data.ingredients).values,[256,8,56,1632]);
 const batch=recipe('R018');assert.deepEqual(mealNutrition(batch,{R018:2},data.ingredients).values,mealNutrition(batch,{},data.ingredients).values.map(n=>n*2));
});
test('mixed publisher calories and estimated macros are not combined',()=>{
 const r=recipe('R037');assert.equal(mealNutrition(r,{},data.ingredients).values[3],r.macros.estimation.batchIngredientTotals.calories);assert.equal(mealNutrition(r,{},data.ingredients).partial,true);
});
test('nutrition audit corrects major ingredient-basis exceptions and leaves missing records unavailable',()=>{
 assert.ok(mealNutrition(recipe('R016'),{},data.ingredients).values[3]>1500);assert.ok(mealNutrition(recipe('R005'),{},data.ingredients).values[0]>150);assert.ok(mealNutrition(recipe('R047'),{},data.ingredients).values[1]<300);assert.ok(mealNutrition(recipe('R034'),{},data.ingredients).values[1]>339);assert.ok(mealNutrition(recipe('R046'),{},data.ingredients).values[1]>319);
 for(const id of ['R028','R062'])assert.deepEqual(mealNutrition(recipe(id),{},data.ingredients).values,[null,null,null,null]);
});
test('all displayed totals are finite and satisfy the approximate energy check',()=>{
 for(const r of data.recipes){const n=mealNutrition(r,{},data.ingredients);if(n.kind==='Unavailable')continue;const [p,c,f,k]=n.values;assert.ok(n.values.every(v=>Number.isFinite(v)&&v>=0));assert.ok(Math.abs((4*p+4*c+9*f)/k-1)<=.2,r.id);}
});
