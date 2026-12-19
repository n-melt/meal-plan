import {normalizeTags} from './food-types.js';
const key=(zip,household)=>'recipePlanner:v1:'+encodeURIComponent(zip||'unpriced')+':'+encodeURIComponent(household);
export const empty=()=>({selected:[],graveyard:[],mealSets:[],favorites:[],stores:[],checked:{},portions:{},theme:'winter',groupByStore:true,showPrices:true,keepAwake:false,checkedToBottom:false,appearance:'16bit',backgroundMotion:true,boxOpacity:75,mealTree:true,starredOnly:false,prepTransfers:[],tags:[],search:''});
export function clean(x){if(!x||typeof x!=='object')throw Error('Invalid preferences');const s=empty();for(const k of ['selected','favorites','stores','graveyard']){if(x[k]!==undefined&&!Array.isArray(x[k]))throw Error('Invalid preferences');s[k]=[...new Set((x[k]||[]).filter(v=>typeof v==='string'))];}if(x.checked&&typeof x.checked==='object'&&!Array.isArray(x.checked))s.checked=Object.fromEntries(Object.entries(x.checked).filter(([k,v])=>typeof v==='boolean'));for(const [id,n] of Object.entries(x.portions||{}))if(typeof n==='number'&&Number.isFinite(n)&&n>0&&n<=1000)s.portions[id]=n;
if(['autumn','winter'].includes(x.theme))s.theme=x.theme;
for(const k of ['groupByStore','showPrices','keepAwake','checkedToBottom'])if(typeof x[k]==='boolean')s[k]=x[k];
s.appearance='16bit';s.backgroundMotion=true;
// Box opacity is fixed; older saved/imported values are normalized to 75%.
s.boxOpacity=75;
if(typeof x.mealTree==='boolean')s.mealTree=x.mealTree;
s.starredOnly=x.starredOnly===true;
s.tags=normalizeTags(x.tags);
s.search=typeof x.search==='string'?x.search:'';
s.selected=s.selected.filter(id=>!s.graveyard.includes(id));
s.mealSets=Array.isArray(x.mealSets)?x.mealSets.filter(m=>m&&typeof m.name==='string'&&m.name.trim()&&Array.isArray(m.selected)).map((m,i)=>({id:typeof m.id==='string'?m.id:String(i),name:m.name.trim().slice(0,100),prepTransfers:cleanTransfers(m.prepTransfers),selected:[...new Set(m.selected.filter(id=>typeof id==='string'))],portions:Object.fromEntries(Object.entries(m.portions||{}).filter(([id,n])=>typeof n==='number'&&Number.isFinite(n)&&n>0&&n<=1000))})):[];
s.prepTransfers=cleanTransfers(x.prepTransfers);
return s;}
export function read(zip,h,storage=globalThis.localStorage){try{return clean(JSON.parse(storage.getItem(key(zip,h))||'{}'));}catch{return empty();}}
export function write(zip,h,s,storage=globalThis.localStorage){try{storage.setItem(key(zip,h),JSON.stringify(s));return true;}catch{return false;}}
const contextKey=h=>'recipePlanner:context'+(h&&h!=='default'?':'+encodeURIComponent(h):'');
export function last(h,storage=globalThis.localStorage){try{return JSON.parse(storage.getItem(contextKey(h)))||{};}catch{return {};}}
export function remember(zip,household,storage=globalThis.localStorage){try{storage.setItem(contextKey(household),JSON.stringify({zip,household}));}catch{}}

export function serializePreferences(zip,state){return 'window.MEAL_PLANNER_PREFERENCES = '+JSON.stringify({schemaVersion:2,zip,preferences:clean(state)},null,2)+';\n';}
export function parsePreferences(text){
 const payload=text.trim().replace(/^window\.MEAL_PLANNER_PREFERENCES\s*=\s*/,'').replace(/;\s*$/,'');
 const x=JSON.parse(payload);
 if(![1,2].includes(x.schemaVersion))throw Error('Unsupported preferences version.');
 return {zip:typeof x.zip==='string'?x.zip:'',preferences:clean(x.preferences)};
}


export function cleanTransfers(value){const seen=new Set();return (Array.isArray(value)?value:[]).filter(x=>x&&typeof x.edgeId==='string'&&typeof x.ingredientId==='string'&&!seen.has(x.ingredientId)&&seen.add(x.ingredientId)).map(x=>({edgeId:x.edgeId,ingredientId:x.ingredientId}));}
