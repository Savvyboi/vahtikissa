const actorKey = value => String(value ?? '').normalize('NFC').trim().replace(/\s+/gu, ' ').toLocaleLowerCase('fi')
  .replace(/\s+r\.?p\.?$/u, ' rp').replace(/\s+r\.?y\.?$/u, ' ry');

const partyRegister = 'https://vaalit.fi/rekisteroidyt-puolueet';
const parliamentaryRegister = 'https://www.eduskunta.fi/kansanedustajat-ja-toimielimet/eduskuntaryhmat/eduskuntaryhmarekisteri';
const euGroups = 'https://www.europarl.europa.eu/about-parliament/en/organisation-and-rules/organisation/political-groups';
const centreDistricts = 'https://keskusta.fi/yhteystiedot/piiritoimistot/';
const coalitionDistricts = 'https://www.kokoomus.fi/kokoomus-alueellasi/';

const verifiedActors = new Map([
  ...['Kansallinen Kokoomus r.p.', 'Suomen Keskusta r.p.', 'Perussuomalaiset r.p.'].map(name => [name, 'party', partyRegister]),
  ...[
    'Kokoomuksen eduskuntaryhmä', 'Kansallisen kokoomuksen eduskuntaryhmä', 'Keskustan eduskuntaryhmä', 'Perussuomalaisten eduskuntaryhmä',
    'Sosialidemokraattinen eduskuntaryhmä', 'Kristillisdemokraattinen eduskuntaryhmä', 'Kristillisdemokraattinen eduskuntaryhmä/Kristdemokratiska riksdagsgruppen',
    'Vasemmistoliiton eduskuntaryhmä', 'Vihreä eduskuntaryhmä', 'Ruotsalainen eduskuntaryhmä'
  ].map(name => [name, 'parliamentary-group', parliamentaryRegister]),
  ...['Renew Europe -parlamenttiryhmä', 'Renew Europe Group', 'Euroopan parlamentin S&D-ryhmä', 'Euroopan kansanpuolueen parlamenttiryhmä'].map(name => [name, 'parliamentary-group', euGroups]),
  ...['Kainuun', 'Uudenmaan', 'Pohjois-Pohjanmaan', 'Keski-Pohjanmaan'].map(district => [`Keskustan ${district} piiri ry`, 'party', centreDistricts]),
  ...['Pirkanmaan', 'Satakunnan', 'Pohjanmaan', 'Kainuun', 'Helsingin'].map(district => [`${district} Kokoomus ry`, 'party', coalitionDistricts]),
  ['Pirkanmaan sosialidemokraattinen piirijärjestö ry', 'party', 'https://www.sdp.fi/ota-yhteytta/yhteystiedot/piiritoimistot/'],
  ['Perussuomalaisten Uudenmaan piiri ry', 'party', 'https://uusimaa.perussuomalaiset.fi/hallitus/'],
  ['SDP Uusimaa', 'party', 'https://uusimaa.sdp.fi/yhteystiedot/'],
  ['Akava ry', 'union', 'https://akava.fi/akava-2/organisaatio/'],
  ['Insinööriliitto IL ry', 'union', 'https://www.ilry.fi/tietoa-insinooriliitosta/insinooriliitto/paatoksenteko/insinooriliiton-saannot/'],
  ['Ammattiliitto Pro ry', 'union', 'https://proliitto.fi/fi/tietosuojaseloste'],
  ['Suomen Ammattiliittojen Keskusjärjestö SAK ry', 'union', 'https://www.sak.fi/tietoa-saksta/tama-on-sak/saannot/'],
  ['Pia Viitanen', 'politician', 'https://www.eduskunta.fi/kansanedustajat-ja-toimielimet/kansanedustajat/511/tyo-eduskunnassa'],
  ['Arto Satonen', 'politician', 'https://www.eduskunta.fi/kansanedustajat-ja-toimielimet/kansanedustajat/784/tyo-eduskunnassa'],
  ['Jari Myllykoski', 'politician', 'https://www.eduskunta.fi/fi/kansanedustajat-ja-toimielimet/kansanedustajat/1154']
].map(([name, type, evidenceUrl]) => [actorKey(name), { type, evidenceUrl }]));

const publicTypes = new Set(['party', 'politician', 'union', 'organisation']);

export function classifyAdFunding({ payerName, sponsorName, sponsorDisclosed, reportedPayerType, reportedSponsorType, noticeUrl }) {
  const payer = actorKey(payerName);
  if (!payer && sponsorDisclosed === false) return { role: 'advertiser', type: 'unclassified', evidenceUrl: null };
  const actor = verifiedActors.get(payer || actorKey(sponsorName));
  const reported = !payer ? reportedSponsorType
    : reportedPayerType || (payer === actorKey(sponsorName) ? reportedSponsorType : null);
  const reportedType = publicTypes.has(reported) ? reported : null;
  return {
    role: payer ? 'payer' : 'sponsor',
    type: actor?.type ?? reportedType ?? 'unclassified',
    evidenceUrl: actor?.evidenceUrl ?? (reportedType ? noticeUrl : null) ?? null
  };
}
