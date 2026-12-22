"""Read Excel sources and regenerate browser JSON; never modifies Excel files."""
import argparse, datetime, json, math, re
from pathlib import Path
import openpyxl

def text(x): return '' if x is None else str(x).strip()
def norm(x): return re.sub(r'[^a-z0-9]', '', text(x).lower())
def rows(book, sheet):
    if sheet not in book.sheetnames: raise ValueError(f'Missing worksheet: {sheet}')
    it=iter(book[sheet].values)
    headers=[norm(x) for x in next(it,())]
    columns={'recipes':[['Recipe ID'],['Name of recipe'],['Tags'],['Prep time (minutes)'],['Cook time (minutes)'],['Instructions'],['Source URL']], 'ingredients':[['Recipe ID'],['Food ID'],['Quantity'],['Unit of measurement']], 'food IDs':[['Food ID'],['Standardized food name']]}.get(sheet,[['store ID'],['store chain'],['Food ID'],['Quantity','Product/package quantity'],['Units','Unit of measurement'],['Price'],['date of most recent price check','Date price checked'],['product identifier/source','Source/product identifier']])
    for aliases in columns:
        if not any(norm(k) in headers for k in aliases): raise ValueError(f'{sheet}: missing column {aliases[0]}')
    for number,row in enumerate(it,2):
        if any(x is not None for x in row): yield number,dict(zip(headers,row))
def get(row,*keys,default=None):
    return next((row[norm(k)] for k in keys if norm(k) in row),default)
def required(row,*keys):
    x=text(get(row,*keys))
    if not x: raise ValueError(f'Missing required value: {keys[0]}')
    return x
def number(x, positive=False):
    if x is None or text(x)=='': return None
    try: n=float(x)
    except (ValueError,TypeError): raise ValueError(f'Expected numeric quantity/time/price, got {x!r}; use a numeric cell or leave blank and add a note.')
    if not math.isfinite(n) or n<0 or (positive and n<=0): raise ValueError(f'Invalid numeric value: {x!r}')
    return n
def unique(xs,key):
    ids=[x[key] for x in xs]
    if len(ids)!=len(set(ids)): raise ValueError(f'Duplicate {key}')
def simplify_tags(tags):
    result=[]
    for tag in tags:
        for part in re.split(r'\s*/\s*',tag):
            part=re.sub('-inspired','',part,flags=re.I).strip()
            if not part or part.lower()=='general': continue
            if part.lower()=='greek': part='Mediterranean'
            if part.lower() not in [t.lower() for t in result]: result.append(part)
    return result

def main():
    a=argparse.ArgumentParser(description=__doc__);a.add_argument('--recipes',required=True,type=Path);a.add_argument('--prices',type=Path);a.add_argument('--out',type=Path,default=Path(__file__).resolve().parents[1]/'data');args=a.parse_args()
    if args.out.resolve()==(Path(__file__).resolve().parents[1]/'data').resolve() and (args.out/'recipes.json').exists():
        a.error('The JSON catalog is authoritative. Convert Excel into a separate --out directory and review changes with the ingestion pipeline; never replace the live catalog.')
    b=openpyxl.load_workbook(args.recipes,data_only=True,read_only=True)
    timestamp=datetime.datetime.now(datetime.timezone.utc).isoformat()
    recipes=[];ingredients=[];foods=[]
    for n,r in rows(b,'recipes'):
        recipes.append(dict(id=required(r,'Recipe ID'),name=required(r,'Name of recipe'),tags=[s.strip() for s in re.split('[;,]',text(get(r,'Tags'))) if s.strip()],prepMinutes=number(get(r,'Prep time (minutes)')),cookMinutes=number(get(r,'Cook time (minutes)')),instructions=text(get(r,'Instructions')),sourceUrl=text(get(r,'Source URL')),servings=number(get(r,'Servings')),notes=text(get(r,'Notes')).replace('Concise method summary; source link contains full directions and notes. Quantities are for the source batch.','').strip(),sourceStatus=text(get(r,'Source status'))))
    for n,r in rows(b,'food IDs'): foods.append(dict(id=required(r,'Food ID'),name=required(r,'Standardized food name')))
    category_path=Path(__file__).resolve().parents[1]/'data/food_categories.json'
    category_rows=json.loads(category_path.read_text())['foods'] if category_path.exists() else []
    categories={f['name'].strip().lower():f['category'] for f in category_rows}
    valid_categories={'fruit','vegetable','grain','protein','spice','misc'}
    for food,(_,row) in zip(foods,rows(b,'food IDs')):
        category=text(get(row,'Category','Food type')).lower() or categories.get(food['name'].strip().lower(),'misc')
        if category not in valid_categories: raise ValueError(f'Invalid food category: {category}')
        food['category']=category
    for recipe in recipes: recipe['tags']=simplify_tags(recipe['tags'])
    unique(recipes,'id');unique(foods,'id');rids={r['id'] for r in recipes};fids={f['id'] for f in foods}
    for n,r in rows(b,'ingredients'):
        i=dict(id=text(get(r,'Ingredient row ID')) or f'row-{n}',recipeId=required(r,'Recipe ID'),foodId=required(r,'Food ID'),quantity=number(get(r,'Quantity'),True),unit=text(get(r,'Unit of measurement')),quantityMax=number(get(r,'Quantity maximum'),True),sourceIngredient=text(get(r,'Source ingredient')),use=text(get(r,'Use')),note=text(get(r,'Review note')))
        if i['recipeId'] not in rids or i['foodId'] not in fids: raise ValueError(f'Ingredient row {n}: unknown Recipe ID or Food ID')
        if i['quantityMax'] is not None and (i['quantity'] is None or i['quantityMax']<i['quantity']): raise ValueError(f'Ingredient row {n}: invalid quantity range')
        if next(f['name'] for f in foods if f['id']==i['foodId']).strip().lower()!='water': ingredients.append(i)
    unique(ingredients,'id')
    prices=[];zips=[]
    if args.prices:
        b=openpyxl.load_workbook(args.prices,data_only=True,read_only=True)
        if not 1<=len(b.sheetnames)<=6: raise ValueError('Store_Prices must contain one to six ZIP worksheets')
        for z in b.sheetnames:
            if not re.fullmatch(r'\d{5}',z): raise ValueError(f'Worksheet {z!r} must be a five-digit ZIP code')
            zips.append(z)
            for n,r in rows(b,z):
                food=required(r,'Food ID')
                if food not in fids: raise ValueError(f'{z} row {n}: unknown Food ID {food}')
                checked=get(r,'date of most recent price check','Date price checked')
                if isinstance(checked,(datetime.datetime,datetime.date)): checked=checked.date().isoformat() if isinstance(checked,datetime.datetime) else checked.isoformat()
                else:
                    try: checked=datetime.date.fromisoformat(text(checked)).isoformat()
                    except ValueError: raise ValueError(f'{z} row {n}: price check date must be an Excel date or YYYY-MM-DD')
                price=number(get(r,'Price'))
                if price is None: continue # blank price is unknown, not zero
                prices.append(dict(zip=z,storeId=required(r,'store ID'),chain=required(r,'store chain'),foodId=food,quantity=number(get(r,'Quantity','Product/package quantity'),True),unit=required(r,'Units','Unit of measurement'),price=price,checkedAt=checked,source=required(r,'product identifier/source','Source/product identifier')))
                if prices[-1]['quantity'] is None: raise ValueError(f'{z} row {n}: missing package quantity')
    # Retain only the latest observation for each exact product/package at each store.
    latest={}
    for p in prices:
        key=tuple(p[k] for k in ['zip','storeId','foodId','quantity','unit','source'])
        if key in latest and latest[key]['checkedAt']==p['checkedAt'] and latest[key]['price']!=p['price']: raise ValueError('Conflicting prices for same product and check date')
        if key not in latest or latest[key]['checkedAt']<p['checkedAt']: latest[key]=p
    chain_by_store={}
    for p in latest.values():
        k=(p['zip'],p['storeId'])
        if k in chain_by_store and chain_by_store[k]!=p['chain']: raise ValueError('Store ID maps to multiple chains in one ZIP')
        chain_by_store[k]=p['chain']
    payloads={'recipes':dict(schemaVersion=1,generatedAt=timestamp,sourceWorkbook=args.recipes.name,recipes=recipes,ingredients=ingredients,foods=foods),'prices':dict(schemaVersion=1,generatedAt=timestamp,sourceWorkbook=args.prices.name if args.prices else None,zipCodes=zips,prices=list(latest.values()))}
    supplement=args.out/'recipe_nutrition.json'
    if supplement.exists():
        nutrition=json.loads(supplement.read_text()).get('recipes',{})
        for recipe in recipes:
            sourced=nutrition.get(recipe['id'])
            if sourced and sourced.get('sourceUrl')==recipe['sourceUrl']:
                recipe['macros']=sourced
    args.out.mkdir(parents=True,exist_ok=True)
    for name,data in payloads.items():
        dest=args.out/(name+'.json');tmp=dest.with_suffix('.tmp');tmp.write_text(json.dumps(data,indent=2,ensure_ascii=False,allow_nan=False)+'\n');tmp.replace(dest)
    print(f'Converted {len(recipes)} recipes, {len(ingredients)} ingredients, {len(zips)} ZIP codes, {len(latest)} prices.')
    missing=[r['id'] for r in recipes if not r['instructions']]
    if missing: print('Instructions missing in source workbook: '+', '.join(missing))
if __name__=='__main__': main()
