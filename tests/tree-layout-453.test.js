import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {layoutMealFamilies} from '../js/meal-tree.js';
const graph=JSON.parse(fs.readFileSync(new URL('../data/meal_transformations.json',import.meta.url)));
const ids=graph.nodes.map(n=>n.id);
test('family diagrams preserve every node and every directed edge exactly once',()=>{
 for(const compact of [false,true]){
  const {families,isolated}=layoutMealFamilies(graph,ids,compact);
  assert.deepEqual([...families.flatMap(f=>f.nodes.map(n=>n.id)),...isolated].sort(),[...ids].sort());
  assert.deepEqual(families.flatMap(f=>f.paths.map(p=>p.edge.id)).sort(),graph.edges.map(e=>e.id).sort());
  assert.equal(families.length,8);assert.equal(isolated.length,18);
  for(const f of families){
   const nodeMap=new Map(f.nodes.map(n=>[n.id,n]));
   for(const n of f.nodes)assert.ok(n.x>=0&&n.y>=0&&n.x+n.w<=f.width&&n.y+n.h<=f.height);
   for(const {edge,d} of f.paths){const parent=nodeMap.get(edge.parent_id),daughter=nodeMap.get(edge.daughter_id);assert.ok(parent.x<daughter.x);assert.ok(d.startsWith(`M ${parent.x+parent.w} ${parent.y+parent.h/2} `));assert.ok(d.endsWith(`${daughter.x-3} ${daughter.y+daughter.h/2}`));assert.ok(!/NaN|Infinity/.test(d));}
   for(let i=0;i<f.nodes.length;i++)for(let j=i+1;j<f.nodes.length;j++){const a=f.nodes[i],b=f.nodes[j];assert.ok(a.x+a.w<=b.x||b.x+b.w<=a.x||a.y+a.h<=b.y||b.y+b.h<=a.y,'cards must not overlap');}
  }
 }
});
test('two-column compact charts fit narrow phones; hidden recipes have no dangling edges',()=>{
 const active=ids.filter(id=>id!=='R001'&&id!=='R065');
 const {families,isolated}=layoutMealFamilies(graph,active,true);
 assert.deepEqual([...families.flatMap(f=>f.nodes.map(n=>n.id)),...isolated].sort(),[...active].sort());
 const paths=families.flatMap(f=>f.paths.map(p=>p.edge.id));
 assert.deepEqual(paths.sort(),graph.edges.filter(e=>active.includes(e.parent_id)&&active.includes(e.daughter_id)).map(e=>e.id).sort());
 for(const f of families.filter(f=>Math.max(...f.nodes.map(n=>n.col))===1))assert.ok(f.width<=270);
});
test('empty and isolated graphs still render without fabricated paths',()=>{
 assert.deepEqual(layoutMealFamilies(graph,[],true),{families:[],isolated:[]});
 assert.deepEqual(layoutMealFamilies(graph,['R004'],false),{families:[],isolated:['R004']});
});
