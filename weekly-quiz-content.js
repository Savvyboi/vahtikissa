import { multipleChoice } from "./political-quiz-content.js";

function minutes(id, sitting, item) {
  return {
    href: `https://www.eduskunta.fi/asiat-ja-aanestykset/valtiopaivaasiat/asiakirjat/edktunnus/${id}`,
    label: [`Eduskunta · PTK ${sitting}/2026${item ? `/${item}` : ""} vp`,
      `Riksdagen · PR ${sitting}/2026${item ? `/${item}` : ""} rd`,
      `Parliament · Sitting ${sitting}/2026${item ? `, item ${item}` : ""}`],
  };
}

function vote(bill, sitting, number) {
  return {
    href: `https://www.eduskunta.fi/asiat-ja-aanestykset/asian-aanestykset/HE%20${bill}%2F2026%20vp?id=${number}%2F${sitting}%2F2026`,
    label: [`Eduskunta · Äänestys ${sitting}/${number}`, `Riksdagen · Omröstning ${sitting}/${number}`, `Parliament · Sitting ${sitting}, vote ${number}`],
  };
}

function act(number) {
  return {
    href: `https://www.finlex.fi/fi/lainsaadanto/saadoskokoelma/2026/${number}`,
    label: [`Finlex · Laki ${number}/2026`, `Finlex · Lag ${number}/2026`, `Finlex · Act ${number}/2026`],
  };
}

// A new edition gets its own ID and date range. Keep published IDs stable for saved attempts.
export const weeklyQuiz = {
  version: 1,
  editions: [
    {
      id: "2026-W49",
      startDate: "2026-11-30",
      endDate: "2026-12-06",
      title: ["Ihmiskauppaa koskevat lakimuutokset", "Lagändringar om människohandel", "Changes to human trafficking law"],
      questions: [
        multipleChoice("trafficking-offence",
          ["Mitä rikoslakiin 1. joulukuuta lisätty ihmiskaupan kohteena olevan henkilön hyväksikäyttö koskee?", "Vad gäller brottet utnyttjande av en person som är föremål för människohandel, som infördes i strafflagen den 1 december?", "What does the offence of exploiting a victim of human trafficking, added to the Criminal Code on 1 December, cover?"],
          [
            ["use", "Palvelun käyttämistä tietäen, että sen suorittaa ihmiskaupan uhri tässä asemassaan", "Att använda en tjänst med vetskap om att den utförs av ett offer för människohandel i den ställningen", "Using a service while knowing that a trafficking victim is performing it in that capacity"],
            ["report", "Ihmiskauppaepäilystä ilmoittamista viranomaiselle", "Att anmäla misstänkt människohandel till en myndighet", "Reporting suspected trafficking to an authority"],
            ["refusal", "Palvelun ostamisesta kieltäytymistä", "Att avstå från att köpa en tjänst", "Declining to purchase a service"],
          ], "use",
          ["Uuden rikosnimikkeen tunnusmerkistö edellyttää, että henkilö tietää palvelun suorittajan olevan ihmiskaupan uhri ja käyttää tämän siinä asemassa suorittamaa palvelua.", "Brottet förutsätter att den som använder tjänsten vet att den som utför tjänsten är ett offer för människohandel och att tjänsten utförs i den ställningen.", "The offence requires knowing that the person performing the service is a trafficking victim and using a service they perform in that capacity."],
          act(976)),
        multipleChoice("trafficking-recorded-interview",
          ["Minkä ikäisen uuden rikoksen asianomistajan kuulustelutallennetta voidaan käyttää todisteena sillä perusteella, ettei hän halua tulla oikeuteen kuultavaksi?", "Vilken ålder gäller när en inspelning av ett förhör med en målsägande i det nya brottet får användas som bevis för att personen inte vill höras i domstol?", "In what age range can a recorded interview with a victim of the new offence be used as evidence on the grounds that they do not want to testify in court?"],
          [
            ["18-20", "18–20-vuotiaan", "18–20 år", "18–20"],
            ["15-17", "15–17-vuotiaan", "15–17 år", "15–17"],
            ["no-age", "Minkä tahansa ikäisen", "Vilken ålder som helst", "Any age"],
          ], "15-17",
          ["Tämä peruste koskee 15–17-vuotiaita. Täysi-ikäisellä perusteena on, että kuuleminen oikeudessa vaarantaisi hänen terveytensä tai aiheuttaisi muuta vastaavaa merkittävää haittaa.", "Den här grunden gäller 15–17-åringar. För vuxna krävs att ett förhör i domstol skulle äventyra hälsan eller orsaka annan jämförbar betydande olägenhet.", "This ground applies to 15-to-17-year-olds. For adults, testifying in court must risk harm to their health or comparable significant harm."],
          act(980)),
        multipleChoice("trafficking-question-opportunity",
          ["Mitä syytetylle on varattava ennen kuin tällainen esitutkinnan kuulustelutallenne voidaan käyttää todisteena?", "Vad ska den åtalade få möjlighet till innan en sådan förhörsinspelning från förundersökningen får användas som bevis?", "What opportunity must the accused have before such a recorded pre-trial interview can be used as evidence?"],
          [
            ["choose", "Mahdollisuus valita kuulustelija", "Möjlighet att välja förhörsledare", "An opportunity to choose the interviewer"],
            ["edit", "Mahdollisuus muokata tallennetta", "Möjlighet att redigera inspelningen", "An opportunity to edit the recording"],
            ["ask", "Asianmukainen mahdollisuus esittää kuulusteltavalle kysymyksiä", "En tillbörlig möjlighet att ställa frågor till den som förhörs", "A proper opportunity to put questions to the interviewee"],
          ], "ask",
          ["Oikeudenkäymiskaaren mukaan tallenteen käyttäminen todisteena edellyttää, että syytetylle on varattu asianmukainen mahdollisuus esittää kuulusteltavalle kysymyksiä.", "Enligt rättegångsbalken får inspelningen användas som bevis om den åtalade har fått en tillbörlig möjlighet att ställa frågor till den som förhörs.", "The Code of Judicial Procedure requires the accused to have had a proper opportunity to put questions to the interviewee before the recording can be used as evidence."],
          act(980)),
      ],
    },
    {
      id: "2026-W43",
      startDate: "2026-10-19",
      endDate: "2026-10-25",
      title: ["Verotus, tuet ja eduskunnan päätökset", "Beskattning, stöd och riksdagens beslut", "Taxes, benefits and parliamentary decisions"],
      questions: [
        multipleChoice("income-tax-basis",
          ["Mistä eduskunta äänesti tuloveroesityksen HE 151/2026 vp käsittelyssä 23. lokakuuta?", "Vad röstade riksdagen om den 23 oktober vid behandlingen av inkomstskattepropositionen RP 151/2026 rd?", "What did Parliament vote on when it considered income tax bill HE 151/2026 vp on 23 October?"],
          [
            ["enactment", "Lakiehdotusten lopullisesta hyväksymisestä", "Slutligt godkännande av lagförslagen", "Final adoption of the bills"],
            ["basis", "Siitä, mikä ehdotus otetaan käsittelyn pohjaksi", "Vilket förslag som skulle ligga till grund för behandlingen", "Which proposal to use as the basis for deliberation"],
            ["committee", "Siitä, mihin valiokuntaan asia lähetetään", "Vilket utskott ärendet skulle remitteras till", "Which committee to refer the matter to"],
          ], "basis",
          ["Valiokunnan mietintö voitti Markus Lohen ehdotuksen 86–69. Äänestys käytiin jatketussa ensimmäisessä käsittelyssä.", "Utskottets betänkande vann över Markus Lohis förslag med 86–69. Omröstningen hölls under fortsatt första behandling.", "The committee report prevailed over Markus Lohi’s proposal by 86 votes to 69. The vote took place in the continued first reading."],
          minutes("EDK-2026-AK-59570", 104, 3)),
        multipleChoice("childcare-tally",
          ["Millä äänimäärällä eduskunta hyväksyi lasten kotihoidon ja yksityisen hoidon tukea koskevan lakiehdotuksen 21. lokakuuta?", "Med vilka röstsiffror antog riksdagen lagförslaget om stöd för hemvård och privat vård av barn den 21 oktober?", "By what vote did Parliament adopt the bill on support for home and private childcare on 21 October?"],
          [
            ["86-69", "86–69", "86–69", "86–69"],
            ["127-48", "127–48", "127–48", "127–48"],
            ["98-78", "98–78", "98–78", "98–78"],
          ], "98-78",
          ["Toisessa käsittelyssä 98 äänesti HE 69/2026 vp:n sisältämän lakiehdotuksen puolesta ja 78 vastaan. Poissa oli 23.", "Vid andra behandlingen röstade 98 för lagförslaget i RP 69/2026 rd och 78 emot. 23 var frånvarande.", "In the second reading, 98 voted in favour of the bill in HE 69/2026 vp and 78 against. There were 23 absences."],
          minutes("EDK-2026-AK-58445", 102, 3)),
        multipleChoice("general-support",
          ["Mitä eduskunta hyväksyi 21. lokakuuta yleistukea koskevassa asiassa HE 124/2026 vp?", "Vad godkände riksdagen den 21 oktober i ärendet om allmänt stöd RP 124/2026 rd?", "What did Parliament adopt on 21 October in the matter of the general social security benefit, HE 124/2026 vp?"],
          [
            ["entry", "Muutoksen yleistukilain voimaantulosäännökseen", "En ändring av ikraftträdandebestämmelsen i lagen om allmänt stöd", "An amendment to the entry-into-force provision of the Act on General Social Security Benefit"],
            ["repeal", "Koko yleistukilain kumoamisen", "Ett upphävande av hela lagen om allmänt stöd", "A repeal of the entire Act on General Social Security Benefit"],
            ["tax", "Yhteisöverokannan muutoksen", "En ändring av samfundsskattesatsen", "A change to the corporate tax rate"],
          ], "entry",
          ["Eduskunta hyväksyi voimaantulosäännöksen muutoksen äänin 127–48.", "Riksdagen godkände ändringen av ikraftträdandebestämmelsen med rösterna 127–48.", "Parliament adopted the amendment to the entry-into-force provision by 127 votes to 48."],
          vote(124, 102, 5)),
        multipleChoice("osce-report",
          ["Minkä kansainvälisen järjestön parlamentaarisen yleiskokouksen Suomen valtuuskunnan kertomus oli esillä 23. lokakuuta?", "Vilken internationell organisations parlamentariska församling gällde den finländska delegationens berättelse den 23 oktober?", "Which international organisation’s parliamentary assembly was the subject of the Finnish delegation’s report on 23 October?"],
          [
            ["nato", "Naton", "Nato", "NATO"],
            ["osce", "Euroopan turvallisuus- ja yhteistyöjärjestön (Etyj)", "Organisationen för säkerhet och samarbete i Europa (OSSE)", "Organisation for Security and Co-operation in Europe (OSCE)"],
            ["coe", "Euroopan neuvoston", "Europarådet", "Council of Europe"],
          ], "osce",
          ["Suomen valtuuskunta raportoi Etyjin parlamentaarisen yleiskokouksen työstä vuonna 2025. Eduskunta hyväksyi valiokunnan ehdottaman kannanoton kertomuksen johdosta.", "Finlands delegation rapporterade om arbetet i OSSE:s parlamentariska församling 2025. Riksdagen godkände utskottets förslag till ställningstagande om berättelsen.", "Finland’s delegation reported on the work of the OSCE Parliamentary Assembly in 2025. Parliament approved the committee’s proposed position on the report."],
          minutes("EDK-2026-AK-59525", 104)),
        multipleChoice("child-protection-phase",
          ["Mikä käsittelyvaihe päättyi 21. lokakuuta esitykselle lasten rikosepäilyjen selvittämisessä avustavista terveydenhuollon yksiköistä?", "Vilken behandling avslutades den 21 oktober för lagförslaget om vårdenheter som bistår vid utredning av misstänkta brott mot barn?", "Which stage ended on 21 October for the bill on healthcare units that help investigate suspected crimes involving children?"],
          [
            ["referral", "Lähetekeskustelu", "Remissdebatten", "Referral debate"],
            ["first", "Ensimmäinen käsittely", "Första behandlingen", "First reading"],
            ["second", "Toinen käsittely", "Andra behandlingen", "Second reading"],
          ], "first",
          ["Eduskunta päätti lakiehdotuksen sisällöstä valiokunnan mietinnön mukaisesti. Päätös päätti HE 63/2026 vp:n ensimmäisen käsittelyn.", "Riksdagen fastställde lagförslagets innehåll enligt utskottets betänkande. Det avslutade första behandlingen av RP 63/2026 rd.", "Parliament settled the bill’s content in line with the committee report. That ended the first reading of HE 63/2026 vp."],
          minutes("EDK-2026-AK-58358", 102)),
      ],
    },
    {
      id: "2026-W42",
      startDate: "2026-10-12",
      endDate: "2026-10-18",
      title: ["Eläkkeet ja sosiaaliturva", "Pensioner och social trygghet", "Pensions and social security"],
      questions: [
        multipleChoice("entrepreneur-referral",
          ["Mistä eduskunta äänesti yrittäjän eläkelakia koskevassa asiassa HE 245/2026 vp 16. lokakuuta?", "Vad röstade riksdagen om den 16 oktober i ärendet om lagen om pension för företagare, RP 245/2026 rd?", "What did Parliament vote on regarding the self-employed persons’ pensions bill, HE 245/2026 vp, on 16 October?"],
          [
            ["date", "Lain voimaantulopäivästä", "När lagen skulle träda i kraft", "The date the Act would enter into force"],
            ["adopt", "Lakiehdotusten lopullisesta hyväksymisestä", "Slutligt godkännande av lagförslagen", "Final adoption of the bills"],
            ["referral", "Asian lähettämisestä valiokuntaan", "Remittering av ärendet till utskott", "Referring the matter to committee"],
          ], "referral",
          ["Valiokuntaan lähettämistä koskevassa äänestyksessä puhemiesneuvoston ehdotus voitti Riitta Kaarisalon ehdotuksen 93–80.", "I omröstningen om vilket utskott ärendet skulle remitteras till vann talmanskonferensens förslag över Riitta Kaarisalos förslag med 93–80.", "In the vote on committee referral, the Speaker’s Council proposal prevailed over Riitta Kaarisalo’s proposal by 93 votes to 80."],
          vote(245, 100, 1)),
        multipleChoice("general-support-first-reading",
          ["Mitä eduskunta päätti 16. lokakuuta yleistukea koskevassa asiassa HE 124/2026 vp?", "Vad beslutade riksdagen den 16 oktober i ärendet om allmänt stöd RP 124/2026 rd?", "What did Parliament decide on 16 October in the general social security benefit matter, HE 124/2026 vp?"],
          [
            ["content", "Eduskunta päätti lakiehdotuksen sisällöstä.", "Riksdagen beslutade om lagförslagets innehåll.", "Parliament settled the content of the bill."],
            ["reject", "Eduskunta hylkäsi lakiehdotuksen toisessa käsittelyssä.", "Riksdagen förkastade lagförslaget vid andra behandlingen.", "Parliament rejected the bill in the second reading."],
            ["publish", "Eduskunta julkaisi lain säädöskokoelmassa.", "Riksdagen publicerade lagen i författningssamlingen.", "Parliament published the Act in the statute book."],
          ], "content",
          ["Eduskunta hyväksyi lakiehdotuksen sisällön valiokunnan mietinnön mukaisena ja päätti ensimmäisen käsittelyn.", "Riksdagen godkände lagförslagets innehåll enligt utskottets betänkande och avslutade första behandlingen.", "Parliament approved the bill’s content in line with the committee report and ended the first reading."],
          minutes("EDK-2026-AK-57056", 100)),
        multipleChoice("childcare-section",
          ["Mistä pykälästä äänestettiin lasten kotihoidon ja yksityisen hoidon tuen esityksen HE 69/2026 vp ensimmäisessä käsittelyssä 16. lokakuuta?", "Vilken paragraf gällde omröstningen den 16 oktober i första behandlingen av RP 69/2026 rd om stöd för hemvård och privat vård av barn?", "Which section was put to a vote in the first reading of the home and private childcare support bill HE 69/2026 vp on 16 October?"],
          [
            ["2", "2 §", "2 §", "Section 2"],
            ["15", "15 §", "15 §", "Section 15"],
            ["55", "55 §", "55 §", "Section 55"],
          ], "15",
          ["Eduskunta hyväksyi 15 §:n mietinnön mukaisena äänin 91–42. Vastaehdotuksen teki Hilkka Kemppi.", "Riksdagen godkände 15 § enligt betänkandet med rösterna 91–42. Motförslaget kom från Hilkka Kemppi.", "Parliament adopted Section 15 as set out in the committee report by 91 votes to 42. Hilkka Kemppi moved the alternative."],
          vote(69, 100, 3)),
      ],
    },
  ],
};

export function orderedEditions(collection) {
  return [...collection.editions].sort((a, b) => b.startDate.localeCompare(a.startDate));
}
