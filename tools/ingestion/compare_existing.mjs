import fs from 'node:fs';import path from 'node:path';import {pathToFileURL} from 'node:url';
const root=path.resolve(process.argv[2]),candidate=path.resolve(process.argv[3]);
async function load(base){const read=n=>JSON.parse(fs.readFileSync(path.join(base,'data',n+'.json'),'utf8'));const {validate}=await import(pathToFileURL(path.join(base,'js/data.js')));const {aggregate}=await import(pathToFileURL(path.join(base,'js/shopping.js')));return {data:validate(read('recipes'),read('prices'),read('food_conversions'),read('meal_transformations')),aggregate};}
const a=await load(root),b=await load(candidate),rows=[];let count=0;
for(const recipe of a.data.recipes){const project=(x)=>x.aggregate(x.data,[recipe.id]).map(i=>({key:i.key,quantity:i.quantity,unit:i.unit,optional:i.optional})).sort((u,v)=>u.key.localeCompare(v.key));const old=project(a),next=project(b);if(JSON.stringify(old)!==JSON.stringify(next))rows.push(recipe.id);count++;}
if(rows.length)throw Error('Existing shopping quantities or override keys changed: '+rows.join(','));console.log(JSON.stringify({existingRecipesChecked:count}));
