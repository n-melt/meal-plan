"""Conservative normalization. Uncertain names are suggestions, never silent matches."""
import re, math, unicodedata, difflib, html
from fractions import Fraction
from datetime import date

VULGAR={'¼':'1/4','½':'1/2','¾':'3/4','⅓':'1/3','⅔':'2/3','⅛':'1/8','⅜':'3/8','⅝':'5/8','⅞':'7/8','⅕':'1/5','⅖':'2/5','⅗':'3/5','⅘':'4/5','⅙':'1/6','⅚':'5/6'}
UNITS={}
for key,vals in {'g':'g gram grams','kg':'kg kilogram kilograms','oz':'oz ounce ounces','lb':'lb lbs pound pounds','ml':'ml milliliter milliliters','l':'l liter liters','tsp':'tsp teaspoon teaspoons','tbsp':'tbsp tablespoon tablespoons','cup':'cup cups','count':'each count whole','clove':'clove cloves','head':'head heads','bunch':'bunch bunches','slice':'slice slices','sprig':'sprig sprigs','can':'can cans','package':'package packages packet packets','pinch':'pinch pinches','rib':'rib ribs','inch':'inch inches','knob':'knob knobs','dozen':'dozen'}.items():
    for v in vals.split():UNITS[v]=key
UNITS['fl oz']='fl oz';UNITS['fluid ounce']='fl oz';UNITS['fluid ounces']='fl oz'
NUMBER=r'(?:\d+\s+\d+/\d+|\d+/\d+|\d+(?:\.\d+)?|\.\d+)'
Q=re.compile(r'^('+NUMBER+r')(?:\s*(?:[-–—]|to)\s*('+NUMBER+r'))?(?=\s|$|\()',re.I)

def plain(x):return ' '.join(html.unescape(str(x or '')).split())
def key(x):return re.sub(r'[^a-z0-9 ]',' ',unicodedata.normalize('NFKD',plain(x).lower())).strip().replace('  ',' ')
def namekey(x):return ' '.join(key(x).split())
def parse_num(s):
    try:return float(sum((Fraction(x) for x in s.split()),Fraction(0)))
    except (ValueError,ZeroDivisionError):return None

def duration(x):
    m=re.fullmatch(r'PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?',str(x or ''),re.I)
    return int(m[1] or 0)*60+int(m[2] or 0)+int(m[3] or 0)/60 if m and any(m.groups()) else None

def serving(x):
    vals=x if isinstance(x,list) else [x]; out=set()
    for v in vals:
        m=re.fullmatch(r'(?:serves\s*)?(\d+)\s*(?:servings?|people|persons?)?',plain(v),re.I)
        if m and int(m[1])>0:out.add(int(m[1]))
    return next(iter(out)) if len(out)==1 else None

def amount(text):
    for k,v in VULGAR.items():text=text.replace(k,' '+v)
    text=re.sub(r'\s+',' ',text).strip();text=re.sub(r'(?<=\d)[.] (?=[a-zA-Z])',' ',text)
    m=Q.match(text)
    if not m:return None,None,'',text,[]
    q,mx=parse_num(m[1]),parse_num(m[2]) if m[2] else None;rest=text[m.end():].strip();flags=[]
    # Explicit package mass/volume is preferable to uncertain generic can sizes.
    pkg=re.match(r'^\(\s*('+NUMBER+r')\s*[- ]?\s*(oz|ounces?|g|grams?|lb|lbs|pounds?|ml|milliliters?|fl oz)\s*\)\s*(?:cans?|packages?|packets?|bags?|jars?)\s+',rest,re.I)
    if not pkg:pkg=re.match(r'^('+NUMBER+r')\s*[- ]\s*(oz|ounces?|g|grams?|lb|lbs|pounds?|ml|milliliters?|fl oz)\s+(?:cans?|packages?|packets?|bags?|jars?)\s+',rest,re.I)
    if pkg:
        factor=parse_num(pkg[1]);return q*factor if q is not None and factor else None,mx*factor if mx is not None and factor else None,UNITS[pkg[2].lower()],rest[pkg.end():],flags
    unit='count'
    for u in sorted(UNITS,key=len,reverse=True):
        match=re.match(re.escape(u)+r'\.?(?=\s|$)\s*',rest,re.I)
        if match and (match.end()==len(rest) or rest[match.end()-1].isspace() or rest[match.end()-1]=='.'):
            unit=UNITS[u];rest=rest[match.end():].strip();break
    if '(' in rest:flags.append('Review parenthetical quantity or ingredient form')
    return q,mx,unit,rest,flags

def food_index(catalog,aliases):
    idx={}
    for f in catalog['foods']:idx.setdefault(namekey(f['name']),set()).add(f['id'])
    for a,fid in aliases.items():idx.setdefault(namekey(a),set()).add(fid)
    return idx

def parse_ingredient(raw,idx,component):
    original=plain(raw);q,mx,unit,rest,flags=amount(original)
    optional=bool(re.search(r'\boptional\b',rest,re.I));use='Optional' if optional else 'Serving accompaniment' if re.search(r'\b(?:to serve|for serving)\b',rest,re.I) else 'Recipe ingredient'
    # Preserve state-bearing adjectives (cooked, dried, smoked, ground, etc.).
    name=re.split(r',|;|\s+\b(?:to taste|for serving|to serve|optional|divided)\b',rest,maxsplit=1,flags=re.I)[0].strip(' ,;')
    name=re.sub(r'\s*\(optional\)\s*$','',name,flags=re.I);name=re.sub(r'^of\s+','',name,flags=re.I)
    # Try comma-separated adjectives in the full food name before stripping preparation.
    full=re.split(r';|\s+\b(?:to taste|for serving|to serve|optional|divided)\b',rest,maxsplit=1,flags=re.I)[0].strip(' ,;')
    full_ids=idx.get(namekey(full),set());k=namekey(name);ids=full_ids or idx.get(k,set())
    if full_ids:name=full;k=namekey(full)
    # Only use an unambiguous simple inflection of a canonical name.
    if not ids:
        variants={k[:-1]} if k.endswith('s') else {k+'s'}
        if k.endswith('ies'):variants.add(k[:-3]+'y')
        if k.endswith('oes'):variants.add(k[:-2])
        ids=set().union(*(idx.get(v,set()) for v in variants))
    fid=next(iter(ids)) if len(ids)==1 else None
    candidates=[{'name':a,'foodIds':sorted(idx[a])} for a in difflib.get_close_matches(k,idx,n=4,cutoff=.55)] if not fid else []
    if not fid:flags.append('Confirm food identity or add a new Food ID')
    if q is None and not optional:flags.append('Quantity unspecified: review source and purchasing coverage')
    if mx is not None:flags.append('Quantity range; shopping uses upper bound')
    if re.search(r'\bor\b|\band/or\b',rest,re.I):flags.append('Review alternative ingredients; choose one, not both')
    if re.search(r'\b(?:cooked|uncooked|dry|dried|drained|boneless|bone-in|skin-on|ground)\b',rest,re.I):flags.append('Confirm measurement state and food identity')
    if not q and q is not None:flags.append('Review zero quantity')
    return {'foodId':fid,'quantity':q,'quantityMax':mx,'unit':unit,'sourceIngredient':original,'use':use,'note':'','component':component,'suggestedName':name,'candidates':candidates,'flags':flags}

def macro_value(raw,unit):
    if raw is None:return None
    pattern=r'([0-9]+(?:\.[0-9]+)?)\s*'+(r'(?:kcal|calories?|cal)?' if unit=='kcal' else r'g(?:rams?)?')
    m=re.fullmatch(pattern,plain(raw),re.I)
    return float(m[1]) if m else None

def normalize(node,url,catalog,aliases,override_tags=''):
    idx=food_index(catalog,aliases);flags=[];serv=serving(node.get('recipeYield'))
    if not serv:flags.append('Supply a verified numeric serving yield; do not assume four servings')
    tags=[]
    for source in (node.get('recipeCuisine'),node.get('recipeCategory'),override_tags):
        for v in (source if isinstance(source,list) else [source]):
            for tag in re.split(r'[,;]',plain(v)):
                if tag and tag.lower() not in [t.lower() for t in tags]:tags.append(tag)
    ingredients=[];component='Main ingredients';raw=node.get('recipeIngredient',node.get('ingredients',[]))
    if not isinstance(raw,list):raise ValueError('Recipe ingredients must be a list; provide reviewed JSON')
    for value in raw:
        if not isinstance(value,str):raise ValueError('Non-text ingredient; review manually')
        value=plain(value)
        if not value:continue
        if re.match(r'^for\s+[^\d]+:?$',value,re.I) or value.endswith(':') and not Q.match(value):component=value.rstrip(':');continue
        ingredients.append(parse_ingredient(value,idx,component))
    if not ingredients:flags.append('No ingredient rows')
    n=node.get('nutrition') or {};n=n if isinstance(n,dict) else {};nutrition={k:macro_value(n.get(v),u) for k,v,u in [('proteinG','proteinContent','g'),('carbsG','carbohydrateContent','g'),('fatG','fatContent','g'),('calories','calories','kcal')]}
    macros=None
    if all(v is not None for v in nutrition.values()):
        e=nutrition['proteinG']*4+nutrition['carbsG']*4+nutrition['fatG']*9;c=nutrition['calories']
        if serv and c>0 and abs(e/c-1)<=.2 and re.fullmatch(r'(?:1\s+)?serving',plain(n.get('servingSize')),re.I):macros={**nutrition,'basis':'perServing','sourceServings':serv,'sourceUrl':url,'sourceMethod':'Publisher Recipe JSON-LD','status':'published','checkedAt':date.today().isoformat()}
        else:flags.append('Publisher nutrition basis or energy consistency needs review')
    else:flags.append('Nutrition incomplete; calculate from verified ingredient profiles or leave unavailable')
    if not node.get('recipeInstructions'):flags.append('Source instructions unavailable')
    flags.append('Write a concise original method summary or use the source link; check extracted fields')
    return {'approved':False,'recipe':{'name':plain(node.get('name')),'sourceUrl':url,'tags':tags,'prepMinutes':duration(node.get('prepTime')),'cookMinutes':duration(node.get('cookTime')),'servings':serv,'instructions':'','notes':'','sourceStatus':'Reviewed import','imageStatus':'placeholder'},'ingredients':ingredients,'macros':macros,'flags':flags,'sourceYield':node.get('recipeYield'),'sourceNutrition':n,'sourceImage':node.get('image'),'produces':[],'consumes':[],'allowUnpricedReason':'','reviewNote':''}
