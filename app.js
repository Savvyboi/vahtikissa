let insights;
const aiTagBadges = (...args) => insights?.aiTagBadges(...args) || '';
const filterAIItems = (kind, items) => insights?.filterAIItems(kind,items) || items;
import { voteBadges, voteFlags, voteFlagLabel, attendanceContext, attendanceComparison, participation, participationVotes } from './attendance.js';
import { snapshotNote } from './data-freshness.js';
let recordNotice;
import { readingMode, readingModeURL } from './reading-mode.js';
import { createParliamentLoader } from './parliament-data.js';
import { setupBackToTop } from './back-to-top.js';
import { updatePageMetadata } from './seo.js?v=games';
import { filterItems, percent, routeFromHash, pageSlice, choiceLabel, formatDate, escapeHTML, localizedSearchFields, memberMatchesQuery, parliamentMatterUrl, voteSourceUrl, isLongSpeech, filterBallots, voteOutcome, filterVotes, filterAndSortMembers, paginationItems, searchSpeeches, voteAlternatives, brandName, decodeSpeechSearchIndex, filterAndSortLegislation, legislationMatterType, legislationStatusTone, legislationPhase, speechParagraphs, filterSpeechesBySpeaker, fetchJSONWithTimeout, euBadge, policyTopicKeys, policyTopicLabel, policyTopicOptions, committeeOptions } from './app-utils.js';
import { bindExportButtons, exportButtons, safeFilename } from './data-tools.js';
import { collectionState } from './collection-state.js';
let applyCollection, facetOptions, mountCollectionTools, preserveFocus, collapseQuickFilters, numberBounds;
async function loadCollectionTools() {
  ({ applyCollection, facetOptions, mountCollectionTools, preserveFocus, collapseQuickFilters, numberBounds } = await import('./collection-tools.js'));
}
import { foldControls } from './filter-panels.js';
import { currentScrollPosition, preservePageScroll, pushRoute, savedScrollPosition, setupPrimaryNavigation, trackScrollHistory } from './navigation.js?v=games';
import { election2027Nav, election2027Page, electionHref } from './election-navigation.js';
import { countLabel, homeStats, homeVoteCards, renderOverview } from './home-overview.js?v=colonnade-lines';

// Load the video helpers alongside the archive only on routes with speech links.
let speechVideoLink;
async function loadSpeechVideos() {
  const videos = await import('./speech-video.js');
  speechVideoLink = videos.speechVideoLink;
  await videos.loadSpeechVideos();
}

const $ = selector => document.querySelector(selector);
const root = $('#content');
let primaryNavigation;
const e = escapeHTML;
let data;
const parliamentLoader = createParliamentLoader();
let routeRenderSequence = 0;
const isJoulurahat = route => route.page === 'budget' && route.id === 'joulurahat';
const isIdeology = route => route.page === 'analyysi' && route.id === 'ideologia';
const isCampaignFinance = route => route.page === 'rahoitus' || (route.page === 'elections' && /^funding(?:\/|$)/u.test(route.id || ''));
const lawPage = r => ['perustuslaki','eu-asiat','kansalaisaloitteet'].includes(r.page) || r.page==='valiokunnat' && r.id==='asiantuntijat';
const navigationPage = route => election2027Page(route) ? 'election2027' : isCampaignFinance(route) ? 'campaign-finance' : route.page;
const participationPages = new Set(['vote-match', 'reports', 'downloads']);
let activeToolDraft;
const gameDrafts = new Map();

function loadViewModule(route, view) {
  const page = route.page;
  if (page==='valmistelussa') return import('./preparation-app.js');
  if (page==='organisaatio') return import('./organization-app.js');
  if (lawPage(route)) return import('./lawmaking-app.js');
  if (page === 'valiokunnat') return import('./interests-app.js');
  if (page === 'muutosloki') return import('./watchdog-app.js');
  if (isIdeology(route)) return import('./ideology-app.js');
  if (route.page === 'meps') return import('./meps-app.js');
  if (isJoulurahat(route)) return import('./joulurahat-app.js');
  if (route.page === 'games') return import('./games-app.js').then(app => app.loadGame(route.id));
  if (route.page === 'tools') {
    if (participationPages.has(route.id)) return import('./participation-tools-app.js');
    if (route.id === 'promise-index') return import('./promise-indices-app.js');
    if (route.id === 'budget-game') return import('./budget-game-app.js');
    return import('./civic-tools-app.js');
  }
  if (route.page === 'stories') return import('./bill-stories/reader.js?v=novus');
  if (route.page === 'relationships') return import('./relationships-app.js');
  if (route.page === 'following') return import('./following-app.js');
  if (isCampaignFinance(route)) return import('./campaign-finance-app.js');
  if (election2027Page(route) === 'ads') return import('./political-ads-app.js');
  if (election2027Page(route)) return import('./election-2027-app.js?v=2');
  if (route.page === 'about') return import('./about-project.js?v=methods');
  if (view === 'simple') return import('./simple-mode.js?v=colonnade-lines');
  if (route.page === 'legislation') return import('./legislation-labels.js');
  if (route.page === 'members' || route.page === 'parties') return import('./member-insights.js');
  if (route.page === 'speeches') return import('./speech-research-app.js?v=novus');
  if (route.page === 'programmes') return import('./programmes-app.js');
  if (['budget', 'elections', 'influence'].includes(route.page)) return import('./civic-apps.js');
  return Promise.resolve(null);
}
// Preferences are optional: blocked storage must not prevent reading public data.
const preferences = {
  get(key) { try { return localStorage.getItem(key); } catch { return null; } },
  set(key, value) { try { localStorage.setItem(key, value); } catch {} }
};
let readingView = readingMode(location.search, preferences.get('vahtikissa-view'));
const speechTexts = {};
const speechTextPromises = new Map();
const speechTextErrors = new Map();
const loadedSpeechChunks = new Set();
let lang = ['fi','sv','en'].includes(preferences.get('vahtikissa-lang')) ? preferences.get('vahtikissa-lang') : 'fi';
const themes = {
  system: ['', 'Automaattinen (Novus)', 'Automatisk (Novus)', 'Automatic (Novus)'],
  art: ['◧', 'Novus', 'Novus', 'Novus'],
  'art-dark': ['◨', 'Novus (tumma)', 'Novus (mörk)', 'Novus (dark)'],
  brutalist: ['▥', 'Brutalismi', 'Brutalism', 'Brutalism'],
  'brutalist-dark': ['▨', 'Brutalismi (tumma)', 'Brutalism (mörk)', 'Brutalism (dark)'],
  light: ['☀', 'Vaalea', 'Ljus', 'Light'],
  dark: ['☾', 'Tumma', 'Mörk', 'Dark'],
  dusk: ['◒', 'Hämärä', 'Skymning', 'Dusk'],
  contrast: ['◐', 'Korkea kontrasti', 'Hög kontrast', 'High contrast']
};
const darkColorScheme = matchMedia('(prefers-color-scheme: dark)');
const savedTheme = preferences.get('vahtikissa-theme');
let themePreference = savedTheme === 'forest' ? 'art' : Object.hasOwn(themes, savedTheme) ? savedTheme : 'system';
if (savedTheme === 'forest') preferences.set('vahtikissa-theme', themePreference);
const state = {
  votes: 1, speeches: 1, legislation: 1, sessions: 1, memberVotes: 1, memberSpeeches: 1,
  voteFilters: { query: '', outcome: 'all', type: 'all', stage: 'all', topic: 'all', committee: 'all' },
  memberFilters: { query: '', party: 'all', district: 'all', municipality: 'all', status: 'all', sort: 'name' }
};
let speechSearchTexts;
let speechSearchPromise = null;
let speechAnalyticsPromise = null;
const PAGE = { votes: 50, speeches: 20, legislation: 50, sessions: 50, memberVotes: 10, memberSpeeches: 5 };
const partyNames = {
  kok:{fi:'Kansallinen Kokoomus',sv:'Samlingspartiet',en:'National Coalition Party'}, ps:{fi:'Perussuomalaiset',sv:'Sannfinländarna',en:'Finns Party'}, sd:{fi:'Suomen Sosialidemokraattinen Puolue',sv:'Finlands Socialdemokratiska Parti',en:'Social Democratic Party'}, kesk:{fi:'Suomen Keskusta',sv:'Centern i Finland',en:'Centre Party'}, vihr:{fi:'Vihreä liitto',sv:'Gröna förbundet',en:'Green League'}, vas:{fi:'Vasemmistoliitto',sv:'Vänsterförbundet',en:'Left Alliance'}, r:{fi:'Ruotsalainen kansanpuolue',sv:'Svenska folkpartiet',en:'Swedish People’s Party'}, kd:{fi:'Suomen Kristillisdemokraatit',sv:'Kristdemokraterna i Finland',en:'Christian Democrats'}, liik:{fi:'Liike Nyt',sv:'Rörelse Nu',en:'Movement Now'}, sit:{fi:'Sitoutumaton',sv:'Obunden',en:'Independent'},
  tv:{fi:'Eduskuntaryhmä Timo Vornanen',sv:'Riksdagsgruppen Timo Vornanen',en:'Timo Vornanen parliamentary group'},
  erk:{fi:'Erillisryhmä',sv:'Särskild grupp',en:'Separate parliamentary group'}
};
const copy = {
  fi:{following:'Seuratut',election2027:'Vaalit 2027','campaign-finance':'Vaalirahoitus',relationships:'Verkostot',stories:'Lait lyhyesti',overview:'Yleiskuva',sessions:'Istunnot',votes:'Äänestykset',members:'Kansanedustajat',parties:'Puolueet',programmes:'Puolueohjelmat',speeches:'Puheet',legislation:'Lakiasiat',budget:'Budjetti',elections:'Vaalit 2023',influence:'Sidonnaisuudet',search:'Hae',menu:'Valikko',loading:'Ladataan eduskunnan avointa dataa…',updated:'Päivitetty',day:'Päivä',matter:'Asia',result:'Tulos',yes:'jaa',no:'ei',abstain:'tyhjää',absent:'poissa',readMore:'Lue koko puhe',readLess:'Näytä lyhyemmin',parliament:'Eduskunta',hero:'Miten sinun edustajasi toimii?',heroLead:'Seuraa äänestyksiä, puheenvuoroja, ryhmälinjoja ja lakiasioiden etenemistä 2.4.2023 alkaen.',voteRecords:'yksittäistä kansanedustajan äänimerkintää seurannassa',participation:'Osallistuminen',partyLine:'Ryhmälinja',recordedVotes:'kirjattua ääntä',speechTurns:'puheenvuoroa',vote:'Äänestys',background:'Taustatiedot',stage:'Käsittelyvaihe',officialMatter:'Valtiopäiväasia',minutes:'Pöytäkirja',officialVote:'Virallinen äänestystieto',openOfficial:'Avaa Eduskunnan lähteessä ↗',votesByParty:'Äänet puolueittain',recentVotes:'Äänestykset',mpSpeeches:'Puheenvuorot',mpActivity:'Edustajan toiminta seuranta-ajanjaksolla.',howVoted:'Äänesti',allVotes:'Kaikki nimetyt täysistuntoäänestykset huhtikuusta 2023 alkaen.',allSpeeches:'Kansanedustajien puheenvuorot ja niihin liittyvät päiväjärjestysasiat.',searchVotes:'Hae aiheella tai asiakirjatunnuksella…',searchSpeeches:'Hae sanaa, ilmausta, puhujaa tai aihetta…',searchMembers:'Hae nimellä tai puolueella…',searchLaws:'Hae asiakirjatunnuksella tai aiheella…',all:'Kaikki',moreYes:'Enemmän JAA-ääniä',moreNo:'Enemmän EI-ääniä',tie:'Tasatulos',whatWasVoted:'Mistä äänestettiin?',voterFilter:'Näytä edustajat äänivalinnan mukaan',voteMeaning:'JAA ja EI viittaavat yllä kuvattuihin vaihtoehtoihin.',noData:'Ei tietoja.',independent:'Riippumaton avoimen datan palvelu. Ei ole Eduskunnan virallinen palvelu.',about:'Tietoa palvelusta',data:'Data'},
  sv:{following:'Följer',election2027:'Valet 2027','campaign-finance':'Valfinansiering',relationships:'Nätverk',stories:'Lagar i korthet',overview:'Översikt',sessions:'Plenum',votes:'Omröstningar',members:'Riksdagsledamöter',parties:'Partier',programmes:'Partiprogram',speeches:'Anföranden',legislation:'Riksdagsärenden',budget:'Budget',elections:'Valet 2023',influence:'Bindningar',search:'Sök',menu:'Meny',loading:'Riksdagens öppna data laddas…',updated:'Uppdaterad',day:'Datum',matter:'Ärende',result:'Resultat',yes:'ja',no:'nej',abstain:'blankt',absent:'frånvarande',readMore:'Läs hela anförandet',readLess:'Visa kortare',parliament:'Riksdagen',hero:'Hur agerar din riksdagsledamot?',heroLead:'Följ omröstningar, anföranden, grupplinjer och riksdagsärenden sedan 2.4.2023.',voteRecords:'registrerade individuella riksdagsröster',participation:'Deltagande',partyLine:'Grupplinje',recordedVotes:'registrerade röster',speechTurns:'anföranden',vote:'Omröstning',background:'Bakgrundsuppgifter',stage:'Behandlingsskede',officialMatter:'Riksdagsärende',minutes:'Protokoll',officialVote:'Officiella omröstningsuppgifter',openOfficial:'Öppna i riksdagens källa ↗',votesByParty:'Röster per parti',recentVotes:'Omröstningar',mpSpeeches:'Anföranden',mpActivity:'Ledamotens verksamhet under uppföljningsperioden.',howVoted:'Röstade',allVotes:'Alla namnupprop i plenum sedan april 2023.',allSpeeches:'Riksdagsledamöternas anföranden och relaterade dagordningsärenden.',searchVotes:'Sök på ämne eller dokumentbeteckning…',searchSpeeches:'Sök ord, fras, talare eller ämne…',searchMembers:'Sök på namn eller parti…',searchLaws:'Sök på dokumentbeteckning eller ämne…',all:'Alla',moreYes:'Fler JA-röster',moreNo:'Fler NEJ-röster',tie:'Lika röstetal',whatWasVoted:'Vad röstade riksdagen om?',voterFilter:'Visa ledamöter enligt röst',voteMeaning:'JA och NEJ hänvisar till alternativen ovan.',noData:'Inga uppgifter.',independent:'En oberoende tjänst baserad på öppna data. Inte en officiell riksdagstjänst.',about:'Om tjänsten',data:'Data'}
};
copy.en = {following:'Following',election2027:'2027 election','campaign-finance':'Campaign finance',relationships:'Networks',stories:'Bills in brief',overview:'Overview',sessions:'Plenary sessions',votes:'Votes',members:'Members of Parliament',parties:'Parties',programmes:'Party platforms',speeches:'Speeches',legislation:'Legislation',budget:'Budget',elections:'2023 elections',influence:'Interests & lobbying',search:'Search',menu:'Menu',loading:'Loading open parliamentary data…',updated:'Updated',day:'Date',matter:'Matter',result:'Result',yes:'yes',no:'no',abstain:'abstained',absent:'absent',readMore:'Read full speech',readLess:'Show less',parliament:'Parliament',hero:'How does your MP act?',heroLead:'Explore votes, speeches, party positions and legislation since 2 April 2023.',voteRecords:'individual parliamentary votes recorded',participation:'Participation',partyLine:'Party alignment',recordedVotes:'recorded votes',speechTurns:'speeches',vote:'Vote',background:'Background',stage:'Stage',officialMatter:'Parliamentary matter',minutes:'Minutes',officialVote:'Official voting record',openOfficial:'Open parliamentary source ↗',votesByParty:'Votes by party',recentVotes:'Votes',mpSpeeches:'Speeches',mpActivity:'MP activity during the reporting period.',howVoted:'Voted',allVotes:'All recorded plenary votes since April 2023.',allSpeeches:'Speeches by MPs and their related agenda items.',searchVotes:'Search by topic or document number…',searchSpeeches:'Search a word, phrase, speaker or topic…',searchMembers:'Search by name or party…',searchLaws:'Search by document number or topic…',all:'All',moreYes:'More YES votes',moreNo:'More NO votes',tie:'Tie',whatWasVoted:'What was the vote about?',voterFilter:'Filter MPs by vote',voteMeaning:'YES and NO refer to the alternatives described above.',noData:'No results.',independent:'An independent open data service. This is not an official service of the Finnish Parliament.',about:'About this service',data:'Data'};
const ui = (fi,sv,en=fi) => lang==='en'?en:lang==='sv'?sv:fi;
const locale = () => lang==='en'?'en-GB':lang==='sv'?'sv-FI':'fi-FI';
const t = key => copy[lang][key] || copy.fi[key] || key;
const titleFor = party => partyNames[party]?.[lang] || partyNames[party]?.fi || String(party || '').toUpperCase();
const href = (page,id) => `#/${page}${id ? `/${encodeURIComponent(id)}` : ''}`;
function decorateRelationshipsEntry(route){
  if(route.page!=='members'||!route.id||root.querySelector('[data-relationship-entry]'))return;
  const heading=root.querySelector('h1');if(!heading)return;
  const entry=document.createElement('p');entry.dataset.relationshipEntry='';
  const link=document.createElement('a');link.href='#/relationships?mp='+encodeURIComponent(route.id);
  link.textContent=ui('Tutki edustajan suhteita ja aihehuomiota →','Utforska ledamotens relationer och ämnen →','Explore this MP’s relationships and topic attention →');entry.append(link);heading.after(entry);
}
const choice = key => choiceLabel(key,lang);
const fmtDate = value => formatDate(value,locale());
const topicOptionsHTML = selected => `<option value="all">${ui('Kaikki aihealueet','Alla ämnen','All topics')}</option>${policyTopicOptions(lang).map(topic=>`<option value="${e(topic.key)}" ${selected===topic.key?'selected':''}>${e(topic.label)}</option>`).join('')}`;
const topicTags = item => `<div class="topic-tags">${policyTopicKeys(item).map(key=>`<span class="topic-tag topic-${e(key)}">${e(policyTopicLabel(key,lang))}</span>`).join(' ')}</div>`;
const committeeTags = item => (item.committees||[]).length?`<div class="committee-tags">${item.committees.slice(0,3).map(committee=>{const name=lang==='sv'?committee.nameSv||committee.name:committee.name||committee.nameSv;return `<details class="committee-tag" title="${e(name)}"><summary>${e(String(committee.id||'').replace(/01$/,''))}</summary> <span>${e(name)}</span></details>`}).join(' ')}</div>`:'';
const voteExportRows = items => items.map(vote=>({id:vote.id,date:vote.date,document:voteText(vote,'document'),title:voteText(vote,'title'),question:voteText(vote,'question'),stage:voteText(vote,'stage'),topics:policyTopicKeys(vote).map(key=>policyTopicLabel(key,lang)),committees:(vote.committees||[]).map(committee=>lang==='sv'?committee.nameSv||committee.name:committee.name||committee.nameSv),yes:vote.yes,no:vote.no,abstain:vote.abstain,absent:vote.absent,total:vote.total,officialUrl:vote.resultUrl,last_fetched_at:vote.last_fetched_at||data.metadata.last_fetched_at}));
const ballotExportRows = ballots => ballots.map(ballot=>({voteId:ballot.voteId,mpId:ballot.mpId,name:memberName(ballot),party:ballot.party,choice:choice(ballot.choice)}));
const speechExportRows = items => items.map(speech=>({id:speech.id,date:speech.date,mpId:speech.mpId,name:memberName(speech),party:speech.party,topic:policyTopicKeys(speech).map(key=>policyTopicLabel(key,lang)),agenda:(lang==='sv'&&speech.agendaSv)||speech.agenda,type:speech.type,documents:(lang==='sv'&&speech.documentsSv?.length?speech.documentsSv:speech.documents)?.map(document=>document.label)}));
const speechElementId = id => `speech-${String(id || '').replace(/[^\p{L}\p{N}_-]+/gu,'-')}`;
const participationInfo = () => ui('Poissaolo voi johtua esimerkiksi äänestysparista, sairauslomasta tai ministeritehtävästä. Osuus perustuu edustajakauden äänimerkintöihin.','Frånvaro kan bero på bland annat kvittning, sjukfrånvaro eller ministeruppdrag. Andelen gäller mandatperiodens röstnoteringar.','Absence may reflect an agreed voting pair, sick leave or ministerial duties. The rate covers recorded votes during the mandate.');
const participationMetric = value => `<details class="metric-help"><summary class="metric-with-help"><span>${value==null?"—":e(value)+"%"}</span> <span aria-hidden="true">ⓘ</span><span class="sr-only">${ui('Tietoa osallistumisesta','Om deltagande','About participation')}</span></summary><p class="metric-help-text">${e(participationInfo())}</p></details>`;

const collectionStates = new Map();
const toolState = (key, sort, direction = 'asc') => {
  if (!collectionStates.has(key)) collectionStates.set(key, collectionState(sort, direction));
  return collectionStates.get(key);
};
const countText = (key, n) => `${n.toLocaleString(locale())} ${countLabel(key, n, lang)}`;
const facet = (key, name, items, value, display = value => value) => ({ key, label: name, value, options: facetOptions(items, value, display, lang) });
function voteTools(items) {
  const committees = new Map(committeeOptions(items, lang));
  return { label: t('votes'), date: vote => vote.date, search: vote => [vote.title, vote.titleSv, vote.question, vote.questionSv, vote.document, vote.documentSv],
    sorts: [{ key: 'date', label: t('day'), value: vote => vote.startsAt || vote.date }, { key: 'title', label: t('matter'), value: vote => voteText(vote, 'title') }, ...['yes','no','abstain','absent'].map(key => ({ key, label: t(key), value: vote => vote[key] }))],
    number: { label: t('absent'), value: vote => vote.absent, ...numberBounds(items, vote=>vote.absent) },
    facets: [facet('flags', ui('Äänestyksen piirteet','Omröstningens egenskaper','Vote characteristics'), items, voteFlags, flag => voteFlagLabel(flag, ui)), facet('year', ui('Vuosi','År','Year'), items, vote => String(vote.date).slice(0,4)), facet('topic', ui('Aihealue','Ämne','Topic'), items, policyTopicKeys, key => policyTopicLabel(key,lang)), facet('committee',ui('Valiokunta','Utskott','Committee'),items,vote=>(vote.committees||[]).map(committee=>String(committee.id||committee.code||committee.name)),key=>committees.get(key)||key), facet('outcome', t('result'), items, voteOutcome, t), facet('type',ui('Tyyppi','Typ','Type'),items,vote=>vote.isAmendment?'amendment':'other',key=>key==='amendment'?ui('Muutosehdotus','Ändringsförslag','Amendment'):ui('Muu äänestys','Övrig omröstning','Other vote'))] };
}
function memberTools(items) {
  return { label: t('members'), search: member => [memberName(member), titleFor(member.party)],
    sorts: [{key:'name',label:ui('Sukunimi','Efternamn','Last name'),value:member=>`${member.lastName} ${member.firstName}`}, ...[['participation',t('participation')],['loyalty',t('partyLine')],['votes',t('votes')],['speeches',t('speeches')]].map(([key,label])=>({key,label,value:key==='participation'?participation:member=>member.stats?.[key]}))],
    number:{label:`${t('participation')} %`,value:participation,min:0,max:100}, facets:[facet('party',ui('Puolue','Parti','Party'),items,member=>member.party,titleFor)] };
}
function speechTools(items) {
  return { label: t('speeches'), date: speech => speech.date,
    sorts:[{key:'date',label:t('day'),value:speech=>speech.date},{key:'name',label:t('members'),value:speech=>`${speech.lastName} ${speech.firstName}`},{key:'agenda',label:t('matter'),value:speech=>(lang==='sv'&&speech.agendaSv)||speech.agenda}],
    facets:[facet('party',ui('Puolue','Parti','Party'),items,speech=>speech.party,titleFor),facet('speaker',t('members'),items,speech=>String(speech.mpId),id=>memberName(items.find(speech=>String(speech.mpId)===id)||{})),facet('topic',ui('Aihealue','Ämne','Topic'),items,policyTopicKeys,key=>policyTopicLabel(key,lang)),facet('type',ui('Puhetyyppi','Anförandetyp','Speech type'),items,speech=>speech.type),facet('year',ui('Vuosi','År','Year'),items,speech=>String(speech.date).slice(0,4))] };
}
function addTools(before, key, state, config, change) {
  const holder = document.createElement('div');
  before.before(holder);
  collapseQuickFilters(root,lang);
  const quick = [...holder.parentElement.children].filter(node => node.matches('[data-filter-panel]') && (node.compareDocumentPosition(holder) & Node.DOCUMENT_POSITION_FOLLOWING)).at(-1);
  if (quick) quick.append(holder);
  const search = root.querySelector('.primary-search, .filters input:not([type="checkbox"])');
  if (search && quick) {
    config.search = undefined;
    config.reset = () => {
      for (const control of [search, ...quick.querySelectorAll('.filters select')]) {
        const input = control.matches('input,select') ? control : control.querySelector('input');
        if (!input) continue;
        input.value = input.tagName === 'SELECT' ? 'all' : '';
        input.dispatchEvent(new Event(input.tagName === 'SELECT' ? 'change' : 'input', { bubbles:true }));
      }
    };
  }
  return mountCollectionTools(holder,key,state,config,lang,change);
}

function updateFooterTimestamp(){if(!data?.metadata?.generatedAt)return;$('.footer-updated').textContent=ui('Eduskunnan data synkronoitu viimeksi','Riksdagens data senast synkroniserad','Parliamentary snapshot last updated')+' '+fmtDate(data.metadata.generatedAt)}
const englishGuides = {
  overview:'Choose a section or search for an MP.',
  sessions:'Open a plenary session to see its votes and speeches. Sessions without recorded votes are included.',
  votes:'Search a topic or document number, then open a vote to see the alternatives and each MP’s recorded vote.',
  members:'Search for an MP by name or party. Open their profile to explore voting, participation and speeches.',
  parties:'Open a party to explore its members and parliamentary activity.',
  programmes:'Compare party platforms by topic. Source documents and detailed comparison controls are in Finnish or Swedish.',
  speeches:'Search speeches by speaker, topic or words in the text. The original language of each speech is preserved.',
  legislation:'Search a document number or topic, then open a matter to see its stage, related votes and official source.',
  elections:'Explore the 2023 parliamentary election results by party and candidate. Detailed filters use Finnish terminology.',
  influence:'Explore declared interests (Sidonnaisuudet), gifts (Lahjat) and lobbying (Lobbaus). These records are separate datasets.'
};
function updateRouteContext(route,{announce=true}={}){
  const heading=(root.querySelector('[data-story-title]') || root.querySelector('h1'))?.textContent?.trim();
  const label=route.page==='overview'?t('overview'):heading||t(route.page);
  updatePageMetadata({lang,route,heading});root.setAttribute('aria-busy','false');
  const reportable = ['members', 'votes', 'legislation', 'stories', 'relationships', 'meps', 'valiokunnat'];
  const header = root.querySelector('.page-head, .member-cover, .easy-hero, .frame-heading, .sna-presets-section, .relationship-subnav');
  if (header && reportable.includes(route.page) && !root.querySelector('[data-record-notice]')) {
    const record = root.querySelector('.story-frame')?.id || route.id || route.page;
    header.insertAdjacentHTML('afterend', `${recordNotice(lang, route, data, record)}`);
  }
  if (!route.id && ['members', 'votes'].includes(route.page) && !root.querySelector('[data-ideology-link]')) {
      root.querySelector('.page-head,.easy-hero')?.insertAdjacentHTML('afterend',
        `<p class="analysis-entry"><a data-ideology-link href="#/analyysi/ideologia">${ui('Äänestyskartta ja ryhmäkuri', 'Röstningskarta och gruppdisciplin', 'Voting map and party discipline')} →</a></p>`);
    }
  if(route.page==='legislation'&&!route.id&&!root.querySelector('.law-stories-link')){
    root.querySelector('.page-head,.easy-hero')?.insertAdjacentHTML('afterend',
      `<a class="law-stories-link" href="#/stories">${t('stories')} <span aria-hidden="true">→</span></a>`);
  }
  if(readingView!=='simple'&&lang==='en'&&!election2027Page(route)&&!root.querySelector('.load-error')&&englishGuides[route.page]&&!root.querySelector('.language-note')){
    const note=document.createElement('aside');note.className='language-note';note.setAttribute('aria-label','English guide');
    const guide=document.createElement('p');guide.textContent=englishGuides[route.page];note.append(guide);
    const detail=document.createElement('p');detail.textContent='English covers navigation and key guidance. Some detailed controls and source records remain in Finnish or Swedish.';note.append(detail);
    // Prepending guidance can move a focused main even when scroll anchoring is disabled.
    // Preserve the latest reader position before asynchronous route rendering finishes.
    const position=currentScrollPosition();
    (root.querySelector('.page')||root).prepend(note);
    window.scrollTo({left:position.x,top:position.y,behavior:'instant'});
  }
  if(['overview','votes','sessions','speeches'].includes(route.page) && !root.querySelector('.load-error,.data-freshness')) {
    const page=root.querySelector('.page,.easy-page'),position=currentScrollPosition();
    const coverage=page?.querySelector('[data-home-data] h2');
    (coverage||page?.querySelector('.hero,.page-head,.easy-hero'))?.insertAdjacentHTML('afterend',snapshotNote(data.metadata,lang));
    window.scrollTo({left:position.x,top:position.y,behavior:'instant'});
  }
  const toolEntry = {
    budget: ['budget-game', ui('Avaa budjettikokeilu', 'Öppna budgetlaboratoriet', 'Open the budget sandbox')],
    votes: ['vote-match', ui('Vertaa omia ääniäsi', 'Jämför dina röster', 'Compare your votes')],
    programmes: ['promise-index', ui('Lupausindeksi', 'Löftesindex', 'Promise index')]
  }[route.page];
  if (Array.isArray(toolEntry) && !route.id && !root.querySelector('.load-error,.civic-tool-entry')) {
    const position = currentScrollPosition();
    const challenge = route.page === 'budget'
      ? ` <a href="#/games/budget-challenge">${ui('Pelaa budjettihaastetta', 'Spela budgetutmaningen', 'Play the budget challenge')} →</a>` : '';
    root.querySelector('.page-head,.easy-hero')?.insertAdjacentHTML('afterend',
      `<p class="civic-tool-entry"><a href="#/tools/${toolEntry[0]}">${toolEntry[1]} →</a>${challenge}</p>`);
    window.scrollTo({ left: position.x, top: position.y, behavior: 'instant' });
  }
  if(announce){const status=$('#route-status');status.textContent='';requestAnimationFrame(()=>{status.textContent=ui(label+' avattu',label+' har öppnats',label+' opened')})}
}
function applyChrome(){
  const brand=brandName(lang);document.documentElement.lang=lang;
  updatePageMetadata({lang,route:routeFromHash(location.hash)});
  $('.skip').textContent=ui('Siirry sisältöön','Hoppa till innehållet','Skip to content');
  document.querySelectorAll('.brand').forEach(x=>x.setAttribute('aria-label',ui('Vahtikissan etusivu','Vaktkatts startsida','Vahtikissa home')));document.querySelectorAll('.brand > span:last-child').forEach(x=>x.textContent=brand);
  $('[data-search-label]').textContent=t('search');$('.search-button').setAttribute('aria-label',t('search'));
  $('.search-button kbd').textContent=/Mac|iPhone|iPad/.test(navigator.platform)?'⌘ K':'Ctrl K';
  $('.site-footer-note').textContent=t('independent');$('.footer-data').textContent=t('data');
  if ($('.install-app')) {
    $('.install-app span').textContent = ui('Asenna Vahtikissa','Installera Vahtikissa','Install Vahtikissa');
    $('.install-ios summary').textContent = ui('Lisää Vahtikissa Koti-valikkoon','Lägg till Vahtikissa på hemskärmen','Add Vahtikissa to your Home Screen');
    $('.install-ios p').textContent = ui(
      'Avaa sivu Safarissa. Valitse Jaa ja sitten Lisää Koti-valikkoon. Jos näet valinnan Avaa verkkoappina, ota se käyttöön. Napauta Lisää.',
      'Öppna sidan i Safari. Välj Dela och sedan Lägg till på hemskärmen. Aktivera Öppna som webbapp om alternativet visas. Tryck på Lägg till.',
      'Open this page in Safari. Tap Share, then Add to Home Screen. Turn on Open as Web App if shown, then tap Add.'
    );
  }
  $('.footer-cat').setAttribute('aria-label',ui('Avaa tarkempi ASCII-kuva uuteen välilehteen','Öppna ASCII-bilden i full storlek i en ny flik','Open the full-size ASCII cat image in a new tab'));
  $('.footer-cat').title=ui('Avaa tarkempi ASCII-kuva','Öppna en större ASCII-bild','Open the full-size ASCII cat image');
  $('.footer-cat .cat-character').alt=ui('Valokuvasta muunnettu ASCII-kissa korissa lelujen kanssa','ASCII-version av fotografiet med katten och leksakerna i korgen','ASCII version of a photograph of a cat in a basket with toys');
  $('.footer-modified').textContent=ui('Vahtikissa on muokannut aineistoa.','Vaktkatt har bearbetat materialet.','Data adapted by Vahtikissa.');
  const language=$('.language-select');language.value=lang;language.setAttribute('aria-label',ui('Kieli','Språk','Language'));language.previousElementSibling.textContent=language.getAttribute('aria-label');
  $('.search-head label').textContent=t('search');$('#global-search').placeholder=ui('Kirjoita hakusana…','Skriv ett sökord…','Enter a search term…');$('.search-panel').setAttribute('aria-label',ui('Sivustohaku','Webbplatssökning','Site search'));$('.search-close').setAttribute('aria-label',ui('Sulje haku','Stäng sökning','Close search'));
}
function applyViewChrome(){
  readingView=readingMode(location.search,readingView);
  document.documentElement.dataset.view=readingView;root.dataset.view=readingView;
  const simple=readingView==='simple',toggle=$('.view-toggle'),name=ui('Helppo näkymä','Enkel vy','Simple view');
  toggle.setAttribute('aria-checked',String(simple));toggle.setAttribute('aria-label',name);$('[data-view-label]').textContent=name;
  toggle.title=simple?ui('Vaihda tarkkaan näkymään','Byt till detaljerad vy','Switch to the detailed view'):ui('Näytä asiat selkeästi ja lyhyesti','Visa saker enkelt och kort','Show shorter, simpler explanations');
  const names={overview:ui('Aloita tästä','Börja här','Start here'),members:ui('Edustajat','Ledamöter','MPs'),legislation:ui('Lait ja ehdotukset','Lagar och förslag','Laws and proposals'),influence:ui('Lahjat ja lobbaus','Gåvor och lobbning','Gifts and lobbying')};
  primaryNavigation.localize(simple, page => {
    if (page === 'meps') return ui('Europarlamentti', 'Europaparlamentet', 'European Parliament');
    if (page === 'games') return ui('Pelit ja visat', 'Spel och quiz', 'Games and quizzes');
    if (page === 'tools') return ui('Työkalut', 'Verktyg', 'Tools');
    return simple && names[page] || t(page);
  });
}
function setReadingView(mode){
  readingView=mode;preferences.set('vahtikissa-view',mode);
  history.replaceState(history.state,'',readingModeURL(location.href,mode));
  applyViewChrome();
  if(lastLoadError)loadError(lastLoadError);else render();
}
function applyLocalizedExtras(){
  const select=$('.theme-select'),label=ui('Väriteema','Färgtema','Colour theme');
  select.setAttribute('aria-label',label);
  select.previousElementSibling.textContent=label;
  select.replaceChildren(...Object.entries(themes).map(([id, [, ...names]])=>new Option(ui(...names),id)));
  select.value=themePreference;
  select.title=label+' · '+select.selectedOptions[0].textContent;
  $('.footer-data').textContent=ui('Data ja avoimuus','Data och öppenhet','Data and transparency');$('.footer-repository').textContent=ui('Lähdekoodi GitHubissa ↗','Källkod på GitHub ↗','Source code on GitHub ↗');$('.footer-about').textContent=ui('Tietoa palvelusta ja menetelmistä','Om tjänsten och metoderna','About this service and methods');
  const records = $('.footer-records');
  records.textContent = ui('Lähteet ja menetelmät', 'Källor och metoder', 'Sources and methods');
  records.setAttribute('href', ui('/tietoa.html', '/sv/om.html', '/en/about.html'));
  records.hreflang = lang;
  $('.footer-publisher').textContent = ui('Julkaisija ja yhteystiedot', 'Utgivare och kontakt', 'Publisher and contact');
  $('.footer-privacy').textContent = ui('Tietosuojaseloste', 'Dataskyddsbeskrivning', 'Privacy notice');
  $('.footer-publisher').href = records.pathname + '#publisher';
  $('.footer-privacy').href = records.pathname + '#privacy';

  updateFooterTimestamp();
}
function applyTheme(){
  const html=document.documentElement,select=$('.theme-select');
  const systemTheme=darkColorScheme.matches?'art-dark':'art';
  const theme=themePreference==='system'?systemTheme:themePreference;
  html.dataset.theme=theme;
  document.querySelectorAll('.brand-mark img').forEach(logo=>logo.setAttribute('src','assets/cat-logo.svg'+(theme==='contrast'?'#contrast':'')));
  select.value=themePreference;
  select.title=select.getAttribute('aria-label')+' · '+select.selectedOptions[0].textContent;
  $('.theme-icon').textContent=themes[theme][0];
  document.querySelector('meta[name="theme-color"]').content=getComputedStyle(html).getPropertyValue('--paper').trim();
}
function resultTrack(v){const total=v.total||v.yes+v.no+v.abstain+v.absent||1;return `<div class="result" role="img" aria-label="${t('yes')} ${v.yes}, ${t('no')} ${v.no}, ${t('abstain')} ${v.abstain}, ${t('absent')} ${v.absent}"><span style="width:${percent(v.yes,total)}%"></span><span style="width:${percent(v.no,total)}%"></span><span style="width:${percent(v.abstain,total)}%"></span><span style="width:${percent(v.absent,total)}%"></span></div>`}
function resultBar(v){return resultTrack(v)+`<div class="vote-numbers"><span><b>${v.yes}</b> ${t('yes')}</span><span><b>${v.no}</b> ${t('no')}</span><span>${v.abstain} ${t('abstain')}</span><span>${v.absent} ${t('absent')}</span></div>`}
function header(kicker,title,lead=''){return `<div class="page-head"><div><div class="eyebrow">${e(kicker)}</div><h1>${e(title)}</h1>${lead?`<p class="lead">${e(lead)}</p>`:''}</div><div class="updated">${t('updated')} ${fmtDate(data.metadata.generatedAt)}</div></div>`}
function voteText(v,key){return lang==='sv'&&(v[`${key}Sv`])||v[key]||''}
function voteRows(items,mpId=null){return items.map(v=>{const ballot=mpId?data.ballots.find(b=>b.voteId===v.id&&b.mpId===mpId):null;return `<tr><td class="date"><time datetime="${e(v.date)}">${fmtDate(v.date)}</time></td><td><a class="row-link" href="${href('votes',v.id)}">${e(voteText(v,'title')||voteText(v,'question')||t('vote'))}</a> <span class="sub">${v.document ? `<a href="${href('legislation',v.document)}">${e(voteText(v,'document'))}</a>` : e(`${t('vote')} ${v.number}`)}${v.isAmendment?' · '+ui('Muutosehdotus','Ändringsförslag','Amendment'):''}</span> <span class="sub vote-reference">${t('vote')} ${e(v.id)}</span>${voteText(v,'question')?`<p class="vote-question">${e(voteText(v,'question'))}</p>`:''}${voteBadges(v,ui)}${topicTags(v)}${aiTagBadges('votes',v,lang)}${committeeTags(v)}<a class="source-inline" href="${e(voteSourceUrl(v))}" target="_blank" rel="noreferrer">Eduskunta ↗</a>${v.resultUrl?` · <a class="source-inline" href="${e(v.resultUrl)}" target="_blank" rel="noreferrer">JSON ↗</a>`:''}${ballot?`<span class="mp-choice"><strong>${t('howVoted')}:</strong> ${e(choice(ballot.choice))}</span>`:''}</td><td>${resultBar(v)}</td></tr>`}).join('')}
function memberName(m){return `${m.firstName||''} ${m.lastName||''}`.trim()||`${ui('Edustaja','Ledamot','MP')} ${m.id||m.mpId}`}
function table(head,body){const labeled=body.replace(/<tr>([\s\S]*?)<\/tr>/g,(_,cells)=>{let index=0;return `<tr>${cells.replace(/<td([^>]*)>/g,(match,attrs)=>`<td${attrs} data-label="${e(head[index++]||'')}">`)}</tr>`});return `<div class="table-wrap"><table aria-label="${e(head.join(' · '))}"><thead><tr>${head.map(h=>`<th scope="col">${e(h)}</th>`).join('')}</tr></thead><tbody>${labeled}</tbody></table></div>`}
function pagination(key,total){const pages=Math.max(1,Math.ceil(total/PAGE[key])),current=Math.min(state[key],pages);if(pages<=1)return '';return `<nav class="pagination" data-pagination="${key}" aria-label="${e(t(key==='memberVotes'?'votes':key==='memberSpeeches'?'speeches':key))}: ${ui('Sivutus','Sidindelning','Pagination')}"><button type="button" data-page="${current-1}" ${current===1?'disabled':''} aria-label="${ui('Edellinen sivu','Föregående sida','Previous page')}">←</button>${paginationItems(current,pages).map(item=>item==='ellipsis'?'<span aria-hidden="true">…</span>':`<button type="button" data-page="${item}" aria-label="${ui('Sivu','Sida','Page')} ${item}" ${item===current?'aria-current="page"':''}>${item}</button>`).join('')}<button type="button" data-page="${current+1}" ${current===pages?'disabled':''} aria-label="${ui('Seuraava sivu','Nästa sida','Next page')}">→</button></nav>`}
function bindPagination(key,redraw){root.querySelectorAll(`[data-pagination="${key}"] button[data-page]`).forEach(button=>button.onclick=()=>{preserveFocus(root,()=>{state[key]=Number(button.dataset.page);redraw()})})}
const districtName = member => member.district?.[lang] || member.district?.fi || '';
function memberStatus(status) {
  return {
    Nykyinen: ui('Nykyinen edustaja','Nuvarande ledamot','Current MP'),
    Entinen: ui('Entinen edustaja','Tidigare ledamot','Former MP'),
    Keskeytynyt: ui('Edustajantoimi keskeytynyt','Uppdraget avbrutet','Mandate suspended')
  }[status] || '';
}
function memberRows(items){return items.map(m=>`<tr><td><div class="member-identity"><div><a class="row-link" href="${href('members',m.id)}">${e(memberName(m))}</a><span class="sub"><span class="party-label" data-party="${e(m.party)}">${e(titleFor(m.party))}</span></span>${m.status && m.status !== 'Nykyinen' ? `<span class="pill member-status">${e(memberStatus(m.status))}</span>` : ''}<span class="sub">${e([districtName(m),m.municipality].filter(Boolean).join(' · '))}</span></div></div></td><td>${attendanceContext(m,ui)}${participationMetric(participation(m))}<span class="sub">${participationVotes(m)??0} ${t('recordedVotes')}</span></td><td>${m.stats?.loyalty??0}%</td><td>${m.stats?.speeches??0}</td></tr>`).join('')}
function programmeEntry(party=''){return `<aside class="programme-entry" aria-label="${ui('Puolueohjelmat · vaalit 2023','Partiprogram · valet 2023','Party platforms · 2023 election')}"><h2><a href="#/programmes${party?'?party='+encodeURIComponent(party):''}">${ui('Mitä puolueet lupaavat?','Vad lovar partierna?','What do the parties promise?')} →</a></h2><p>${ui('Vuoden 2023 eduskuntavaalien ohjelmakokoelma. Mukana on myös vanhempia asiakirjoja: tarkista ohjelman vuosi, kieli ja lähde.','Programsamlingen för riksdagsvalet 2023. Även äldre dokument ingår: kontrollera år, språk och källa.','The 2023 parliamentary election collection includes older documents. Check each document’s year, language and source.')}</p></aside>`}
function overview(stories) {
  const counts=data.metadata.counts;
  return renderOverview({
    lang, title:t('hero'), lead:t('heroLead'),
    story:stories.renderHomeFeaturedStory(lang),
    votes:homeVoteCards(data.votes.slice(0,8),lang,1),
    programme:programmeEntry(),
    sourceSummary:`<p class="home-ballots"><strong>${counts.ballots.toLocaleString(lang)}</strong> ${t('voteRecords')}</p>${homeStats(counts,lang)}`
  });
}
function voteList(){
  const controls=state.voteFilters, extra=toolState('votes','date','desc'), config=voteTools(data.votes);
  config.facets = config.facets.filter(facet => ['year','flags'].includes(facet.key));
  const stages=[...new Map(data.votes.filter(v=>v.stage).map(v=>[v.stage,(lang==='sv'&&v.stageSv)||v.stage])).entries()].sort((a,b)=>a[1].localeCompare(b[1],lang));
  const committees=committeeOptions(data.votes,lang);
  root.innerHTML=`<div class="page">${header(t('parliament'),t('votes'),t('allVotes'))}<div class="filters vote-filters"><input type="search" data-vote-query aria-label="${e(t('searchVotes'))}" placeholder="${e(t('searchVotes'))}" value="${e(controls.query)}"><label class="filter-control"><span>${ui('Aihealue','Ämne','Topic')}</span><select data-vote-topic>${topicOptionsHTML(controls.topic)}</select></label><label class="filter-control"><span>${ui('Valiokunta','Utskott','Committee')}</span><select data-vote-committee><option value="all">${ui('Kaikki valiokunnat','Alla utskott','All committees')}</option>${committees.map(([value,label])=>`<option value="${e(value)}" ${controls.committee===value?'selected':''}>${e(label)}</option>`).join('')}</select></label><label class="filter-control"><span>${ui('Tulos','Resultat','Result')}</span><select data-vote-outcome><option value="all">${ui('Kaikki tulokset','Alla resultat','All results')}</option><option value="moreYes">${e(t('moreYes'))}</option><option value="moreNo">${e(t('moreNo'))}</option><option value="tie">${e(t('tie'))}</option></select></label><label class="filter-control"><span>${ui('Tyyppi','Typ','Type')}</span><select data-vote-type><option value="all">${ui('Kaikki tyypit','Alla typer','All types')}</option><option value="amendment">${ui('Muutosehdotukset','Ändringsförslag','Amendments')}</option><option value="other">${ui('Muut äänestykset','Övriga omröstningar','Other votes')}</option></select></label><label class="filter-control"><span>${ui('Käsittelyvaihe','Behandlingsskede','Stage')}</span><select data-vote-stage><option value="all">${ui('Kaikki vaiheet','Alla skeden','All stages')}</option>${stages.map(([value,label])=>`<option value="${e(value)}">${e(label)}</option>`).join('')}</select></label></div><div class="data-actions"><p class="filter-summary" data-vote-count aria-live="polite"></p>${exportButtons('votes',lang)}</div><div data-list></div><div data-more></div></div>`;
  const query=$('[data-vote-query]'),topic=$('[data-vote-topic]'),committee=$('[data-vote-committee]'),outcome=$('[data-vote-outcome]'),type=$('[data-vote-type]'),stage=$('[data-vote-stage]');
  outcome.value=controls.outcome;type.value=controls.type;stage.value=controls.stage;topic.value=controls.topic;committee.value=controls.committee;
  let filtered=[];
  const redraw=()=>{filtered=applyCollection(filterVotes(filterAIItems('votes',data.votes),controls),extra,config,lang);state.votes=Math.max(1,Math.min(state.votes,Math.ceil(filtered.length/PAGE.votes)||1));const shown=pageSlice(filtered,state.votes,PAGE.votes);$('[data-vote-count]').textContent=countText('votes',filtered.length);$('[data-list]').innerHTML=filtered.length?table([t('day'),t('matter'),t('result')],voteRows(shown)):`<div class="empty">${t('noData')}</div>`;$('[data-more]').innerHTML=pagination('votes',filtered.length);bindPagination('votes',redraw)};
  query.oninput=event=>{controls.query=event.target.value;state.votes=1;redraw()};
  topic.onchange=event=>{controls.topic=event.target.value;state.votes=1;redraw()};
  committee.onchange=event=>{controls.committee=event.target.value;state.votes=1;redraw()};
  outcome.onchange=event=>{controls.outcome=event.target.value;state.votes=1;redraw()};
  type.onchange=event=>{controls.type=event.target.value;state.votes=1;redraw()};
  stage.onchange=event=>{controls.stage=event.target.value;state.votes=1;redraw()};
  addTools(root.querySelector('.data-actions'),'votes',extra,config,()=>{state.votes=1;redraw()});
  bindExportButtons(root,'votes',()=>voteExportRows(filtered),'vahtikissa-aanestykset');redraw();
}
function ballotRows(ballots){return ballots.length?ballots.map(b=>`<li><span class="ballot-person"><a href="${href('members',b.mpId)}">${e(memberName(b))}</a><a class="ballot-party" href="${href('parties',b.party)}">${e(titleFor(b.party))}</a></span><span class="pill choice-${e(b.choice)}">${e(choice(b.choice))}</span></li>`).join(''):`<li class="empty">${t('noData')}</li>`}
function voteContext(v){
  const question=voteText(v,'question'), {yes,no}=voteAlternatives(question,lang);
  const stage=voteText(v,'stage');
  const session=data.sessions.find(item=>item.voteIds.includes(v.id));
  const related = [
    v.document && `<a href="${href('legislation',v.document)}">${e(voteText(v,'document'))} →</a>`,
    session && `<a href="${href('sessions',session.id)}">${t('sessions')} · ${e(session.id)} →</a>`,
    v.document && `<a href="#/speeches?document=${encodeURIComponent(v.document)}">${t('speeches')} →</a>`
  ].filter(Boolean).join('');
  const links=[[voteSourceUrl(v),'Eduskunta'],[v.minutesUrl,t('minutes')],[v.resultUrl,'JSON']]
    .filter(([url])=>url).map(([url,title])=>`<a href="${e(url)}" target="_blank" rel="noreferrer">${e(title)} ↗</a>`).join('');
  // Keep the subject of paired motions visible even when the alternatives are split.
  const subject=yes && question.includes(':') ? question.slice(0,question.indexOf(':')) : '';
  return `<div class="vote-summary">
    <div class="vote-summary-head"><h2>${t('whatWasVoted')}</h2><span class="outcome outcome-${voteOutcome(v)}">${t(voteOutcome(v))}</span></div>
    ${subject?`<strong>${e(subject)}</strong>`:''}
    ${yes&&no?`<dl class="vote-context"><dt>${t('yes')}</dt><dd>${e(yes)}</dd><dt>${t('no')}</dt><dd>${e(no)}</dd></dl>
      <details><summary>${ui('Tarkka kysymys','Exakt fråga','Exact question')}</summary>${e(question)}<br><small>${t('voteMeaning')}</small></details>`:`<p>${e(question||voteText(v,'title'))}</p>`}
    <div class="source-links">${stage?`<span>${e(stage)}</span>`:''}${related}${links}</div>
  </div>`;
}
function partyResults(groups){
  const choices=['yes','no','abstain','absent'];
  return `<table class="party-results" aria-label="${e(t('votesByParty'))}">
    <thead><tr><th scope="col">${ui('Puolue','Parti','Party')}</th>${choices.map(key=>`<th scope="col">${e(t(key))}</th>`).join('')}</tr></thead>
    <tbody>${groups.map(([party,ballots])=>{
      const counts={yes:0,no:0,abstain:0,absent:0,total:ballots.length};
      for(const b of ballots)counts[b.choice]++;
      return `<tr class="party-result"><th scope="row"><div><a href="${href('parties',party)}">${e(titleFor(party))}</a>${resultTrack(counts)}</div></th>${choices.map(key=>`<td>${counts[key]}</td>`).join('')}</tr>`;
    }).join('')}</tbody></table>`;
}
function voteDetail(id){const v=data.votes.find(x=>x.id===id);if(!v)return notFound();const ballots=data.ballots.filter(b=>b.voteId===id);const groups=Object.entries(groupBy(ballots,b=>b.party)).sort((a,b)=>b[1].length-a[1].length);return `<div class="page">${header(`${t('vote')} ${v.number} · ${fmtDate(v.date)}`,voteText(v,'title')||voteText(v,'question'))}<div class="detail-grid"><div>${voteBadges(v,ui)}${voteContext(v)}<h2>${t('result')}</h2><div class="result-block">${resultBar(v)}</div><section class="section party-section"><h2>${t('votesByParty')}</h2>${partyResults(groups)}</section><section class="section voter-section"><div class="section-head"><div><h2>${t('members')}</h2><p class="sub">${t('voterFilter')}</p></div></div><div class="choice-filters" role="group" aria-label="${e(t('voterFilter'))}">${['all','yes','no','abstain','absent'].map(key=>`<button type="button" data-choice="${key}" aria-pressed="${key==='all'}"><span>${e(t(key))}</span><strong>${key==='all'?ballots.length:v[key]}</strong></button>`).join('')}</div><p class="sr-status" data-voter-status aria-live="polite"></p><ul class="ballot-list voter-list" data-voter-list>${ballotRows(ballots)}</ul></section></div><aside class="aside"><h3>${t('background')}</h3><dl><dt>${t('stage')}</dt><dd>${e(voteText(v,'stage')||'—')}</dd><dt>${t('officialMatter')}</dt><dd>${v.document?`<a href="${href('legislation',v.document)}">${e(voteText(v,'document'))} →</a>`:e(voteText(v,'document')||'—')}</dd><dt>${t('minutes')}</dt><dd>${e(voteText(v,'minutes')||'—')}</dd><dt>${t('officialVote')}</dt><dd><a href="${e(voteSourceUrl(v))}" target="_blank" rel="noreferrer">${t('openOfficial')}</a></dd><dt>${t('result')}</dt><dd>${v.yes} ${t('yes')} · ${v.no} ${t('no')} · ${v.abstain} ${t('abstain')} · ${v.absent} ${t('absent')}</dd></dl></aside></div></div>`}
function bindVoteFilters(id){
  const ballots=data.ballots.filter(b=>b.voteId===id), extra=toolState(`ballots-${id}`,'name'), config={label:t('members'),search:memberName,sorts:[{key:'name',label:t('members'),value:ballot=>`${ballot.lastName} ${ballot.firstName}`},{key:'party',label:ui('Puolue','Parti','Party'),value:ballot=>titleFor(ballot.party)},{key:'choice',label:t('howVoted'),value:ballot=>choice(ballot.choice)}],facets:[facet('party',ui('Puolue','Parti','Party'),ballots,ballot=>ballot.party,titleFor),facet('choice',t('howVoted'),ballots,ballot=>ballot.choice,choice)]};let filtered=ballots, selected='all';
  root.querySelector('.voter-section .section-head')?.insertAdjacentHTML('beforeend',`<div class="data-actions">${exportButtons('ballots',lang)}</div>`);
  const redraw=()=>{filtered=applyCollection(filterBallots(ballots,selected),extra,config,lang);$('[data-voter-list]').innerHTML=ballotRows(filtered);$('[data-voter-status]').textContent=countText('members',filtered.length)};
  document.querySelectorAll('[data-choice]').forEach(button=>button.onclick=()=>{selected=button.dataset.choice;document.querySelectorAll('[data-choice]').forEach(item=>item.setAttribute('aria-pressed',String(item===button)));redraw()});
  config.facets = config.facets.filter(facet => facet.key !== 'choice');
  addTools(root.querySelector('.choice-filters'),'ballots',extra,config,redraw);
  redraw();
  bindExportButtons(root,'ballots',()=>ballotExportRows(filtered),`vahtikissa-aanestys-${id}`);
}
function members(id,insights){
  if(id)return memberDetail(data.members.find(m=>m.id===id),insights);
  const controls=state.memberFilters,extra=toolState('members','name'),config=memberTools(data.members),parties=[...new Set(data.members.map(m=>m.party).filter(Boolean))].sort((a,b)=>titleFor(a).localeCompare(titleFor(b),lang));
  const renderList=items=>items.length?table([t('members'),t('participation'),t('partyLine'),t('speeches')],memberRows(items)):`<div class="empty">${t('noData')}</div>`;
  root.innerHTML=`<div class="page">${header(t('parliament'),t('members'))}<p class="sub">${ui('Mukana ovat myös seuranta-ajanjakson entiset edustajat.','Även tidigare ledamöter under uppföljningsperioden ingår.','Includes MPs who served earlier in the reporting period.')}</p><div class="filters member-filters"><input type="search" data-member-query aria-label="${e(t('searchMembers'))}" placeholder="${e(t('searchMembers'))}" value="${e(controls.query)}"><label class="filter-control"><span>${ui('Puolue','Parti','Party')}</span><select data-member-party><option value="all">${ui('Kaikki puolueet','Alla partier','All parties')}</option>${parties.map(party=>`<option value="${e(party)}">${e(titleFor(party))}</option>`).join('')}</select></label></div><div class="data-actions"><p class="filter-summary" data-member-count aria-live="polite"></p>${exportButtons('members',lang)}</div><div data-list></div></div>`;
  const query=$('[data-member-query]'),party=$('[data-member-party]');party.value=controls.party;
  config.facets = [];
  const matches = insights.mountMemberFilters($('.member-filters'), data.members, controls, {lang,ui,t,memberStatus,districtName,facetOptions,onChange:()=>redraw()});
  let filtered=[];const redraw=()=>{filtered=compare(applyCollection(filterAndSortMembers(data.members,controls,partyNames).filter(matches),extra,config,lang));$('[data-member-count]').textContent=countText('members',filtered.length);$('[data-list]').innerHTML=renderList(filtered)};
  const compare=attendanceComparison(root.querySelector('.data-actions'),extra,ui,redraw);
  query.oninput=event=>{controls.query=event.target.value;redraw()};party.onchange=event=>{controls.party=event.target.value;redraw()};addTools(root.querySelector('.data-actions'),'members',extra,config,redraw);redraw();
  bindExportButtons(root,'members',()=>filtered.map(member=>({id:member.id,name:memberName(member),party:titleFor(member.party),participationPercent:participation(member),...member.attendance,votes:member.stats?.votes,partyLinePercent:member.stats?.loyalty,speeches:member.stats?.speeches})),'vahtikissa-kansanedustajat');
}
let activeMemberId=null;
async function loadSpeechTexts(items){
  const chunks=[...new Set(items.map(item=>item.textChunk).filter(Number.isInteger))];
  const results=await Promise.allSettled(chunks.map(chunk=>{
    if(!speechTextPromises.has(chunk))speechTextPromises.set(chunk,fetchJSONWithTimeout(`./data/speech-texts-${chunk}.json`).then(value=>{
      Object.assign(speechTexts,value);loadedSpeechChunks.add(chunk);speechTextErrors.delete(chunk);return value;
    }).catch(error=>{speechTextPromises.delete(chunk);speechTextErrors.set(chunk,error);throw error}));
    return speechTextPromises.get(chunk);
  }));
  const failed=results.find(result=>result.status==='rejected');
  if(failed)throw failed.reason;
  return speechTexts;
}
function loadSpeechSearchIndex(){if(!speechSearchPromise)speechSearchPromise=Promise.all([fetchJSONWithTimeout('./data/speech-search.json').then(decodeSpeechSearchIndex),parliamentLoader.loadSpeeches()]).then(([index,metadata])=>{if(index.length!==metadata.length)throw new Error('Speech search index does not match speech metadata');speechSearchTexts=index;return index}).catch(error=>{speechSearchPromise=null;throw error});return speechSearchPromise}
function loadSpeechAnalytics(){if(!speechAnalyticsPromise)speechAnalyticsPromise=fetchJSONWithTimeout('./data/speech-analytics.json').catch(error=>{speechAnalyticsPromise=null;throw error});return speechAnalyticsPromise}
function speechAnalyticsView(analytics,topic='all'){
  const bucket=analytics?.topics?.[topic]||analytics?.topics?.all||{members:[],parties:[]};
  const metric=item=>`${item.words.toLocaleString(lang)} ${ui('sanaa','ord','words')} · ${item.speeches.toLocaleString(lang)} ${ui('puheenvuoroa','anföranden','speeches')} · ${item.averageWords} ${ui('sanaa/puhe','ord/anförande','words per speech')}`;
  const rank=(items,label,name)=>`<section><h3>${label}</h3><ol role="list" aria-label="${e(label)}">${items.slice(0,5).map((item,index)=>`<li><span aria-hidden="true">${index+1}</span><div><strong>${item.mpId?`<a class="mp-name-link" href="${href('members',item.mpId)}">${e(name(item))}</a>`:e(name(item))}</strong><small>${e(metric(item))}</small></div><span class="analytics-bar" aria-hidden="true" style="--rank:${percent(item.words,items[0]?.words||1)}%"></span></li>`).join('')||`<li>${t('noData')}</li>`}</ol></section>`;
  return `<div class="section-head"><div><span class="eyebrow">${ui('Puheanalytiikka','Anförandeanalys','Speech analysis')}</span><h2>${topic==='all'?(ui('Ketkä puhuvat eniten?','Vem talar mest?','Who speaks most?')):policyTopicLabel(topic,lang)}</h2><p class="sub">${ui('Koko seuranta-aineisto: vain aihevalinta rajaa tätä vertailua. Sanamäärä kuvaa pituutta ja puheenvuorojen määrä esiintymistiheyttä.','Hela uppföljningsmaterialet: endast ämnesvalet avgränsar denna jämförelse. Ordmängden beskriver längd; antalet beskriver frekvens.','This comparison covers the full period. Only the topic filter applies. Word counts show length and speech counts show frequency.')}</p></div></div><div class="speech-rankings">${rank(bucket.members,ui('Kansanedustajat','Ledamöter','MPs'),memberName)}${rank(bucket.parties,ui('Puolueet','Partier','Parties'),item=>titleFor(item.party))}</div>`;
}
function memberDetail(m,{mountMemberInsights,memberSectionNavigation,bindMemberSections}){if(!m)return notFound();if(activeMemberId!==m.id){state.memberSpeeches=1;state.memberVotes=1}activeMemberId=m.id;
  const ballots=data.ballots.filter(ballot=>ballot.mpId===m.id),ids=new Set(ballots.map(ballot=>ballot.voteId));
  const votes=data.votes.filter(vote=>ids.has(vote.id)),speechesForMember=data.speeches.filter(speech=>speech.mpId===m.id);
  const voteState=toolState(`member-votes-${m.id}`,'date','desc'),speechState=toolState(`member-speeches-${m.id}`,'date','desc');
  const voteConfig=voteTools(votes),speechConfig={...speechTools(speechesForMember),search:speech=>[speech.agenda,speech.agendaSv,speech.type]};
  voteConfig.facets.push(facet('choice',t('howVoted'),votes,vote=>ballots.find(ballot=>ballot.voteId===vote.id)?.choice,choice));
  root.innerHTML=`<div class="page member-page">
    <header class="member-cover">
      <div class="member-cover-banner" aria-hidden="true"></div>
      <div class="member-identity">
        <div class="member-identity-text"><span class="eyebrow">${t('parliament')}</span><h1>${e(memberName(m))}</h1><a class="member-party-link" href="${href('parties',m.party)}">${e(titleFor(m.party))}</a><p class="sub">${t('mpActivity')}</p></div>
      </div>
      ${memberSectionNavigation(m,lang)}
    </header>
    <div class="member-columns">
      <div class="member-feed" id="member-activity" tabindex="-1">
        <section class="member-feed-card" id="member-votes" tabindex="-1"><h2>${t('recentVotes')}</h2><div data-member-vote-tools></div><div class="data-actions">${exportButtons('member-votes',lang)}</div><p role="status" data-member-vote-count></p><div data-member-votes></div><div data-member-votes-more></div></section>
        <section class="member-feed-card" id="member-speeches" tabindex="-1"><h2>${t('mpSpeeches')}</h2><div data-member-speech-tools></div><div class="data-actions">${exportButtons('member-speeches',lang)}</div><p role="status" data-member-speech-count></p><div data-member-speeches></div><div data-member-speeches-more></div></section>
      </div>
      <aside class="member-sidebar" aria-label="${ui('Edustajan tiedot','Uppgifter om ledamoten','MP details')}">
        <section class="member-summary">${attendanceContext(m,ui,true)}<h2>${ui('Toimintaluvut','Aktivitetsmått','Activity figures')}</h2><dl class="member-metrics"><div><dt>${t('participation')}</dt><dd>${participation(m)==null?"—":participation(m)+"%"} <small>(${participationVotes(m)} ${t("recordedVotes")})</small></dd></div><div><dt>${t('partyLine')}</dt><dd>${m.stats.loyalty}%</dd></div><div><dt>${t('speeches')}</dt><dd>${m.stats.speeches.toLocaleString(lang)}</dd></div><div><dt>${t('votes')}</dt><dd>${m.stats.votes.toLocaleString(lang)}</dd></div></dl><p class="sub">${m.stats.yes} ${t('yes')} · ${m.stats.no} ${t('no')} · ${m.stats.abstain} ${t('abstain')}</p><details class="member-stats-note"><summary>${ui('Miten luvut lasketaan?','Hur beräknas måtten?','How are these figures calculated?')}</summary><p class="sub">${e(participationInfo())}</p></details></section>
        <div class="member-insights"></div>
      </aside>
    </div>
  </div>`;
  mountMemberInsights(root.querySelector('.member-insights'),m,lang);
  bindMemberSections(root,m,data);
  const memberSpeechList=$('[data-member-speeches]');
  let filteredVotes=[],filteredSpeeches=[],version=0;
  const redrawVotes=()=>{filteredVotes=applyCollection(votes,voteState,voteConfig,lang);state.memberVotes=Math.max(1,Math.min(state.memberVotes,Math.ceil(filteredVotes.length/PAGE.memberVotes)||1));$('[data-member-vote-count]').textContent=`${filteredVotes.length} ${t('votes').toLocaleLowerCase(lang)}`;$('[data-member-votes]').innerHTML=table([t('day'),t('matter'),t('result')],voteRows(pageSlice(filteredVotes,state.memberVotes,PAGE.memberVotes),m.id));$('[data-member-votes-more]').innerHTML=pagination('memberVotes',filteredVotes.length);bindPagination('memberVotes',redrawVotes)};
  const redrawSpeeches=()=>{
    const current=++version;filteredSpeeches=applyCollection(speechesForMember,speechState,speechConfig,lang);
    state.memberSpeeches=Math.max(1,Math.min(state.memberSpeeches,Math.ceil(filteredSpeeches.length/PAGE.memberSpeeches)||1));const shown=pageSlice(filteredSpeeches,state.memberSpeeches,PAGE.memberSpeeches);
    const paint=()=>{
      if(current!==version||!memberSpeechList.isConnected)return;
      preservePageScroll(root,()=>preserveFocus(memberSpeechList,()=>{memberSpeechList.innerHTML=speechList(shown);bindSpeechToggles(paint)}));
    };
    $('[data-member-speech-count]').textContent=`${filteredSpeeches.length} ${t('speechTurns')}`;
    paint();$('[data-member-speeches-more]').innerHTML=pagination('memberSpeeches',filteredSpeeches.length);bindPagination('memberSpeeches',redrawSpeeches);
    loadSpeechTexts(shown).then(paint,paint);
  };
  mountCollectionTools($('[data-member-vote-tools]'),'member-votes',voteState,voteConfig,lang,()=>{state.memberVotes=1;redrawVotes()});
  mountCollectionTools($('[data-member-speech-tools]'),'member-speeches',speechState,speechConfig,lang,()=>{state.memberSpeeches=1;redrawSpeeches()});
  bindExportButtons(root,'member-votes',()=>voteExportRows(filteredVotes).map(row=>({...row,choice:choice(ballots.find(ballot=>ballot.voteId===row.id)?.choice)})),`vahtikissa-${safeFilename(memberName(m))}-aanestykset`);
  bindExportButtons(root,'member-speeches',()=>speechExportRows(filteredSpeeches),`vahtikissa-${safeFilename(memberName(m))}-puheet`);
  redrawVotes();redrawSpeeches();
}
function speechSpeaker(speech) {
  const name = e(memberName(speech));
  return speech.mpId && data.members.some(member => member.id === speech.mpId)
    ? `<a class="speech-speaker" href="${href('members',speech.mpId)}">${name}</a>`
    : `<span class="speech-speaker">${name}</span>`;
}
function speechList(items, detail = false) {
  if (!items.length) return `<div class="empty">${t('noData')}</div>`;
  return items.map(s => {
    const documents = lang === 'sv' && s.documentsSv?.length ? s.documentsSv : s.documents;
    const text = speechTexts[s.id] ?? s.text;
    const long = !detail && isLongSpeech(text);
    const partyKey = /^[a-z]+$/.test(s.party) ? s.party : 'other';
    const articleId = speechElementId(s.id), textId = articleId + '-text';
    const chunk = s.textChunk;
    const heading = detail ? 'h2' : 'h3';
    const agenda = (lang === 'sv' && s.agendaSv) || s.agenda || t('speeches');
    let transcript;
    if (text) {
      const body = speechParagraphs(text).map(p => `<p>${e(p)}</p>`).join('');
      transcript = `<blockquote id="${e(textId)}" class="speech-text${long?' collapsed':''}">${body}</blockquote>`;
    } else if (speechTextErrors.has(chunk)) {
      transcript = `<div class="speech-load-error" role="alert">
        <p>${ui('Puhetekstiä ei saatu ladattua. Yritä uudelleen.','Taltexten kunde inte laddas. Försök igen.','The transcript could not be loaded. Please try again.')}</p>
        <button type="button" data-speech-retry="${e(chunk)}" data-speech-id="${e(s.id)}">${ui('Yritä uudelleen','Försök igen','Try again')}</button>
      </div>`;
    } else if (chunk == null || loadedSpeechChunks.has(chunk)) {
      transcript = `<p class="sub">${ui('Puhetekstiä ei ole tässä aineistossa.','Taltexten saknas i materialet.','The transcript is not available in this dataset.')}</p>`;
    } else {
      transcript = `<button type="button" data-speech-load data-speech-id="${e(s.id)}">${ui('Lue puhe','Läs talet','Read transcript')}</button>`;
    }
    const links = documents?.map((doc, index) => {
      const id = s.documents?.[index]?.label, name = e(doc.label || doc.name);
      return id ? `<a href="${href('legislation',id)}">${name} →</a>` : `<span>${name}</span>`;
    }).join(' · ');
    return `<article class="speech speech-party-${partyKey}" id="${e(articleId)}" tabindex="-1">
      <div class="speech-meta">
        <time class="date" datetime="${e(s.date)}">${fmtDate(s.date)}</time>
        ${speechSpeaker(s)}<span class="speech-party">${e(titleFor(s.party))}</span>
      </div>
      <${heading}>${e(agenda)}</${heading}>
      ${detail ? '' : `<a class="speech-permalink" href="${href('speeches',s.id)}">${ui('Linkki puheeseen','Länk till anförandet','Speech permalink')} →</a>`}
      ${speechVideoLink(s,lang)}${transcript}
      ${long ? `<button class="speech-toggle" type="button" aria-expanded="false" aria-controls="${e(textId)}">${t('readMore')}</button>` : ''}
      ${links ? `<p class="source-links">${links}</p>` : ''}
    </article>`;
  }).join('');
}
function bindSpeechToggles(repaint){
  root.querySelectorAll('.speech-toggle').forEach(button=>button.onclick=()=>{const text=document.getElementById(button.getAttribute('aria-controls')),expanded=button.getAttribute('aria-expanded')==='true';if(!text)return;text.classList.toggle('collapsed',expanded);button.setAttribute('aria-expanded',String(!expanded));button.textContent=expanded?t('readMore'):t('readLess')});
  root.querySelectorAll('[data-speech-retry]').forEach(button=>button.onclick=async()=>{
    if(button.getAttribute('aria-busy')==='true')return;
    const speech=data.speeches.find(item=>item.id===button.dataset.speechId);if(!speech)return;
    button.setAttribute('aria-busy','true');button.setAttribute('aria-disabled','true');button.textContent=ui('Yritetään uudelleen…','Försöker igen…','Retrying…');
    try{
      await loadSpeechTexts([speech]);if(!button.isConnected)return;
      const restoreFocus=document.activeElement===button;
      repaint?.();
      if(restoreFocus)document.getElementById(speechElementId(speech.id))?.focus({preventScroll:true});
    }catch{
      if(button.isConnected){button.textContent=ui('Yritä uudelleen','Försök igen','Try again');button.removeAttribute('aria-busy');button.removeAttribute('aria-disabled')}
    }
  });
}
function speeches(targetId,{speechDetail,mountResearchControls,filterResearchSpeeches,matchRanges}){
  if (targetId) {
    const speech = data.speeches.find(item => item.id === targetId);
    if (!speech) { root.innerHTML = notFound(); return; }
    speechDetail(root, speech, {header, memberName, t, href});
    const list = $('[data-list]');
    const paint = () => {
      if (!list.isConnected) return;
      list.innerHTML = speechList([speech], true);
      bindSpeechToggles(paint);
    };
    const section = $('[data-speech-analytics]');
    const analysis = loadSpeechAnalytics().then(analytics => {
      if (section.isConnected) section.innerHTML = speechAnalyticsView(analytics);
    }).catch(() => { section.remove(); }).finally(() => { section.setAttribute('aria-busy','false'); });
    return Promise.all([loadSpeechTexts([speech]).then(paint, paint), analysis]);
  }

  const params=new URLSearchParams(location.hash.split('?')[1]||'');
  const researchSettings={lang,mode:['contains','word','phrase'].includes(params.get('match'))?params.get('match'):'contains',scope:params.get('scope')==='text'?'text':'all',exclude:params.get('exclude')||''};
  let indexedTexts;
  const parties=[...new Set(data.speeches.map(s=>s.party).filter(Boolean))].sort((a,b)=>titleFor(a).localeCompare(titleFor(b),lang));
  const speakers=[...new Map(data.speeches.map(s=>[String(s.mpId),s])).values()].sort((a,b)=>memberName(a).localeCompare(memberName(b),lang));
  let filtered=data.speeches,queryMatches=data.speeches,version=0,searchVersion=0,timer;
  const documentId = params.get('document');
  const controls={party:params.get('party')||'all',mpId:params.get('mp')||'all',topic:params.get('topic')||'all'},extra=params.has('q')?collectionState('date','desc'):toolState('speeches','date','desc'),config=speechTools(data.speeches);
  for(const key of ['from','to'])if(/^\d{4}-\d{2}-\d{2}$/.test(params.get(key)||''))extra[key]=params.get(key);
  root.innerHTML=`<div class="page">${header(t('parliament'),t('speeches'),t('allSpeeches'))}<div class="filters speech-filters"><div class="speech-search-field"><input type="search" data-filter aria-label="${e(t('searchSpeeches'))}" placeholder="${e(t('searchSpeeches'))}"><span class="filter-note" data-search-status role="status" aria-live="polite"></span></div><label class="filter-control"><span>${ui('Aihealue','Ämne','Topic')}</span><select data-speech-topic>${topicOptionsHTML(controls.topic)}</select></label><label class="filter-control"><span>${ui('Puolue','Parti','Party')}</span><select data-speech-party><option value="all">${ui('Kaikki puolueet','Alla partier','All parties')}</option>${parties.map(party=>`<option value="${e(party)}">${e(titleFor(party))}</option>`).join('')}</select></label><label class="filter-control"><span>${ui('Kansanedustaja','Ledamot','MP')}</span><select data-speech-member><option value="all">${ui('Kaikki kansanedustajat','Alla ledamöter','All MPs')}</option></select></label></div><section class="speech-analytics" data-speech-analytics aria-busy="true"><p>${t('loading')}</p></section><div class="data-actions"><p class="filter-summary" data-speech-count aria-live="polite"></p>${exportButtons('speeches',lang)}</div><section aria-labelledby="speech-list-heading"><h2 class="sr-only" id="speech-list-heading">${ui('Puheiden hakutulokset','Sökresultat för anföranden','Speech search results')}</h2><div data-list></div><div data-more></div></section></div>`;
  const input=$('[data-filter]'),topicSelect=$('[data-speech-topic]'),partySelect=$('[data-speech-party]'),memberSelect=$('[data-speech-member]'),searchStatus=$('[data-search-status]'),analyticsRoot=$('[data-speech-analytics]');
  input.value=params.get('q')||'';partySelect.value=controls.party;topicSelect.value=controls.topic;
  config.facets = config.facets.filter(facet => ['year','type'].includes(facet.key));
  if (documentId) $('.speech-filters').insertAdjacentHTML('beforebegin',
    '<a href="'+href('legislation',documentId)+'">'+e(documentId)+'</a> · <a href="#/speeches">'+t('speeches')+' →</a>');
  const researchUI=mountResearchControls(root,researchSettings,()=>runSearch());
  const shareParams=()=>{const values=new URLSearchParams({q:input.value.trim(),match:researchSettings.mode,scope:researchSettings.scope,exclude:researchSettings.exclude,mp:controls.mpId,party:controls.party,topic:controls.topic});if(documentId)values.set('document',documentId);for(const key of ['from','to'])if(extra[key])values.set(key,extra[key]);values.set('filters',JSON.stringify({facets:extra.facets,min:extra.min,max:extra.max,sort:extra.sort,direction:extra.direction}));return values;};
  if(params.has('filters')){try{const saved=JSON.parse(params.get('filters'));if(saved&&typeof saved==='object'){extra.facets=Object.fromEntries(config.facets.map(facet=>[facet.key,{include:Array.isArray(saved.facets?.[facet.key]?.include)?saved.facets[facet.key].include.map(String):[],exclude:Array.isArray(saved.facets?.[facet.key]?.exclude)?saved.facets[facet.key].exclude.map(String):[]} ]));extra.min=typeof saved.min==='string'?saved.min:'';extra.max=typeof saved.max==='string'?saved.max:'';if(config.sorts.some(sort=>sort.key===saved.sort))extra.sort=saved.sort;extra.direction=saved.direction==='asc'?'asc':'desc';}}catch{}}
  const updateMemberOptions=()=>{const available=speakers.filter(s=>controls.party==='all'||s.party===controls.party);if(!available.some(s=>String(s.mpId)===controls.mpId))controls.mpId='all';memberSelect.innerHTML=`<option value="all">${ui('Kaikki kansanedustajat','Alla ledamöter','All MPs')}</option>${available.map(s=>`<option value="${e(s.mpId)}">${e(memberName(s))}</option>`).join('')}`;memberSelect.value=controls.mpId};
  const redraw=()=>{
    const current=++version,shown=pageSlice(filtered,state.speeches,PAGE.speeches),list=$('[data-list]');
    const paint=()=>{
      if(current!==version||!input.isConnected)return;
      preservePageScroll(root,()=>preserveFocus(list,()=>{list.innerHTML=speechList(shown);researchUI.annotate(shown,indexedTexts && speechTexts,input.value);bindSpeechToggles(paint)}));
    };
    $('[data-speech-count]').textContent=countText('speeches',filtered.length);
    paint();$('[data-more]').innerHTML=pagination('speeches',filtered.length);bindPagination('speeches',redraw);
    loadSpeechTexts(shown).then(paint,paint);
  };
  const updateAnalytics=()=>{analyticsRoot.setAttribute('aria-busy','true');loadSpeechAnalytics().then(analytics=>{if(analyticsRoot.isConnected){preservePageScroll(root,()=>{analyticsRoot.innerHTML=speechAnalyticsView(analytics,controls.topic);});analyticsRoot.setAttribute('aria-busy','false')}}).catch(()=>{if(analyticsRoot.isConnected){analyticsRoot.innerHTML=`<p class="empty">${ui('Analytiikkaa ei voitu ladata.','Analysen kunde inte laddas.','Could not load the analysis.')}</p>`;analyticsRoot.setAttribute('aria-busy','false')}})};
  const applyFilters=()=>{filtered=applyCollection(filterSpeechesBySpeaker(queryMatches,controls),extra,config,lang).filter(s=>!documentId||s.documents?.some(doc=>doc.label===documentId));const pages=Math.max(1,Math.ceil(filtered.length/PAGE.speeches));if(state.speeches>pages)state.speeches=1;redraw();const corpus=applyCollection(filterSpeechesBySpeaker(filterResearchSpeeches(data.speeches,indexedTexts||{}, {...researchSettings,query:''}),controls),extra,config,lang).filter(s=>!documentId||s.documents?.some(doc=>doc.label===documentId));researchUI.update({corpus,filtered,texts:indexedTexts,query:input.value.trim(),params:shareParams(),generatedAt:data.metadata.generatedAt});};
  partySelect.onchange=event=>{controls.party=event.target.value;state.speeches=1;updateMemberOptions();applyFilters()};
  memberSelect.onchange=event=>{controls.mpId=event.target.value;state.speeches=1;applyFilters()};
  topicSelect.onchange=event=>{controls.topic=event.target.value;state.speeches=1;applyFilters();updateAnalytics()};
  function runSearch(){clearTimeout(timer);const request=++searchVersion;timer=setTimeout(async()=>{if(!input.isConnected||request!==searchVersion)return;const query=input.value.trim();state.speeches=1;if(query||researchSettings.exclude){searchStatus.textContent=ui('Ladataan puheiden hakuindeksi…','Sökindexet laddas…','Loading the speech search index…');input.setAttribute('aria-busy','true');try{await loadSpeechSearchIndex();if(!input.isConnected||request!==searchVersion)return;indexedTexts=Object.fromEntries(data.speeches.map((speech,index)=>[speech.id,speechSearchTexts[index]]));queryMatches=filterResearchSpeeches(data.speeches,indexedTexts,{...researchSettings,query});searchStatus.textContent=''}catch{if(input.isConnected&&request===searchVersion)searchStatus.textContent=ui('Hakua ei voitu ladata.','Sökningen kunde inte laddas.','Search could not be loaded. Please try again.')}finally{if(input.isConnected&&request===searchVersion)input.setAttribute('aria-busy','false')}}else{queryMatches=data.speeches;searchStatus.textContent=''}if(!input.isConnected||request!==searchVersion)return;applyFilters()},250)}
  input.oninput=runSearch;
  addTools(root.querySelector('.speech-analytics'),'speeches',extra,config,()=>{state.speeches=1;applyFilters()});
  bindExportButtons(root,'speeches',async()=>{const items=[...filtered],rows=speechExportRows(items),query=input.value.trim(),settings={...researchSettings},filters=String(shareParams());await loadSpeechTexts(items);return rows.map((row,index)=>({...row,text:speechTexts[items[index].id]||'',occurrences:matchRanges(speechTexts[items[index].id],query,settings.mode).length,query,matchMode:settings.mode,searchScope:settings.scope,exclude:settings.exclude,filters,generatedAt:data.metadata.generatedAt}));},'vahtikissa-puheenvuorot');updateMemberOptions();applyFilters();updateAnalytics();if(input.value||researchSettings.exclude)runSearch()
}
function legislation(id, { matterTypeNames, statuses, legislationSteps, legislationStepNotes }) {
  const matterTypeName = item => {
    const code = legislationMatterType(item);
    return matterTypeNames[code]?.[lang] || code;
  };
  const legislationToneLabel = tone => statuses[lang][tone] || tone;
  if(id){
    const item=data.legislation.find(matter=>matter.id===id);if(!item)return notFound();
    const votes=data.votes.filter(vote=>item.voteIds.includes(vote.id));
    const document=lang==='sv'&&item.documentSv||item.document,title=lang==='sv'&&item.titleSv||item.title;
    const stages=lang==='sv'&&item.stagesSv?.length?item.stagesSv:item.stages;
    const decision=lang==='sv'&&item.decisionSv||item.decision,tone=legislationStatusTone(item),phase=legislationPhase(item),steps=legislationSteps[lang];
    const currentStage=stages.at(-1)||legislationToneLabel(tone);
    const nextText=tone==='ongoing'?(legislationStepNotes[lang][Math.min(phase+1,6)]):(ui('Asian eduskuntakäsittely on päättynyt. Virallisesta lähteestä löydät päätökset, asiakirjat ja voimaantulotiedot.','Behandlingen i riksdagen är avslutad. Öppna den officiella källan för beslut, dokument och ikraftträdande.','Parliament has finished considering this matter. See the official source for decisions, documents and dates of entry into force.'));
    const timeline=`<ol class="legislation-timeline" role="list" aria-label="${e(ui('Lakiehdotuksen tyypillinen käsittely','Lagförslagets typiska behandling','Typical stages of a bill'))}">${steps.map((step,index)=>`<li class="${index<phase?'done':index===phase?'current':'upcoming'}" ${index===phase?'aria-current="step"':''}><span aria-hidden="true">${index<phase?'✓':index+1}</span><span class="sr-only">${index<phase?ui('Aiempi vaihe','Tidigare skede','Earlier stage'):index===phase?ui('Nykyinen vaihe','Nuvarande skede','Current stage'):ui('Myöhempi vaihe','Senare skede','Later stage')}: </span><strong>${e(step)}</strong></li>`).join('')}</ol>`;
    return `<div class="page legislation-detail">${header(document,title,ui('Seuraa asian vaihetta, päätöstä ja siihen liittyviä äänestyksiä.','Följ ärendets skede, beslut och omröstningar.','Follow the stages, decision and votes on this matter.'))}<div class="matter-summary"><div><span class="matter-type">${e(matterTypeName(item))}</span><span class="status-pill status-${tone}">${e(decision||legislationToneLabel(tone))}</span></div><dl><div><dt>${ui('Vireille','Inkom','Introduced')}</dt><dd>${fmtDate(item.firstDate)}</dd></div><div><dt>${t('updated')}</dt><dd>${fmtDate(item.latestDate)}</dd></div><div><dt>${t('votes')}</dt><dd>${item.voteIds.length}</dd></div><div><dt>${ui('Muutosehdotukset','Ändringsförslag','Amendments')}</dt><dd>${item.amendmentCount}</dd></div></dl></div><section class="legislation-process"><div class="section-head"><div><span class="eyebrow">${ui('Nykyinen vaihe','Nuvarande skede','Current stage')}</span><h2>${e(currentStage)}</h2></div><span class="process-count">${Math.min(phase+1,7)} / 7</span></div>${timeline}<div class="process-explanation"><div><strong>${ui('Mitä tässä vaiheessa tapahtuu?','Vad sker i detta skede?','What happens at this stage?')}</strong><p>${e(legislationStepNotes[lang][phase])}</p></div><div><strong>${tone==='ongoing'?(ui('Mitä seuraavaksi?','Vad händer härnäst?','What happens next?')):(ui('Käsittely päättynyt','Behandlingen avslutad','Consideration complete'))}</strong><p>${e(nextText)}</p></div></div><p class="process-caveat">${ui('Kuvattu prosessi on lakiehdotuksen tyypillinen eteneminen. Muut valtiopäiväasiat voivat noudattaa erilaista järjestystä.','Processen är den typiska gången för lagförslag. Andra riksdagsärenden kan följa en annan ordning.','These are the typical stages of a bill. Other parliamentary matters may follow a different process.')}</p></section><div class="detail-grid legislation-detail-grid"><section><div class="section-head"><h2>${t('votes')}</h2><span class="count">${votes.length}</span></div>${votes.length?table([t('day'),t('vote'),t('result')],voteRows(votes)):`<div class="empty">${ui('Asiaan ei liity nimettyjä täysistuntoäänestyksiä.','Inga registrerade omröstningar i detta ärende.','No recorded plenary votes are linked to this matter.')}</div>`}</section><aside class="aside"><h3>${ui('Asian tiedot','Ärendeuppgifter','Matter details')}</h3><dl><dt>${ui('Tyyppi','Typ','Type')}</dt><dd>${e(matterTypeName(item))}</dd><dt>${t('stage')}</dt><dd>${stages.map(stage=>e(stage)).join('<br>')||'—'}</dd>${decision?`<dt>${t('result')}</dt><dd><span class="status-pill status-${tone}">${e(decision)}</span></dd>`:''}<dt>${t('officialMatter')}</dt><dd><a href="${e(item.url)}" target="_blank" rel="noreferrer">${t('openOfficial')}</a></dd></dl></aside></div></div>`;
  }
  const types=[...new Set(data.legislation.map(legislationMatterType))].sort();
  const committees=committeeOptions(data.legislation,lang);
  const counts=data.legislation.reduce((result,item)=>{const tone=legislationStatusTone(item);result[tone]=(result[tone]||0)+1;return result},{});
  const controls={query:'',status:'all',type:'all',topic:'all',committee:'all',sort:'date-desc'},extra=toolState('legislation','date','desc'),config={
    ...voteTools(data.legislation),label:t('legislation'),date:item=>item.latestDate||item.firstDate,
    sorts:[{key:'date',label:t('updated'),value:item=>item.latestDate||item.firstDate},{key:'title',label:t('matter'),value:item=>(lang==='sv'&&item.titleSv)||item.title},{key:'votes',label:t('votes'),value:item=>item.voteIds.length},{key:'amendments',label:ui('Muutosehdotukset','Ändringsförslag','Amendments'),value:item=>item.amendmentCount}],
    number:{label:t('votes'),value:item=>item.voteIds.length,...numberBounds(data.legislation,item=>item.voteIds.length)},facets:[...voteTools(data.legislation).facets.filter(item=>['topic','committee'].includes(item.key)),facet('status',ui('Tila','Status','Status'),data.legislation,legislationStatusTone,legislationToneLabel),facet('type',ui('Asiatyyppi','Ärendetyp','Type of matter'),data.legislation,legislationMatterType,key=>matterTypeNames[key]?.[lang]||key)]};
  let filtered=[];
  const renderRows=items=>items.map(item=>{const document=lang==='sv'&&item.documentSv||item.document,title=lang==='sv'&&item.titleSv||item.title,stages=lang==='sv'&&item.stagesSv?.length?item.stagesSv:item.stages,decision=lang==='sv'&&item.decisionSv||item.decision,tone=legislationStatusTone(item),phase=legislationPhase(item),status=decision||stages.at(-1)||legislationToneLabel(tone),updated=item.latestDate||item.firstDate;return `<tr><td><div class="matter-labels"><span class="matter-type">${e(matterTypeName(item))}</span>${euBadge(item)}<a class="row-link" href="${href('legislation',item.id)}">${e(document)}</a></div><span class="sub">${e(title)}</span>${item.url?`<a class="source-inline" href="${e(item.url)}" target="_blank" rel="noreferrer">${t('officialMatter')} ↗</a>`:''}</td><td><span class="status-pill status-${tone}">${e(status)}</span><span class="process-mini" title="${e(`${legislationSteps[lang][phase]} · ${phase+1}/7`)}"><span style="width:${percent(phase+1,7)}%"></span></span><span class="sub">${e(legislationSteps[lang][phase])} · ${phase+1}/7</span></td><td class="date"><time datetime="${e(updated)}">${fmtDate(updated)}</time></td><td>${item.voteIds.length}</td><td>${item.amendmentCount}</td></tr>`}).join('');
  const redraw=()=>{filtered=applyCollection(filterAndSortLegislation(filterAIItems('legislation',data.legislation),controls),extra,config,lang);state.legislation=Math.max(1,Math.min(state.legislation,Math.ceil(filtered.length/PAGE.legislation)||1));const shown=pageSlice(filtered,state.legislation,PAGE.legislation);$('[data-legislation-list]').innerHTML=filtered.length?table([t('matter'),ui('Tila ja vaihe','Status och skede','Status and stage'),t('updated'),t('votes'),ui('Muutokset','Ändringar','Amendments')],renderRows(shown)):`<div class="empty">${t('noData')}</div>`;root.querySelectorAll('[data-legislation-list] tbody tr').forEach((row,index)=>row.querySelector('td:first-child .sub')?.insertAdjacentHTML('afterend',`${topicTags(shown[index])}${aiTagBadges('legislation',shown[index],lang)}${committeeTags(shown[index])}`));$('[data-legislation-count]').textContent=countText('legislation',filtered.length);$('[data-legislation-more]').innerHTML=pagination('legislation',filtered.length);bindPagination('legislation',redraw)};
  root.innerHTML=`<div class="page legislation-page">${header(t('parliament'),t('legislation'),ui('Näe, mitä ehdotuksia käsitellään, missä vaiheessa ne ovat ja miten eduskunta on päättänyt.','Se vilka förslag som behandlas, var i processen de befinner sig och hur riksdagen har beslutat.','See which proposals are under consideration, how far they have progressed and what Parliament has decided.'))}<div class="legislation-stats"><div class="status-ongoing"><strong>${counts.ongoing||0}</strong><span>${legislationToneLabel('ongoing')}</span></div><div class="status-approved"><strong>${(counts.approved||0)+(counts.changed||0)}</strong><span>${legislationToneLabel('approved')}</span></div><div class="status-rejected"><strong>${counts.rejected||0}</strong><span>${legislationToneLabel('rejected')}</span></div><div><strong>${data.legislation.length}</strong><span>${ui('Kaikki asiat','Alla ärenden','All matters')}</span></div></div><details class="process-guide"><summary>${ui('Miten lakiehdotus etenee?','Hur blir ett lagförslag lag?','How does a bill become law?')}</summary><ol>${legislationSteps[lang].map((step,index)=>`<li><span>${index+1}</span><div><strong>${e(step)}</strong><p>${e(legislationStepNotes[lang][index])}</p></div></li>`).join('')}</ol></details><div class="filters legislation-controls"><input type="search" data-legislation-filter aria-label="${e(t('searchLaws'))}" placeholder="${e(t('searchLaws'))}"><label class="filter-control"><span>${ui('Tila','Status','Status')}</span><select data-legislation-status><option value="all">${ui('Kaikki tilat','Alla statusar','All statuses')}</option>${['ongoing','approved','changed','rejected','withdrawn','expired','closed'].map(tone=>`<option value="__${tone}__">${e(legislationToneLabel(tone))}</option>`).join('')}</select></label><label class="filter-control"><span>${ui('Asiatyyppi','Ärendetyp','Type of matter')}</span><select data-legislation-type><option value="all">${ui('Kaikki tyypit','Alla typer','All types')}</option>${types.map(type=>`<option value="${e(type)}">${e(matterTypeNames[type]?.[lang]||matterTypeNames[type]?.fi||type)} (${e(type)})</option>`).join('')}</select></label></div><p class="filter-summary" data-legislation-count aria-live="polite"></p><div data-legislation-list></div><div data-legislation-more></div></div>`;
  $('.legislation-controls').insertAdjacentHTML('beforeend',`<label class="filter-control"><span>${ui('Aihealue','Ämne','Topic')}</span><select data-legislation-topic>${topicOptionsHTML(controls.topic)}</select></label><label class="filter-control"><span>${ui('Valiokunta','Utskott','Committee')}</span><select data-legislation-committee><option value="all">${ui('Kaikki valiokunnat','Alla utskott','All committees')}</option>${committees.map(([value,label])=>`<option value="${e(value)}">${e(label)}</option>`).join('')}</select></label>`);
  $('[data-legislation-count]').insertAdjacentHTML('afterend',`<div class="data-actions">${exportButtons('legislation',lang)}</div>`);
  $('[data-legislation-filter]').oninput=event=>{controls.query=event.target.value;state.legislation=1;redraw()};
  $('[data-legislation-status]').onchange=event=>{controls.status=event.target.value;state.legislation=1;redraw()};
  $('[data-legislation-type]').onchange=event=>{controls.type=event.target.value;state.legislation=1;redraw()};
  $('[data-legislation-topic]').onchange=event=>{controls.topic=event.target.value;state.legislation=1;redraw()};
  $('[data-legislation-committee]').onchange=event=>{controls.committee=event.target.value;state.legislation=1;redraw()};
  addTools(root.querySelector('[data-legislation-count]'),'legislation',extra,config,()=>{state.legislation=1;redraw()});
  bindExportButtons(root,'legislation',()=>filtered.map(item=>({document:lang==='sv'&&item.documentSv||item.document,title:lang==='sv'&&item.titleSv||item.title,type:legislationMatterType(item),topics:policyTopicKeys(item).map(key=>policyTopicLabel(key,lang)),committees:(item.committees||[]).map(committee=>lang==='sv'?committee.nameSv||committee.name:committee.name||committee.nameSv),status:lang==='sv'&&item.decisionSv||item.decision,firstDate:item.firstDate,latestDate:item.latestDate,votes:item.voteIds.length,amendments:item.amendmentCount,officialUrl:item.url,last_fetched_at:item.last_fetched_at||data.metadata.last_fetched_at})),'vahtikissa-lakiasiat');redraw();
}


function parties(id, {groupOverview}) {
  if (!id) return `<div class="page parties-page">${header(t('parliament'),t('parties'))}${programmeEntry()}<div class="cards"></div></div>`;
  const group = data.parties.find(p => p.code === id);
  if (!group) return notFound();
  const members = data.members.filter(m => m.party === id);
  const rows = table([t('members'),t('participation'),t('partyLine'),t('speeches')],memberRows(members));
  return groupOverview(group,rows,{header,titleFor,programmeEntry,lang,ui,t});
}
function sessions(id){
  if(id){
    const session=data.sessions.find(item=>item.id===id);if(!session)return notFound();
    const ids=new Set(session.voteIds),votes=data.votes.filter(vote=>ids.has(vote.id));
    const rows=data.speeches.map(speech=>'<tr><td>'+fmtDate(speech.date)+'</td><td><a href="'+href('members',speech.mpId)+'">'+e(memberName(speech))+'</a><span class="sub">'+e(titleFor(speech.party))+'</span></td><td><a href="'+href('speeches',speech.id)+'">'+e(lang==='sv'&&speech.agendaSv||speech.agenda||t('speeches'))+'</a>'+speechVideoLink(speech,lang,{exactOnly:true})+'</td></tr>').join('');
    return '<div class="page">'+header(t('sessions'),lang==='sv'&&session.titleSv||session.title,fmtDate(session.date))+speechVideoLink(session,lang)+(data.speeches.length ? '<button type="button" class="session-jump" data-session-jump>'+t('speeches')+' ('+data.speeches.length+') ↓</button>' : '')+'<section class="section"><h2>'+t('votes')+'</h2>'+(votes.length?table([t('day'),t('matter'),t('result')],voteRows(votes)):'<p>'+ui('Istunnossa ei ole kirjattuja nimettyjä äänestyksiä.','Inga namnupprop är registrerade i detta plenum.','No recorded roll-call votes in this session.')+'</p>')+'</section><section class="section session-speeches"><h2>'+t('speeches')+' ('+data.speeches.length+')</h2>'+(rows?table([t('day'),t('members'),t('matter')],rows):'<p>'+t('noData')+'</p>')+'</section></div>';
  }
  return '<div class="page">'+header(t('parliament'),t('sessions'),ui('Istunnot, joissa on julkaistuja äänestyksiä tai puheenvuoroja.','Plenum med publicerade omröstningar eller anföranden.','Sessions with published votes or speeches.'))+'<div class="cards"></div></div>';
}
function notFound(){return `<div class="page">${header('404',ui('Sivua ei löytynyt','Sidan hittades inte','Page not found'))}</div>`}
function groupBy(items,key){return items.reduce((out,item)=>((out[key(item)]||=[]).push(item),out),{})}
function decorateLegislationDetail(item){
  const votes=data.votes.filter(vote=>item.voteIds.includes(vote.id));
  root.querySelector('.page-head')?.insertAdjacentHTML('afterend',`<div class="matter-taxonomy">${topicTags(item)}${committeeTags(item)}</div>`);
  const links = [`<a href="#/speeches?document=${encodeURIComponent(item.id)}">${t('speeches')} →</a>`];
  if (/talousarvioksi vuodelle \d{4}/iu.test(item.title)) links.push(`<a href="#/budget">${t('budget')} →</a>`);
  root.querySelector('.page-head')?.insertAdjacentHTML('afterend',`<div class="source-links">${links.join(' · ')}</div>`);
  const details=root.querySelector('.legislation-detail .aside dl');
  if(details&&(item.committees||[]).length)details.insertAdjacentHTML('afterbegin',`<dt>${ui('Valiokunnat','Utskott','Committees')}</dt><dd>${(item.committees||[]).map(committee=>e(lang==='sv'?committee.nameSv||committee.name:committee.name||committee.nameSv)).join('<br>')}</dd>`);
  if (votes.length) decorateTableCollection('matter-votes',votes,voteTools(votes),items=>table([t('day'),t('vote'),t('result')],voteRows(items)),voteExportRows,`vahtikissa-${safeFilename(item.document)}-aanestykset`);
}
function decorateTableCollection(key,items,config,rows,exportRows,filename,limit=null){
  const target=root.querySelector('.table-wrap')||root.querySelector('.legislation-detail-grid section .empty');if(!target)return;
  const extra=toolState(key,config.sorts[0].key,key.includes('members')?'asc':'desc');
  const holder=document.createElement('div'),list=document.createElement('div'),status=document.createElement('p');status.className='filter-summary';status.setAttribute('role','status');
  target.before(holder,status,list);target.remove();holder.insertAdjacentHTML('afterend',`<div class="data-actions">${exportButtons(key,lang)}</div>`);
  let filtered=[];const redraw=()=>{filtered=compare(applyCollection(items,extra,config,lang));const shown=limit?filtered.slice(0,limit):filtered;status.textContent=`${shown.length} / ${filtered.length} ${ui('tulosta','resultat','results')}`;list.innerHTML=shown.length?rows(shown):`<div class="empty">${t('noData')}</div>`};
  const compare=key==='party-members'?attendanceComparison(status,extra,ui,redraw):rows=>rows;
  mountCollectionTools(holder,key,extra,config,lang,redraw);bindExportButtons(root,key,()=>exportRows(limit?filtered.slice(0,limit):filtered),filename);redraw();
}
function decorateOverviewVotes(current){
  const key='overview-votes',list=document.createElement('div');
  const state=toolState(key,'date','desc'),holder=document.createElement('div'),status=document.createElement('p');
  let shown=data.votes.slice(0,8),loading=false;
  status.className='filter-summary';status.setAttribute('role','status');
  root.querySelector('[data-home-vote-tools]').append(holder);
  const panel=foldControls(holder,lang,{key:`collection-${key}`,sort:true,state});
  panel.insertAdjacentHTML('beforeend',`<div class="data-actions">${exportButtons(key,lang)}</div>`);
  panel.append(status,list);
  bindExportButtons(root,key,()=>voteExportRows(shown),'vahtikissa-uusimmat-aanestykset');
  const loadFilters=async()=>{
    if(loading||holder.querySelector('[data-collection]'))return;
    loading=true;holder.textContent=t('loading');holder.setAttribute('aria-busy','true');
    try{
      const [{votes,metadata}]=await Promise.all([parliamentLoader.loadCore(),loadCollectionTools()]);
      if(!current())return;
      if(metadata.generatedAt!==data.metadata.generatedAt){
        parliamentLoader.clear();
        throw new Error('Parliament data was updated');
      }
      const config=voteTools(votes);
      const redraw=()=>{
        const filtered=applyCollection(votes,state,config,lang);
        shown=filtered.slice(0,8);
        status.textContent=`${shown.length} / ${filtered.length} ${ui('tulosta','resultat','results')}`;
        list.innerHTML=homeVoteCards(shown,lang,8,false);
      };
      holder.replaceChildren();
      mountCollectionTools(holder,key,state,config,lang,redraw);
      redraw();
    }catch{
      if(!current())return;
      holder.innerHTML=`<p role="status">${ui('Äänestysten rajauksia ei voitu ladata.','Avgränsningarna för omröstningar kunde inte laddas.','Vote filters could not be loaded.')}</p><button type="button">${ui('Yritä uudelleen','Försök igen','Try again')}</button>`;
      holder.querySelector('button').onclick=()=>render(currentScrollPosition());
    }finally{loading=false;holder.removeAttribute('aria-busy')}
  };
  panel.addEventListener('toggle',()=>{if(panel.open)loadFilters()});
  if(panel.open)loadFilters();
}
function decorateCards(page){
  const target=root.querySelector('.cards');if(!target)return;
  const items=data[page],sessionsPage=page==='sessions';
  const config=sessionsPage?{label:t('sessions'),search:item=>[item.title,item.titleSv,item.id],date:item=>item.date,sorts:[{key:'date',label:t('day'),value:item=>item.date},{key:'votes',label:t('votes'),value:item=>item.voteIds.length},{key:'name',label:t('sessions'),value:item=>(lang==='sv'&&item.titleSv)||item.title}],number:{label:t('votes'),value:item=>item.voteIds.length,...numberBounds(items,item=>item.voteIds.length)},facets:[facet('year',ui('Vuosi','År','Year'),items,item=>item.year)]}:{label:t('parties'),search:item=>titleFor(item.code),sorts:[{key:'name',label:t('parties'),value:item=>titleFor(item.code)},...[['participation',t('participation')],['votes',t('votes')],['speeches',t('speeches')]].map(([key,label])=>({key,label,value:item=>item.stats[key]}))],facets:[facet('party',t('parties'),items,item=>item.code,titleFor)]};
  const extra=toolState(page,config.sorts[0].key,sessionsPage?'desc':'asc'),holder=document.createElement('div'),status=document.createElement('p');status.setAttribute('role','status');status.className='filter-summary';target.before(holder,status);
  const more = document.createElement('div');
  target.after(more);
  const redraw = () => {
    const filtered = applyCollection(items,extra,config,lang);
    status.textContent = sessionsPage
      ? countText('sessions',filtered.length)
      : countText('parties',filtered.length);
    const shown = sessionsPage ? pageSlice(filtered,state.sessions,PAGE.sessions) : filtered;
    target.innerHTML = shown.map(item => {
      if (sessionsPage) {
        const votes = item.voteIds.length, speeches = item.speechCount || 0;
        return `<a class="card" href="${href(page,item.id)}">
          <time class="date" datetime="${e(item.date)}">${fmtDate(item.date)}</time>
          <h2>${e((lang==='sv'&&item.titleSv)||item.title)}</h2>
          <p>${countText('votes',votes)} · ${countText('speeches',speeches)}</p>
        </a>`;
      }
      const active = data.members.filter(m => m.party === item.code && m.status === 'Nykyinen').length;
      return `<a class="card" href="${href(page,item.code)}">
        <span class="pill">${e(item.code.toUpperCase())}</span><h2>${e(titleFor(item.code))}</h2>
        <div class="big">${item.stats.votes ? item.stats.participation + ' %' : '—'}</div>
        <p>${t('participation')} · ${countText('members',active)}</p>
      </a>`;
    }).join('') || `<div class="empty">${t('noData')}</div>`;
    if (sessionsPage) {
      more.innerHTML = pagination('sessions',filtered.length);
      bindPagination('sessions',redraw);
    }
  };
  mountCollectionTools(holder,page,extra,config,lang,()=>{state.sessions=1;redraw()});redraw();
}
function loadOverviewCalendar(anchor, snapshot, current) {
  if (!anchor) return;
  const placeholder = document.createElement('p');
  placeholder.className = 'home-calendar home-calendar-loading';
  placeholder.setAttribute('role', 'status');
  placeholder.textContent = ui('Kalenteria ladataan…', 'Kalendern laddas…', 'Loading calendar…');
  anchor.before(placeholder);
  // Load the calendar as it approaches the viewport. Also prepare it for keyboard navigation.
  let observer, fallback;
  const loadCalendar = async () => {
    observer?.disconnect();
    clearTimeout(fallback);
    if (!current()) return;
    try {
      const { mountHomeCalendar } = await import('./home-calendar.js');
      if (!current()) return;
      mountHomeCalendar(placeholder, lang, snapshot);
      placeholder.remove();
    } catch {
      if (current()) placeholder.textContent = ui('Kalenteria ei voitu ladata.', 'Kalendern kunde inte laddas.', 'The calendar could not be loaded.');
    }
  };
  if ('IntersectionObserver' in window) {
    observer = new IntersectionObserver(entries => {
      if (!current()) observer.disconnect();
      else if (entries.some(entry => entry.isIntersecting)) loadCalendar();
    }, { rootMargin: '200px' });
    observer.observe(placeholder);
  }
  fallback = setTimeout(loadCalendar, 1500);
}
function render(position){
  const canonical = location.hash.replace(/^#\/?tools\/promise-indices?\/?(?=\?|$)/u, '#/tools/promise-index');
  if (canonical !== location.hash) history.replaceState(history.state, '', canonical);
  const r=routeFromHash(location.hash);
  if (!position && root.dataset.route !== location.hash && !location.hash.startsWith('#/budget/')) position={x:0,y:0};
  primaryNavigation.select(navigationPage(r));
  readingView=readingMode(location.search,readingView);
  const sequence=++routeRenderSequence,routeKey=location.hash,renderLanguage=lang,view=readingView;
  const current=()=>sequence===routeRenderSequence&&location.hash===routeKey&&lang===renderLanguage&&readingView===view;
  return preservePageScroll(root,async()=>{
  try {
  root.setAttribute('aria-busy','true');
  // The allocations have their own dataset and only need the small overview for site metadata.
  const dataRoute = isJoulurahat(r) ? { page: 'overview' } : r;
  if(!parliamentLoader.routeReady(dataRoute,view))loadingView();
  const [routeData,viewModule,,followingControls,homeStories,lawModule]=await Promise.all([
    parliamentLoader.loadRoute(dataRoute,view),loadViewModule(r,view),
    ['votes','legislation','programmes','following'].includes(r.page)
      ? import('./ai-insights-app.js').then(module => { insights=module; return module.loadAIInsights(); }) : null,
    r.page==='members'&&r.id?import('./following-controls.js'):null,
    r.page==='overview'?import('./bill-stories/home.js'):null,
    r.page==='legislation'?import('./lawmaking-app.js'):null,
    r.page!=='overview'?loadCollectionTools():null,
    r.page!=='overview'?import('./editorial.js').then(module=>{({recordNotice}=module)}):null,
    r.page === 'speeches' || (r.id && ['members', 'sessions'].includes(r.page)) ? loadSpeechVideos() : null
  ]);
  if(!current())return;
  data=routeData;
  if (r.page !== 'tools') activeToolDraft = undefined;
  lastLoadError=null;
  updateFooterTimestamp();
  applyViewChrome();
  const previousView=root.dataset.route;
  const focusNewRoute = () => {
    if (previousView !== undefined && previousView !== routeKey) root.focus({ preventScroll: true });
  };
  root.dataset.route=location.hash;
  root.setAttribute('aria-busy','true');
  const electionPage = election2027Page(r);
  const params = new URLSearchParams(routeKey.split('?')[1]);
  if (lawPage(r) || ['valiokunnat','muutosloki','valmistelussa','organisaatio'].includes(r.page)) {
    const show = viewModule.renderLaw || viewModule.renderCommittees || viewModule.renderWatchdog || viewModule.renderPreparation || viewModule.renderOrganization;
    await show(root, {lang, current, members: data.members, params, route:r});
    if(current()){focusNewRoute();updateRouteContext(r)}
    return;
  }
  if (isIdeology(r)) {
    viewModule.renderIdeology(root, data.ideology, data, {
      openMember: id => { location.hash = href('members', id); },
      openVote: id => { location.hash = href('votes', id); }
    });
    focusNewRoute();
    updateRouteContext(r);
    return;
  }
  if (r.page === 'meps') {
    focusNewRoute();
    await viewModule.renderMEPs(root, { id: r.id, lang, view, params, current, retry: () => render(currentScrollPosition()) });
    if (current()) updateRouteContext(r);
    return;
  }
  if (isJoulurahat(r)) {
    focusNewRoute();
    await viewModule.renderJoulurahat(root, { lang, view, params, current, retry: () => render(currentScrollPosition()) });
    if (current()) updateRouteContext(r);
    return;
  }
  if (r.page === 'games') {
    if (!gameDrafts.has(r.id)) gameDrafts.set(r.id, {});
    await viewModule.mountGames(root, {
      page: r.id, lang, current, loader: parliamentLoader, draft: gameDrafts.get(r.id), retry: () => render(currentScrollPosition())
    });
    if (current()) {
      if (r.id) root.querySelector('.page')?.insertAdjacentHTML('afterbegin',
        `<p class="games-back"><a href="#/games">${ui('← Pelit ja visat', '← Spel och quiz', '← Games and quizzes')}</a></p>`);
      focusNewRoute();
      updateRouteContext(r);
    }
    return;
  }
  if (r.page === 'tools') {
    if (activeToolDraft?.route !== routeKey) activeToolDraft = { route: routeKey, values: {} };
    const options = { page: r.id, lang, data, current, loader: parliamentLoader, draft: activeToolDraft.values,
      retry: () => render(currentScrollPosition()),
      loadVoteDetail: id => parliamentLoader.loadRoute({ page: 'votes', id }, 'full') };
    const mount = viewModule.mountParticipationTools || viewModule.mountPromiseIndices || viewModule.mountCivicTool;
    focusNewRoute();
    await mount(root, options);
    if (current()) {
      if (r.id) root.querySelector('.page,.easy-page')?.insertAdjacentHTML('afterbegin',
        `<p class="civic-tools-back"><a href="#/tools">${ui('← Kaikki työkalut', '← Alla verktyg', '← All tools')}</a></p>`);
      updateRouteContext(r);
    }
    return;
  }
  if (electionPage) {
    const isCurrent = electionPage === 'ads'
      ? () => sequence === routeRenderSequence && lang === renderLanguage && readingView === view
        && election2027Page(routeFromHash(location.hash)) === 'ads'
      : current;
    const pending = electionPage === 'ads'
      ? viewModule.renderPoliticalAds(root, { lang, view, params, navigation: election2027Nav(lang, 'ads'), isCurrent })
      : viewModule.renderElection2027(root, { lang, view, page: electionPage, params, href: electionHref, isCurrent });
    focusNewRoute();
    await pending;
    if (isCurrent()) updateRouteContext(r);
    return;
  }
  if(r.page==='stories'){
    const bills = await parliamentLoader.loadRoute({ page:'legislation' }, 'full');
    if (!current()) return;
    await viewModule.renderBillStories(root,{
      billIds: bills.legislation.map(matter=>matter.id),
      lang,route:r,current,
      navigate:hash=>{if(pushRoute(hash))render({x:0,y:0})},
      focusFrame:previousView!==undefined&&previousView!==routeKey
    });
    if(current())updateRouteContext(r);
    return;
  }
  if(r.page==='relationships'){
    const relationshipCurrent=()=>sequence===routeRenderSequence&&lang===renderLanguage&&readingView===view&&routeFromHash(location.hash).page==='relationships';
    await viewModule.renderRelationships(root,{lang,view,current:relationshipCurrent});
    if(relationshipCurrent())updateRouteContext(routeFromHash(location.hash));
    return;
  }
  if(r.page==='following'){
    const ai = insights.aiInsightsState();
    const pending = viewModule.renderFollowing(root,{data,lang,view,parliamentLoader,aiIndex:ai.loadFailed?null:ai.index,current,refresh:async()=>{parliamentLoader.clear();await insights.loadAIInsights({refresh:true});return render(currentScrollPosition())}});
    focusNewRoute();
    await pending;
    if(current())updateRouteContext(r);
    return;
  }
  if(isCampaignFinance(r)){
    const pending=viewModule.renderCampaignFinance(root,{lang,view,route:r,current,members:data.members,titleFor});
    focusNewRoute();
    await pending;
    if(current())updateRouteContext(r);
    return;
  }
  const mountFinance = () => {
    if(!r.id || !['members','parties'].includes(r.page))return;
    import('./campaign-finance-app.js').then(module=>{
      if(current())module.mountFinanceProfile(root,{route:r,lang,members:data.members,current,titleFor});
    }).catch(()=>{});
  };
  const mountVoteReference = () => {
    if (r.page !== 'votes' || !r.id || !data.votes.some(vote => vote.id === r.id)) return;
    import('./vote-share.js').then(module => module.mountVoteShare(root, { voteId: r.id, lang, current })).catch(() => {});
  };
  if(readingView==='simple' && r.page !== 'about'){
    const pending=viewModule.renderSimple(root,{data,lang,route:r,loadSpeechTexts,speechTexts,titleFor,lawModule});
    if (r.page === 'overview') loadOverviewCalendar(root.querySelector('[data-home-data]'), data.calendar, current);
    if(homeStories) {
      root.querySelector('[data-home-stories]')?.insertAdjacentHTML('beforebegin',homeStories.renderHomeFeaturedStory(lang));
      homeStories.mountHomeStoryTray(root,lang);
    }
    focusNewRoute();
    const finish=()=>{if(current()){insights?.decorateAI(root,{route:r,data,lang,rerender:render});followingControls?.decorateMemberFollowing(root,{route:r,data,lang});decorateRelationshipsEntry(r);mountFinance();mountVoteReference();updateRouteContext(r)}};
    if(pending?.then)return await pending.finally(finish);
    finish();return;
  }
  let html,pending=null;
  if(r.page==='overview')html=overview(homeStories);else if(r.page==='votes')html=r.id?voteDetail(r.id):null;else if(r.page==='members')html=members(r.id,viewModule);else if(r.page==='parties')html=parties(r.id,viewModule);else if(r.page==='speeches')html=null;else if(r.page==='legislation')html=legislation(r.id,viewModule);else if(r.page==='sessions')html=sessions(r.id);else if(r.page==='programmes')html=null;else if(r.page==='budget')html=null;else if(r.page==='elections')html=null;else if(r.page==='influence')html=null;else if(r.page==='about')html=viewModule.renderAbout({ui,header,t,e});else html=notFound();
  if(r.page==='votes'&&!r.id)voteList();else if(r.page==='speeches')pending=speeches(r.id,viewModule);else if(r.page==='programmes')pending=viewModule.renderProgrammes(root,lang,e);else if(r.page==='budget')pending=viewModule.renderBudget(root,lang,r.id,e);else if(r.page==='elections')pending=viewModule.renderElections(root,lang,e,data.members);else if(r.page==='influence')pending=viewModule.renderInfluence(root,lang,e,data.members,r.id);else if(typeof html==='string')root.innerHTML=html;
  if(r.page==='about')viewModule.mountAboutProject(root.querySelector('[data-about-project]'),ui);
  homeStories?.mountHomeStoryTray(root,lang);
  if(r.page==='votes'&&r.id&&data.votes.some(vote=>vote.id===r.id))bindVoteFilters(r.id);
  const lawPosition = lawModule && currentScrollPosition();
  lawModule?.mountLawDetail(root,r.id);
  if(r.page==='legislation'&&r.id){const item=data.legislation.find(matter=>matter.id===r.id);if(item)decorateLegislationDetail(item)}
  if(r.page==='overview'){
    loadOverviewCalendar(root.querySelector('[data-home-data]'), data.calendar, current);
    decorateOverviewVotes(current);
  }
  if(r.page==='sessions' && r.id && $('[data-session-jump]')) {
    $('[data-session-jump]').onclick = () => {
      const section = $('.session-speeches');
      section.tabIndex = -1;
      section.focus({preventScroll:true});
      section.scrollIntoView({block:'start'});
    };
  }
  if(r.page==='sessions'&&r.id&&data.sessions.find(item=>item.id===r.id)?.voteIds.length){const session=data.sessions.find(item=>item.id===r.id),ids=new Set(session?.voteIds||[]);decorateTableCollection('session-votes',data.votes.filter(vote=>ids.has(vote.id)),voteTools(data.votes.filter(vote=>ids.has(vote.id))),items=>table([t('day'),t('matter'),t('result')],voteRows(items)),voteExportRows,`vahtikissa-istunto-${r.id}`)}
  if(r.page==='parties'&&r.id){const items=data.members.filter(member=>member.party===r.id);decorateTableCollection('party-members',items,memberTools(items),items=>table([t('members'),t('participation'),t('partyLine'),t('speeches')],memberRows(items)),items=>items.map(member=>({id:member.id,name:memberName(member),party:titleFor(member.party),...member.stats,participation:participation(member),...member.attendance})),`vahtikissa-${r.id}-kansanedustajat`)}
  if(['sessions','parties'].includes(r.page)&&!r.id)decorateCards(r.page);
  focusNewRoute();
  if(pending)return await pending.finally(()=>{if(current()){insights?.decorateAI(root,{route:r,data,lang,rerender:render});updateRouteContext(r)}});
  insights?.decorateAI(root,{route:r,data,lang,rerender:render});
  followingControls?.decorateMemberFollowing(root,{route:r,data,lang});
  decorateRelationshipsEntry(r);
  mountFinance();
  mountVoteReference();
  updateRouteContext(r);
  // Inserting the tracker and AI controls above expanded filters can trigger scroll anchoring.
  if (lawPosition) window.scrollTo({ left: lawPosition.x, top: lawPosition.y, behavior: 'instant' });
  } catch(error) { if(current()){root.dataset.route=routeKey;loadError(error)} }
  },position);
}
document.addEventListener('click',event=>{
  if(event.defaultPrevented||event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
  const link=event.target.closest('a[href^="#/"]');
  if(!link||link.hasAttribute('download')||(link.target&&link.target!=='_self'))return;
  event.preventDefault();
  const href = link.getAttribute('href');
  if (pushRoute(href)) {
    const startAtTop = link.closest('.home-story-tray,.home-featured-story')
      || (root.contains(link) && /^#\/(games|tools)(?:\/|$)/.test(href));
    render(startAtTop ? {x:0,y:0} : undefined);
  }
  if(data||link.closest('#main-navigation'))root.focus({preventScroll:true});
});
function setupSearch(onOpen=()=>{}){
  const panel=$('.search-panel'),button=$('.search-button'),input=$('#global-search'),results=$('.search-results'),status=$('.search-status');
  let timer,searchVersion=0;
  button.setAttribute('aria-expanded','false');button.setAttribute('aria-controls','site-search');panel.id='site-search';
  const clearResults=()=>{results.replaceChildren();status.textContent=ui('Hae edustajia, äänestyksiä, puheita ja organisaatioita.','Sök ledamöter, omröstningar, anföranden och organisationer.','Search MPs, votes, speeches and organisations.')};
  const close=()=>{
    document.body.classList.remove('search-open');
    clearTimeout(timer);searchVersion++;
    const restore=panel.contains(document.activeElement);
    panel.hidden=true;button.setAttribute('aria-expanded','false');
    if(restore)button.focus({preventScroll:true});
  };
  const renderResults=async()=>{
    const request=++searchVersion,query=input.value.trim(),searchLanguage=lang;
    const current=()=>request===searchVersion&&!panel.hidden&&query===input.value.trim()&&lang===searchLanguage;
    if(!query){clearResults();return}
    let searchData;
    status.textContent=t('loading');
    try{[searchData]=await Promise.all([parliamentLoader.loadCore(),loadCollectionTools()])}catch{
      if(current())status.textContent=ui('Hakutietoja ei voitu ladata. Yritä uudelleen.','Sökdata kunde inte laddas. Försök igen.','Search data could not be loaded. Please try again.');
      return;
    }
    if(!current())return;
    const members=searchData.members.filter(member=>memberMatchesQuery(member,query,partyNames)).slice(0,5);
    const votes=filterItems(searchData.votes,query,localizedSearchFields(['title','question','document'])).slice(0,5);
    const rows=[...members.map(item=>({href:href('members',item.id),title:memberName(item),type:[t('members'),titleFor(item.party)].join(' · ')})),...votes.map(item=>({href:href('votes',item.id),title:voteText(item,'title')||voteText(item,'question'),type:[t('votes'),fmtDate(item.date),item.id, t('yes')+' '+item.yes, t('no')+' '+item.no].join(' · '),detail:voteText(item,'question')}))];
    if (query.length >= 3 && ['joulurahat', 'joululahjarahat', 'julklappspengar', 'christmas allocations'].some(term => term.startsWith(query.toLowerCase()))) {
      rows.unshift({ href: '#/budget/joulurahat', title: ui('Eduskunnan joulurahat', 'Riksdagens julklappspengar', 'Parliament’s Christmas allocations'), type: t('budget') });
    }
    if (query.length >= 2 && ['mep', 'mepit', 'meppi', 'eu', 'europarlamentti', 'europaparlamentet', 'european parliament'].some(term => term.startsWith(query.toLowerCase()))) {
      rows.unshift({ href: '#/meps', title: ui('Suomen mepit', 'Finlands EU-ledamöter', 'Finnish MEPs'), type: 'EU' });
    }
    const showRows=(items,note='')=>{
      status.textContent=ui('Näytetään '+items.length+' tulosta',items.length+' resultat visas',items.length+' results shown')+(note?' · '+note:'');
      preserveFocus(results,()=>{
        results.innerHTML=items.length?`<ul>${items.map(row=>`<li><a href="${row.href}"><strong>${e(row.title)}</strong><span>${e(row.type)}</span>${row.detail ? `<span>${e(row.detail)}</span>` : ''}</a></li>`).join('')}</ul>`:note?'':`<p class="empty">${t('noData')}</p>`;
      });
    };
    // MP and vote matches are already local; speech loading must not hold them back.
    showRows(rows,ui('Ladataan puheiden hakuindeksi…','Sökindexet laddas…','Loading the speech search index…'));
    if (query.length >= 3) {
      const directory = await import('./meps-app.js').then(m => m.loadMEPDirectory(lang)).catch(() => null);
      if (!current()) return;
      for (const mep of filterItems(directory?.members || [], query, ['name','partyName']).slice(0,5))
        rows.push({ href: '#/meps/' + mep.id, title: mep.name, type: 'MEP' });
      if (directory) showRows(rows);
      await import('./directory-search.js').then(m=>m.addOrganizationResults(rows,query,ui)).catch(()=>{});
      if(!current())return;
      showRows(rows);
    }
    try{
      await loadSpeechSearchIndex();
      if(!current())return;
      const allSpeeches=await parliamentLoader.loadSpeeches();
      if(!current())return;
      const speeches=searchSpeeches(allSpeeches,query,speechSearchTexts).slice(0,10);
      showRows([...rows,...speeches.map(item=>({href:href('speeches',item.id),title:(lang==='sv'&&item.agendaSv)||item.agenda,type:[t('speeches'),fmtDate(item.date),memberName(item),item.id].join(' · ')}))]);
    }catch{
      if(!current())return;
      showRows(rows,ui('Puheiden haku ei ole käytettävissä. Yritä uudelleen.','Sökning i anföranden är inte tillgänglig. Försök igen.','Speech search is unavailable. Please try again.'));
    }
  };
  const open=()=>{clearTimeout(timer);onOpen();panel.hidden=false;document.body.classList.add('search-open');button.setAttribute('aria-expanded','true');input.focus({preventScroll:true});renderResults()};
  input.oninput=()=>{clearTimeout(timer);searchVersion++;clearResults();timer=setTimeout(renderResults,250)};
  button.onclick=()=>panel.hidden?open():close();$('.search-close').onclick=close;
  panel.onclick=event=>event.stopPropagation();
  document.addEventListener('click',event=>{if(!panel.hidden&&!panel.contains(event.target)&&!button.contains(event.target))close()});
  document.addEventListener('keydown',event=>{
    if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='k'){event.preventDefault();open()}
    if(event.key==='Escape'&&!panel.hidden){close();button.focus({preventScroll:true})}
  });
  results.onclick=event=>{if(event.target.closest('a'))close()};
  return close;
}
function setup(){
  const closeSearch=setupSearch(()=>primaryNavigation.close());
  const getPage=()=>navigationPage(routeFromHash(location.hash));
  primaryNavigation=setupPrimaryNavigation($('#main-navigation'),$('.menu-button'),{
    getPage,translate:ui,menuLabel:()=>t('menu'),onOpen:closeSearch
  });
  primaryNavigation.select(getPage());
  const closeMenu=primaryNavigation.close;
  trackScrollHistory();
  setupBackToTop(document.querySelector('.back-to-top'),root);
  new ResizeObserver(()=>document.documentElement.style.setProperty('--site-header-height',document.querySelector('.site-header').offsetHeight+'px')).observe(document.querySelector('.site-header'));
  if(readingView==='simple'&&!new URLSearchParams(location.search).has('view'))history.replaceState(history.state,'',readingModeURL(location.href,readingView));
  applyChrome();applyViewChrome();applyLocalizedExtras();applyTheme();
  $('.view-toggle').onclick=()=>{closeSearch();closeMenu();setReadingView(readingView==='simple'?'full':'simple')};
  root.addEventListener('click',event=>{if(event.target.closest('[data-full-view]')){closeSearch();closeMenu();setReadingView('full');root.focus({preventScroll:true})}});
  $('.language-select').onchange=event=>{lang=event.target.value;preferences.set('vahtikissa-lang',lang);applyChrome();applyViewChrome();applyLocalizedExtras();closeSearch();closeMenu();if(lastLoadError)loadError(lastLoadError);else render()};
  $('.theme-select').onchange=event=>{themePreference=event.target.value;preferences.set('vahtikissa-theme',themePreference);applyTheme()};
  darkColorScheme.addEventListener('change',()=>{if(themePreference==='system')applyTheme()});
  const restoreRoute=()=>{
    closeMenu();
    const sameView=root.dataset.view===readingMode(location.search,readingView);
    if(sameView&&root.dataset.route===location.hash)return;
    if(sameView&&election2027Page(routeFromHash(location.hash))==='ads'){
      const explorer=root.querySelector('[data-ads-content]');
      if(explorer?.dispatchEvent(new Event('ads-location-change',{cancelable:true}))===false)return;
    }
    render(savedScrollPosition());
  };
  window.addEventListener('hashchange',restoreRoute);window.addEventListener('popstate',restoreRoute);
  $('.skip').onclick=event=>{event.preventDefault();root.focus({preventScroll:true});root.scrollIntoView({block:'start',behavior:'instant'})};
}
let setupComplete=false,lastLoadError=null;
function loadingView(){root.setAttribute('aria-busy','true');if(lang==='fi'&&routeFromHash(location.hash).page==='overview'&&root.querySelector('.site-introduction'))return;root.innerHTML=`<section class="loading" role="status"><span class="spinner" aria-hidden="true"></span><p>${t('loading')}</p></section>`}
function loadError(error){lastLoadError=error;const timeout=error?.name==='TimeoutError';root.setAttribute('aria-busy','false');root.innerHTML=`<div class="page"><section class="load-error" role="alert"><span class="eyebrow">${ui('Latausvirhe','Laddningsfel','Loading error')}</span><h1>${ui('Tietoja ei voitu ladata','Uppgifterna kunde inte laddas','The data could not be loaded')}</h1><p>${lang==='en'?(timeout?'Loading took too long. Check your connection and try again.':'Check your connection and try again.'):lang==='sv'?(timeout?'Laddningen tog för lång tid. Kontrollera anslutningen och försök igen.':'Kontrollera anslutningen och försök igen.'):(timeout?'Lataus kesti liian kauan. Tarkista verkkoyhteys ja yritä uudelleen.':'Tarkista verkkoyhteys ja yritä uudelleen.')}</p><details><summary>${ui('Tekniset tiedot','Tekniska detaljer','Technical details')}</summary><code>${e(error?.message||'Unknown error')}</code></details><button type="button" data-retry>${ui('Yritä uudelleen','Försök igen','Try again')}</button></section></div>`;root.querySelector('[data-retry]').onclick=boot;if(!$('.search-panel').hidden)$('#global-search').dispatchEvent(new Event('input'));updateRouteContext({page:'overview'})}
async function boot(){const retrying=!!lastLoadError;lastLoadError=null;if(retrying)parliamentLoader.clear();if(!setupComplete){setup();setupComplete=true}await render(savedScrollPosition());if(!$('.search-panel').hidden)$('#global-search').dispatchEvent(new Event('input'))}boot();
