import {scaleFor} from './recipes.js';
// Nutrition audit 4.5.4. Keep source nutrition intact; never combine calories from
// one calculation with protein/carbs/fat from another for the same displayed meal.
const macroKeys=['proteinG','carbsG','fatG','calories'];
const isNutrient=n=>typeof n==='number'&&Number.isFinite(n)&&n>=0;
const completeMacros=m=>m&&macroKeys.every(k=>isNutrient(m[k]));
const energyConsistent=m=>completeMacros(m)&&(m.calories===0?m.proteinG+m.carbsG+m.fatG===0:Math.abs((4*m.proteinG+4*m.carbsG+9*m.fatG)/m.calories-1)<=0.2);
const sumMacroRows=(base,rows)=>Object.fromEntries(macroKeys.map((k,i)=>[k,(base?.[k]||0)+rows.reduce((s,row)=>s+row[1]*row[2][i]/100,0)]));
// Explicit estimates for two audited exceptions. Weight assumptions are in grams
// of edible food; nutrient order P, C, F, kcal per 100 g. Most values reuse the
// archived USDA SR28 ingredient references in recipe_nutrition.json. Additional
// references: USDA NDB 28307 (naan), 01293 (Greek yogurt), 12152 (pistachios).
// Shawarma: publisher explicitly excludes sides; add recorded wrap and sauce.
const auditedMealExceptions={
 R016:{url:'https://www.budgetbytes.com/chicken-shawarma/',base:{proteinG:112,carbsG:8,fatG:12,calories:624},rows:[
  ['Greek yogurt sauce (3/4 cup)',184,[9,3.98,5,97]],['garlic',1,[6.36,33.06,.5,149]],['dill (fresh proxy, tiny quantity)',.3,[3.46,7.02,1.12,43]],['romaine (half head)',313,[1.23,3.29,.3,17]],['cucumber (half medium)',100,[.65,3.63,.11,15]],['Roma tomatoes (2)',124,[.88,3.89,.2,18]],['red onion (quarter)',28,[1.1,9.34,.1,40]],['naan (4 x 90 g)',360,[9.62,50.43,5.65,291]]],note:'Includes chicken, yogurt sauce, vegetables and four naan (90 g each). Generic ingredient weights; bread size and yogurt fat content vary.'},
 R025:{url:'https://www.halfbakedharvest.com/greek-goddess-chicken-lettuce-wraps/',rows:[
  ['olive oil (4 tbsp)',54,[0,0,100,884]],['chicken breast proxy (1 lb)',453.592,[22.5,0,2.62,120]],['garlic (3 cloves)',9,[6.36,33.06,.5,149]],['paprika (1 tbsp)',7,[14.14,53.99,12.89,282]],['fresh oregano (basil proxy)',10,[3.15,2.65,.64,23]],['lemon (edible portion)',58,[1.1,9.32,.3,29]],['potatoes (2 medium)',350,[2.14,18.07,.08,79]],['lettuce (romaine proxy)',160,[1.23,3.29,.3,17]],['Persian cucumbers (2)',140,[.65,3.63,.11,15]],['avocado (one edible portion)',150,[1.96,8.64,15.41,167]],['olives (1/3 cup; ripe canned proxy)',45,[.84,6.26,10.68,115]],['pistachios (1/2 cup)',61.5,[21.05,28.28,45.82,572]],['lemon juice (2 tbsp)',30.5,[.35,6.9,.24,22]],['fresh basil (1 cup)',24,[3.15,2.65,.64,23]]],note:'Recalculated because the stored publisher calories and macros disagreed. Includes chicken, fries, vegetables and goddess sauce; optional pitas/jalapeño and unmeasured toppings excluded. Generic weights; no adjustment for discarded marinade.'}
};
// Further plausibility audit: ingredient weights, raw/cooked basis and edible yield.
// USDA SR28 additions: milk NDB 01077, raisins 09297, pine nuts 12147.
Object.assign(auditedMealExceptions, {
 "R005": {
  "url": "https://www.budgetbytes.com/chicken-stir-fry/",
  "rows": [
   [
    "chicken breast (1.5 lb)",
    680.4,
    [
     22.5,
     0.0,
     2.62,
     120.0
    ]
   ],
   [
    "soy sauce (1/3 cup)",
    85,
    [
     10.51,
     5.57,
     0.1,
     60.0
    ]
   ],
   [
    "brown sugar (3 tbsp)",
    39,
    [
     0.12,
     98.09,
     0.0,
     380.0
    ]
   ],
   [
    "sesame oil (2 tsp)",
    9,
    [
     0.0,
     0.0,
     100.0,
     884.0
    ]
   ],
   [
    "garlic (2 cloves)",
    6,
    [
     6.36,
     33.06,
     0.5,
     149.0
    ]
   ],
   [
    "ginger (2 tsp)",
    4,
    [
     1.82,
     17.77,
     0.75,
     80.0
    ]
   ],
   [
    "cornstarch (1.5 tbsp)",
    12,
    [
     0.26,
     91.27,
     0.05,
     381.0
    ]
   ],
   [
    "sriracha (chili paste proxy)",
    5,
    [
     0.9,
     5.1,
     0.1,
     21.0
    ]
   ],
   [
    "broccoli (3/4 lb)",
    340.2,
    [
     2.82,
     6.64,
     0.37,
     34.0
    ]
   ],
   [
    "carrots (2)",
    122,
    [
     0.93,
     9.58,
     0.24,
     41.0
    ]
   ],
   [
    "bell pepper",
    119,
    [
     0.99,
     6.03,
     0.3,
     31.0
    ]
   ],
   [
    "small onion",
    70,
    [
     1.1,
     9.34,
     0.1,
     40.0
    ]
   ],
   [
    "green onions (2)",
    30,
    [
     1.83,
     7.34,
     0.19,
     32.0
    ]
   ],
   [
    "cooking oil (3 tbsp; olive oil proxy)",
    40.5,
    [
     0.0,
     0.0,
     100.0,
     884.0
    ]
   ]
  ],
  "note": "Recalculated because recorded protein was below the estimated protein in 1.5 lb chicken alone. Includes all quantified sauce, chicken and vegetables; no unlisted rice."
 },
 "R031": {
  "url": "https://www.seriouseats.com/gong-bao-ji-ding-sichuan-kung-pow-chicken-recipe",
  "rows": [
   [
    "chicken breast",
    340,
    [
     22.5,
     0.0,
     2.62,
     120.0
    ]
   ],
   [
    "soy sauce (20 ml)",
    22,
    [
     10.51,
     5.57,
     0.1,
     60.0
    ]
   ],
   [
    "cornstarch",
    7,
    [
     0.26,
     91.27,
     0.05,
     381.0
    ]
   ],
   [
    "Shaoxing wine (20 ml; wine proxy)",
    20,
    [
     0.07,
     2.61,
     0.0,
     85.0
    ]
   ],
   [
    "Chinkiang vinegar (30 ml; vinegar proxy)",
    30,
    [
     0.0,
     0.04,
     0.0,
     18.0
    ]
   ],
   [
    "honey (1 tbsp)",
    21,
    [
     0.3,
     82.4,
     0.0,
     304.0
    ]
   ],
   [
    "vegetable oil (45 ml; oil proxy)",
    40.5,
    [
     0.0,
     0.0,
     100.0,
     884.0
    ]
   ],
   [
    "dried chiles and peppercorns (spice proxy)",
    5,
    [
     12.01,
     56.63,
     17.27,
     318.0
    ]
   ],
   [
    "garlic (4 cloves)",
    12,
    [
     6.36,
     33.06,
     0.5,
     149.0
    ]
   ],
   [
    "ginger",
    10,
    [
     1.82,
     17.77,
     0.75,
     80.0
    ]
   ],
   [
    "scallions (6)",
    90,
    [
     1.83,
     7.34,
     0.19,
     32.0
    ]
   ],
   [
    "roasted peanuts",
    150,
    [
     24.35,
     21.26,
     49.66,
     587.0
    ]
   ]
  ],
  "note": "Recalculated from the 340 g chicken and 150 g peanuts, plus sauce and aromatics. Generic wine, oil and spice proxies."
 },
 "R047": {
  "url": "https://www.seriouseats.com/musakhan-chicken-and-potatoes-recipe-11817701",
  "rows": [
   [
    "bone-in chicken legs (1.3 kg; 68% edible meat and skin proxy)",
    884,
    [
     18.6,
     0.0,
     15.06,
     215.0
    ]
   ],
   [
    "potatoes",
    907,
    [
     2.14,
     18.07,
     0.08,
     79.0
    ]
   ],
   [
    "olive oil (90 ml)",
    81,
    [
     0.0,
     0.0,
     100.0,
     884.0
    ]
   ],
   [
    "onions",
    454,
    [
     1.1,
     9.34,
     0.1,
     40.0
    ]
   ],
   [
    "ground spices including sumac (generic spice proxy)",
    20,
    [
     14.29,
     55.83,
     14.01,
     325.0
    ]
   ],
   [
    "fresh oregano",
    6,
    [
     3.15,
     2.65,
     0.64,
     23.0
    ]
   ]
  ],
  "note": "Recalculated because published carbohydrate exceeded what the recorded potatoes and onions plausibly provide. Assumes 68% edible chicken weight; includes quantified spices; unmeasured yogurt/lemon and extra sumac excluded."
 },
 "R035": {
  "url": "https://www.seriouseats.com/jamaican-curry-chicken-recipe-7371772",
  "rows": [
   [
    "bone-in chicken (1.6 kg; 68% edible meat and skin proxy)",
    1088,
    [
     18.6,
     0.0,
     15.06,
     215.0
    ]
   ],
   [
    "lime",
    67,
    [
     0.7,
     10.54,
     0.2,
     30.0
    ]
   ],
   [
    "turmeric",
    6,
    [
     9.68,
     67.14,
     3.25,
     312.0
    ]
   ],
   [
    "garlic (3 cloves)",
    9,
    [
     6.36,
     33.06,
     0.5,
     149.0
    ]
   ],
   [
    "chiles (2; chili proxy)",
    10,
    [
     0.9,
     5.1,
     0.1,
     21.0
    ]
   ],
   [
    "curry powder (2 tbsp)",
    13,
    [
     14.29,
     55.83,
     14.01,
     325.0
    ]
   ],
   [
    "allspice (generic spice proxy)",
    3,
    [
     14.29,
     55.83,
     14.01,
     325.0
    ]
   ],
   [
    "ginger (2 tsp)",
    4,
    [
     1.82,
     17.77,
     0.75,
     80.0
    ]
   ],
   [
    "thyme",
    5,
    [
     5.56,
     24.45,
     1.68,
     101.0
    ]
   ],
   [
    "oil (60 ml)",
    54,
    [
     0.0,
     0.0,
     100.0,
     884.0
    ]
   ],
   [
    "onion",
    237,
    [
     1.1,
     9.34,
     0.1,
     40.0
    ]
   ],
   [
    "coconut milk (113 ml)",
    113,
    [
     2.02,
     2.81,
     21.33,
     197.0
    ]
   ]
  ],
  "note": "Recalculated from the bone-in chicken with an assumed 68% edible fraction. Unmeasured rice, chutney, plantains and avocado, optional carrot/potato, and additional coconut milk excluded."
 },
 "R010": {
  "url": "https://www.budgetbytes.com/chicken-adobo/",
  "rows": [
   [
    "bone-in chicken (4 lb; 68% edible meat and skin proxy)",
    1233.7716,
    [
     18.6,
     0.0,
     15.06,
     215.0
    ]
   ],
   [
    "soy sauce (1/2 cup)",
    128,
    [
     10.51,
     5.57,
     0.1,
     60.0
    ]
   ],
   [
    "apple cider vinegar (1/2 cup)",
    120,
    [
     0.0,
     0.93,
     0.0,
     21.0
    ]
   ],
   [
    "vegetable oil (2 tbsp)",
    27,
    [
     0.0,
     0.0,
     100.0,
     884.0
    ]
   ],
   [
    "honey (2 tbsp)",
    42,
    [
     0.3,
     82.4,
     0.0,
     304.0
    ]
   ],
   [
    "garlic (2 cloves)",
    6,
    [
     6.36,
     33.06,
     0.5,
     149.0
    ]
   ],
   [
    "peppercorns (1 tbsp)",
    7,
    [
     10.39,
     63.95,
     3.26,
     251.0
    ]
   ]
  ],
  "note": "Recalculated using an assumed 68% edible fraction for bone-in chicken. Includes sauce ingredients; discarded marinade, bones and cooking losses affect actual nutrition."
 },
 "R015": {
  "url": "https://www.budgetbytes.com/greek-marinated-chicken/",
  "rows": [
   [
    "bone-in chicken (3.5 lb; 68% edible meat and skin proxy)",
    1079.5476,
    [
     18.6,
     0.0,
     15.06,
     215.0
    ]
   ],
   [
    "yogurt (1 cup)",
    245,
    [
     3.47,
     4.66,
     3.25,
     61.0
    ]
   ],
   [
    "olive oil (2 tbsp)",
    27,
    [
     0.0,
     0.0,
     100.0,
     884.0
    ]
   ],
   [
    "garlic (4 cloves)",
    12,
    [
     6.36,
     33.06,
     0.5,
     149.0
    ]
   ],
   [
    "oregano (1/2 tbsp)",
    1.5,
    [
     9.0,
     68.92,
     4.28,
     265.0
    ]
   ],
   [
    "lemon",
    58,
    [
     1.1,
     9.32,
     0.3,
     29.0
    ]
   ],
   [
    "black pepper",
    0.6,
    [
     10.39,
     63.95,
     3.26,
     251.0
    ]
   ],
   [
    "parsley (1/4 bunch)",
    15,
    [
     2.97,
     6.33,
     0.79,
     36.0
    ]
   ]
  ],
  "note": "Recalculated using the recorded 3.5 lb chicken weight (source range 3.5–4 lb) and an assumed 68% edible fraction. Includes marinade as prepared; discarded marinade is not subtracted."
 },
 "R034": {
  "url": "https://www.seriouseats.com/spaghetti-and-parmesan-chicken-meatballs-recipe-11799003",
  "rows": [
   [
    "chicken stock (30 ml)",
    30,
    [
     1.36,
     0.38,
     0.0,
     7.0
    ]
   ],
   [
    "white bread (pita proxy)",
    85,
    [
     9.1,
     55.7,
     1.2,
     275.0
    ]
   ],
   [
    "whole milk (75 ml)",
    76,
    [
     3.15,
     4.8,
     3.25,
     61
    ]
   ],
   [
    "parmesan",
    42,
    [
     35.75,
     3.22,
     25.83,
     392.0
    ]
   ],
   [
    "egg",
    50,
    [
     12.56,
     0.72,
     9.51,
     143.0
    ]
   ],
   [
    "parsley",
    15,
    [
     2.97,
     6.33,
     0.79,
     36.0
    ]
   ],
   [
    "basil",
    20,
    [
     3.15,
     2.65,
     0.64,
     23.0
    ]
   ],
   [
    "olive oil (60 ml)",
    54,
    [
     0.0,
     0.0,
     100.0,
     884.0
    ]
   ],
   [
    "garlic",
    20,
    [
     6.36,
     33.06,
     0.5,
     149.0
    ]
   ],
   [
    "pepper flakes",
    1,
    [
     12.01,
     56.63,
     17.27,
     318.0
    ]
   ],
   [
    "ground chicken",
    454,
    [
     17.44,
     0.04,
     8.1,
     143.0
    ]
   ],
   [
    "onion",
    226,
    [
     1.1,
     9.34,
     0.1,
     40.0
    ]
   ],
   [
    "crushed tomatoes (3 x 14 oz; canned tomato proxy)",
    1190.7,
    [
     0.79,
     3.47,
     0.25,
     16.0
    ]
   ],
   [
    "dry spaghetti",
    454,
    [
     13.04,
     74.67,
     1.51,
     371.0
    ]
   ]
  ],
  "note": "Recalculated because the archived carbohydrate total was below the estimated carbohydrate in 454 g dry pasta alone. Includes measured Parmesan; extra cheese and optional gelatin excluded."
 },
 "R046": {
  "url": "https://www.seriouseats.com/kabsa-spiced-chicken-and-rice-11878672",
  "rows": [
   [
    "bone-in chicken (2.5 lb total; 68% edible meat and skin proxy)",
    771.1064000000001,
    [
     18.6,
     0.0,
     15.06,
     215.0
    ]
   ],
   [
    "ghee (4 tsp; oil proxy)",
    18,
    [
     0.0,
     0.0,
     100.0,
     884.0
    ]
   ],
   [
    "onion",
    283,
    [
     1.1,
     9.34,
     0.1,
     40.0
    ]
   ],
   [
    "garlic (5 cloves)",
    15,
    [
     6.36,
     33.06,
     0.5,
     149.0
    ]
   ],
   [
    "ginger (2 1/4 tsp)",
    4.5,
    [
     1.82,
     17.77,
     0.75,
     80.0
    ]
   ],
   [
    "tomato paste (3 tbsp)",
    48,
    [
     4.32,
     18.91,
     0.47,
     82.0
    ]
   ],
   [
    "mixed ground spices (generic spice proxy)",
    18,
    [
     14.29,
     55.83,
     14.01,
     325.0
    ]
   ],
   [
    "tomatoes",
    255,
    [
     0.88,
     3.89,
     0.2,
     18.0
    ]
   ],
   [
    "carrot",
    170,
    [
     0.93,
     9.58,
     0.24,
     41.0
    ]
   ],
   [
    "dry basmati rice",
    400,
    [
     7.13,
     79.95,
     0.66,
     365.0
    ]
   ],
   [
    "olive oil (30 ml)",
    27,
    [
     0.0,
     0.0,
     100.0,
     884.0
    ]
   ],
   [
    "raisins",
    45,
    [
     3.39,
     79.52,
     0.46,
     302
    ]
   ],
   [
    "almonds",
    35,
    [
     21.15,
     21.55,
     49.93,
     579.0
    ]
   ],
   [
    "pine nuts",
    25,
    [
     13.69,
     13.08,
     68.37,
     673
    ]
   ]
  ],
  "note": "Recalculated because published carbohydrate was below the estimated carbohydrate in 400 g dry rice alone. Uses the combined chicken weight once; assumes 68% edible fraction. Optional daqoos and yogurt excluded."
 }
});

export function mealNutrition(recipe,portions={},ingredients=[]){
 const m=recipe.macros||{},factor=scaleFor(recipe,portions),yieldCount=typeof m.sourceServings==='number'&&m.sourceServings>0?m.sourceServings:(!m.sourceYield&&recipe.servings>0?recipe.servings:null);
 const exception=auditedMealExceptions[recipe.id],estimate=m.estimation?.batchIngredientTotals;
 let batch=null,kind='Unavailable',note='Nutrition or recipe yield unavailable.',reference=null;
 if(exception&&exception.url===recipe.sourceUrl){batch=sumMacroRows(exception.base,exception.rows);kind='Ingredient estimate';note=exception.note;reference='https://fdc.nal.usda.gov/download-datasets/';}
 else if(completeMacros(estimate)){
  batch=estimate;kind='Ingredient estimate';note='All four values use the same archived USDA ingredient calculation. Generic weights, brands and cooking losses can change actual nutrition.';reference=m.estimation.referenceUrl;
 }else if(completeMacros(m)&&energyConsistent(m)){
  const multiplier=m.basis==='perBatch'?1:m.basis==='perServing'?yieldCount:null;
  if(multiplier){batch=Object.fromEntries(macroKeys.map(k=>[k,m[k]*multiplier]));kind='Publisher estimate';note='Publisher values scaled to the complete recorded recipe yield; ingredient-level coverage has not been independently confirmed.';reference=m.sourceUrl;}
 }else if(completeMacros(m)){note='Recorded calories and macronutrients fail the approximate energy consistency check. Reliable totals are unavailable.';}
 const sides=ingredients.filter(i=>i.recipeId===recipe.id&&i.quantity==null&&(i.use==='Serving accompaniment'||/\b(?:rice|pita|naan|flatbread|tortillas?|for serving|to serve)\b/i.test(i.sourceIngredient||'')));
 const impliedUnmeasuredSide=recipe.id==='R051';
 const excluded=m.estimation?.ingredients?.filter(i=>/excluded/i.test(i.assumption||''))||[];
 const optional=ingredients.filter(i=>i.recipeId===recipe.id&&i.use==='Optional');
 const partial=!!batch&&(sides.length>0||impliedUnmeasuredSide||excluded.some(i=>!/optional/i.test(i.assumption||''))||recipe.id==='R025');
 if(batch&&(sides.length||impliedUnmeasuredSide))note+=' Unmeasured serving accompaniments are not reliably included.';
 if(batch&&optional.length&&!exception)note+=kind==='Ingredient estimate'?' Optional items and alternative ingredients may be excluded.':' Publisher coverage of optional items may vary.';
 if(batch&&m.note&&!exception)note+=' '+m.note;
 if(batch&&!energyConsistent(batch)){batch=null;kind='Unavailable';note='Calculated totals fail the approximate energy consistency check; reliable totals unavailable.';}
 const servings=recipe.servings>0?recipe.servings*factor:yieldCount?yieldCount*factor:null;
 const values=macroKeys.map(k=>batch?batch[k]*factor:null);
 return {values,perServing:values.map(v=>v!==null&&servings>0?v/servings:null),kind,note,reference,partial:partial&&!!batch,servings,batches:factor};
}
