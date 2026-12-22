"""Import, review, validate and publish additions to the meal planner catalog.
No credentials, live database writes, or direct Git pushes are involved.
"""
from pathlib import Path
import argparse, copy, csv, hashlib, json, math, re, shutil, subprocess, sys, tempfile, zipfile
from datetime import datetime, date, timezone
from collections import defaultdict
from acquire import Fetcher, canonical, identity, extract
from normalize import normalize, namekey, plain

ROOT=Path(__file__).resolve().parents[2]
DATA=['recipes','prices','food_conversions','recipe_nutrition','meal_transformations','food_categories','food_aliases','purchase_items','purchase_rules','recipe_components','food_nutrients','recipe_reuse']
ADDITIONS={'newFoods':[],'aliases':{},'purchaseItems':{},'purchaseRules':{},'purchaseCountGrams':{},'purchaseUnitGrams':{},'unspecifiedPurchaseGrams':{},'conversions':[],'prices':[],'priceProxies':[],'nutrients':{},'reuse':{},'edges':[],'thumbnails':{}}

def load(p):return json.loads(p.read_text(encoding='utf-8'))
def save(p,d):
    p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(d,ensure_ascii=False,indent=2,allow_nan=False)+'\n',encoding='utf-8')
def read_catalog(root):return {n:load(root/'data'/f'{n}.json') for n in DATA}
def stage_for(root):return Path.home()/'.meal-planner-ingestion'/hashlib.sha256(str(root.resolve()).encode()).hexdigest()[:12]
def next_id(rows,prefix,digits):return prefix+str(max([int(r['id'][len(prefix):]) for r in rows if re.fullmatch(re.escape(prefix)+r'\d+',r['id'])] or [0])+1).zfill(digits)
def positive(x):return isinstance(x,(int,float)) and not isinstance(x,bool) and math.isfinite(x) and x>0
def nonnegative(x):return isinstance(x,(int,float)) and not isinstance(x,bool) and math.isfinite(x) and x>=0
def err(condition,message):
    if not condition:raise ValueError(message)
def add_only(obj,add,kind):
    for k,v in add.items():
        err(k not in obj or obj[k]==v,f'{kind} {k} already exists with different content; use a separately reviewed migration')
        obj[k]=v

def draft_files(stage):return sorted((stage/'drafts').glob('*.json'))
def draft_key(url):return 'D-'+hashlib.sha256(repr(identity(url)).encode()).hexdigest()[:16]
def init(stage):
    stage.mkdir(parents=True,exist_ok=True);(stage/'drafts').mkdir(exist_ok=True);(stage/'raw').mkdir(exist_ok=True)
    if not (stage/'catalog-additions.json').exists():save(stage/'catalog-additions.json',ADDITIONS)

def read_queue(path):
    if path.suffix.lower()=='.csv':
        with path.open(encoding='utf-8-sig',newline='') as f:
            reader=csv.DictReader(f);err(reader.fieldnames and ('url' in reader.fieldnames or 'Source URL' in reader.fieldnames),'Queue requires url column')
            return [dict(r,url=r.get('url') or r.get('Source URL')) for r in reader if r.get('url') or r.get('Source URL')]
    return [{'url':s.strip()} for s in path.read_text(encoding='utf-8').splitlines() if s.strip() and not s.lstrip().startswith('#')]

def import_batch(root,stage,queue,delay):
    init(stage);cat=read_catalog(root);catalog=cat['recipes'];known={identity(r['sourceUrl']) for r in catalog['recipes'] if r.get('sourceUrl')};existing={identity(load(p)['recipe']['sourceUrl']) for p in draft_files(stage)};fetch=Fetcher(delay);report=[]
    for r in read_queue(queue):
        url=r['url'];result={'url':url}
        try:
            url=canonical(url);key=draft_key(url)
            if identity(url) in known or identity(url) in existing or (stage/'drafts'/f'{key}.json').exists():result['status']='duplicate/skipped';report.append(result);continue
            if r.get('local_json'):
                local=(queue.parent/r['local_json']).resolve();raw=local.read_text(encoding='utf-8');final=url;err(len(raw.encode())<=5_000_000,'Local metadata exceeds size limit')
            else:raw,final=fetch.fetch(url)
            node,final=extract(raw,final)
            if identity(final) in known or identity(final) in existing:result['status']='duplicate/skipped';report.append(result);continue
            # Private raw data; never included in publication archive.
            key=draft_key(final);(stage/'raw'/f'{key}.txt').write_text(raw,encoding='utf-8')
            d=normalize(node,final,catalog,cat['food_aliases']['aliases'],r.get('override_tags') or '')
            if any(namekey(x['name'])==namekey(d['recipe']['name']) for x in catalog['recipes']):d['flags'].append('Similar existing recipe title; review duplicate across publishers')
            d.update({'draftId':key,'requestedUrl':url,'retrievedAt':datetime.now(timezone.utc).isoformat(),'sourceDigest':hashlib.sha256(raw.encode()).hexdigest(),'extractionMethod':node.get('_extraction','Recipe JSON-LD')})
            save(stage/'drafts'/f'{key}.json',d);existing.add(identity(final));result.update(status='review',draft=key,name=d['recipe']['name'])
        except Exception as e:result.update(status='failed',error=str(e))
        report.append(result);print(result['status'],url)
    save(stage/'import-report.json',report);print('Import report:',stage/'import-report.json')

def review(root,stage):
    init(stage);cat=read_catalog(root);rows=[];reuse=copy.deepcopy(cat['recipe_reuse']['recipes'])
    recipe_rows=[]
    for p in draft_files(stage):
        d=load(p);r=d['recipe'];recipe_rows.append({'draft':d['draftId'],'recipe':r['name'],'source_url':r['sourceUrl'],'servings':r['servings'],'flags':'; '.join(d.get('flags',[])),'unresolved_foods':sum(not i.get('foodId') for i in d['ingredients']),'approved':d['approved'],'draft_file':str(p)});reuse[d['draftId']]={'produces':d.get('produces',[]),'consumes':d.get('consumes',[])}
        for i,row in enumerate(d['ingredients'],1):rows.append({'draft':d['draftId'],'recipe':r['name'],'approved':d['approved'],'row':i,'source':row['sourceIngredient'],'food_id':row.get('foodId'),'quantity':row.get('quantity'),'maximum':row.get('quantityMax'),'unit':row['unit'],'component':row['component'],'flags':'; '.join(row.get('flags',[])),'suggestions':'; '.join(x['name']+' '+','.join(x['foodIds']) for x in row.get('candidates',[])),'draft_file':str(p)})
    dest=stage/'review.csv'
    # Prevent spreadsheet formula execution on imported text.
    def safe(x):return "'"+x if isinstance(x,str) and x.lstrip().startswith(('=','+','-','@','\t','\r')) else x
    cols=['draft','recipe','approved','row','source','food_id','quantity','maximum','unit','component','flags','suggestions','draft_file']
    with dest.open('w',encoding='utf-8-sig',newline='') as f:
        writer=csv.DictWriter(f,fieldnames=cols);writer.writeheader();writer.writerows({k:safe(v) for k,v in row.items()} for row in rows)
    with (stage/'recipes-review.csv').open('w',encoding='utf-8-sig',newline='') as f:
        cols=['draft','recipe','source_url','servings','flags','unresolved_foods','approved','draft_file'];writer=csv.DictWriter(f,fieldnames=cols);writer.writeheader();writer.writerows({k:safe(v) for k,v in row.items()} for row in recipe_rows)
    edges=[];existing={(e['parent_id'],e['daughter_id']) for e in cat['meal_transformations']['edges']}
    for parent,p in reuse.items():
        for child,c in reuse.items():
            if parent==child or (parent,child) in existing:continue
            common=set(p.get('produces',[]))&set(c.get('consumes',[]))
            for component in sorted(common):edges.append({'parent':parent,'daughter':child,'reused_component':component,'confidence':'conditional','adaptation':'REVIEW: confirm flavor, state, yield, and safe storage; preparation only','approved':False})
    save(stage/'edge-proposals.json',edges)
    print('Review CSV (read-only report):',dest,'\nEdit drafts/*.json and catalog-additions.json, then set approved=true for reviewed drafts.\nNext available food ID:',next_id(cat['recipes']['foods'],'F',4),'\nMeal Tree proposals:',stage/'edge-proposals.json')

def add_price(cat,p):
    err(isinstance(p,dict),'Price must be object');ids={f['id'] for f in cat['recipes']['foods']}|set(cat['purchase_items']['items'])
    err(p.get('foodId') in ids and p.get('zip') in cat['prices']['zipCodes'] and positive(p.get('quantity')) and nonnegative(p.get('price')) and bool(p.get('unit')) and bool(p.get('source')) and bool(p.get('storeId')) and bool(p.get('chain')),'Incomplete/invalid price record')
    date.fromisoformat(p['checkedAt']);err(not p.get('packageEstimated') or positive(p.get('purchaseGrams')),'Estimated package needs purchaseGrams')
    err(any(x['zip']==p['zip'] and x['storeId']==p['storeId'] and x['chain']==p['chain'] for x in cat['prices']['prices']),'Unknown store context')
    k=lambda x:tuple(x.get(n) for n in ('zip','storeId','foodId','quantity','unit','source','checkedAt'))
    existing=next((x for x in cat['prices']['prices'] if k(x)==k(p)),None)
    err(existing is None or existing==p,'Conflicting price observation')
    if existing is None:cat['prices']['prices'].append(p)

def merge(root,stage):
    original=read_catalog(root);cat=copy.deepcopy(original);db=cat['recipes'];a=load(stage/'catalog-additions.json');err(not set(a)-set(ADDITIONS),'Unknown catalog-additions field');a={**copy.deepcopy(ADDITIONS),**a}
    foods={f['id']:f for f in db['foods']};names={namekey(f['name']) for f in foods.values()};categories={'fruit','vegetable','grain','protein','spice','misc'}
    for f in a['newFoods']:
        if f.get('id') in foods and foods[f['id']]==f:continue
        err(re.fullmatch(r'F\d{4,}',f.get('id','')) and f['id'] not in foods and plain(f.get('name')) and namekey(f['name']) not in names and f.get('category') in categories,'Invalid or duplicate new food: '+str(f));db['foods'].append(f);foods[f['id']]=f;names.add(namekey(f['name']));cat['purchase_items']['items'][f['id']]={'name':f['name'],'category':f['category']};cat['food_categories']['foods'].append({'id':f['id'],'name':f['name'],'category':f['category']})
    add_only(cat['food_aliases']['aliases'],a['aliases'],'Alias');err(all(v in foods for v in cat['food_aliases']['aliases'].values()),'Alias refers to unknown food')
    from normalize import food_index
    conflicts={k:v for k,v in food_index(db,cat['food_aliases']['aliases']).items() if len(v)>1};err(not conflicts,'Ambiguous food alias or canonical name: '+str(conflicts))
    add_only(cat['purchase_items']['items'],a['purchaseItems'],'Purchase item');pi=cat['purchase_items']['items']
    for k,v in pi.items():err(v.get('category') in categories and bool(v.get('name')),f'Invalid purchase item {k}')
    for kind in ['purchaseRules','purchaseCountGrams','purchaseUnitGrams','unspecifiedPurchaseGrams']:add_only(cat['purchase_rules'][kind],a[kind],kind)
    rules=cat['purchase_rules']['purchaseRules']
    for f in a['newFoods']:
        name=namekey(f['name'])
        if 'chicken' in name and not re.search(r'broth|stock|bouillon|seasoning|sauce|powder|flavor|flavour',name):
            target='F0029' if re.search(r'\b(thighs?|drumsticks?|legs?)\b',name) else 'F0027'
            err(rules.get(f['id'],{}).get('id')==target,f'New chicken meat {f["id"]} must use {target} under the existing two-category policy')
    for k,v in rules.items():
        err(k in foods and v.get('id') in pi and v.get('id') not in rules and (v.get('kind') in (None,'juice','zest','bacon')) and positive(v.get('factor',1)),f'Invalid or chained purchase rule {k}')
        if v.get('kind')=='juice':err(positive(v.get('yieldMl')) and positive(v.get('wholeGrams')),f'Missing juice yield {k}')
        # Changing an existing unmapped food changes legacy shopping override keys.
        err(k in original['purchase_rules']['purchaseRules'] or k not in {f['id'] for f in original['recipes']['foods']},f'Existing food {k} requires explicit override-key migration; this importer is append-only')
    for kind in ['purchaseCountGrams','unspecifiedPurchaseGrams','purchaseUnitGrams']:
        for k,v in cat['purchase_rules'][kind].items():err(k in pi and (all(positive(x) for x in v.values()) if isinstance(v,dict) else positive(v)),f'Invalid {kind} {k}')
    conversions=cat['food_conversions']['conversions'];conv_keys={(c['foodId'],c['fromUnit'],c['toUnit']) for c in conversions}
    for c in a['conversions']:
        err(c.get('foodId') in foods and positive(c.get('factor')) and c.get('fromUnit') and c.get('toUnit') and c.get('classification') in ('exact','estimated','approximate') and c.get('basis'),'Invalid conversion or missing provenance');k=(c['foodId'],c['fromUnit'],c['toUnit']);err(k not in conv_keys and (k[0],k[2],k[1]) not in conv_keys,'Conversion already defined; do not replace silently');conv_keys.add(k);conversions.append(c)
    for p in a['prices']:add_price(cat,p)
    for p in a['priceProxies']:
        err(p.get('foodId') in pi and p.get('fromFoodId') in pi and positive(p.get('priceFactor')) and plain(p.get('reason')),'Proxy needs target, reference food, positive multiplier and rationale');err(p['foodId']!=p['fromFoodId'],'Self proxy invalid')
        source_rows=[x for x in original['prices']['prices'] if x['foodId']==p['fromFoodId']]
        err(source_rows,'No archived reference prices for proxy')
        for x in source_rows:
            if any(y['foodId']==p['foodId'] and y['zip']==x['zip'] and y['storeId']==x['storeId'] for y in cat['prices']['prices']):continue
            add_price(cat,{**x,'foodId':p['foodId'],'price':round(x['price']*p['priceFactor'],2),'priceEstimated':True,'proxyFoodId':p['fromFoodId'],'proxyFactor':p['priceFactor'],'source':f'ESTIMATED_PRODUCT_PROXY. {p["reason"]}; reference: {x["source"]}'})
    add_only(cat['food_nutrients']['foods'],a['nutrients'],'Nutrient profile')
    for k,v in cat['food_nutrients']['foods'].items():err(k in foods and all(nonnegative(v.get(n)) for n in ['proteinG','carbsG','fatG','calories']) and v.get('basis')=='per100g' and v.get('sourceUrl') and positive(v.get('edibleFraction')) and v['edibleFraction']<=1 and plain(v.get('stateNote')),'Nutrients need verified per100g profile, edible fraction, state note and source URL')
    existing_urls={identity(r['sourceUrl']) for r in db['recipes'] if r.get('sourceUrl')};row_ids={};ids={r['id'] for r in db['recipes']};mapping={};approved={};thumbnails={};skipped=[]
    for path in draft_files(stage):
        d=load(path)
        if d.get('approved') is not True:continue
        r=copy.deepcopy(d['recipe']);url=canonical(r['sourceUrl']);key=d['draftId'];err(key==path.stem,'Draft identity mismatch')
        if identity(url) in existing_urls:
            skipped.append(key);mapping[key]=next(x['id'] for x in db['recipes'] if x.get('sourceUrl') and identity(x['sourceUrl'])==identity(url));continue
        err(plain(r.get('name')) and isinstance(r.get('servings'),int) and positive(r['servings']) and r['servings']<=1000 and plain(d.get('reviewNote')),f'{key}: approved draft requires verified servings, name and review note')
        err(isinstance(r.get('tags'),list) and all(isinstance(t,str) for t in r['tags']),f'{key}: tags must be list of strings')
        for n in ('prepMinutes','cookMinutes'):err(r.get(n) is None or nonnegative(r[n]),f'{key}: invalid time')
        err(isinstance(r.get('instructions'),str),f'{key}: instructions must be text')
        if not r['instructions'].strip():err(d.get('linkOnlyMethod') is True,f'{key}: supply original method summary or set linkOnlyMethod=true');r['instructions']='See the linked recipe for preparation instructions.'
        r={k:r.get(k) for k in ('name','tags','prepMinutes','cookMinutes','instructions','sourceUrl','servings','notes','sourceStatus')};rid=next_id(db['recipes'],'R',3);r.update(id=rid,sourceUrl=url,imageStatus='placeholder',provenance={k:d.get(k) for k in ('retrievedAt','sourceDigest','extractionMethod')});r.pop('macros',None)
        ri=[]
        for row_no,row in enumerate(d['ingredients'],1):
            f=row.get('foodId');err(f in foods,f'{key}: unresolved food {row.get("suggestedName")}');err(plain(row.get('sourceIngredient')) and plain(row.get('component')),f'{key}: missing original ingredient or component')
            q,m=row.get('quantity'),row.get('quantityMax');err(q is None or positive(q),f'{key}: invalid quantity');err(m is None or (positive(m) and q is not None and m>=q),f'{key}: invalid quantity range');err(isinstance(row.get('unit'),str) and (q is None or row['unit']),f'{key}: known quantity requires unit')
            err(row.get('use') in ('Recipe ingredient','Serving accompaniment','Optional'),f'{key}: invalid use')
            if namekey(foods[f]['name'])=='water':continue
            iid=next_id(db['ingredients'],'I',5);i={n:row.get(n) for n in ['foodId','quantity','quantityMax','unit','sourceIngredient','use','note','component']};i.update(id=iid,recipeId=rid);db['ingredients'].append(i);ri.append(i);row_ids[(key,row_no)]=iid;cat['recipe_components']['ingredients'][iid]=i['component']
        err(any(i['use']!='Optional' for i in ri),f'{key}: no non-water required ingredients')
        macros=d.get('macros')
        if macros:
            err(macros.get('basis') in ('perServing','perBatch') and all(nonnegative(macros.get(n)) for n in ['proteinG','carbsG','fatG','calories']) and macros.get('sourceUrl')==url,f'{key}: invalid macros or provenance')
            e=4*macros['proteinG']+4*macros['carbsG']+9*macros['fatG'];c=macros['calories'];err(c>0 and abs(e/c-1)<=.2 or c==e==0,f'{key}: inconsistent macro energy')
            if macros['basis']=='perServing':err(macros.get('sourceServings')==r['servings'],f'{key}: nutrition yield mismatch')
            r['macros']=macros;cat['recipe_nutrition']['recipes'][rid]=macros
        else:cat['recipe_nutrition']['recipes'][rid]={'sourceUrl':url,'status':'unavailable','basis':None,'note':'Nutrition not verified'}
        if key in a['thumbnails']:
            im=a['thumbnails'][key];p=(stage/im['file']).resolve();err(p.is_relative_to(stage.resolve()) and p.is_file() and p.suffix.lower() in ('.jpg','.jpeg') and plain(im.get('rights')),'Thumbnail needs staged JPEG and rights/source note');err(p.read_bytes()[:2]==b'\xff\xd8','Thumbnail not JPEG');
            try:
                from PIL import Image, ImageOps
                from io import BytesIO
                with Image.open(p) as img:
                    img.load();thumb=ImageOps.fit(ImageOps.exif_transpose(img).convert('RGB'),(512,512));buf=BytesIO();thumb.save(buf,format='JPEG',quality=88,optimize=True);thumbnails[f'images/{rid}.jpg']=buf.getvalue()
            except ImportError as ex:raise ValueError('Install Pillow for approved thumbnail processing') from ex
            r.update(imageStatus='approved',imageCredit=im['rights'])
        db['recipes'].append(r);ids.add(rid);existing_urls.add(identity(url));mapping[key]=rid;approved[rid]=d;cat['recipe_reuse']['recipes'][rid]={'produces':d.get('produces',[]),'consumes':d.get('consumes',[])}
    # Reuse labels are reviewed semantic component identities, not raw name similarity.
    for k,v in a['reuse'].items():
        k=mapping.get(k,k);err(k in ids,'Unknown reuse recipe');add_only(cat['recipe_reuse']['recipes'],{k:v},'Reuse')
    for k,v in cat['recipe_reuse']['recipes'].items():err(all(isinstance(v.get(n,[]),list) and all(isinstance(x,str) and x.strip() for x in v.get(n,[])) for n in ('produces','consumes')),'Invalid reuse labels')
    graph=cat['meal_transformations'];nodes={n['id']:n for n in graph['nodes']};recipes={r['id']:r for r in db['recipes']}
    for rid in approved:
        n={'id':rid,'x':88,'y':max([n['y'] for n in nodes.values()] or [0])+100};graph['nodes'].append(n);nodes[rid]=n
    for e in a['edges']:
        if e.get('approved') is not True:continue
        p=mapping.get(e['parent'],e['parent']);c=mapping.get(e['daughter'],e['daughter']);err(p in nodes and c in nodes and p!=c and plain(e.get('reused_component')) and plain(e.get('adaptation')) and not e['adaptation'].startswith('REVIEW:') and e.get('confidence') in ('direct','strong','conditional'),'Invalid approved Meal Tree edge')
        eid=f'{p}>{c}';prior=next((x for x in graph['edges'] if x['id']==eid),None)
        if prior:
            err(all(prior.get(k)==e.get(k) for k in ('reused_component','adaptation','confidence')),'Conflicting Meal Tree edge');continue
        transfer_ids=list(e.get('transferIngredientIds',[]));transfer_ids.extend(row_ids.get((e['daughter'],int(i))) for i in e.get('transferDraftRows',[]));err(len(transfer_ids)==len(set(transfer_ids)) and all(any(row['id']==iid and row['recipeId']==c and positive(row.get('quantity')) for row in db['ingredients']) for iid in transfer_ids),'Invalid reviewed daughter transfer rows');
        graph['edges'].append(dict(transferIngredientIds=transfer_ids,id=eid,parent_id=p,daughter_id=c,parent=recipes[p]['name'],daughter=recipes[c]['name'],parent_url=recipes[p]['sourceUrl'],daughter_url=recipes[c]['sourceUrl'],reused_component=e['reused_component'],adaptation=e['adaptation'],confidence=e['confidence'],path={'d':'','kind':e['confidence'],'dash':'8 5' if e['confidence']=='conditional' else '', 'stroke':'#ad7638' if e['confidence']=='conditional' else '#42634b'}))
    # Only recalculate graph positions if a new edge conflicts with old column order.
    incoming={k:0 for k in nodes};out=defaultdict(list);rank={k:0 for k in nodes}
    for e in graph['edges']:incoming[e['daughter_id']]+=1;out[e['parent_id']].append(e['daughter_id'])
    queue=sorted(k for k,v in incoming.items() if not v);seen=[]
    while queue:
        n=queue.pop(0);seen.append(n)
        for c in out[n]:rank[c]=max(rank[c],rank[n]+1);incoming[c]-=1;queue.append(c) if incoming[c]==0 else None
    err(len(seen)==len(nodes),'Meal Tree cycle detected')
    if any(nodes[e['parent_id']]['x']>=nodes[e['daughter_id']]['x'] for e in graph['edges']):
        counts=defaultdict(int)
        for k in sorted(nodes,key=lambda k:(rank[k],nodes[k]['y'],k)):
            nodes[k].update(x=88+240*rank[k],y=88+100*counts[rank[k]]);counts[rank[k]]+=1
    for e in graph['edges']:
        if not e['path'].get('d') or any(nodes[e['parent_id']].get(k)!=next((n[k] for n in original['meal_transformations']['nodes'] if n['id']==e['parent_id']),None) for k in ('x','y')) or any(nodes[e['daughter_id']].get(k)!=next((n[k] for n in original['meal_transformations']['nodes'] if n['id']==e['daughter_id']),None) for k in ('x','y')):
            p,c=nodes[e['parent_id']],nodes[e['daughter_id']];mid=(p['x']+c['x'])/2;e['path']['d']=f'M{p["x"]},{p["y"]} C{mid},{p["y"]} {mid},{c["y"]} {c["x"]},{c["y"]}'
    return cat,mapping,approved,thumbnails,skipped

def prepare_candidate(root,stage,candidate):
    init(stage);cat,mapping,approved,thumbs,skipped=merge(root,stage)
    # Work in an isolated checkout. Never mutate the source repository.
    shutil.copytree(root,candidate,ignore=shutil.ignore_patterns('.git','node_modules','__pycache__','staging','*.zip'),dirs_exist_ok=True)
    for n,data in cat.items():
        p=candidate/'data'/f'{n}.json';old=load(p) if p.exists() else None
        if old!=data:save(p,data)
    for name,body in thumbs.items():(candidate/name).write_bytes(body)
    subprocess.run([sys.executable,str(candidate/'tools/build_browser_bundle.py')],cwd=candidate,check=True,capture_output=True,text=True)
    subprocess.run(['node','--check',str(candidate/'js/app.js')],cwd=candidate,check=True,capture_output=True,text=True)
    derived=json.loads(subprocess.run(['node',str(candidate/'tools/ingestion/estimate_nutrition.mjs'),json.dumps(list(approved))],cwd=candidate,check=True,capture_output=True,text=True).stdout)
    if derived:
        for r in cat['recipes']['recipes']:
            if r['id'] in derived:r['macros']=derived[r['id']];cat['recipe_nutrition']['recipes'][r['id']]=derived[r['id']]
        for n in ('recipes','recipe_nutrition'):save(candidate/'data'/f'{n}.json',cat[n])
        subprocess.run([sys.executable,str(candidate/'tools/build_browser_bundle.py')],cwd=candidate,check=True,capture_output=True,text=True)
    result=subprocess.run(['node',str(candidate/'tools/ingestion/audit_catalog.mjs'),json.dumps(list(approved))],cwd=candidate,check=True,capture_output=True,text=True)
    audit=json.loads(result.stdout);stable=json.loads(subprocess.run(['node',str(candidate/'tools/ingestion/compare_existing.mjs'),str(root),str(candidate)],cwd=candidate,check=True,capture_output=True,text=True).stdout);unresolved=[x for x in audit['missing'] if not plain(approved[x['recipeId']].get('allowUnpricedReason'))]
    # Ensure existing user-facing identifiers and records are preserved.
    old=read_catalog(root)
    for name,key in [('recipes','recipes'),('recipes','ingredients'),('recipes','foods'),('prices','prices'),('food_conversions','conversions')]:
        err(cat[name][key][:len(old[name][key])]==old[name][key],f'Existing {name}/{key} records changed')
    report={'approvedDrafts':mapping,'alreadyPublished':skipped,'pricingAudit':audit,'regression':stable,'unresolvedPricing':unresolved,'unpricedExceptions':{k:d['allowUnpricedReason'] for k,d in approved.items() if plain(d.get('allowUnpricedReason'))},'derivedNutrition':list(derived),'unavailableNutrition':[r['id'] for r in cat['recipes']['recipes'] if r['id'] in approved and not r.get('macros')],'publicationReady':not unresolved}
    save(stage/'validation-report.json',report);return report

def main():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('--root',type=Path,default=ROOT);p.add_argument('--stage',type=Path,help='Private staging folder, defaults outside repo');sub=p.add_subparsers(dest='cmd',required=True)
    im=sub.add_parser('import');im.add_argument('queue',type=Path);im.add_argument('--delay',type=float,default=2);sub.add_parser('review');ap=sub.add_parser('approve',help='Approve explicitly reviewed drafts');ap.add_argument('drafts',nargs='+');ap.add_argument('--note',required=True);ap.add_argument('--link-only',action='store_true');sub.add_parser('validate');pub=sub.add_parser('publish');pub.add_argument('--out',type=Path,required=True,help='Changed-files-only ZIP; no Git push')
    args=p.parse_args();root=args.root.resolve();stage=(args.stage or stage_for(root)).resolve();err(not stage.is_relative_to(root),'Keep private staging outside the GitHub repository')
    if args.cmd=='import':import_batch(root,stage,args.queue,args.delay);return
    if args.cmd=='review':review(root,stage);return
    if args.cmd=='approve':
        err(plain(args.note),'Review note is required');init(stage)
        for key in args.drafts:
            err(re.fullmatch(r'D-[0-9a-f]{16}',key),'Expected draft ID');d=load(stage/'drafts'/f'{key}.json');d.update(approved=True,reviewNote=args.note)
            if args.link_only:d['linkOnlyMethod']=True
            save(stage/'drafts'/f'{key}.json',d)
        print('Approved reviewed drafts; run validate before publish.');return
    try:
        with tempfile.TemporaryDirectory(prefix='meal-planner-candidate-') as tmp:
            candidate=Path(tmp)/'catalog';report=prepare_candidate(root,stage,candidate);print('Validation:',stage/'validation-report.json',json.dumps({'approved':len(report['approvedDrafts']),'missing':len(report['pricingAudit']['missing']),'unresolved':len(report['unresolvedPricing'])}))
            if not report['publicationReady']:raise ValueError('Unresolved required pricing; edit conversions/prices or document a justified unpriced exception and validate again.')
            if args.cmd=='publish':
                changed=[p for p in candidate.rglob('*') if p.is_file() and (p.relative_to(candidate).parts[0] in ('data','images','js') or p.name=='index.html') and (not (root/p.relative_to(candidate)).exists() or (root/p.relative_to(candidate)).read_bytes()!=p.read_bytes())]
                err(changed,'No approved unpublished changes');out=args.out.resolve();err(not out.is_relative_to(root),'Write publication ZIP outside repository');out.parent.mkdir(parents=True,exist_ok=True)
                with zipfile.ZipFile(out,'w',zipfile.ZIP_DEFLATED) as z:
                    for f in sorted(changed):z.write(f,f.relative_to(candidate).as_posix())
                print(f'Publication ZIP: {out} ({len(changed)} changed files). Original repository unchanged; review and deploy together.')
    except (ValueError,KeyError,TypeError,subprocess.CalledProcessError) as e:
        print('VALIDATION FAILED:',getattr(e,'stderr',None) or str(e),file=sys.stderr);raise SystemExit(1)
if __name__=='__main__':main()
