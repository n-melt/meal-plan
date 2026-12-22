"""Bounded, rate-limited retrieval and source-independent Recipe JSON-LD extraction."""
import ipaddress, json, socket, time
from html.parser import HTMLParser
from urllib.parse import urlsplit, urlunsplit, parse_qsl, urlencode, urljoin
from urllib.request import Request, build_opener, HTTPRedirectHandler
from urllib.robotparser import RobotFileParser
from urllib.error import HTTPError

AGENT = 'MealPlannerCatalogImport/1.0 (personal recipe catalog; structured metadata)'
MAX_BYTES=5_000_000

def canonical(url):
    u=urlsplit(str(url).strip()); host=u.hostname
    if u.scheme.lower() not in ('http','https') or not host or u.username or u.password or u.port not in (None,80,443):
        raise ValueError('Expected a public HTTP(S) recipe URL without credentials or custom port')
    q=[(k,v) for k,v in parse_qsl(u.query,keep_blank_values=True) if not k.lower().startswith('utm_') and k.lower() not in ('fbclid','gclid','mc_cid','mc_eid')]
    return urlunsplit((u.scheme.lower(),u.netloc.lower(),u.path or '/',urlencode(q),''))

def identity(url):
    u=urlsplit(canonical(url));return (u.hostname.removeprefix('www.'),u.path.rstrip('/') or '/',tuple(sorted(parse_qsl(u.query,keep_blank_values=True))))

def public_url(url):
    url=canonical(url);u=urlsplit(url)
    for addr in socket.getaddrinfo(u.hostname,u.port or (443 if u.scheme=='https' else 80),type=socket.SOCK_STREAM):
        if not ipaddress.ip_address(addr[4][0]).is_global:raise ValueError('Private or nonpublic network destination refused')
    return url

class Redirect(HTTPRedirectHandler):
    robots=None
    def redirect_request(self,req,fp,code,msg,headers,newurl):
        # Cross-origin redirects require a new robots check. Do not follow silently.
        newurl=public_url(urljoin(req.full_url,newurl));a,b=urlsplit(req.full_url),urlsplit(newurl)
        if (a.scheme,a.netloc)!=(b.scheme,b.netloc):raise ValueError('Cross-origin redirect: submit the final URL separately')
        if self.robots is not None and not self.robots.can_fetch(AGENT,newurl):raise ValueError('Redirect target disallowed by robots.txt')
        return super().redirect_request(req,fp,code,msg,headers,newurl)

class Fetcher:
    def __init__(self,delay=2):self.delay=max(1,delay);self.last={};self.robots={};self.redirect=Redirect();self.opener=build_opener(self.redirect)
    def _read(self,url):
        u=urlsplit(public_url(url)); origin=(u.scheme,u.netloc);time.sleep(max(0,self.delay-(time.monotonic()-self.last.get(origin,0))))
        self.last[origin]=time.monotonic()
        with self.opener.open(Request(url,headers={'User-Agent':AGENT,'Accept':'text/html,application/ld+json,application/json,text/plain;q=0.5'}),timeout=20) as r:
            raw=r.read(MAX_BYTES+1)
            if len(raw)>MAX_BYTES:raise ValueError('Page exceeds 5 MB limit')
            return raw.decode(r.headers.get_content_charset() or 'utf-8',errors='replace'),r.geturl()
    def fetch(self,url):
        url=public_url(url);u=urlsplit(url);origin=f'{u.scheme}://{u.netloc}'
        if origin not in self.robots:
            rp=RobotFileParser();rp.set_url(origin+'/robots.txt')
            try:raw,_=self._read(origin+'/robots.txt');rp.parse(raw.splitlines())
            except HTTPError as e:
                if e.code not in (404,410):raise ValueError(f'robots.txt returned HTTP {e.code}; review manually') from e
                rp.parse(['User-agent: *','Disallow:'])
            self.robots[origin]=rp
        rp=self.robots[origin]
        if not rp.can_fetch(AGENT,url):raise ValueError('Access disallowed by robots.txt')
        self.redirect.robots=rp
        prior=self.delay;self.delay=max(prior,rp.crawl_delay(AGENT) or rp.crawl_delay('*') or 0)
        try:
            body,final=self._read(url)
            if not rp.can_fetch(AGENT,final):raise ValueError('Redirect target disallowed by robots.txt')
            return body,final
        finally:self.delay=prior;self.redirect.robots=None

class Metadata(HTMLParser):
    def __init__(self):super().__init__(convert_charrefs=False);self.inside=False;self.buf=[];self.scripts=[];self.canonical=None
    def handle_starttag(self,tag,attrs):
        a=dict(attrs)
        if tag=='script' and a.get('type','').split(';')[0].strip().lower()=='application/ld+json':self.inside=True;self.buf=[]
        if tag=='link' and 'canonical' in a.get('rel','').lower().split():self.canonical=a.get('href')
    def handle_data(self,data):
        if self.inside:self.buf.append(data)
    def handle_endtag(self,tag):
        if tag=='script' and self.inside:self.scripts.append(''.join(self.buf));self.inside=False

def recipe_nodes(value):
    if isinstance(value,list):
        for x in value:yield from recipe_nodes(x)
    elif isinstance(value,dict):
        typ=value.get('@type',[]);typ=[typ] if isinstance(typ,str) else typ
        if any(str(t).rstrip('/').split('/')[-1]=='Recipe' for t in typ):yield value
        for k,v in value.items():
            if isinstance(v,(dict,list)):yield from recipe_nodes(v)

def extract(raw,url):
    parser=Metadata();documents=[]
    try:documents=[json.loads(raw)]
    except ValueError:
        parser.feed(raw)
        for script in parser.scripts:
            try:documents.append(json.loads(script))
            except ValueError:continue
    nodes=list(recipe_nodes(documents));nodes=[x for x in nodes if x.get('name') and (x.get('recipeIngredient') or x.get('ingredients'))]
    # Exact duplicate JSON-LD nodes can appear multiple times on the same page.
    unique={json.dumps(x,sort_keys=True):x for x in nodes};nodes=list(unique.values())
    if len(nodes)>1:raise ValueError(f'Found {len(nodes)} usable distinct Recipe nodes. Supply one reviewed Recipe JSON object using local_json.')
    if not nodes:
        if not parser.scripts and raw.lstrip().startswith(('{','[')):raise ValueError('Local JSON contains no usable Recipe node')
        try:
            from recipe_scrapers import scrape_html
            scraper=scrape_html(raw,org_url=url)
            def call(name):
                try:return getattr(scraper,name)()
                except Exception:return None
            title,ingredients=call('title'),call('ingredients')
            if not title or not ingredients:raise ValueError('Extractor found no usable recipe')
            node={'@type':'Recipe','name':title,'recipeIngredient':ingredients,'recipeInstructions':call('instructions'),'recipeYield':call('yields'),'recipeCuisine':call('cuisine'),'recipeCategory':call('category'),'image':call('image'),'_extraction':'recipe-scrapers fallback'}
            for field,method in [('prepTime','prep_time'),('cookTime','cook_time')]:
                v=call(method)
                if isinstance(v,(int,float)) and v>=0:node[field]=f'PT{int(v)}M'
            # Fallback nutrition APIs do not establish serving basis uniformly; review manually.
            nodes=[node]
        except ImportError as e:raise ValueError('No usable Recipe JSON-LD; install optional recipe-scrapers or provide reviewed local_json') from e
        except Exception as e:raise ValueError('Fallback extractor failed; provide reviewed local_json: '+str(e)) from e
    target=url
    if parser.canonical:
        proposed=canonical(urljoin(url,parser.canonical))
        if identity(proposed)[0]==identity(url)[0]:target=proposed
    return nodes[0],canonical(target)
