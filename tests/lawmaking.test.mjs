import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { collectRecords } from '../etl/pipelines/lawmaking-source.mjs';
import { collectInitiatives } from '../etl/pipelines/lawmaking-extra.mjs';
import { buildInitiatives } from '../etl/pipelines/initiatives.mjs';
import { classifyStatement, citedSections, pdf } from '../etl/pipelines/pevl.mjs';
import { buildExperts, parseExpert, linkDonorStatements, expertCategory } from '../etl/pipelines/experts.mjs';
import { buildEurope, classifyEu, eurLex } from '../etl/pipelines/eu-matters.mjs';

const read = file => JSON.parse(readFileSync(new URL('../' + file + '.json', import.meta.url), 'utf8'));
const snapshot = name => read('data/lawmaking/' + name);
const heading = '\nVALIOKUNNAN PÄÄTÖSESITYS\n';
const ordinary = 'Lakiehdotus voidaan käsitellä tavallisen lain säätämisjärjestyksessä';

test('the first operative clause determines conditions, including the XML fallback', () => {
  const historical = 'Aiempi esitys voitiin hyväksyä vain, jos perustuslain 73 §:ää noudatetaan.';
  const plain = classifyStatement(historical + heading + ordinary + '.\nHelsingissä 5.5.\nERIÄVÄ MIELIPIDE' + heading + 'vain, jos');
  assert.equal(plain.ponsi_excerpt, ordinary + '.');
  assert.equal(plain.severity, 'NO_REMARKS');
  assert.equal(classifyStatement(heading + ordinary + ' vain, jos ehto täyttyy.').severity, 'CONSTITUTIONAL_CONFLICT');
  assert.equal(classifyStatement('', '<a:PaatosToimenpide><p>perustuslain 73 §</p></a:PaatosToimenpide>').severity, 'CONSTITUTIONAL_CONFLICT');
  assert.equal(classifyStatement(historical).severity, 'UNCLASSIFIED');
  const advice = 'Säännöstä on syytä täsmentää.';
  assert.equal(classifyStatement(advice + heading + ordinary).recommendation, advice);
  assert.equal(classifyStatement('Sitä ei ole syytä muuttaa.' + heading + ordinary).severity, 'NO_REMARKS');
  assert.deepEqual(citedSections('perustuslain 19 ja 6 §, perustuslain 19 §, muun lain 9 §'), ['6 §','19 §']);
  assert.throws(() => pdf('../evil'));
});

test('published PeVL assessments agree with at least 95% of the 30 reviewed statements', () => {
  const fixtures = read('etl/tests/pevl_fixtures');
  const { assessments } = snapshot('pevl_monitor');
  assert.equal(new Set(fixtures.map(x => x.pevl_id)).size, 30);
  const known = new Map(assessments.map(x => [x.pevl_id,x]));
  for (const row of fixtures) {
    const found = known.get(row.pevl_id);
    assert.ok(found?.he_id.startsWith('HE ') && found.ministry && found.ponsi_excerpt, row.pevl_id);
    assert.match(found.document_url, /^https:\/\/api\.eduskunta\.fi\/.*\/pdf$/u);
  }
  assert.ok(fixtures.filter(x => known.get(x.pevl_id).severity === x.severity).length / fixtures.length >= .95);
});

test('Eduskunta pagination checks completeness and never fetches statement bodies for AL', async () => {
  const page = id => ({ searchMetadata: { totalResultCount: 2 }, results: [{ id, asiakirja: { edktunnus: id } }] });
  const result = await collectRecords('AL', 2025, async path => {
    const q = JSON.parse(new URL(path, 'https://example.test/').searchParams.get('q'));
    assert.equal(q.fields.list.includes('fullText'), false);
    return page('id' + q.startFromIndex);
  });
  assert.deepEqual(result.map(r => r.edktunnus), ['id0','id1']);
  await assert.rejects(collectRecords('AL', 2025, async () => page('duplicate')), /duplicate/);
  await assert.rejects(collectRecords('AL', 2025, async () => ({ ...page('a'), results: [] })), /Incomplete/);
});

const title = 'HE 1/2025 vp PeV 01.04.2025 ';
const org = 'Esimerkki ry';
const id = '0112038-9';
test('committee titles preserve the source label and separate names, ranks and organizations', () => {
  const label = 'ylijohtaja, hallitusneuvos Maija  Mäki, oikeusministeriö';
  const parsed = parseExpert(title + label + ' Asiantuntijalausunto');
  assert.equal(parsed.expert_name, 'Maija Mäki');
  assert.equal(parsed.label, label);
  assert.equal(parsed.organization, 'oikeusministeriö');
  assert.equal(parseExpert(title + 'Helsingin yliopisto, oikeustieteellinen tiedekunta').expert_name, undefined);
  assert.equal(parseExpert(title + 'Suomen Pankki').organization, 'Suomen Pankki');
  assert.equal(parseExpert(title.replace('PeV','SuVtJ') + org).committee_code, 'SuV');
  assert.equal(expertCategory('Helsingin yliopisto'), 'research');
  assert.equal(expertCategory('Akava ry'), 'union');
  assert.equal(expertCategory('HUS-yhtymä'), 'municipal');
  assert.equal(expertCategory('Luonnonvarakeskus'), 'research');
  assert.equal(expertCategory('valtiovarainministeriö'), 'public');
});

test('only unique register matches count and missing attachments and committees are excluded', () => {
  const doc = { nimeketeksti: title + org, liiteSaatavilla: true, edktunnus: 'EDK-2025-AK-5',
    vireilletuloEduskuntatunnus: 'HE 1/2025 vp', laadintapvm: '2025-04-01' };
  const registry = [{ actor: 'ESIMERKKI RY', companyId: id }];
  const { overview, years } = buildExperts([doc, { liiteSaatavilla: false }, { ...doc, nimeketeksti: 'Lisäselvitys' }],registry);
  assert.deepEqual(overview.excluded,{ noPdf: 1, noCommittee: 1 });
  assert.equal(overview.byCommittee.PeV.registered, 1);
  assert.equal(years[2025][0].y_tunnus, id);
  const ambiguous = buildExperts([doc], [...registry, { actor: org, companyId: '0000000-0' }]);
  assert.equal(ambiguous.overview.byCommittee.PeV.registered, 0);
});

test('donor badges require an active committee assignment on the statement date', () => {
  const donations = [{ candidateKey: 'person', id, hearing: { url: 'old' } }];
  const candidates = [{ key: 'person', mpId: 5 }];
  const profiles = { 5: { committees: [{ id: 'PEV01', from: '2025-04-01', to: '2025-06-01' }] } };
  const lookup = date => linkDonorStatements(donations, candidates, profiles,
    [{ committee_code: 'PeV', date, y_tunnus: id, statement_url: 'pdf' }])[0].hearing;
  assert.equal(lookup('2025-04-01').url,'pdf');
  assert.equal(lookup('2025-03-31'),undefined);
  assert.equal(lookup('2025-06-01'),undefined);
});

test('committee and matter totals reconcile against all published statement PDFs', () => {
  const { byMatter, byCommittee } = snapshot('committee_experts');
  const years = new Set(Object.values(byMatter).flatMap(m => m.years));
  const rows = [...years].flatMap(year => snapshot('experts-' + year).rows);
  assert.ok(rows.length);
  assert.equal(new Set(rows.map(r => r.statement_url)).size,rows.length);
  for (const r of rows) {
    assert.match(r.statement_url, /^https:\/\/api\.eduskunta\.fi\/api\/v1\/asiakirjat\/edktunnus\/EDK-\d{4}-AK-\d+\/pdf$/u);
    assert.equal(!!r.y_tunnus,r.is_registered_lobbyist);
  }
  for (const [name, group] of Map.groupBy(rows,r => r.committee_code)) {
    assert.equal(byCommittee[name].total,group.length);
    assert.equal(byCommittee[name].registered,group.filter(r => r.y_tunnus).length);
    assert.equal(byCommittee[name].registered_lobbyist_share_pct,100*group.filter(r=>r.y_tunnus).length/group.length);
  }
  for (const [name, group] of Map.groupBy(rows,r => r.matter_id)) {
    assert.equal(byMatter[name].count,group.length);
    assert.equal(byMatter[name].registered_lobbyist_share_pct,100*group.filter(r=>r.y_tunnus).length/group.length);
    assert.ok(byMatter[name].top_invited_orgs.length<=5);
    for (const top of byMatter[name].top_invited_orgs) {
      assert.ok(top.name && top.count>0 && top.count<=group.length);
      if (top.id) assert.equal(top.count,group.filter(r=>r.y_tunnus===top.id).length);
    }
    assert.deepEqual(byMatter[name].years,[...new Set(group.map(r => r.date.slice(0,4)))]);
  }
});

test('EU references and transposition evidence are distinct and Grand Committee links can be indirect', () => {
  assert.match(eurLex('D / Direktiivi 2006/112/EY'),/32006L0112$/);
  assert.match(eurLex('A / Asetus 1300/2014'),/32014R1300$/);
  assert.match(eurLex('A / Asetus 2018/1999'),/32018R1999$/);
  assert.match(eurLex('D / Direktiivi 92/43/ETY'),/31992L0043$/);
  assert.match(eurLex('Asetus (EU) 2023/10'),/32023R0010$/);
  assert.match(eurLex('direktiivin (EU) 2022/2555'),/32022L2555$/);
  assert.match(eurLex('asetuksen (EU) N:o 910/2014'),/32014R0910$/);
  assert.equal(eurLex('COM/2024/11 final'),null);
  const bill = { eduskuntatunnus: { fi:'HE 3/2024 vp' }, nimeke:{ fi:'Esitys' }, laadintapvm:{ fi:'2024-01-01' } };
  assert.equal(classifyEu(bill),null);
  assert.equal(classifyEu(bill,'Direktiivi (EU) 2022/31 mainitaan.').eu_origin,false);
  assert.equal(classifyEu(bill,'Esityksellä pannaan täytäntöön direktiivi.').eu_origin,true);
  assert.equal(classifyEu(bill,'Direktiivin täytäntöönpano ei edellytä lainsäädäntömuutoksia.').eu_origin,false);
  assert.equal(classifyEu(bill,'Aiempi direktiivi on pantu täytäntöön vuonna 2021.').eu_origin,false);
  assert.equal(classifyEu(bill,'Esitys.\nPERUSTELUT\nEsityksen tarkoituksena on panna kansallisesti täytäntöön direktiivi.').eu_origin,true);
  const article = classifyEu(bill,'Esitys.\nPERUSTELUT\nDirektiivin (EU) 2022/2555 tausta. Momentilla pantaisiin täytäntöön NIS 2 direktiivin 28 artikla.');
  assert.equal(article.eu_origin,true);
  assert.match(article.evidence,/Momentilla/);
  assert.ok(article.reference_note);
  assert.equal(classifyEu(bill,'Direktiivi mainitaan.\nPERUSTELUT\nAiemmalla lailla pannaan täytäntöön direktiivi.').eu_origin,false);
  const edktunnus = 'EDK-2024-AK-25';
  const matter = { ...bill, eduskuntatunnus: { fi:'U 1/2024 vp' }, kasittelyt:{ fi:[] }, keskeisetAsiakirjat:{ fi:[{ edktunnus }] } };
  const { cases } = buildEurope([matter],[{ edktunnus, fullText:heading+'Kanta.' }],[],[]);
  assert.equal(cases[0].decisions[0].text,'Kanta.');
});

test('EU implementation signals cover reviewed directive bills and avoid incidental mentions', () => {
  const { directiveImplementation, otherMention } = read('etl/tests/eu_fixtures');
  const { tags,links } = snapshot('eu_matters');
  const flagged = new Set(tags.filter(t => t.eu_origin && t.evidence).map(t => t.he_id));
  assert.ok(directiveImplementation.filter(id => flagged.has(id)).length / directiveImplementation.length >= .9);
  assert.deepEqual(otherMention.filter(id => flagged.has(id)), []);
  const eurojust = tags.find(t=>t.he_id==='HE 52/2025 vp');
  assert.ok(eurojust.reference_note);
  assert.ok(eurojust.eu_references.some(ref=>links[ref]?.endsWith('32023L2123')));
  assert.ok(!eurojust.eu_references.some(ref=>links[ref]?.endsWith('32023L2131')));
  for (const tag of tags) {
    const urls = tag.eu_references.map(ref=>links[ref]).filter(Boolean);
    assert.equal(new Set(urls).size,urls.length);
  }
});

test('initiative pagination keeps qualifying totals and computes dates only from available daily counts', async () => {
  const rows = await collectInitiatives(async path => {
    if (path.includes('offset=0&')) return Array.from({ length:50 }, (_,i) => ({
      id:'https://example.test/'+i, name:{ fi:'A'+i }, startDate:'2025-02-01', totalSupportCount:50000
    }));
    if (path.includes('offset=50&')) return [{ id:'/51',totalSupportCount:49999 }];
    return path.endsWith('/0') ? [] : [{ d:'2025-02-02', n:30000 }, { d:'2025-02-01', n:20000 }];
  });
  assert.equal(rows.length,50);
  assert.equal(rows[1].reached,'2025-02-02');
  assert.equal(rows[0].reached,undefined);
  const matter = { eduskuntatunnus:{ fi:'KAA 1/2025 vp' }, nimeke:{ fi:'Kansalaisaloite: A0' },
    laadintapvm:{ fi:'2025-03-01' }, kasittelyt:{ fi:[{ yleinenkasittelyvaihetunnus:'ILMVK',tapahtumapvm:'2025-03-03' }] } };
  const result = buildInitiatives(rows,[matter],{},'2025-03-10').rows;
  assert.equal(result[0].days_to_50k,null);
  assert.equal(result[0].days_in_committee,7);
  assert.equal(result[0].total_parliament_days,9);
  assert.equal(result[0].party_vote_breakdown,undefined);
  assert.equal(result[1].days_to_50k,1);
});

test('all parliamentary initiatives have distinct origins and documented threshold dates', () => {
  const { rows, unmatched } = snapshot('citizens_initiatives');
  assert.deepEqual(unmatched,[]);
  const linked = rows.filter(r=>r.kaa_id);
  assert.ok(linked.length>=24);
  assert.equal(new Set(linked.map(r=>r.initiative_id)).size,linked.length);
  assert.equal(new Set(linked.map(r=>r.kaa_id)).size,linked.length);
  for (const r of linked) {
    assert.ok(r.reached >= r.launched_date && r.reached <= r.sent_to_parliament_date,r.kaa_id);
    assert.equal((Date.parse(r.reached)-Date.parse(r.launched_date))/86400000,r.days_to_50k);
  }
  const source = { id:'14459',start:'2024-12-06',count:51707 };
  const { rows:[reported,official,other] } = buildInitiatives([source,{...source,reached:'2024-12-10'},
    {...source,start:'2024-12-07'}],[],{},'2025-01-01');
  assert.equal(reported.days_to_50k,3);
  assert.match(reported.threshold_url,/yle\.fi/);
  assert.equal(official.days_to_50k,4);
  assert.equal(official.threshold_url,undefined);
  assert.equal(other.days_to_50k,null);
});

test('initiative support can correspond to either side of the final roll call', () => {
  const { rows } = snapshot('citizens_initiatives');
  assert.equal(rows.find(r => r.kaa_id==='KAA 3/2025 vp').support_choice,'ei');
  assert.equal(rows.find(r => r.kaa_id==='KAA 6/2023 vp').support_choice,'jaa');
  for (const r of rows.filter(r => r.kaa_id)) {
    assert.ok(r.support_count >= 50000 && r.sent_to_parliament_date >= r.launched_date);
    assert.equal(r.days_to_50k !== null,!!r.reached);
    if (r.party_vote_breakdown) assert.ok(Object.keys(r.party_vote_breakdown).length && r.vote_id);
  }
});

test('only final initiative ballots count and duplicate titles stay unresolved', () => {
  const id = 'KAA 1/2025 vp', date = '2025-03-19';
  const matter = {
    eduskuntatunnus:{ fi:id }, nimeke:{ fi:'Aloite' }, laadintapvm:{ fi:'2025-03-01' },
    paattymispvm:{ fi:date }, kokonaispaatosnimi:{ fi:'Hylätty' }, kasittelyt:{ fi:[] }
  };
  const campaign = { id:'1', title:'Aloite', start:'2024-06-01', count:51000 };
  const vote = { id:'vote', date, document:id, question:'Kansalaisaloitteen hylkääminen JAA / hyväksyminen EI' };
  const parliament = {
    votes:[{ ...vote,id:'amendment',isAmendment:true }, { ...vote,id:'other',date:'2025-03-18' }, vote],
    ballots:['yes','no','no','abstain','absent'].map((choice,i)=>['vote',i,'group',choice])
  };
  const [row] = buildInitiatives([campaign],[matter],parliament,date).rows;
  assert.equal(row.support_choice,'ei');
  assert.deepEqual(row.party_vote_breakdown.group,{ jaa:1,ei:2,tyhjaa:1,poissa:1 });
  assert.equal(row.days_in_committee,null);
  assert.deepEqual(buildInitiatives([campaign,{ ...campaign,id:'2' }],[matter],parliament,date).unmatched,[id]);
});
