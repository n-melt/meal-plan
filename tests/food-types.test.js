import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {foodCategory,normalizeTags,sortFoodItems,foodIcon,presetRecipeName} from '../js/food-types.js';
import {clean,serializePreferences,parsePreferences} from '../js/preferences.js';
const data=JSON.parse(fs.readFileSync(new URL('../data/recipes.json',import.meta.url)));
test('every food has a supported category and accessible monochrome icon',()=>{
 assert.equal(data.foods.length,300);
 for(const food of data.foods){assert.equal(foodCategory(food),food.category);const icon=foodIcon(food);assert(icon.includes('fill="currentColor"'));assert(icon.includes('aria-label='));}
 const byName=new Map(data.foods.map(f=>[f.name,f.category]));
 for(const [name,category] of [['lemon','fruit'],['carrot','vegetable'],['chicken breast','protein'],['paprika','spice'],['white rice','grain'],['olive oil','misc']])assert.equal(byName.get(name),category);
});
test('shopping and recipe sorts use distinct requested orders with alphabetical ties',()=>{
 const foods=['misc','spice','protein','grain','vegetable','fruit'].map(category=>({id:category,category,name:category}));foods.push({id:'apple',category:'fruit',name:'apple'});
 const rows=foods.map(f=>({foodId:f.id})),original=JSON.stringify(rows);
 assert.deepEqual(sortFoodItems(rows,foods,'shopping').map(i=>i.foodId),['apple','fruit','vegetable','grain','protein','spice','misc']);
 assert.deepEqual(sortFoodItems(rows,foods,'recipe').map(i=>i.foodId),['spice','protein','vegetable','apple','fruit','grain','misc']);assert.equal(JSON.stringify(rows),original);
});
test('tags normalize and deduplicate in data and portable saved filters',()=>{
 const tags=['American / general','Chinese / Chinese-inspired','Mediterranean / Greek-inspired','Indian-inspired','Indian'];
 const expected=['American','Chinese','Mediterranean','Indian'];assert.deepEqual(normalizeTags(tags),expected);
 assert.deepEqual(parsePreferences(serializePreferences('',clean({tags}))).preferences.tags,expected);
 for(const r of data.recipes)assert.deepEqual(r.tags,normalizeTags(r.tags));
});
test('preset names strip source branding but preserve culinary names',()=>{
 assert.equal(presetRecipeName({name:'Thai Peanut Chicken | Half Baked Harvest'}),'Thai Peanut Chicken');
 assert.equal(presetRecipeName({name:'Chicken - Budget Bytes'}),'Chicken');
 assert.equal(presetRecipeName({name:'Pollo Asado (Mexican Grilled Chicken)'}),'Pollo Asado (Mexican Grilled Chicken)');
});
