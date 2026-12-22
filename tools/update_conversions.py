"""Legacy CSV conversion utility; write to a separate review file, not the catalog."""
from pathlib import Path
import argparse,csv,json
root=Path(__file__).resolve().parents[1]
a=argparse.ArgumentParser(description=__doc__);a.add_argument('--out',required=True,type=Path);args=a.parse_args()
p=root/'data/food_conversions.json'
if args.out.resolve()==p.resolve():a.error('Catalog is authoritative; use a separate review output')
d=json.loads(p.read_text())
rows=list(csv.DictReader((root/'data/food_conversions.csv').open()))
for r in rows:
 r['factor']=float(r['factor']);r['targetTolerancePercent']=float(r['targetTolerancePercent']);r['accuracyVerified']=str(r['accuracyVerified']).lower()=='true'
d['conversions']=rows
args.out.write_text(json.dumps(d,indent=2)+'\n')
print('Review export:',args.out)
