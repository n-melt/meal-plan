from pathlib import Path
import csv,json
root=Path(__file__).resolve().parents[1]
p=root/'data/food_conversions.json'
d=json.loads(p.read_text())
rows=list(csv.DictReader((root/'data/food_conversions.csv').open()))
for r in rows:
 r['factor']=float(r['factor']);r['targetTolerancePercent']=float(r['targetTolerancePercent']);r['accuracyVerified']=str(r['accuracyVerified']).lower()=='true'
d['conversions']=rows
p.write_text(json.dumps(d,indent=2)+'\n')
print('Updated',len(rows),'conversions; run build_browser_bundle.py next.')
