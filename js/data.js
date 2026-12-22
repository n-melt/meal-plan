import {purchaseItems} from './catalog-policy.js';
import {normalizeTags,foodCategory} from './food-types.js';
export function validate(recipes, prices, conversions = globalThis.MEAL_PLANNER_DATA?.food_conversions, transformations = globalThis.MEAL_PLANNER_DATA?.meal_transformations) {
 if(recipes.schemaVersion!==1 || !Array.isArray(recipes.recipes)||!Array.isArray(recipes.ingredients)||!Array.isArray(recipes.foods)) throw Error('Invalid recipes JSON. Run the workbook converter.');
 if(prices.schemaVersion!==1||!Array.isArray(prices.zipCodes)||prices.zipCodes.length>6||!Array.isArray(prices.prices)) throw Error('Invalid prices JSON; at most six ZIP codes are supported.');
 const ids=new Set(recipes.recipes.map(r=>r.id)), foods=new Set(recipes.foods.map(f=>f.id));
 if(ids.size!==recipes.recipes.length||foods.size!==recipes.foods.length) throw Error('Duplicate database IDs.');
 for(const i of recipes.ingredients) if(!ids.has(i.recipeId)||!foods.has(i.foodId)) throw Error('Ingredient references an unknown ID.');
 for(const x of prices.prices) if(!(foods.has(x.foodId)||Object.hasOwn(purchaseItems,x.foodId))||!prices.zipCodes.includes(x.zip)||!(x.quantity>0)||!(x.price>=0)||!Number.isFinite(x.price)) throw Error('Invalid price or Food ID.');
 if(new Set(prices.zipCodes).size!==prices.zipCodes.length||prices.zipCodes.some(z=>!/^\d{5}$/.test(z))) throw Error('ZIP codes must be unique five-digit strings.');
 const water=new Set(recipes.foods.filter(f=>f.name.trim().toLowerCase()==='water').map(f=>f.id));
 if(!conversions||conversions.schemaVersion!==1||!Array.isArray(conversions.conversions))throw Error('Conversion data missing. Rebuild the browser bundle or load food_conversions.json.');
 for(const c of conversions.conversions)if(!(c.factor>0)||!Number.isFinite(c.factor)||!c.fromUnit||!c.toUnit||(c.foodId!=='*'&&!foods.has(c.foodId)))throw Error('Invalid ingredient conversion.');
 return {...recipes, transformations:transformations||{nodes:[],edges:[]}, foods:recipes.foods.map(f=>({...f,category:foodCategory(f)})), conversions, recipes:recipes.recipes.map(r=>({...r,tags:normalizeTags(r.tags),macros:r.macros||(globalThis.MEAL_PLANNER_DATA?.recipe_nutrition?.recipes?.[r.id]?.sourceUrl===r.sourceUrl?globalThis.MEAL_PLANNER_DATA.recipe_nutrition.recipes[r.id]:undefined),notes:(r.notes||'').replace("Concise method summary; source link contains full directions and notes. Quantities are for the source batch.",'').trim()})), ingredients:recipes.ingredients.filter(i=>!water.has(i.foodId)), pricing:prices};
}
export async function loadData(){if(window.MEAL_PLANNER_DATA)return validate(window.MEAL_PLANNER_DATA.recipes,window.MEAL_PLANNER_DATA.prices,window.MEAL_PLANNER_DATA.food_conversions);const [r,p,c,t]=await Promise.all(['recipes','prices','food_conversions','meal_transformations'].map(async n=>{const res=await fetch(`data/${n}.json`,{cache:'no-store'});if(!res.ok)throw Error(`Could not load ${n}.json`);return res.json();}));return validate(r,p,c,t);}

