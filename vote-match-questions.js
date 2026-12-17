// Coordinates are support for these specific proposals. The axes do not classify ideology.
const topics = [
  ['Talous', 'Ekonomi', 'Economy'],
  ['Sote', 'Vård', 'Health & care'],
  ['Ilmasto', 'Klimat', 'Climate'],
  ['Puolustus', 'Försvar', 'Defence'],
  ['Koulutus', 'Utbildning', 'Education'],
  ['Maahanmuutto', 'Invandring', 'Immigration'],
  ['EU ja ulkopolitiikka', 'EU och utrikes', 'EU & foreign'],
  ['Työelämä', 'Arbetsliv', 'Labour']
];

// Explicit document + division pairs keep the summaries attached to the right decision after a refresh.
// Each language supplies a headline and the two alternatives in the order JAA, EI.
const cards = [
  ['2024-72-1', 'HE 61/2024 vp', 0,
    ['Pitäisikö yleistä arvonlisäveroa nostaa?', 'Nostetaan yleinen arvonlisävero ja vakuutusmaksuvero 25,5 prosenttiin.', 'Pidetään molemmat verot 24 prosentissa.'],
    ['Borde den allmänna momsen höjas?', 'Höj den allmänna momsen och skatten på försäkringspremier till 25,5 procent.', 'Behåll båda på 24 procent.'],
    ['Should the standard VAT rate rise?', 'Raise standard VAT and the insurance premium tax to 25.5%.', 'Keep both rates at 24%.']],
  ['2024-133-28', 'HE 134/2024 vp', 1,
    ['Voiko 23 vuotta täyttänyt odottaa kiireetöntä hoitoa pidempään?', 'Pidennetään perusterveydenhuollon enimmäisodotus 14 päivästä kolmeen kuukauteen.', 'Säilytetään 14 päivän enimmäisaika.'],
    ['Ska patienter från 23 års ålder kunna få vänta längre på icke-brådskande vård?', 'Förläng den längsta väntetiden i primärvården från 14 dagar till tre månader.', 'Behåll gränsen på 14 dagar.'],
    ['Should patients aged 23 and over have a longer maximum wait for non-urgent care?', 'Extend the primary care limit from 14 days to three months.', 'Keep the 14-day limit.']],
  ['2024-135-2', 'HE 119/2024 vp', 2,
    ['Pitäisikö fossiilisten polttoaineiden jakelu liittää päästökauppaan?', 'Velvoitetaan lain piiriin kuuluvat jakelijat hankkimaan päästöoikeuksia.', 'Hylätään ehdotettu jakelijoiden päästökauppalaki.'],
    ['Ska distribution av fossila bränslen omfattas av utsläppshandel?', 'Kräv att distributörer som omfattas skaffar utsläppsrätter.', 'Förkasta den föreslagna lagen om utsläppshandel för distributörer.'],
    ['Should fossil fuel distribution be covered by emissions trading?', 'Require distributors covered by the law to obtain emissions allowances.', 'Reject the proposed emissions trading law for distributors.']],
  ['2025-70-8', 'HE 56/2025 vp', 3,
    ['Pitäisikö Suomen irtautua jalkaväkimiinat kieltävästä Ottawan sopimuksesta?', 'Suomi irtisanoo sopimuksen.', 'Suomi pysyy sopimuksessa.'],
    ['Ska Finland lämna Ottawakonventionen som förbjuder personminor?', 'Finland säger upp konventionen.', 'Finland stannar kvar i konventionen.'],
    ['Should Finland leave the Ottawa Convention banning anti-personnel mines?', 'Finland withdraws from the treaty.', 'Finland remains a party to the treaty.']],
  ['2024-133-40', 'HE 160/2024 vp', 4,
    ['Pitäisikö useimpien opiskelijoiden asumisen tuki siirtää osaksi opintotukea?', 'Siirretään heidät opintotuen asumislisään.', 'Pidetään heidät yleisen asumistuen piirissä.'],
    ['Ska bostadsstödet för de flesta studerande ingå i studiestödet?', 'Överför dem till studiestödets bostadstillägg.', 'Behåll dem inom det allmänna bostadsbidraget.'],
    ['Should housing support for most students become part of student aid?', 'Move them to the student housing supplement.', 'Keep them under general housing allowance rules.']],
  ['2024-74-1', 'HE 27/2024 vp', 5,
    ['Pitäisikö Suomen kansalaisuuteen yleensä vaatia pidempää asumista Suomessa?', 'Pidennetään tavallinen asumisaika kahdeksaan vuoteen.', 'Pidetään tavallinen asumisaika viidessä vuodessa.'],
    ['Ska medborgarskap i regel kräva en längre tid i Finland?', 'Förläng den normala boendetiden till åtta år.', 'Behåll fem år som huvudregel.'],
    ['Should the standard residence period for Finnish citizenship be longer?', 'Extend the standard period to eight years.', 'Keep the standard period at five years.']],
  ['2026-44-1', 'HE 201/2025 vp', 6,
    ['Pitäisikö kalastajien voida käyttää EU:n kalastuskiintiöiden käyttöoikeuksia lainan vakuutena?', 'Sallitaan siirrettävien oikeuksien käyttö vakuutena osana kalastuslain muutoksia.', 'Hylätään muutokset ja uusi vakuusmahdollisuus.'],
    ['Ska fiskare få använda nyttjanderätter till EU:s fiskekvoter som lånesäkerhet?', 'Tillåt överlåtbara rättigheter som säkerhet inom lagändringen.', 'Förkasta ändringarna och den nya möjligheten till säkerhet.'],
    ['Should fishers be able to pledge rights to EU fishing quotas as loan security?', 'Allow transferable rights as collateral as part of the fisheries reform.', 'Reject the reform including the new collateral option.']],
  ['2024-135-13', 'HE 85/2024 vp', 7,
    ['Pitäisikö paikallista sopimista laajentaa järjestäytymättömille työpaikoille?', 'Laajennetaan mahdollisuutta sopia työehdoista paikallisesti myös työnantajaliittojen ulkopuolella.', 'Säilytetään aiemmat paikallisen sopimisen rajat.'],
    ['Ska fler oorganiserade arbetsplatser få ingå lokala avtal?', 'Utvidga möjligheten också till arbetsgivare utanför arbetsgivarorganisationer.', 'Behåll de tidigare gränserna för lokala avtal.'],
    ['Should more workplaces be able to negotiate local agreements?', 'Expand local bargaining for employers outside employer associations.', 'Keep the existing limits on local agreements.']],
  ['2023-71-30', 'HE 36/2023 vp', 0,
    ['Pitäisikö bensiinin ja dieselin verotusta keventää?', 'Alennetaan polttoaineiden valmisteveroa.', 'Hylätään ehdotettu veronalennus.'],
    ['Borde skatten på bensin och diesel sänkas?', 'Sänk punktskatten på drivmedlen.', 'Förkasta den föreslagna skattesänkningen.'],
    ['Should petrol and diesel taxes fall?', 'Cut excise duty on these fuels.', 'Reject the proposed tax cut.']],
  ['2024-137-16', 'HE 149/2024 vp', 1,
    ['Pitäisikö ympärivuorokautista sairaalapäivystystä keskittää?', 'Hyväksytään uudistus, joka keskittää monen erikoisalan päivystystä.', 'Hylätään sairaalaverkon muutokset.'],
    ['Ska sjukhusens dygnetruntjour koncentreras?', 'Godkänn reformen som samlar jour för flera specialiteter på färre sjukhus.', 'Förkasta ändringarna i sjukhusnätet.'],
    ['Should round-the-clock specialist emergency care be concentrated in fewer hospitals?', 'Approve the reorganisation of hospital services.', 'Reject the proposed changes to the hospital network.']],
  ['2024-128-1', 'HE 151/2024 vp', 2,
    ['Pitäisikö kunnan saada päättää itse ilmastosuunnitelman laatimisesta?', 'Poistetaan lakisääteinen velvollisuus laatia suunnitelma.', 'Säilytetään kuntien suunnitteluvelvollisuus.'],
    ['Ska kommunerna själva få avgöra om de gör upp en klimatplan?', 'Slopa det lagstadgade kravet.', 'Behåll kravet på en klimatplan.'],
    ['Should municipalities decide whether to prepare a climate plan?', 'Remove the legal duty to prepare a plan.', 'Keep the planning requirement.']],
  ['2024-53-1', 'HE 8/2024 vp', 4,
    ['Pitäisikö aikuiskoulutustuki ja vuorotteluvapaa lakkauttaa?', 'Lopetetaan myös ammattitutkintostipendi.', 'Säilytetään tuet ja vuorotteluvapaa.'],
    ['Ska vuxenutbildningsstödet och alterneringsledigheten slopas?', 'Avskaffa också yrkesexamensstipendiet.', 'Behåll stöden och alterneringsledigheten.'],
    ['Should adult education allowance and job alternation leave be abolished?', 'End both schemes and the vocational qualification scholarship.', 'Keep the benefits and leave arrangements.']],
  ['2025-118-2', 'HE 62/2025 vp', 5,
    ['Pitäisikö pysyvän oleskeluluvan ehtoja kiristää?', 'Pidennetään tavallinen asumisaika kuuteen vuoteen ja lisätään kieli- ja työvaatimuksia.', 'Hylätään kiristykset ja säilytetään neljän vuoden pääsääntö.'],
    ['Ska kraven för permanent uppehållstillstånd skärpas?', 'Höj den normala tiden till sex år och skärp språk- och arbetskraven.', 'Behåll fyra år som huvudregel utan skärpningarna.'],
    ['Should the conditions for permanent residence be tightened?', 'Raise the standard period to six years and add language and work requirements.', 'Keep the four-year rule without the proposed restrictions.']],
  ['2024-47-2', 'HE 12/2024 vp', 7,
    ['Pitäisikö poliittisten lakkojen kestoa rajata?', 'Rajataan poliittiset työseisaukset vuorokauteen ja rajoitetaan tukilakkoja.', 'Hylätään uudet työtaistelurajoitukset.'],
    ['Ska politiska strejker tidsbegränsas?', 'Begränsa politiska arbetsnedläggelser till ett dygn och inskränk sympatistrejker.', 'Förkasta de nya begränsningarna.'],
    ['Should political strikes have a time limit?', 'Limit political stoppages to 24 hours and restrict sympathy strikes.', 'Reject the new restrictions on industrial action.']]
];

export const quizVoteIds = Object.freeze(cards.map(([id]) => id));

export function questionCards(lang) {
  const language = lang === 'sv' ? 1 : lang === 'en' ? 2 : 0;
  const questions = cards.map(([id, document, topic, ...translations]) => {
    const [headline, yes, no] = translations[language];
    return { id, document, topic, headline, yesMeaning: yes, noMeaning: no };
  });
  return { questions, topics: topics.map(topic => topic[language]) };
}

export function quizContent(votes, lang) {
  const byId = new Map(votes.map(vote => [vote.id, vote]));
  const { questions, topics } = questionCards(lang);
  const verified = questions.flatMap(card => {
    const vote = byId.get(card.id);
    return vote?.document === card.document ? [{ ...vote, ...card }] : [];
  });
  return { questions: verified, topics };
}
