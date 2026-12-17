"""Combine modular sources into a standalone browser script (no dependencies)."""
from pathlib import Path
import re
root=Path(__file__).resolve().parents[1]
parts=[]
for name in ['food-types','data','preferences','recipes','shopping','meal-tree','personal-edits','accounts','supabase-auth','supabase-sync','recipe-components','nutrition','display']:
    s=(root/'js'/f'{name}.js').read_text()
    s=re.sub(r'^import .*?;\n','',s,flags=re.M)
    s=re.sub(r'\bexport (?=(?:async )?function|const|let|class)','',s)
    parts.append('// '+name+'.js\n'+s)
(root/'js/app.js').write_text('// Generated from modular sources by tools/build_browser_bundle.py\n(()=>{\n'+ '\n'.join(parts)+'\n})();\n')

# Offline snapshot is regenerated alongside the browser bundle.
import json
payload={name:json.loads((root/'data'/f'{name}.json').read_text()) for name in ['recipes','prices','food_conversions','recipe_nutrition','meal_transformations']}
(root/'js/offline-data.js').write_text('window.MEAL_PLANNER_DATA = '+json.dumps(payload,ensure_ascii=True)+';\n')

# Keep the supplied self-contained starting page synchronized with module edits.
page=root/'index.html'
if page.exists():
    html=page.read_text()
    html=re.sub(r'<style>.*?</style>',lambda match:'<style>'+(root/'styles.css').read_text()+'</style>',html,count=1,flags=re.S)
    html=re.sub(r'<script>// Generated from modular sources.*?</script>',lambda match:'<script>'+(root/'js/app.js').read_text()+'</script>',html,count=1,flags=re.S)
    html=re.sub(r'<script>window.MEAL_PLANNER_DATA = .*?</script>',lambda match:'<script>'+(root/'js/offline-data.js').read_text()+'</script>',html,count=1,flags=re.S)
    page.write_text(html)
