import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { buildProjects, daysUntil, helsinkiDay, projectCode, proposalsFromHTML } from '../etl/pipelines/pre-parliament.mjs';
import { openConsultation, openRequests, preparationDays } from '../preparation-app.js';

test('Finnish dates and inclusive deadlines', () => {
  assert.equal(helsinkiDay(new Date('2026-12-23T23:30:00Z')), '2026-12-24');
  assert.equal(daysUntil('2027-01-01','2026-12-31'),1);
  assert.equal(preparationDays('invalid','2026-12-24'),null);
  const p = {consultation:{deadline:'2026-12-24'}};
  assert.equal(openConsultation(p,'2026-12-24'),true);
  assert.equal(openConsultation(p,'2026-12-25'),false);
});

test('public page data is parsed without executing scripts', () => {
  const stream = '1:["$",{"proposal":{"id":"abc","title":"A { B }","nested":{"x":1}}}]';
  const html = '<script>self.__next_f.push(' + JSON.stringify([1,stream]) + ')</script>';
  assert.deepEqual(proposalsFromHTML(html), [{id:'abc',title:'A { B }',nested:{x:1}}]);
  assert.equal(projectCode('https://tem.fi/hanke?tunnus=TEM080:00/2026'),'TEM080:00/2026');
});

test('links by project or case number and excludes expired or terminated requests', () => {
  const row = {kohde:{tunnus:'STM001:00/2026',tyyppi:'LAINSAADANTO',tila:'KAYNNISSA',
    nimi:{fi:'Hanke'},asettajaUuid:'m',aloitusPaiva:'2026-12-01',asianumerot:['VN/123/2026']},
    lainsaadanto:{heTiedot:{heNumerot:['HE 12/2026']}}};
  const c = {id:'abc',identifier_vahva:'VN/123/2026',scheduleValidityPeriod_endingDate:'2026-12-24T00:00:00Z'};
  const ministries = [{uuid:'m',nimi:{fi:'Ministeriö'}}];
  const [p] = buildProjects([row],ministries,[c],'2026-12-24');
  assert.equal(p.status,'SUBMITTED_TO_PARLIAMENT');
  assert.equal(p.linked_he_id,'HE 12/2026 vp');
  assert.equal(p.consultation.days_remaining,0);
  assert.equal(buildProjects([row],ministries,[c],'2026-12-25')[0].consultation,undefined);
  assert.equal(buildProjects([row],ministries,[{...c,terminatedAt:'2026-12-23'}],'2026-12-24')[0].consultation,undefined);
});

test('published snapshot has valid unique projects and official links', async () => {
  const data = JSON.parse(await readFile(new URL('../data/lawmaking/pre_parliament.json',import.meta.url),'utf8'));
  assert.ok(data.projects.length > 0);
  assert.equal(new Set(data.projects.map(p=>p.project_id)).size,data.projects.length);
  for (const p of data.projects) {
    assert.ok(p.title && p.ministry && p.project_id);
    assert.ok(p.hankeikkuna_url.startsWith('https://valtioneuvosto.fi/hanke?tunnus='));
    for (const request of p.consultations || (p.consultation ? [p.consultation] : [])) {
      assert.match(request.lausuntopalvelu_url,/^https:\/\/uusi\.lausuntopalvelu\.fi\/fi\/proposals\/[\da-f-]{36}$/u);
      assert.equal(daysUntil(request.deadline,data.date),request.days_remaining);
      assert.ok(request.days_remaining >= 0);
      assert.ok(!request.published || request.published <= data.date);
    }
  }
});

test('parallel consultations expire independently and publication follows Helsinki midnight', () => {
  const project = { kohde:{ tyyppi:'LAINSAADANTO',tila:'KAYNNISSA',tunnus:'TEM080:00/2026',nimi:{fi:'Hanke'} } };
  const a = { id:'a',link_to_project:'TEM080%3A00%2F2026',publishedAt:'2026-12-23T22:15:00Z',scheduleValidityPeriod_endingDate:'2026-12-24' };
  const b = { ...a,id:'b',scheduleValidityPeriod_closingDate:'2026-12-28' };
  const [p] = buildProjects([project],[],[b,a,a,{...b,id:'c',publishedAt:'2026-12-24T22:15:00Z'}],'2026-12-24');
  assert.equal(p.consultation.deadline,'2026-12-24');
  assert.equal(p.consultations.length,2);
  assert.equal(openConsultation(p,'2026-12-23'),false);
  assert.deepEqual(openRequests(p,'2026-12-25').map(c=>c.deadline),['2026-12-28']);
  assert.equal(openConsultation(p,'2026-12-29'),false);
});
