// Supabase authentication for the static planner. The SDK owns password verification,
// tokens and token refresh. Existing local account code is used ONLY for migration.
import {localAccounts,verifyLocalAccount,importableLegacyProfiles} from './accounts.js';

export const SUPABASE_MIN_PASSWORD = 6;
const cloudStoragePrefix = 'recipePlanner:supabase:v1:';
const migrationPrefix = 'recipePlanner:supabase:migration:v1:';

export function createMemoryStorage(){
 const values=new Map();
 return {get length(){return values.size;},key:i=>[...values.keys()][i]??null,
  getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,String(v)),removeItem:k=>values.delete(k),clear:()=>values.clear()};
}

export function cloudUsername(input){
 const name=String(input??'').trim();
 if(!/^[\p{L}\p{N}_.-]{3,40}$/u.test(name))throw Error('Use 3–40 letters, numbers, dots, underscores or hyphens for your username.');
 return {name,key:name.normalize('NFKC').toLowerCase()};
}

// A stable, case-insensitive 64-character hex local part supports the existing
// Unicode username policy without invalid email punctuation or ambiguous escaping.
// This hashes a username, NOT a password. Passwords go to Supabase unchanged.
export async function usernameAlias(input,domain,crypto=globalThis.crypto){
 const {key}=cloudUsername(input);
 if(!crypto?.subtle)throw Error('Username authentication requires HTTPS or localhost and Web Crypto.');
 const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(key));
 return Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('')+'@'+domain.toLowerCase();
}

export function createAuthStorage(storageKey,persistent,tab){
 const memory=createMemoryStorage();
 let mode=tab.getItem(storageKey)?'tab':persistent.getItem(storageKey)?'remember':'tab';
 const selected=()=>mode==='remember'?persistent:mode==='tab'?tab:memory;
 const keys=[storageKey,storageKey+'-code-verifier',storageKey+'-user'];
 const clear=()=>{for(const store of [persistent,tab,memory])for(const k of keys)store.removeItem(k);};
 return {
  get mode(){return mode;},
  getItem:k=>selected().getItem(k),setItem:(k,v)=>selected().setItem(k,v),removeItem:k=>selected().removeItem(k),
  reset(next='tab'){
   if(!['tab','remember','guest'].includes(next))throw Error('Invalid session storage mode.');
   clear();memory.clear();mode=next;
  },
  userId(){try{return JSON.parse(selected().getItem(storageKey)||'null')?.user?.id??null;}catch{return null;}}
 };
}

function cloudAccount(user){
 if(!user?.id)throw Error('Supabase did not return an authenticated user.');
 if(user.is_anonymous)return {id:user.id,name:'Guest',anonymous:true};
 const name=typeof user.user_metadata?.username==='string'?user.user_metadata.username.trim():'';
 return {id:user.id,name:name||'Account',anonymous:false};
}

function friendlyAuthError(error){
 const code=error?.code;
 if(code==='invalid_credentials')return Error('Incorrect username or password.');
 if(code==='user_already_exists'||code==='email_exists')return Error('That username is already in use. Choose another or log in.');
 if(code==='email_address_invalid'||code==='validation_failed'&&/email/i.test(error.message||''))return Error('Supabase rejected the internal username alias. Check the configured alias domain and email provider settings.');
 if(code==='email_address_not_authorized'||code==='email_not_confirmed')return Error('Check that Confirm email is disabled in Supabase. No email address is required.');
 if(code==='anonymous_provider_disabled')return Error('Guest sign-in is disabled in Supabase. Enable anonymous sign-ins.');
 if(code==='weak_password')return Error(error.message||'The password does not meet the Supabase password settings.');
 return Error(error?.message||'Supabase authentication failed.');
}

export function createPlannerAuth(config,{
 createClient=globalThis.supabase?.createClient,persistent=globalThis.localStorage,
 tab=globalThis.sessionStorage,crypto=globalThis.crypto
}={}){
 if(!config?.projectUrl||/YOUR_PROJECT_REF/i.test(config.projectUrl))throw Error('Supabase is not configured. Enter your Project URL in js/supabase-config.js.');
 let url;try{url=new URL(config.projectUrl);}catch{throw Error('Invalid Supabase Project URL.');}
 if(url.protocol!=='https:'||!url.hostname.endsWith('.supabase.co')||url.pathname!=='/'||url.search||url.hash)throw Error('Use the HTTPS Supabase Project URL (not the GitHub Pages Site URL).');
 if(!config.publishableKey?.startsWith('sb_publishable_'))throw Error('A Supabase publishable API key is required.');
 if(!/^[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?\.[a-z]{2,}$/i.test(config.aliasDomain||''))throw Error('Configure the internal username alias domain.');
 if(typeof createClient!=='function')throw Error('Could not load Supabase. Check your internet connection and reload the page.');
 const minimum=Math.max(SUPABASE_MIN_PASSWORD,Number(config.minPasswordLength)||SUPABASE_MIN_PASSWORD);
 const storageKey=cloudStoragePrefix+url.hostname;
 const storage=createAuthStorage(storageKey,persistent,tab);
 const client=createClient(url.origin,config.publishableKey,{auth:{storage,storageKey,persistSession:true,autoRefreshToken:true,detectSessionInUrl:false}});
 const alias=username=>usernameAlias(username,config.aliasDomain,crypto);
 function checkPassword(password,signup){
  if(typeof password!=='string'||!password||[...password].length>256)throw Error('Enter a valid password (maximum 256 characters).');
  if(signup&&[...password].length<minimum)throw Error(`Choose a password of at least ${minimum} characters.`);
 }
 async function adopt(result,guest=false){
  if(result.error){storage.reset();throw friendlyAuthError(result.error);}
  if(!result.data?.session||!result.data?.user){storage.reset();throw Error('No authenticated session was returned. Disable Confirm email in Supabase, then try again.');}
  const account=cloudAccount(result.data.user);
  if(account.anonymous!==guest){storage.reset();throw Error('Unexpected Supabase account type. Please try again.');}
  return account;
 }
 return {
  client,storage,storageKey,minimum,
  async signUp(username,password,rememberMe=false){
   const {name}=cloudUsername(username);checkPassword(password,true);const email=await alias(name);
   storage.reset(rememberMe?'remember':'tab');
   return adopt(await client.auth.signUp({email,password,options:{data:{username:name},emailRedirectTo:config.siteUrl}}));
  },
  async signIn(username,password,rememberMe=false){
   checkPassword(password,false);const email=await alias(username);
   storage.reset(rememberMe?'remember':'tab');
   return adopt(await client.auth.signInWithPassword({email,password}));
  },
  async guest(){
   storage.reset('guest');
   return adopt(await client.auth.signInAnonymously(),true);
  },
  async restore(){
   const {data,error}=await client.auth.getSession();
   if(error){if(error.name==='AuthSessionMissingError'){storage.reset();return null;}throw friendlyAuthError(error);}
   if(!data?.session)return null;
   // Never restore anonymous users across page lifetimes, even if old tokens exist.
   if(data.session.user?.is_anonymous){storage.reset();return null;}
   const checked=await client.auth.getUser();
   if(checked.error){if(checked.error.name==='AuthSessionMissingError'||[401,403].includes(checked.error.status)){storage.reset();return null;}throw friendlyAuthError(checked.error);}
   if(!checked.data?.user||checked.data.user.is_anonymous||checked.data.user.id!==data.session.user?.id){storage.reset();return null;}
   return cloudAccount(checked.data.user);
  },
  async signOut(){
   let warning='';
   try{const {error}=await client.auth.signOut({scope:'local'});if(error)warning='Signed out on this browser, but server-side session revocation could not be confirmed.';}
   catch{warning='Signed out on this browser, but server-side session revocation could not be confirmed.';}
   storage.reset();return warning;
  },
  // Avoid calling async auth methods within the SDK event callback.
  watch(onChange){return client.auth.onAuthStateChange((event)=>{if(event==='SIGNED_OUT'||event==='SIGNED_IN'||event==='TOKEN_REFRESHED')onChange();}).data.subscription;}
 };
}

// Explicit, one-time copy of browser-local v4.5.5 profiles. Password hashes and
// old login identifiers are never uploaded, and old data is never deleted.
export function cloudImportChoices(storage=globalThis.localStorage){
 const used=id=>storage.getItem(migrationPrefix+id)!==null;
 return [
  ...localAccounts(storage).filter(p=>!used('local:'+p.id)).map(p=>({value:'local:'+p.id,name:p.name+' (v4.5.5 account)'})),
  ...importableLegacyProfiles(storage).filter(p=>!used('legacy:'+p.id)).map(p=>({value:'legacy:'+p.id,name:p.name+' (earlier profile)'}))
 ];
}

export async function prepareCloudImport(selection,username,password,storage=globalThis.localStorage){
 if(!selection)return null;
 if(!cloudImportChoices(storage).some(p=>p.value===selection))throw Error('That previous profile is no longer available for import.');
 const split=selection.indexOf(':'),kind=selection.slice(0,split),id=selection.slice(split+1);
 if(kind==='local'){
  let local;try{local=await verifyLocalAccount(username,password,{storage});}catch{throw Error('To import a v4.5.5 account, use its original username and password. Otherwise select Start fresh.');}
  if(local.id!==id)throw Error('The selected local account does not match these credentials.');
 }
 return {selection,kind,id};
}

export function copyCloudImport(source,account,storage=globalThis.localStorage){
 if(!source||account.anonymous)return;
 const marker=migrationPrefix+source.selection;
 if(storage.getItem(marker)!==null)return;
 const destination=encodeURIComponent(account.id);
 const copy=(from,to,transform=x=>x)=>{const value=storage.getItem(from);if(value!==null&&storage.getItem(to)===null)storage.setItem(to,transform(value));};
 copy('recipePlanner:personal:v1:edits:'+encodeURIComponent(source.id),'recipePlanner:personal:v1:edits:'+destination);
 const sharedMarker=migrationPrefix+'legacy-default-plan';
 // Earlier non-account profiles share a single default plan. Preserve the old
 // first-import-only rule; v4.5.5 accounts each already have their own plans.
 const copyPlan=source.kind==='local'||(!localAccounts(storage).some(a=>a.importedPlan)&&storage.getItem(sharedMarker)===null);
 if(copyPlan){
  const planId=source.kind==='local'?source.id:'default',suffix=':'+encodeURIComponent(planId);
  const keys=Array.from({length:storage.length},(_,i)=>storage.key(i));
  for(const key of keys)if(key?.startsWith('recipePlanner:v1:')&&key.endsWith(suffix))copy(key,key.slice(0,-suffix.length)+':'+destination);
  const oldContext='recipePlanner:context'+(planId==='default'?'':':'+encodeURIComponent(planId));
  copy(oldContext,'recipePlanner:context:'+destination,value=>JSON.stringify({...JSON.parse(value),household:account.id}));
  if(source.kind!=='local')storage.setItem(sharedMarker,account.id);
 }
 storage.setItem(marker,account.id);
}
