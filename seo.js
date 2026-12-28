import { election2027Page } from './election-navigation.js';

export const SITE_URL = 'https://vahtikissa.fi/';
export const SITE_NAME = 'Vahtikissa';

const copy = {
  fi: {
    name: SITE_NAME,
    locale: 'fi_FI',
    imageAlt: 'Vahtikissa – riippumaton eduskunnan avoimen datan palvelu',
    title: 'Vahtikissa – eduskunnan äänestykset ja kansanedustajat',
    description: 'Seuraa kansanedustajien äänestyksiä, puheenvuoroja ja lakiasioita. Tutki puolueita, valtion budjettia ja sidonnaisuuksia Vahtikissan avoimesta datasta.',
    pages: {
      sessions: ['Eduskunnan täysistunnot', 'Selaa eduskunnan täysistuntoja ja tutki niiden äänestyksiä, puheenvuoroja ja käsiteltyjä asioita huhtikuusta 2023 alkaen.'],
      votes: ['Eduskunnan äänestykset', 'Miten kansanedustajat äänestivät? Tutki eduskunnan äänestystuloksia, äänestysvaihtoehtoja ja puolueiden kantoja huhtikuusta 2023 alkaen.'],
      meps: ['Suomen mepit', 'Seuraa Suomen meppien äänestyksiä ja puheita sekä Euroopan parlamentin lainsäädäntöä.'],
      relationships: ['Kansanedustajien verkostot ja aiheet', 'Tutki julkisia tietoja kansanedustajien ammatillisista verkostoista ja eduskunnassa käsitellyistä aiheista.'],
      following: ['Seuraa kansanedustajia ja asioita', 'Tallenna kansanedustajia ja valtiopäiväasioita paikalliseen seurantaan ja palaa niiden uusimpaan toimintaan.'],
      analyysi: ['Eduskunnan äänestyskartta ja ryhmäkuri', 'Tutki, miten edustajien kirjatut äänet ryhmittyvät ja vertaa äänestystapoja eduskuntaryhmien sisällä.'],
      rahoitus: ['Vaalirahoitus Suomessa', 'Tutki ilmoitettuja vaalirahoitustietoja ja niiden virallisia lähteitä.'],
      valmistelussa: ['Valmistelussa olevat lakihankkeet', 'Seuraa julkisia tietoja valmistelussa olevista lakihankkeista ja niiden kirjatuista vaiheista.'],
      organisaatio: ['Suomen hallinnon ja eduskunnan organisaatiot', 'Tutki julkiseen lainvalmisteluun ja eduskuntatyöhön liittyviä organisaatioita.'],
      muutosloki: ['Eduskunnan tietojen muutokset', 'Tarkastele seurattuja muutoksia eduskunnan tietoihin ja niiden lähteitä.'],
      valiokunnat: ['Eduskunnan valiokunnat ja asiantuntijat', 'Tutki valiokuntien työtä, asiantuntijakuulemisia ja julkaistuja lausuntoja.'],
      members: ['Kansanedustajat ja heidän toimintansa', 'Hae kansanedustajia nimellä tai puolueella. Tutki edustajien äänestyksiä, puheenvuoroja, taustatietoja ja ilmoitettuja sidonnaisuuksia.'],
      parties: ['Eduskuntapuolueet', 'Vertaa eduskuntapuolueiden kansanedustajia, äänestyksiä, osallistumista ja puheenvuoroja eduskunnan avoimen datan avulla.'],
      programmes: ['Puolueohjelmat ja vaalilupaukset', 'Tutki eduskuntapuolueiden vuoden 2023 vaaliohjelmia aiheittain. Lue ohjelmien lähteet ja vertaa puolueiden tavoitteita.'],
      speeches: ['Kansanedustajien puheenvuorot', 'Hae eduskunnan puheenvuoroja puhujan, aiheen tai tekstin perusteella. Lue kokonaisia puheita ja tutki kansanedustajien puhetilastoja.'],
      legislation: ['Lakiasiat ja lakiehdotukset', 'Seuraa eduskunnan lakiasioiden käsittelyä, päätöksiä ja niihin liittyviä äänestyksiä. Avaa alkuperäiset asiakirjat virallisesta lähteestä.'],
      stories: ['Lait lyhyesti', 'Lyhyitä lakijuttuja vuokravakuudesta valmiuslakiin. Tutustu esityksiin, päätöksiin ja alkuperäisiin lähteisiin.'],
      budget: ['Suomen valtion budjetti', 'Tutki valtion talousarviota vuodesta 2020 alkaen. Vertaa määrärahoja, toteutuneita menoja ja vuosia hallinnonaloittain.'],
      elections: ['Eduskuntavaalien 2023 tulokset', 'Tutki vuoden 2023 eduskuntavaalien tuloksia puolueittain, vaalipiireittäin ja ehdokkaittain Tilastokeskuksen avoimesta datasta.'],
      polls: ['Eduskuntavaalit 2027 · Kannatusmittaukset', 'Seuraa puolueiden kannatusta kyselyissä. Tutki mittausten ajankohtaa ja lähteitä sekä kokeile tuloksia paikkasimulaattorissa.'],
      simulator: ['Eduskuntavaalit 2027 · Paikkasimulaattori', 'Muokkaa puolueiden kannatusta, katso paikkajako vaalipiireittäin ja tutki, miten viimeinen paikka jakautuu.'],
      ads: ['Poliittinen mainonta', 'Selaa poliittisen mainonnan avoimuusilmoituksia ja katso, kuka mainontaa rahoittaa.'],
      influence: ['Kansanedustajien sidonnaisuudet, lahjat ja lobbaus', 'Tutki kansanedustajien ilmoitettuja sidonnaisuuksia, lahjoja ja avoimuusrekisteriin ilmoitettuja lobbausyhteydenottoja lähdetietoineen.'],
      about: ['Tietoa Vahtikissasta ja datan lähteistä', 'Tutustu Vahtikissan virallisiin datalähteisiin, laskentamenetelmiin ja tietojen rajoituksiin. Riippumaton eduskunnan avoimen datan palvelu.'],
      games: ['Pelit ja visat', 'Testaa tietosi Suomen politiikasta, tunnista kansanedustajia ja kokeile budjettitehtäviä.']
    }
  },
  sv: {
    name: 'Vaktkatt',
    locale: 'sv_FI',
    imageAlt: 'Vaktkatt – en oberoende tjänst för riksdagens öppna data',
    title: 'Vaktkatt – riksdagens omröstningar och ledamöter',
    description: 'Följ riksdagsledamöternas omröstningar, anföranden och lagärenden. Utforska partier, statsbudgeten och bindningar med Vaktkatts öppna data.',
    pages: {
      sessions: ['Riksdagens plenum', 'Bläddra bland riksdagens plenum och utforska omröstningar, anföranden och behandlade ärenden från april 2023.'],
      votes: ['Riksdagens omröstningar', 'Hur röstade riksdagsledamöterna? Utforska omröstningsresultat, röstningsalternativ och partiernas ställningstaganden från april 2023.'],
      meps: ['Finlands EU-ledamöter', 'Följ hur Finlands ledamöter röstar och talar och läs Europaparlamentets lagstiftning.'],
      relationships: ['Riksdagsledamöternas nätverk och ämnen', 'Utforska offentliga uppgifter om ledamöternas professionella nätverk och ämnen i riksdagen.'],
      following: ['Följ riksdagsledamöter och ärenden', 'Spara ledamöter och riksdagsärenden i en lokal bevakningslista och återvänd till deras senaste aktivitet.'],
      analyysi: ['Riksdagens röstningskarta och partidisciplin', 'Utforska hur ledamöternas registrerade röster grupperar sig och jämför röstningsmönster inom riksdagsgrupperna.'],
      rahoitus: ['Valfinansiering i Finland', 'Utforska redovisade uppgifter om valfinansiering och deras officiella källor.'],
      valmistelussa: ['Lagförslag under beredning i Finland', 'Följ offentlig information om lagförslag under beredning och deras dokumenterade skeden.'],
      organisaatio: ['Finlands statsförvaltning och organisationer', 'Utforska organisationer med koppling till offentlig lagberedning och riksdagsarbete.'],
      muutosloki: ['Ändringar i riksdagens uppgifter', 'Granska följda ändringar i riksdagens uppgifter och deras källor.'],
      valiokunnat: ['Riksdagens utskott och sakkunniga', 'Utforska utskottsarbete, sakkunnighöranden och publicerade utlåtanden.'],
      members: ['Riksdagsledamöter och deras arbete', 'Sök riksdagsledamöter efter namn eller parti. Utforska deras omröstningar, anföranden, bakgrund och redovisade bindningar.'],
      parties: ['Riksdagspartierna', 'Jämför riksdagspartiernas ledamöter, omröstningar, deltagande och anföranden med hjälp av riksdagens öppna data.'],
      programmes: ['Partiprogram och vallöften', 'Utforska riksdagspartiernas valprogram från 2023 efter ämne. Läs originalkällorna och jämför partiernas mål.'],
      speeches: ['Riksdagsledamöternas anföranden', 'Sök anföranden efter talare, ämne eller text. Läs hela anföranden och utforska statistik över ledamöternas tal.'],
      legislation: ['Riksdagsärenden och lagförslag', 'Följ behandlingen av riksdagsärenden, beslut och relaterade omröstningar. Öppna originalhandlingarna i den officiella källan.'],
      stories: ['Lagar i korthet', 'Korta berättelser om lagstiftning, från hyressäkerhet till beredskapslagen. Läs om förslag, beslut och källor.'],
      budget: ['Finlands statsbudget', 'Utforska statsbudgeten från 2020. Jämför anslag, utfall och år enligt förvaltningsområde.'],
      elections: ['Resultat i riksdagsvalet 2023', 'Utforska resultatet i riksdagsvalet 2023 efter parti, valkrets och kandidat med Statistikcentralens öppna data.'],
      polls: ['Riksdagsvalet 2027 · Opinionsmätningar', 'Följ partiernas väljarstöd, se när och hur mätningarna gjordes och testa resultaten i mandatsimulatorn.'],
      simulator: ['Riksdagsvalet 2027 · Mandatsimulator', 'Ändra partiernas väljarstöd, se mandatfördelningen i varje valkrets och undersök vem som får det sista mandatet.'],
      ads: ['Politisk reklam', 'Sök i transparensmeddelanden om politisk reklam och se vem som finansierar reklamen.'],
      influence: ['Ledamöternas bindningar, gåvor och lobbning', 'Utforska ledamöternas redovisade bindningar, gåvor och lobbykontakter som anmälts till öppenhetsregistret, med originalkällor.'],
      about: ['Om Vaktkatt och datakällorna', 'Läs om Vaktkatts officiella datakällor, beräkningsmetoder och begränsningar. En oberoende tjänst för riksdagens öppna data.'],
      games: ['Spel och quiz', 'Testa dina kunskaper om finländsk politik, känn igen riksdagsledamöter och prova budgetutmaningar.']
    }
  },
  en: {
    name: SITE_NAME,
    locale: 'en_GB',
    imageAlt: 'Vahtikissa – an independent open data dashboard for the Finnish Parliament',
    title: 'Vahtikissa – Finnish Parliament votes and MPs',
    description: 'Follow Finnish MPs’ votes, speeches and legislation. Explore parties, the state budget and declared interests with Vahtikissa’s open data dashboard.',
    pages: {
      sessions: ['Finnish Parliament plenary sessions', 'Browse Finnish Parliament plenary sessions and explore their votes, speeches and agenda items from April 2023 onward.'],
      votes: ['Finnish Parliament votes', 'How did Finnish MPs vote? Explore parliamentary voting results, the voting alternatives and party positions from April 2023 onward.'],
      meps: ['Finnish MEPs', 'Explore Finnish MEPs’ votes and speeches and read European Parliament legislative resolutions.'],
      relationships: ['Finnish MPs’ networks and topic attention', 'Explore public records of MPs’ professional networks and the topics they discuss in Parliament.'],
      following: ['Follow Finnish MPs and parliamentary matters', 'Save MPs and parliamentary matters to a local watchlist and return to their latest activity.'],
      analyysi: ['Finnish Parliament voting map and party discipline', 'Explore how MPs’ recorded votes cluster and compare voting patterns within parliamentary groups.'],
      rahoitus: ['Finnish election campaign finance', 'Explore declared campaign finance records and their official sources.'],
      valmistelussa: ['Bills being prepared in Finland', 'Follow public information about bills in preparation and their documented stages.'],
      organisaatio: ['Finnish government and parliamentary organizations', 'Explore organizations connected to public legislative preparation and parliamentary work.'],
      muutosloki: ['Changes to Finnish parliamentary records', 'Review tracked changes to parliamentary records and their sources.'],
      valiokunnat: ['Finnish parliamentary committees and experts', 'Explore committee work, expert hearings and published statements.'],
      members: ['Finnish MPs and their parliamentary work', 'Find Finnish MPs by name or party. Explore their voting records, speeches, official backgrounds and declared interests.'],
      parties: ['Finnish parliamentary parties', 'Compare Finnish parliamentary parties, their MPs, voting participation and speeches using Parliament’s open data.'],
      programmes: ['Finnish party programmes and election pledges', 'Explore parliamentary parties’ 2023 election programmes by topic. Read the original sources and compare their goals.'],
      speeches: ['Speeches in the Finnish Parliament', 'Search Finnish parliamentary speeches by speaker, topic or text. Read full transcripts and explore MPs’ speech statistics.'],
      legislation: ['Finnish legislation and parliamentary matters', 'Follow parliamentary matters, their progress, decisions and related votes. Open the original documents from official sources.'],
      stories: ['Bills in brief', 'Short stories about Finnish legislation, from rental deposits to emergency powers. Explore bills, decisions and official sources.'],
      budget: ['Finland’s state budget', 'Explore Finland’s state budget from 2020 onward. Compare appropriations, actual spending and years by administrative branch.'],
      elections: ['Finland’s 2023 parliamentary election results', 'Explore Finland’s 2023 parliamentary election results by party, electoral district and candidate using Statistics Finland’s open data.'],
      polls: ['Finnish parliamentary election 2027 · Opinion polls', 'Track party support in published polls, see when each survey was conducted, and use its figures in the seat simulator.'],
      simulator: ['Finnish parliamentary election 2027 · Seat simulator', 'Edit party vote shares, see how seats are allocated in each constituency, and explore who gets the final seat.'],
      ads: ['Political advertising', 'Browse political advertising transparency notices and see who funds the ads.'],
      influence: ['Finnish MPs’ declared interests, gifts and lobbying', 'Explore MPs’ declared interests, gifts and lobbying contacts reported to Finland’s Transparency Register, with original sources.'],
      about: ['About Vahtikissa and its data sources', 'Read about Vahtikissa’s official data sources, calculations and limitations. An independent dashboard for Finnish Parliament open data.'],
      games: ['Games and quizzes', 'Test your knowledge of Finnish politics, identify MPs and try state budget challenges.']
    }
  }
};

function shorten(value, limit) {
  const text = String(value || '').replace(/\s+/g, ' ').trim();
  if (text.length <= limit) return text;
  const start = text.slice(0, limit - 1);
  const space = start.lastIndexOf(' ');
  return (space > limit * 0.6 ? start.slice(0, space) : start).trimEnd() + '…';
}

export function siteMetadata(lang = 'fi', route = { page: 'overview' }, heading = '') {
  const text = Object.hasOwn(copy, lang) ? copy[lang] : copy.fi;
  const electionPage = election2027Page(route);
  const pageKey = electionPage || route.page;
  const page = Object.hasOwn(text.pages, pageKey) ? text.pages[pageKey] : null;
  const detail = !electionPage && (route.id || ['tools', 'rahoitus', 'valiokunnat', 'valmistelussa', 'organisaatio', 'muutosloki', 'perustuslaki', 'eu-asiat', 'kansalaisaloitteet'].includes(route.page)) && shorten(heading, 100);
  return {
    title: detail ? `${detail} | ${text.name}` : page ? `${page[0]} | ${text.name}` : text.title,
    description: detail ? shorten(`${detail}. ${page?.[1] || text.description}`, 180) : page?.[1] || text.description,
    locale: text.locale,
    name: text.name,
    imageAlt: text.imageAlt
  };
}

export function updatePageMetadata({ lang = 'fi', route = { page: 'overview' }, heading = '' } = {}) {
  const metadata = siteMetadata(lang, route, heading);
  document.title = metadata.title;
  const values = {
    'meta[name="description"]': metadata.description,
    'meta[property="og:title"]': metadata.title,
    'meta[property="og:description"]': metadata.description,
    'meta[property="og:site_name"]': metadata.name,
    'meta[property="og:locale"]': metadata.locale,
    'meta[property="og:image:alt"]': metadata.imageAlt,
    'meta[name="twitter:title"]': metadata.title,
    'meta[name="twitter:description"]': metadata.description,
    'meta[name="twitter:image:alt"]': metadata.imageAlt
  };
  for (const [selector, value] of Object.entries(values)) {
    const element = document.querySelector(selector);
    if (element) element.content = value;
  }
  const alternates = Object.values(copy).map(text => text.locale).filter(locale => locale !== metadata.locale);
  document.querySelectorAll('meta[property="og:locale:alternate"]').forEach((element, index) => {
    element.content = alternates[index];
  });
  // All views share one HTML document. Fragments and reading preferences aren't indexable pages.
  // Keep the canonical and og:url in the original HTML stable across route/language changes.
}
