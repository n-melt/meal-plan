"""Synthetic local fixtures; no real recipes or retail observations are published."""
import json, sys, tempfile, unittest, subprocess, zipfile, csv
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'tools/ingestion'))
from acquire import extract,identity
from normalize import amount,food_index,parse_ingredient

class Ingestion(unittest.TestCase):
    def test_quantities_and_identities(self):
        self.assertEqual(amount('2–3 cloves garlic')[:3],(2,3,'clove'))
        self.assertEqual(amount('1½ lbs chicken')[:3],(1.5,None,'lb'))
        self.assertEqual(amount('2 (14 oz) cans tomatoes')[:3],(28,None,'oz'))
        self.assertEqual(amount('1 tsp. paprika')[:3],(1,None,'tsp'))
        r=json.loads((ROOT/'data/recipes.json').read_text());aliases=json.loads((ROOT/'data/food_aliases.json').read_text())['aliases'];idx=food_index(r,aliases)
        self.assertEqual(parse_ingredient('1 lb boneless, skinless chicken breasts',idx,'Main')['foodId'],'F0027')
        self.assertIsNone(parse_ingredient('1 cup totally unfamiliar test product',idx,'Main')['foodId'])
        self.assertEqual(identity('https://www.example.com/a/?utm_source=test'),identity('http://example.com/a'))
    def test_extract_unique_recipe(self):
        recipe={'@type':'Recipe','name':'fixture','recipeIngredient':['1 g salt']}
        raw='<script type="application/ld+json">'+json.dumps({'@graph':[{'@type':'Article'},recipe]})+'</script>'
        self.assertEqual(extract(raw,'https://example.com/a')[0],recipe)
        with self.assertRaises(ValueError):extract(json.dumps([recipe,{**recipe,'name':'another'}]),'https://example.com/a')
    def test_publish_reviewed_recipe_and_price_proxy(self):
        original=(ROOT/'data/recipes.json').read_bytes();base=json.loads(original)
        with tempfile.TemporaryDirectory() as t:
            tmp=Path(t);stage=tmp/'stage';url='https://example.com/synthetic-fixture-'+tmp.name
            node={'@type':'Recipe','name':'Synthetic fixture only','recipeIngredient':['100 g boneless skinless chicken breast','20 g synthetic test food'],'recipeYield':'2 servings','recipeInstructions':'Fixture only.'}
            (tmp/'source.json').write_text(json.dumps(node));(tmp/'queue.csv').write_text(f'url,local_json\n{url},source.json\n{url}?utm_source=duplicate,source.json\n')
            def run(*args,success=True):
                r=subprocess.run([sys.executable,str(ROOT/'tools/ingestion/pipeline.py'),'--stage',str(stage),*map(str,args)],cwd=ROOT,capture_output=True,text=True)
                self.assertEqual(r.returncode==0,success,r.stdout+r.stderr);return r
            run('import',tmp/'queue.csv');run('review');drafts=list((stage/'drafts').glob('*.json'));self.assertEqual(len(drafts),1)
            d=json.loads(drafts[0].read_text());self.assertEqual(d['ingredients'][0]['foodId'],'F0027');self.assertIsNone(d['ingredients'][1]['foodId'])
            run('validate');self.assertEqual(json.loads((stage/'validation-report.json').read_text())['approvedDrafts'],{})
            # New synthetic food is genuinely unpriced until a deliberately reviewed proxy is supplied.
            fid='F'+str(max(int(x['id'][1:]) for x in base['foods'])+1).zfill(4)
            d['ingredients'][1]['foodId']=fid;d.update(approved=True,reviewNote='Fixture only',linkOnlyMethod=True);drafts[0].write_text(json.dumps(d))
            additions=json.loads((stage/'catalog-additions.json').read_text());additions['newFoods']=[{'id':fid,'name':'synthetic test food','category':'misc'}];(stage/'catalog-additions.json').write_text(json.dumps(additions))
            run('validate',success=False)
            additions['priceProxies']=[{'foodId':fid,'fromFoodId':'F0027','priceFactor':1,'reason':'Synthetic proxy test, not a retail claim'}]
            (stage/'catalog-additions.json').write_text(json.dumps(additions));run('validate');report=json.loads((stage/'validation-report.json').read_text());self.assertTrue(report['publicationReady']);self.assertEqual(report['pricingAudit']['missing'],[])
            out=tmp/'publish.zip';run('publish','--out',out)
            with zipfile.ZipFile(out) as z:
                self.assertFalse(any('draft' in p or 'raw/' in p for p in z.namelist()))
                published=json.loads(z.read('data/recipes.json'));self.assertEqual(published['recipes'][:len(base['recipes'])],base['recipes']);self.assertEqual(len(published['recipes']),len(base['recipes'])+1)
                self.assertEqual(z.read('js/meal-planner-data.js'),z.read('js/offline-data.js'))
                prices=json.loads(z.read('data/prices.json'));proxies=[p for p in prices['prices'] if p['foodId']==fid];self.assertTrue(proxies and all(p['priceEstimated'] and p['proxyFoodId']=='F0027' for p in proxies))
            self.assertEqual((ROOT/'data/recipes.json').read_bytes(),original)
if __name__=='__main__':unittest.main()
