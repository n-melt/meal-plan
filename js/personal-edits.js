// Personal overrides are deliberately separate from exported/shared plan preferences.
const personalPrefix='recipePlanner:personal:v1:';
const defaultProfile={id:'default',name:'Default'};
export const emptyPersonalEdits=()=>({ingredients:{},methods:{},shopping:{}});
const personalObject=x=>x&&typeof x==='object'&&!Array.isArray(x)?x:{};
const validAmount=x=>x===null||(typeof x==='number'&&Number.isFinite(x)&&x>=0&&x<=1e9);
export function sameAmount(a,b){return a===b||(typeof a==='number'&&typeof b==='number'&&Math.abs(a-b)<=1e-10*Math.max(1,Math.abs(a),Math.abs(b)));}
// Account-local recipes use an independent ID namespace; never renumber catalog IDs.
const customRecipeId=/^C-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const customFoodId=/^F[0-9]+$/;
export function cleanCustomRecipe(id,value){
 if(!customRecipeId.test(id)||!value||typeof value!=='object'||typeof value.name!=='string'||!value.name.trim()||value.name.length>160||!Number.isInteger(value.servings)||value.servings<1||value.servings>1000||typeof value.instructions!=='string'||!value.instructions.trim()||value.instructions.length>20000||!Array.isArray(value.ingredients)||!value.ingredients.length||value.ingredients.length>200)return null;
 const name=value.name.trim(),instructions=value.instructions.trim(),sourceName=typeof value.sourceName==='string'?value.sourceName.trim():'';let sourceUrl=typeof value.sourceUrl==='string'?value.sourceUrl.trim():'';
 if(sourceName.length>100||sourceUrl.length>2048)return null;
 if(sourceUrl){try{const url=new URL(sourceUrl);if(!/^https?:$/.test(url.protocol)||url.username||url.password)return null;sourceUrl=url.href;}catch{return null;}}
 if(sourceName&&!sourceUrl)return null;
 const tags=[],seen=new Set();for(const tag of Array.isArray(value.tags)?value.tags:[]){if(typeof tag!=='string')continue;const t=tag.trim(),key=t.toLowerCase();if(t&&t.length<=60&&!seen.has(key)&&!['mother','daughter','graveyard'].includes(key)){seen.add(key);tags.push(t);}}
 if(tags.length>40)return null;
 const ingredients=[],rowIds=new Set();for(const row of value.ingredients){if(!row||typeof row.id!=='string'||!row.id.startsWith(id+':')||!/^\d{1,6}$/.test(row.id.slice(id.length+1))||rowIds.has(row.id)||!customFoodId.test(row.foodId)||!Number.isFinite(row.quantity)||row.quantity<=0||row.quantity>1e9||typeof row.unit!=='string'||!row.unit.trim()||row.unit.length>40)return null;rowIds.add(row.id);ingredients.push({id:row.id,foodId:row.foodId,quantity:row.quantity,unit:row.unit.trim()});}
 return {name,servings:value.servings,instructions,sourceName,sourceUrl,tags,ingredients};
}
export function customRecipeCatalog(catalog,edits){
 const known=new Set(catalog.recipes.map(r=>r.id)),foods=new Map(catalog.foods.map(f=>[f.id,f.name]));const recipes=[],ingredients=[];
 for(const [id,raw] of Object.entries(edits.customRecipes||{})){const v=cleanCustomRecipe(id,raw);if(!v||known.has(id))continue;known.add(id);
  recipes.push({id,name:v.name,servings:v.servings,instructions:v.instructions,sourceUrl:v.sourceUrl,sourceName:v.sourceName,tags:v.tags,prepMinutes:null,cookMinutes:null,notes:'',imageStatus:'placeholder',customRecipe:true});
  for(const row of v.ingredients)ingredients.push({...row,recipeId:id,quantityMax:null,sourceIngredient:foods.get(row.foodId)||row.foodId,use:'Recipe ingredient',note:'',component:'Main ingredients'});
 }
 return recipes.length?{...catalog,recipes:[...catalog.recipes,...recipes],ingredients:[...catalog.ingredients,...ingredients]}:catalog;
}
export function cleanPersonalEdits(raw){
 const out=emptyPersonalEdits(),x=personalObject(raw);
 for(const [id,v] of Object.entries(personalObject(x.ingredients)))if(v&&typeof v.unit==='string'&&validAmount(v.quantity)&&validAmount(v.quantityMax)&&(v.quantityMax===null||(v.quantity!==null&&v.quantityMax>=v.quantity)))Object.defineProperty(out.ingredients,id,{value:{quantity:v.quantity,quantityMax:v.quantityMax,unit:v.unit},writable:true,enumerable:true,configurable:true});
 for(const [id,v] of Object.entries(personalObject(x.methods)))if(typeof v==='string'&&v.length<=20000)Object.defineProperty(out.methods,id,{value:v,writable:true,enumerable:true,configurable:true});
 for(const [plan,items] of Object.entries(personalObject(x.shopping))){const cleanItems={};for(const [id,v] of Object.entries(personalObject(items)))if(v&&typeof v.unit==='string'&&validAmount(v.quantity)&&v.quantity!==null)Object.defineProperty(cleanItems,id,{value:{quantity:v.quantity,unit:v.unit},writable:true,enumerable:true,configurable:true});if(Object.keys(cleanItems).length)Object.defineProperty(out.shopping,plan,{value:cleanItems,writable:true,enumerable:true,configurable:true});}
 const recipes={};for(const [id,v] of Object.entries(personalObject(x.customRecipes))){const definition=cleanCustomRecipe(id,v);if(definition)recipes[id]=definition;}
 if(Object.keys(recipes).length)out.customRecipes=recipes;
 return out;
}
export function readPersonalProfiles(storage){try{storage??=globalThis.localStorage;const x=JSON.parse(storage.getItem(personalPrefix+'profiles')||'{}'),profiles=[defaultProfile,...(Array.isArray(x.profiles)?x.profiles:[]).filter(p=>p&&typeof p.id==='string'&&/^p-[a-z0-9-]+$/i.test(p.id)&&typeof p.name==='string'&&p.name.trim()).map(p=>({id:p.id,name:p.name.slice(0,60)}))];return {profiles,active:profiles.some(p=>p.id===x.active)?x.active:'default'};}catch{return {profiles:[defaultProfile],active:'default'};}}
export function writePersonalProfiles(value,storage){try{storage??=globalThis.localStorage;storage.setItem(personalPrefix+'profiles',JSON.stringify(value));return true;}catch{return false;}}
export function readPersonalEdits(id,storage){try{storage??=globalThis.localStorage;return cleanPersonalEdits(JSON.parse(storage.getItem(personalPrefix+'edits:'+encodeURIComponent(id))||'{}'));}catch{return emptyPersonalEdits();}}
export function writePersonalEdits(id,edits,storage){try{storage??=globalThis.localStorage;storage.setItem(personalPrefix+'edits:'+encodeURIComponent(id),JSON.stringify(cleanPersonalEdits(edits)));return true;}catch{return false;}}
export function personalRecipeData(source,edits){return {...source,ingredients:source.ingredients.map(i=>{const v=Object.hasOwn(edits.ingredients,i.id)?edits.ingredients[i.id]:null;return v&&v.unit===i.unit?{...i,quantity:v.quantity,quantityMax:v.quantityMax}:i;})};}
export function originalMethod(recipe){return recipe.instructions||'Instructions unavailable in workbook.';}
export function personalMethod(recipe,edits){return Object.hasOwn(edits.methods,recipe.id)?edits.methods[recipe.id]:originalMethod(recipe);}
// A shopping override belongs to a particular recipe/portion combination, not the recipe database.
export function personalPlanKey(data,state){return JSON.stringify([...new Set(state.selected)].sort().map(id=>{const recipe=data.recipes.find(r=>r.id===id);return [id,state.portions[id]??(recipe?.servings>0?recipe.servings:1)];}));}
export function numberInputText(n){return n===null||n===undefined?'':String(Number(n.toPrecision(9)));}
export function rangeInputText(q,max){return numberInputText(q)+(max!==null&&max!==undefined?' – '+numberInputText(max):'');}
function parseOneAmount(text){
 const t=text.trim();let n;
 if(/^(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(t))n=Number(t);
 else {const m=t.match(/^(?:(\d+)\s+)?(\d+)\s*\/\s*(\d+)$/);if(!m||Number(m[3])===0)throw Error('Enter a nonnegative number or fraction, such as 1.5 or 1 1/2.');n=Number(m[1]||0)+Number(m[2])/Number(m[3]);}
 if(!validAmount(n))throw Error('Enter a quantity between 0 and 1,000,000,000.');return n;
}
export function parsePersonalRange(text,{range=true,blank=true}={}){
 const t=String(text).trim();if(!t&&blank)return {quantity:null,quantityMax:null};
 const parts=t.replace(/(\d)-(?=\d)/g,'$1–').split(/\s*[–—]\s*|\s+-\s+/);
 if(parts.length>2||(!range&&parts.length>1))throw Error(range?'Enter one quantity or a range, such as 1–2.':'Enter a single quantity.');
 const quantity=parseOneAmount(parts[0]),quantityMax=parts.length===2?parseOneAmount(parts[1]):null;
 if(quantityMax!==null&&quantityMax<quantity)throw Error('The upper quantity must be at least the lower quantity.');
 return {quantity,quantityMax};
}
// Token LCS preserves unchanged words and punctuation. Only new/replacement text is handwritten.
export function methodDiff(original,modified){
 if(original===modified)return [{text:original,edited:false}];
 const tokenize=s=>s.match(/\s+|[\p{L}\p{N}]+(?:['’][\p{L}\p{N}]+)*|[^\s]/gu)||[];
 const a=tokenize(original),b=tokenize(modified),width=b.length+1;
 const dp=new Uint32Array((a.length+1)*width);
 for(let i=a.length-1;i>=0;i--)for(let j=b.length-1;j>=0;j--)dp[i*width+j]=a[i]===b[j]?1+dp[(i+1)*width+j+1]:Math.max(dp[(i+1)*width+j],dp[i*width+j+1]);
 const same=new Set();let i=0,j=0;while(i<a.length&&j<b.length){if(a[i]===b[j]){same.add(j);i++;j++;}else if(dp[(i+1)*width+j]>=dp[i*width+j+1])i++;else j++;}
 const runs=[];b.forEach((text,k)=>{const edited=!same.has(k),prev=runs.at(-1);if(prev&&prev.edited===edited)prev.text+=text;else runs.push({text,edited});});return runs;
}
