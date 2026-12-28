import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {diffWords, sections, parseXml, finlexXml, comparisons} from '../etl/pipelines/law-diffs.mjs';
import {diffMarkup} from '../law-diffs.js';

test('word diff reconstructs both texts and is deterministic',()=>{
  for (const [a,b] of [['','uusi'],['vanha',''],['Tämä laki on voimassa.','Tämä laki ei ole voimassa.'],['a\nb','a\nc']]) {
    const h = diffWords(a,b);
    assert.deepEqual(h,diffWords(a,b));
    assert.equal(h.filter(x=>x.type!=='insert').map(x=>x.text).join(''),a);
    assert.equal(h.filter(x=>x.type!=='delete').map(x=>x.text).join(''),b);
  }
});
test('XML extraction retains chapters, subsections and list items',()=>{
  const rows=sections('<akomaNtoso><body><chapter><num>3 luku</num><section><num>1 §</num><heading>Otsikko</heading><subsection><content><p>A &amp; B</p></content></subsection><subsection><paragraph><num>2)</num><content><p>Toinen</p></content></paragraph></subsection></section></chapter></body></akomaNtoso>');
  assert.equal(rows[0].chapter,'3 luku');
  assert.deepEqual(rows[0].subsections,[['A & B'],['2) Toinen']]);
  assert.throws(()=>parseXml('<a><b></a>'));
  assert.throws(()=>parseXml('<!DOCTYPE a><a/>'));
  assert.throws(()=>finlexXml('statute','../bad'));
});
test('viewer escapes source text in both modes',()=>{
  const h=diffWords('<old>','<new>');
  for(const mode of ['unified','side']) {
    const html=diffMarkup(h,mode);
    assert.ok(!html.includes('<old>') && !html.includes('<new>'));
    assert.ok(html.includes('<del') && html.includes('<ins'));
  }
});
test('published comparisons have valid links, baselines and changes',async()=>{
  const root=new URL('../data/lawmaking/diffs/',import.meta.url);
  const index=JSON.parse(await readFile(new URL('index.json',root),'utf8'));
  assert.deepEqual(Object.keys(index).sort(),[...new Set(comparisons.map(c=>c.matter))].sort());
  for(const [id,file] of Object.entries(index)) {
    const record=JSON.parse(await readFile(new URL(file,root),'utf8'));
    assert.equal(record.matter,id);
    assert.ok(record.sections.length);
    for(const s of record.sections) {
      assert.match(s.statute_id,/^\d+\/\d{4}$/);
      assert.match(s.source_before,/^https:\/\/opendata\.finlex\.fi\//);
      assert.match(s.source_after,/^https:\/\/opendata\.finlex\.fi\//);
      assert.ok(s.baseline);
      assert.ok(s.hunks.some(h=>h.type==='insert'||h.type==='delete'));
      if(s.change_type==='ADDED') assert.ok(s.hunks.every(h=>h.type==='insert'));
    }
  }
});
