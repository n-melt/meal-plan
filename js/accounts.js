// Local-only account gate for the static/offline planner. Not server authentication.
// Never store plaintext passwords. Web Crypto requires a secure browser context.
const accountPrefix='recipePlanner:auth:v1:';
const accountIterations=600000;
const accountEncoder=new TextEncoder();
const accountHex=bytes=>Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
function accountBytes(hex){if(typeof hex!=='string'||!(/^(?:[0-9a-f]{2})+$/i).test(hex))throw Error('Invalid saved credentials.');return Uint8Array.from(hex.match(/../g),h=>parseInt(h,16));}
function accountCrypto(crypto){if(!crypto?.subtle||!crypto?.getRandomValues)throw Error('Password protection requires Web Crypto. Open the planner over HTTPS or localhost in a supported browser.');return crypto;}
function accountUsername(input){const name=String(input??'').trim();if(!/^[\p{L}\p{N}_.-]{3,40}$/u.test(name))throw Error('Use 3–40 letters, numbers, dots, underscores or hyphens for your username.');return {name,key:name.normalize('NFKC').toLowerCase()};}
function accountRegistry(storage){const raw=storage.getItem(accountPrefix+'accounts');if(raw===null)return [];const parsed=JSON.parse(raw);if(!Array.isArray(parsed)||parsed.some(x=>!x||typeof x.id!=='string'||typeof x.name!=='string'||typeof x.key!=='string'||typeof x.hash!=='string'||typeof x.salt!=='string'||!Number.isInteger(x.iterations)||x.iterations<100000||x.iterations>2000000))throw Error('Saved account data is invalid. It has not been overwritten.');return parsed;}
export function localAccounts(storage=globalThis.localStorage){return accountRegistry(storage).map(({id,name,legacyProfile,importedPlan})=>({id,name,legacyProfile,importedPlan:!!importedPlan}));}
async function accountPasswordHash(password,salt,iterations,crypto){const material=await crypto.subtle.importKey('raw',accountEncoder.encode(password),'PBKDF2',false,['deriveBits']);return accountHex(new Uint8Array(await crypto.subtle.deriveBits({name:'PBKDF2',salt:accountBytes(salt),iterations,hash:'SHA-256'},material,256)));}
// Copy, never move, old anonymous data. Legacy shared plan preferences may be
// imported only once; distinct personal-edit profiles can each be claimed once.
export function importableLegacyProfiles(storage=globalThis.localStorage){
 const accounts=localAccounts(storage),legacyKey='recipePlanner:personal:v1:profiles';
 let legacy={};try{legacy=JSON.parse(storage.getItem(legacyKey)||'{}')||{};}catch{}
 const profiles=[{id:'default',name:'Default'},...(Array.isArray(legacy.profiles)?legacy.profiles:[]).filter(p=>p&&/^p-[a-z0-9-]+$/i.test(p.id)&&typeof p.name==='string')];
 const hasPlan=Array.from({length:storage.length},(_,i)=>storage.key(i)).some(k=>k?.startsWith('recipePlanner:v1:')&&k.endsWith(':default'));
 return profiles.filter(p=>!accounts.some(a=>a.legacyProfile===p.id)&&(storage.getItem('recipePlanner:personal:v1:edits:'+encodeURIComponent(p.id))!==null||(p.id==='default'&&(hasPlan||storage.getItem(legacyKey)!==null))||p.id!=='default')).map(p=>({...p,active:p.id===(legacy.active||'default')}));
}
function copyLegacyAccount(storage,account,accounts){
 if(!account.legacyProfile)return;
 const old=storage.getItem('recipePlanner:personal:v1:edits:'+encodeURIComponent(account.legacyProfile));
 if(old!==null)storage.setItem('recipePlanner:personal:v1:edits:'+encodeURIComponent(account.id),old);
 if(!accounts.some(a=>a.importedPlan)){
  const keys=Array.from({length:storage.length},(_,i)=>storage.key(i));
  for(const key of keys)if(key?.startsWith('recipePlanner:v1:')&&key.endsWith(':default'))storage.setItem(key.slice(0,-'default'.length)+encodeURIComponent(account.id),storage.getItem(key));
  const context=storage.getItem('recipePlanner:context');if(context!==null)storage.setItem('recipePlanner:context:'+encodeURIComponent(account.id),context);
  account.importedPlan=true;
 }
}
export async function createLocalAccount(username,password,{legacyProfile='',storage=globalThis.localStorage,crypto=globalThis.crypto}={}){
 const {name,key}=accountUsername(username);crypto=accountCrypto(crypto);
 if(typeof password!=='string'||password.length<8||password.length>256)throw Error('Choose a password between 8 and 256 characters.');
 if(accountRegistry(storage).some(a=>a.key===key))throw Error('That username is already in use on this browser.');
 const salt=accountHex(crypto.getRandomValues(new Uint8Array(16))),id='p-'+accountHex(crypto.getRandomValues(new Uint8Array(16)));
 const hash=await accountPasswordHash(password,salt,accountIterations,crypto),accounts=accountRegistry(storage);
 if(accounts.some(a=>a.key===key))throw Error('That username is already in use on this browser.');
 if(legacyProfile&&!importableLegacyProfiles(storage).some(p=>p.id===legacyProfile))throw Error('That previous profile is no longer available for import.');
 const account={id,name,key,salt,hash,iterations:accountIterations,legacyProfile:legacyProfile||null,importedPlan:false};
 copyLegacyAccount(storage,account,accounts);
 storage.setItem(accountPrefix+'accounts',JSON.stringify([...accounts,account]));
 return {id,name};
}
export async function verifyLocalAccount(username,password,{storage=globalThis.localStorage,crypto=globalThis.crypto}={}){
 crypto=accountCrypto(crypto);
 const invalid=()=>Error('Incorrect username or password.');
 let key;try{key=accountUsername(username).key;}catch{throw invalid();}
 if(typeof password!=='string'||!password||password.length>256)throw invalid();
 const account=accountRegistry(storage).find(a=>a.key===key);
 if(!account)throw invalid();
 const hash=await accountPasswordHash(password,account.salt,account.iterations,crypto);
 let mismatch=hash.length^account.hash.length;for(let i=0;i<hash.length;i++)mismatch|=hash.charCodeAt(i)^account.hash.charCodeAt(i);if(mismatch)throw invalid();
 return {id:account.id,name:account.name};
}
export function saveLocalSession(account,rememberMe,{storage=globalThis.localStorage,session=globalThis.sessionStorage}={}){
 // The saved identifier unlocks this browser only. It is not an authentication token.
 if(rememberMe){storage.setItem(accountPrefix+'remember',account.id);session.removeItem(accountPrefix+'session');}
 else{session.setItem(accountPrefix+'session',account.id);storage.removeItem(accountPrefix+'remember');}
}
export function readLocalSession({storage=globalThis.localStorage,session=globalThis.sessionStorage}={}){
 const id=session.getItem(accountPrefix+'session')||storage.getItem(accountPrefix+'remember');
 if(!id)return null;const a=accountRegistry(storage).find(a=>a.id===id);return a?{id:a.id,name:a.name}:null;
}
export function clearLocalSession({storage=globalThis.localStorage,session=globalThis.sessionStorage}={}){session.removeItem(accountPrefix+'session');storage.removeItem(accountPrefix+'remember');}
