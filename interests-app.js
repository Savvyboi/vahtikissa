import { escapeHTML as e, fetchJSONWithTimeout, formatDate, localized } from './app-utils.js';
import { partyCode } from './civic-ui.js';

let interestsPromise;
const loadInterests = () => interestsPromise ||= fetchJSONWithTimeout('./data/finance/mp-interests.json').catch(error => {
  interestsPromise = null;
  throw error;
});

const translations = {
  title: ['Valiokunnat', 'Utskott', 'Committees'],
  lead: ['Valitse valiokunta ja tarkastele jäseniä, varajäseniä ja ilmoitettuja toimialayhteyksiä.',
    'Välj ett utskott och se ledamöter, ersättare och anmälda branschkopplingar.',
    'Choose a committee to view members, substitutes and declared sector links.'],
  selector: ['Valitse valiokunta', 'Välj utskott', 'Select a committee'],
  snapshot: ['Kokoonpano lähdeaineistossa', 'Sammansättning i källmaterialet', 'Membership in source data'],
  member: ['Edustaja', 'Ledamot', 'MP'],
  role: ['Tehtävä', 'Uppdrag', 'Role'],
  since: ['Alkaen', 'Från', 'Since'],
  links: ['Toimialayhteydet', 'Branschkopplingar', 'Sector links'],
  possible: ['Mahdollinen toimialayhteys', 'Möjlig branschkoppling', 'Potential sector link'],
  notice: ['Merkintä yhdistää ilmoitetun tehtävän alan valiokunnan käsittelyalaan. Mukana ovat vain aineistossa tunnistetut yhteydet.',
    'Markeringen visar att ett anmält uppdrag har en branschkoppling till utskottets ansvarsområde. Endast kopplingar som identifierats i materialet visas.',
    'A marker links the sector of a declared role to the committee’s remit. It covers the links identified in the data.'],
  committeeSource: ['Eduskunnan valiokunnat ja niiden tehtävät', 'Riksdagens utskott och deras uppgifter', 'Parliament’s committees and their remits'],
  disclosureSource: ['Avaa virallinen ilmoitus Eduskunnassa', 'Öppna den officiella anmälan hos riksdagen', 'Open the official declaration at Parliament'],
  declarations: ['Sidonnaisuusilmoitus', 'Bindningsanmälan', 'Declaration of interests'],
  income: ['Tuloilmoitus', 'Inkomstanmälan', 'Income declaration'],
  available: ['Aineisto tarkistettu', 'Materialet kontrollerat', 'Source data retrieved'],
  registry: ['Toimiala Avoimuusrekisterissä', 'Bransch i Öppenhetsregistret', 'Sector in the Transparency Register'],
  sourceTerm: ['Ilmoituksessa', 'I anmälan', 'In the declaration'],
  category_corporate: ['Yritykset ja yksityiset tehtävät', 'Företag och privata uppdrag', 'Companies and private roles'],
  category_municipal: ['Kunnat ja hyvinvointialueet', 'Kommuner och välfärdsområden', 'Municipalities and wellbeing services counties'],
  category_ngo: ['Yhdistykset ja säätiöt', 'Föreningar och stiftelser', 'Associations and foundations'],
  category_holdings: ['Omistukset', 'Ägande', 'Holdings'],
  category_debts: ['Velat ja vastuut', 'Skulder och åtaganden', 'Debts and liabilities'],
  category_other: ['Muut ilmoitetut tehtävät ja sidonnaisuudet', 'Andra anmälda uppdrag och bindningar', 'Other declared roles and interests'],
  category_income: ['Ilmoitetut tulot', 'Anmälda inkomster', 'Declared income'],
  empty: ['Tässä aineistossa ei ole julkaistuja ilmoitusrivejä.', 'Det finns inga publicerade anmälningsrader i materialet.', 'This dataset has no published declaration entries.'],
  loading: ['Ladataan tietoja…', 'Laddar uppgifter…', 'Loading records…'],
  failed: ['Tietoja ei voitu ladata.', 'Uppgifterna kunde inte laddas.', 'Could not load the records.'],
  retry: ['Yritä uudelleen', 'Försök igen', 'Try again']
};
const translator = lang => key => translations[key][lang === 'sv' ? 1 : lang === 'en' ? 2 : 0];
const sourceLanguage = (lang, value) => lang === 'sv' && value?.sv ? 'sv' : 'fi';
const locale = lang => lang === 'sv' ? 'sv-FI' : lang === 'en' ? 'en-GB' : 'fi-FI';
const day = (value, lang) => e(formatDate(value, locale(lang)));
const local = (value, lang) => e(localized(value, lang));
const route = (page, id) => `#/${page}/${encodeURIComponent(id)}`;
const eduskuntaUrl = (url, fallback) => typeof url === 'string' && url.startsWith('https://www.eduskunta.fi/') ? url : fallback;
const categoryOrder = ['corporate', 'municipal', 'ngo', 'holdings', 'debts', 'other', 'income'];
const roleOrder = ['Puheenjohtaja', 'Ensimmäinen varapuheenjohtaja', 'Toinen varapuheenjohtaja', 'Varapuheenjohtaja', 'Jäsen', 'Lisäjäsen', 'Varajäsen'];
const roleEnglish = ['Chair', 'First Vice Chair', 'Second Vice Chair', 'Vice Chair', 'Member', 'Additional member', 'Substitute'];
const roleRank = role => {
  const index = roleOrder.indexOf(role?.fi);
  return index < 0 ? roleOrder.length : index;
};

function showFailure(root, t, retry) {
  root.setAttribute('aria-busy', 'false');
  root.innerHTML = `<div class="interests-load"><p role="alert">${t('failed')}</p><button type="button">${t('retry')}</button></div>`;
  root.querySelector('button').addEventListener('click', retry, { once: true });
}

function profileEntry(entry, committees, data, lang, t) {
  const badges = (entry.overlaps || []).map(overlap => {
    const committee = committees.get(overlap.committeeId);
    if (!committee) return '';
    const link = `#/valiokunnat?committee=${encodeURIComponent(committee.id)}`;
    const domain = local(data.domains[overlap.domain], lang);
    const evidence = overlap.evidenceSource === 'registerIndustry' ? t('registry') : t('sourceTerm');
    return `<li><a class="interests-badge" href="${e(link)}">${t('possible')} · ${local(committee.name, lang)}</a>
      <small>${domain} · ${evidence} <q lang="fi">${e(overlap.evidence)}</q></small></li>`;
  }).join('');
  const identity = entry.organization && entry.role ? `<strong lang="fi">${e(entry.organization)} · ${e(entry.role)}</strong>` : '';
  return `<li class="interests-entry">
    ${identity}
    ${entry.sourceCategory.fi ? `<small lang="${sourceLanguage(lang, entry.sourceCategory)}">${local(entry.sourceCategory, lang)}</small>` : ''}
    <p lang="${sourceLanguage(lang, entry.description)}">${local(entry.description, lang)}</p>
    ${entry.businessId ? `<small>Y-tunnus ${e(entry.businessId)}</small>` : ''}
    ${badges ? `<ul class="interests-evidence">${badges}</ul>` : ''}
  </li>`;
}

export async function mountInterestsProfile(root, { lang = 'fi', current = () => true, id }) {
  if (!root || !current()) return;
  const t = translator(lang);
  root.setAttribute('aria-busy', 'true');
  root.innerHTML = `<p role="status">${t('loading')}</p>`;
  try {
    const data = await loadInterests();
    if (!current()) return;
    const profile = data.members[String(id)];
    if (!profile) {
      root.innerHTML = `<p>${t('empty')}</p>`;
      return;
    }
    const committees = new Map(data.committees.map(committee => [committee.id, committee]));
    const categories = categoryOrder.map(key => {
      const entries = profile.entries.filter(entry => entry.category === key);
      if (!entries.length) return '';
      return `<details class="interests-category"${entries.some(entry => entry.overlaps?.length) ? ' open' : ''}>
        <summary>${t(`category_${key}`)} <span>(${entries.length})</span></summary>
        <ul>${entries.map(entry => profileEntry(entry, committees, data, lang, t)).join('')}</ul>
      </details>`;
    }).join('');
    const sourceUrl = eduskuntaUrl(profile.sourceUrl, data.metadata.committeeUrl);
    const coverage = [profile.interestYear && `${t('declarations')} ${profile.interestYear}`, profile.incomeYear && `${t('income')} ${profile.incomeYear}`]
      .filter(Boolean).join(' · ');
    root.innerHTML = `<div class="interests-profile">
      ${coverage ? `<p>${e(coverage)}</p>` : ''}
      <p><a href="${e(sourceUrl)}" rel="noreferrer" target="_blank">${t('disclosureSource')} ↗</a></p>
      ${categories || `<p>${t('empty')}</p>`}
      ${profile.entries.some(entry => entry.overlaps?.length) ? `<p class="interests-note">${t('notice')}</p>` : ''}
      ${data.metadata.interestsAsOf ? `<p class="interests-note">${t('available')} ${day(data.metadata.interestsAsOf, lang)}</p>` : ''}
    </div>`;
  } catch {
    if (current()) showFailure(root, t, () => mountInterestsProfile(root, { lang, current, id }));
  } finally {
    if (current()) root.setAttribute('aria-busy', 'false');
  }
}

function memberRows(committee, members, lang, t) {
  return committee.members.map(seat => {
    const member = members.get(String(seat.id));
    const name = member ? [member.firstName, member.lastName].filter(Boolean).join(' ') : seat.id;
    return { seat, member, name };
  }).sort((a, b) => roleRank(a.seat.role) - roleRank(b.seat.role)
    || (a.member?.lastName || a.name).localeCompare(b.member?.lastName || b.name, lang)
    || a.name.localeCompare(b.name, lang)).map(({ seat, member, name }) => {
    const role = lang === 'en' && roleEnglish[roleRank(seat.role)] || localized(seat.role, lang);
    return `<tr>
      <th scope="row"><a href="${e(route('members', seat.id))}">${e(name)}</a>${member?.party ? `<small>${e(partyCode(member.party))}</small>` : ''}</th>
      <td>${e(role)}<small>${t('since')} ${day(seat.from, lang)}</small></td>
      <td>${seat.overlapCount ? `<a class="interests-badge" href="${e(route('members', seat.id))}?section=interests">${t('possible')} <span>(${seat.overlapCount})</span></a>` : '<span aria-hidden="true">—</span>'}</td>
    </tr>`;
  }).join('');
}

export async function renderCommittees(root, { lang = 'fi', current = () => true, members = [], params } = {}) {
  if (!current()) return;
  const t = translator(lang);
  root.innerHTML = `<div class="page interests-directory"><h1>${t('title')}</h1><p role="status">${t('loading')}</p></div>`;
  root.setAttribute('aria-busy', 'true');
  try {
    const data = await loadInterests();
    if (!current()) return;
    const byId = new Map(members.map(member => [String(member.id), member]));
    const requested = params?.get?.('committee');
    const committees = [...data.committees].sort((a, b) => localized(a.name, lang).localeCompare(localized(b.name, lang), lang));
    if (!committees.length) {
      root.innerHTML = `<div class="page interests-directory"><h1>${t('title')}</h1><p>${t('empty')}</p></div>`;
      return;
    }
    root.innerHTML = `<div class="page interests-directory">
      <div class="page-head"><div><h1>${t('title')}</h1><p class="lead">${t('lead')}</p></div></div>
      <p><a href="#/valiokunnat/asiantuntijat" lang="fi">Valiokuntien asiantuntijalausunnot →</a></p>
      <label class="filter-control"><span>${t('selector')}</span>
        <select data-committee-selector>${committees.map(committee => `<option value="${e(committee.id)}"${committee.id === requested ? ' selected' : ''}>${local(committee.name, lang)}</option>`).join('')}</select>
      </label>
      <p class="interests-note">${t('notice')}</p>
      <div data-committee-roster></div>
      <p class="interests-note">${t('snapshot')} ${day(data.metadata.committeeAsOf, lang)} · <a href="${e(eduskuntaUrl(data.metadata.committeeUrl, 'https://www.eduskunta.fi/fi/kansanedustajat-ja-toimielimet/valiokunnat'))}" target="_blank" rel="noreferrer">${t('committeeSource')} ↗</a></p>
    </div>`;
    const selector = root.querySelector('[data-committee-selector]');
    const roster = root.querySelector('[data-committee-roster]');
    const draw = () => {
      const committee = committees.find(item => item.id === selector.value) || committees[0];
      roster.innerHTML = `<div class="interests-roster-table"><table>
        <caption lang="${sourceLanguage(lang, committee.name)}">${local(committee.name, lang)}</caption>
        <thead><tr><th scope="col">${t('member')}</th><th scope="col">${t('role')}</th><th scope="col">${t('links')}</th></tr></thead>
        <tbody>${memberRows(committee, byId, lang, t)}</tbody>
      </table></div>`;
    };
    selector.addEventListener('change', () => {
      draw();
      const query = new URLSearchParams(location.hash.split('?')[1]);
      query.set('committee', selector.value);
      history.replaceState(history.state, '', `#/valiokunnat?${query}`);
    });
    draw();
  } catch {
    if (current()) {
      root.innerHTML = `<div class="page interests-directory"><h1>${t('title')}</h1><div data-committee-error></div></div>`;
      showFailure(root.querySelector('[data-committee-error]'), t, () => renderCommittees(root, { lang, current, members, params }));
    }
  } finally {
    if (current()) root.setAttribute('aria-busy', 'false');
  }
}
