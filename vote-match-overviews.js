import { escapeHTML as e } from './app-utils.js';
import { aiLabel } from './editorial.js';

// Static background for each roll call. Link labels describe the article in the reader’s language.
export const overviews = {
  '2024-72-1': {
    fi: 'Yleinen arvonlisävero nousi syyskuussa 2024 24 prosentista 25,5 prosenttiin. Jos kauppa siirsi koko korotuksen hintaan, 100 euron tuote maksoi noin 101,21 euroa. Vaatteiden hinnat nousivat tuolloin noin 1,2 prosenttia, lelujen hinnat vähemmän.',
    sv: 'I september 2024 steg den allmänna momsen från 24 till 25,5 procent. En vara för 100 euro kostade då cirka 101,21 euro om butiken lade hela höjningen på priset. Klädpriserna steg med ungefär 1,2 procent medan priserna på leksaker steg mindre.',
    en: 'Finland raised standard VAT from 24% to 25.5% in September 2024. If a shop passed on the full increase, a €100 item would cost about €101.21. Clothing prices rose by about 1.2% that month, while toy prices rose less.',
    sources: [
      { publisher: 'Yle', year: 2024, lang: 'fi', url: 'https://yle.fi/a/74-20107795',
        fi: 'Miten hinta muuttuu?', sv: 'Så ändras priset', en: 'How VAT affects the price' },
      { publisher: 'Yle', year: 2024, lang: 'fi', url: 'https://yle.fi/a/74-20117724',
        fi: 'Hintojen kehitys', sv: 'Prisutvecklingen', en: 'What happened to prices' }
    ]
  },
  '2024-133-28': {
    fi: 'Vuoden 2025 alussa kiireettömän avosairaanhoidon enimmäisodotusaika perusterveydenhuollossa piteni 23 vuotta täyttäneillä 14 vuorokaudesta kolmeen kuukauteen. Alle 23-vuotiailla raja säilyi 14 vuorokaudessa. Hammashoitoa koskevat eri määräajat.',
    sv: 'I början av 2025 förlängdes den längsta väntetiden för icke-brådskande sjukvård inom primärvårdens öppenvård från 14 dagar till tre månader för dem som fyllt 23 år. För yngre patienter var gränsen fortfarande 14 dagar. Tandvården har egna tidsgränser.',
    en: 'From January 2025, the maximum wait for non-urgent outpatient treatment in primary care rose from 14 days to three months for patients aged 23 and over. The 14-day limit remained for younger patients. Separate limits apply to dental care.',
    sources: [
      { publisher: 'Yle', year: 2024, lang: 'fi', url: 'https://yle.fi/a/74-20134159',
        fi: 'Hoitotakuun uudet rajat', sv: 'Vårdgarantins nya tidsgränser', en: 'New waiting time limits' },
      { publisher: 'Yle', year: 2025, lang: 'fi', url: 'https://yle.fi/a/74-20182246',
        fi: 'Hoitojonot Kainuussa', sv: 'Vårdköerna i Kajanaland', en: 'Waiting lists in Kainuu' }
    ]
  },
  '2024-135-2': {
    fi: 'EU:n on määrä aloittaa polttoaineiden jakelun päästökauppa vuonna 2028. Päästöjen vähentämiseksi jakelijoiden pitää ostaa päästöoikeuksia sen mukaan, kuinka paljon hiilidioksidia polttoaineista syntyy. Vaikutus tankkaajan laskuun riippuu päästöoikeuksien hinnasta ja siitä, kuinka suuren osan kulusta jakelija siirtää hintaan.',
    sv: 'EU:s utsläppshandel för bränsledistributörer ska enligt plan börja 2028. För att minska utsläppen kräver EU att distributörerna köper utsläppsrätter för den koldioxid som bränslet ger upphov till. Priset vid pumpen beror bland annat på vad utsläppsrätterna kostar och hur mycket av kostnaden distributören för vidare.',
    en: 'The EU scheme is due to start in 2028. To discourage emissions, it requires distributors to buy allowances for the carbon dioxide released when their fuels burn. The effect on pump prices depends on allowance prices and how much of the cost distributors pass on.',
    sources: [
      { publisher: 'Moottori', year: 2025, lang: 'fi', url: 'https://moottori.fi/uutinen/polttoaineiden-hintojen-nousupaine-26-38-senttia-litra-arvioissa-yha-paljon-epavarmuuksia/',
        fi: 'Mistä hintavaikutus riippuu?', sv: 'Vad påverkar priset?', en: 'What affects pump prices' },
      { publisher: 'Yle', year: 2026, lang: 'fi', url: 'https://yle.fi/a/74-20252883',
        fi: 'Päästökaupan aikataulu ja ammattidiesel', sv: 'Tidtabell och yrkesdiesel', en: 'Timing and the proposed diesel rebate' }
    ]
  },
  '2025-70-8': {
    fi: 'Suomi irtautui Ottawan sopimuksesta 10. tammikuuta 2026. Puolustusministeriö perusteli jalkaväkimiinojen palauttamista heikentyneellä turvallisuustilanteella. Maastoon jääneet miinat ovat eri puolilla maailmaa tappaneet ja vahingoittaneet siviilejä vielä sotien päätyttyä.',
    sv: 'Finland lämnade Ottawakonventionen den 10 januari 2026. Försvarsministeriet motiverade återinförandet av truppminor med det försämrade säkerhetsläget. Minor som blivit kvar i marken har på olika håll i världen dödat och skadat civila även efter krigsslutet.',
    en: 'Finland withdrew from the Ottawa Convention on 10 January 2026. The defence ministry cited a deteriorating security situation as the reason for bringing back anti-personnel mines. In former conflict zones, mines left in the ground have killed and injured civilians after fighting ended.',
    sources: [
      { publisher: 'Yle', year: 2026, lang: 'fi', url: 'https://yle.fi/a/74-20204205',
        fi: 'Puolustusvoimien perustelut', sv: 'Försvarsmaktens motiv', en: 'The military rationale' },
      { publisher: 'Yle', year: 2025, lang: 'fi', url: 'https://yle.fi/a/74-20168858',
        fi: 'Sopimus ja siviilien turvallisuus', sv: 'Avtalet och riskerna för civila', en: 'The treaty and risks to civilians' }
    ]
  },
  '2024-133-40': {
    fi: 'Asumislisää saa vain niiltä kuukausilta, joilta opiskelija saa opintotukea. Kesällä vuokra voi siis jäädä kokonaan opiskelijan maksettavaksi. Toisaalta samassa kodissa asuvan puolison tulot eivät enää pienennä asumislisää.',
    sv: 'Bostadstillägget betalas bara för månader med studiestöd. Under sommaren kan den studerande därför få betala hela hyran själv. Å andra sidan minskar stödet inte längre om en partner i samma hushåll har inkomster.',
    en: 'The supplement is paid only for months when a student receives financial aid. That can leave students covering the full rent over summer. Students living with a partner can benefit because their partner’s income no longer reduces the supplement.',
    sources: [
      { publisher: 'Yle', year: 2024, lang: 'fi', url: 'https://yle.fi/a/74-20131954',
        fi: 'Tukikuukaudet ja vuokra', sv: 'Stödmånader och hyra', en: 'Rent and months covered' },
      { publisher: 'Yle', year: 2025, lang: 'fi', url: 'https://yle.fi/a/74-20171030',
        fi: 'Puolison tulojen vaikutus', sv: 'Partnerns inkomster', en: 'How a partner’s income matters' }
    ]
  },
  '2024-74-1': {
    fi: 'Kahdeksan vuotta on pääsääntö, mutta moni voi hakea kansalaisuutta jo viiden vuoden jälkeen. Tämä lyhyempi aika koskee esimerkiksi hakijoita, jotka osoittavat osaavansa riittävästi suomea tai ruotsia. Ennen muutosta heille riitti neljä vuotta.',
    sv: 'Huvudregeln är åtta år, men många kan ansöka om medborgarskap efter fem år. Det gäller till exempel den som visar tillräckliga kunskaper i finska eller svenska. Före ändringen räckte fyra år för den gruppen.',
    en: 'Eight years is the general rule, but many people can apply for citizenship after five. This includes applicants who demonstrate sufficient Finnish or Swedish. Before the change, four years was enough for that group.',
    sources: [
      { publisher: 'Yle', year: 2024, lang: 'en', url: 'https://yle.fi/a/74-20098223',
        fi: 'Asumisaika muuttui', sv: 'Ändrat krav på boendetid', en: 'The residence rule change' },
      { publisher: 'Yle', year: 2024, lang: 'en', url: 'https://yle.fi/a/74-20115856',
        fi: 'Kenelle viisi vuotta riittää?', sv: 'För vem räcker fem år?', en: 'Who qualifies after five years?' }
    ]
  },
  '2026-44-1': {
    fi: 'Kalastaja voi tarvita lainaa esimerkiksi aluksen uusimiseen. Uudistus antoi kaupalliselle kalastajalle mahdollisuuden pantata pankille siirrettävän oikeutensa osuuteen kalastuskiintiöstä. Oikeuden voi pantata kokonaan tai osittain enintään kymmeneksi vuodeksi.',
    sv: 'En fiskare kan behöva låna pengar för att förnya sitt fartyg. Reformen gjorde det möjligt för yrkesfiskare att pantsätta en överlåtbar rätt till en andel av fiskekvoten hos banken. De kan pantsätta hela rätten eller en del av den i högst tio år.',
    en: 'A fisher might need a loan to replace a boat. The reform let commercial fishers pledge a transferable right to a share of the fishing quota as security. They can pledge all or part of that right for up to ten years.',
    sources: [
      { publisher: 'Maaseudun Tulevaisuus', year: 2026, lang: 'fi', url: 'https://www.maaseuduntulevaisuus.fi/metsa/852e9c55-5e88-4b0c-821b-5604d6929de8',
        fi: 'Kalastusalusten rahoitus', sv: 'Finansiering av fiskefartyg', en: 'Financing fishing vessels' },
      { publisher: 'Finlex', year: 2026, lang: 'fi', url: 'https://www.finlex.fi/fi/lainsaadanto/saadoskokoelma/2026/372',
        fi: 'Panttauksen ehdot', sv: 'Villkor för pantsättning', en: 'Rules for pledging rights' }
    ]
  },
  '2024-135-13': {
    fi: 'Alan työehtosopimus määrittää, mistä työpaikalla voi sopia toisin. Uudistus avasi tämän mahdollisuuden myös työnantajaliittoon kuulumattomille yrityksille. Työpaikoilla on sovittu esimerkiksi ruokatauon pituudesta ja siitä, lasketaanko tauko työajaksi.',
    sv: 'Branschens kollektivavtal avgör vilka villkor man får ändra lokalt. Reformen gav också företag utanför arbetsgivarorganisationerna den möjligheten. På arbetsplatser har man till exempel avtalat om lunchrastens längd och om rasten räknas som arbetstid.',
    en: 'The sector’s collective agreement sets the limits on what a workplace can negotiate. The reform extended this option to employers outside employer associations. Workers and employers have since agreed on matters such as how long lunch breaks last and whether they count as working time.',
    sources: [
      { publisher: 'Yle', year: 2025, lang: 'fi', url: 'https://yle.fi/a/74-20189877',
        fi: 'Ensimmäiset sopimukset', sv: 'De första avtalen', en: 'First workplace agreements' },
      { publisher: 'Yle', year: 2024, lang: 'fi', url: 'https://yle.fi/a/74-20078888',
        fi: 'Keskustelu neuvotteluasemasta', sv: 'Debatten om förhandlingsläget', en: 'Debate over bargaining power' }
    ]
  },
  '2023-71-30': {
    fi: 'Jos veronalennus olisi siirtynyt kokonaan hintoihin, 50 litran tankillinen olisi maksanut keskimäärin 2,20 euroa vähemmän bensiiniautossa ja 2,45 euroa vähemmän dieselautossa. Hallitus arvioi vuoden 2024 valmisteverotulojen pienenevän noin 168 miljoonaa euroa.',
    sv: 'Om hela skattesänkningen nådde konsumenterna skulle en tankning på 50 liter i genomsnitt bli 2,20 euro billigare för bensin och 2,45 euro billigare för diesel. Regeringen räknade med omkring 168 miljoner euro mindre i punktskatteintäkter 2024.',
    en: 'If drivers received the full tax cut, the estimated saving on 50 litres was €2.20 for petrol and €2.45 for diesel. The government estimated a €168 million drop in excise revenue in 2024.',
    sources: [
      { publisher: 'Yle', year: 2023, lang: 'fi', url: 'https://yle.fi/a/74-20066909',
        fi: 'Hinta ja verotulot', sv: 'Pris och skatteintäkter', en: 'Prices and tax revenue' },
      { publisher: 'Yle', year: 2024, lang: 'fi', url: 'https://yle.fi/a/74-20100795',
        fi: 'Mitä pumpulla tapahtui?', sv: 'Vad hände vid pumpen?', en: 'What happened at the pump?' },
      { publisher: 'Valtioneuvosto', year: 2023, lang: 'fi', url: 'https://valtioneuvosto.fi/paatokset/paatos?decisionId=0900908f8084e0b3',
        fi: 'Arvio verotuloista', sv: 'Beräknade skatteintäkter', en: 'Excise revenue estimate' }
    ]
  },
  '2024-137-16': {
    fi: 'Esityksen mukaan perusterveydenhuollon yöpäivystys voisi jatkua Kemissä ja Savonlinnassa. Kiireellistä leikkausta yöllä tarvitseva potilas olisi kuitenkin vietävä toiseen sairaalaan. Iisalmessa loppuisi myös perusterveydenhuollon yöpäivystys.',
    sv: 'Enligt förslaget fick primärvårdens nattjour fortsätta i Kemi och Nyslott. Patienter som behövde opereras akut på natten skulle däremot föras till ett annat sjukhus. I Idensal skulle också primärvårdens nattjour upphöra.',
    en: 'Under the proposal, Kemi and Savonlinna could keep overnight primary care. Patients needing emergency surgery at night would have to travel to another hospital. In Iisalmi, the proposal would also end overnight primary care.',
    sources: [
      { publisher: 'Yle', year: 2024, lang: 'fi', url: 'https://yle.fi/a/74-20132106',
        fi: 'Kemi ja Savonlinna', sv: 'Kemi och Nyslott', en: 'Kemi and Savonlinna' },
      { publisher: 'Yle', year: 2024, lang: 'fi', url: 'https://yle.fi/a/74-20131804',
        fi: 'Muutokset eri sairaaloissa', sv: 'Ändringar vid olika sjukhus', en: 'Changes by hospital' }
    ]
  },
  '2024-128-1': {
    fi: 'Laki edellytti, että kunta kirjaa vähintään kerran valtuustokaudessa, kuinka paljon se aikoo vähentää päästöjä ja millä keinoilla. Kun velvoite poistui, kunnat saivat itse päättää suunnitelman tekemisestä. Kuntakohtaiset päästötiedot jäivät kaikkien saataville.',
    sv: 'Lagen krävde att kommunen minst en gång per fullmäktigeperiod angav hur mycket den ville minska utsläppen och med vilka åtgärder. När kravet slopades fick kommunerna själva avgöra om de gör en plan. Uppgifter om varje kommuns utsläpp är fortfarande offentliga.',
    en: 'At least once per council term, each municipality had to set out how much it aimed to cut emissions and how it would do so. The change made these plans optional. Local emissions data remained publicly available.',
    sources: [
      { publisher: 'Yle', year: 2023, lang: 'fi', url: 'https://yle.fi/a/74-20059039',
        fi: 'Kannuksen päätös', sv: 'Beslutet i Kannus', en: 'The decision in Kannus' },
      { publisher: 'Valtioneuvosto', year: 2024, lang: 'fi', url: 'https://valtioneuvosto.fi/-/1410903/hallitus-esittaa-kuntien-ilmastosuunnitelmia-koskevan-velvoitteen-kumoamista-hallitusohjelman-mukaisesti',
        fi: 'Mitä velvoitteen poisto tarkoitti?', sv: 'Vad innebar lagförslaget?', en: 'What the proposal covered' }
    ]
  },
  '2024-53-1': {
    fi: 'Aikuiskoulutustuki auttoi työssä käyviä rahoittamaan opintojaan. Vuorotteluvapaalla työntekijä piti tauon työstä ja työtön työnhakija pääsi sijaiseksi. Hallitus tavoitteli lakkautuksilla säästöjä ja sitä, että useampi pysyisi töissä.',
    sv: 'Vuxenutbildningsstödet hjälpte yrkesverksamma att finansiera studier. Vid alterneringsledighet tog en anställd ledigt och en arbetslös arbetssökande fick vikariera. Genom att slopa systemen ville regeringen spara pengar och få fler att stanna kvar i arbete.',
    en: 'Adult education allowance helped working people pay for studies. Job alternation leave let an employee take time off while an unemployed jobseeker filled in. The government aimed to save money and keep more people in work by ending both schemes.',
    sources: [
      { publisher: 'Yle', year: 2024, lang: 'fi', url: 'https://yle.fi/a/74-20100345',
        fi: 'Opiskelu ja säästötavoitteet', sv: 'Studier och sparmål', en: 'Studying and savings targets' },
      { publisher: 'Yle', year: 2024, lang: 'fi', url: 'https://yle.fi/a/74-20101906',
        fi: 'Sijaisen näkökulma', sv: 'Vad vikariaten betydde', en: 'What temporary jobs offered' }
    ]
  },
  '2025-118-2': {
    fi: 'Pysyvään oleskelulupaan vaaditaan yleensä kuusi vuotta asumista, kahden vuoden työhistoria Suomessa ja tyydyttävä kielitaito. Yksi poikkeus koskee neljä vuotta asuneita. Heidän tulojaan arvioidaan viimeksi päättyneen verotuksen perusteella. Myös muiden lupaehtojen on täytyttävä.',
    sv: 'För permanent uppehållstillstånd krävs i regel sex års boende, två års arbete i Finland och nöjaktiga språkkunskaper. Ett undantag gäller den som bott här i fyra år och uppfyller inkomstkravet enligt den senast slutförda beskattningen. Övriga tillståndsvillkor gäller också.',
    en: 'The standard route requires six years of residence, two years of work in Finland and satisfactory language skills. One four-year route tests income against the most recently completed tax assessment. Applicants must also meet the other permit conditions.',
    sources: [
      { publisher: 'Yle', year: 2025, lang: 'fi', url: 'https://yle.fi/a/74-20166033',
        fi: 'Työ ja kielitaito', sv: 'Arbete och språkkunskaper', en: 'Work and language requirements' },
      { publisher: 'Yle', year: 2025, lang: 'en', url: 'https://yle.fi/a/74-20201194',
        fi: 'Vaihtoehdot neljän vuoden jälkeen', sv: 'Alternativ efter fyra år', en: 'Routes after four years' },
      { publisher: 'Finlex', year: 2004, lang: 'fi', url: 'https://www.finlex.fi/fi/lainsaadanto/2004/301',
        fi: 'Ulkomaalaislaki (ajantasainen)', sv: 'Utlänningslagen (uppdaterad)', en: 'Aliens Act as amended' }
    ]
  },
  '2024-47-2': {
    fi: 'Poliittisella lakolla työntekijät pyrkivät vaikuttamaan poliittisiin päättäjiin. Vuorokauden raja koskee työn keskeyttämistä tässä tarkoituksessa. Muut poliittiset työtaistelut, kuten ylityökiellot, saivat erillisen kahden viikon aikarajan.',
    sv: 'Med en politisk strejk försöker arbetstagare påverka politiska beslutsfattare. Gränsen på ett dygn gäller när arbetet läggs ned i det syftet. Andra politiska stridsåtgärder, som övertidsförbud, fick en egen tidsgräns på två veckor.',
    en: 'A political strike aims to influence political decision-makers. The 24-hour limit applies when workers stop work for that purpose. Other forms of political action, such as refusing overtime, have a separate two-week limit.',
    sources: [
      { publisher: 'Yle', year: 2024, lang: 'fi', url: 'https://yle.fi/a/74-20087811',
        fi: 'Poliittisen lakon määritelmä', sv: 'Vad är en politisk strejk?', en: 'What counts as a political strike' },
      { publisher: 'Yle', year: 2024, lang: 'fi', url: 'https://yle.fi/a/74-20087660',
        fi: 'Eri työtaistelujen aikarajat', sv: 'Tidsgränser för olika stridsåtgärder', en: 'Time limits by type of action' }
    ]
  }
};

const labels = {
  fi: 'Tekoälyn tiivistelmä ja lähteet',
  sv: 'AI-sammanfattning och källor',
  en: 'AI overview and sources'
};

export function questionOverview({ id, headline }, lang) {
  const overview = overviews[id];
  if (!overview?.[lang] || !overview.sources?.length) return '';
  const links = overview.sources.map(source => `<li>
    <a href="${e(source.url)}" hreflang="${source.lang}" target="_blank" rel="noopener noreferrer">
      ${e(source[lang])} <span aria-hidden="true">↗</span>
    </a>
    <small>${e(source.publisher)} · ${source.year} · ${source.lang.toUpperCase()}</small>
  </li>`).join('');
  return `<details class="vm-overview">
    <summary>${labels[lang]}<span class="sr-only"> · ${e(headline)}</span></summary>
    ${aiLabel(lang, overview)}
    <p>${e(overview[lang])}</p>
    <ul>${links}</ul>
  </details>`;
}
