import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {classifyEu,eurLex} from '../etl/pipelines/eu-matters.mjs';
import {classifyStatement} from '../etl/pipelines/pevl.mjs';
import {comparisons} from '../etl/pipelines/law-diffs.mjs';

test('independently reviewed Finlex HE excerpts distinguish transposition from incidental EU references',async()=>{
  const examples=JSON.parse(await readFile(new URL('../etl/tests/eu_verified.json',import.meta.url),'utf8'));
  for(const item of examples) {
    assert.match(item.official_source,/^https:\/\/www\.finlex\.fi\/fi\/hallituksen-esitykset\//);
    const bill={eduskuntatunnus:{fi:item.he_id},nimeke:{fi:item.he_id},asiasanat:{fi:[]},laadintapvm:{fi:'2025-01-01'},
      euViittaukset:{fi:item.references.map(eduskuntatunnus=>({eduskuntatunnus}))}};
    const text=item.expected_origin ? item.evidence : 'Esityksessä mainitaan EU-asetus 2023/2131. ' + item.evidence;
    const result=classifyEu(bill,text);
    assert.equal(result.eu_origin,item.expected_origin,item.he_id);
    if(item.expected_origin) assert.equal(result.evidence,item.evidence,item.he_id);
    const celex=[...new Set((result.eu_references??[]).map(ref=>{
      const url=eurLex(ref);
      return url && new URL(url).searchParams.get('uri').replace('CELEX:','');
    }).filter(Boolean))].sort();
    assert.deepEqual(celex,item.expected_eurlex.slice().sort(),item.he_id);
  }
  const regulation={eduskuntatunnus:{fi:'HE 1/2025 vp'},nimeke:{fi:'Asetuksen täytäntöönpano'},asiasanat:{fi:[]},antaja:{fi:'Ministeriö'},laadintapvm:{fi:'2025-01-01'}};
  assert.equal(classifyEu(regulation,'Esityksellä pannaan täytäntöön Euroopan unionin asetus 2024/1234.').eu_origin,true);
  assert.equal(classifyEu(regulation,'Esityksellä täydennetään Euroopan parlamentin ja neuvoston asetusta (EU) 2024/1234.').eu_origin,true);
});

test('PeVL operative wording separates conditional procedure from an ordinary opinion with incidental constitutional citation',()=>{
  const heading='VALIOKUNNAN PÄÄTÖSESITYS\n';
  const cases=[
    ['PeVL 90/2026 vp','Lakiehdotus voidaan käsitellä tavallisen lain säätämisjärjestyksessä vain, jos huomautukset otetaan huomioon.','CONSTITUTIONAL_CONFLICT'],
    ['PeVL 70/2026 vp','Lakiehdotus on käsiteltävä perustuslain 73 §:ssä säädetyssä järjestyksessä.','CONSTITUTIONAL_CONFLICT'],
    ['PeVL 89/2026 vp','Lakiehdotus voidaan käsitellä tavallisen lain säätämisjärjestyksessä perustuslain 73 §:n mukaisesti.','NO_REMARKS'],
    ['PeVL 67/2026 vp','Lakiehdotus voidaan käsitellä tavallisen lain säätämisjärjestyksessä.','RECOMMENDED_CHANGES']
  ];
  for(const [id,pon,s] of cases) {
    const text=s==='RECOMMENDED_CHANGES' ? 'Sääntelyä tulisi täsmentää.\n' : '';
    const result=classifyStatement(text+heading+pon);
    assert.equal(result.severity,s,id);
  }
});

test('curated Finlex baselines correspond to prior named amending acts or new provisions',()=>{
  const byAct=new Map(comparisons.map(x=>[x.act,x]));
  assert.equal(byAct.get('320/2024').version,'20210623');
  assert.equal(byAct.get('203/2025').version,'20221168');
  assert.equal(byAct.get('529/2025').version,'20240847');
  assert.ok(byAct.get('528/2025').sections.every(x=>x.type==='ADDED' && x.chapter==='3 a luku'));
  assert.ok(byAct.get('840/2023').sections.find(x=>x.label==='137 §').items.length===3);
});
