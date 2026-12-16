import test from 'node:test';
import assert from 'node:assert/strict';
import { dashboardLobbying,dashboardSpeeches,dashboardOpposition } from '../scripts/network-dashboard.mjs';
import { buildLobbyingAnalysis } from '../network-lobbying.js';
import { clusterParties,radialLinks,totals } from '../network-dashboard-model.js';
import { flowLayout } from '../network-dashboard-canvas.js';

test('closed periods conserve distinct filing/topic/recipient associations by sector and institution',()=>{
  const base={notificationId:10,actor:'Union',companyId:'x',industry:'Paper',topic:'Metsät ja luonto',targetIds:[101,102],period:{start:'2025-01-01',end:'2025-06-30'}};
  const records=[{...base,id:'a'},{...base,id:'b'},{...base,id:'c',period:{start:'2026-01-01',end:'2026-06-30'}}];
  const targets=[{id:101,fi:{organization:'Eduskunta',department:'Eduskuntaryhmä'}},{id:102,fi:{organization:'Eduskunnan kanslia',department:'Valiokuntasihteeristö',unit:'Ympäristövaliokunta'}}];
  const analysis=buildLobbyingAnalysis({metadata:{generatedAt:'2026-01-31'},lobbying:records,targets});
  const {directory,annual}=dashboardLobbying(analysis,records);
  assert.deepEqual(directory.years,['2025']);
  assert.deepEqual(directory.sectors,['Paper']);
  assert.deepEqual(directory.targets.map(row=>row[2]),['group','committee']);
  assert.deepEqual(annual['2025'],[[0,0,'forest',0,1],[0,0,'forest',1,1]]);
});

test('Sankey tails and links preserve the filtered total and inspectable rows',()=>{
  const rows=Array.from({length:22},(_,i)=>({org:i,topic:i%10,target:i%7,count:i+1}));
  const {columns,links}=flowLayout(rows,['org','topic','target']);
  for(const column of columns){
    assert.ok(column.length<=7);
    assert.equal(column.reduce((sum,node)=>sum+node.count,0),253);
    assert.equal(new Set(column.flatMap(node=>node.rows)).size,22);
  }
  for(const source of ['org','topic']){
    const edges=links.filter(link=>link.left.key===source);
    assert.equal(edges.reduce((sum,row)=>sum+row.count,0),253);
  }
  assert.deepEqual(totals(rows.filter(row=>row.org===3),'topic'),[[3,4]]);
});

test('co-mentions count a party pair just once per speech',()=>{
  const result=dashboardSpeeches([{id:'a',date:'2025-12-01'},{id:'b',date:'2025-12-01'}],{a:'Kokoomus, SDP ja SDP.',b:'SDP.'});
  assert.equal(result.length,1);
  assert.equal(result[0].count,1);
  assert.equal(result[0].examples[0][0],'a');
});

test('alignment omits tied coalition positions, absent votes and pre-cabinet votes',()=>{
  const votes=Array.from({length:33},(_,id)=>({id,date:id?'2024-01-01':'2023-06-19'}));
  const ballots=new Map(votes.map(({id})=>[id,[[id,'1','kok','yes'],[id,'2','ps',id===1?'no':'yes'],[id,'3','kesk',id===2?'absent':id===3?'abstain':'yes']]]));
  const rows=dashboardOpposition(votes,ballots);
  assert.equal(rows.length,1);
  assert.equal(rows[0].agree,29);
  assert.equal(rows[0].common,30);
});

test('matrix keeps closest parties together and ego graphs use distinct nodes with a hard bound',()=>{
  const groups=clusterParties([{a:'a',b:'c',agreement:.98},{a:'a',b:'b',agreement:.2},{a:'b',b:'c',agreement:.4}]);
  assert.equal(Math.abs(groups.indexOf('a')-groups.indexOf('c')),1);
  const links=radialLinks('root',id=>Array.from({length:50},(_,i)=>({id:id+'/'+i})),true);
  assert.equal(links.length,40);
  assert.equal(new Set(links.map(row=>row.id)).size,40);
  assert.equal(links.filter(row=>row.hop===1).length,20);
});
