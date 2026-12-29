export const currentStoryCatalogue = Object.fromEntries([
  {
    id: 'vuokravakuus', proposal: 'HE 33/2026 vp', cover: 'insurance',
    frames: ['intro', 'withholding', 'versions', 'submissions', 'deadline', 'notice-period'],
    names: ['Vuokra\u00advakuus', 'Hyres\u00adsäkerhet', 'Rental deposit'],
  },
  {
    id: 'saastovapaa', proposal: 'HE 118/2026 vp', cover: 'calendar',
    frames: ['intro', 'transition', 'before-and-after', 'submissions', 'decision', 'worked-example'],
    names: ['Säästö\u00advapaa', 'Sparad ledighet', 'Carried-over leave'],
  },
  {
    id: 'yleistuki', proposal: 'HE 112/2025 vp', cover: 'investment',
    frames: ['intro', 'income', 'old-benefits', 'pension-cutoff', 'pension-votes', 'pension-example'],
    names: ['Yleistuki', 'Allmänt stöd', 'Kela benefit'],
  },
  {
    id: 'digihenkkarit', proposal: 'HE 17/2026 vp', cover: 'laptop',
    frames: ['intro', 'rollout', 'age-proof', 'age-limit', 'accessibility', 'versions'],
    names: ['Digi\u00adhenkkarit', 'Digitalt id', 'Digital ID'],
  },
  {
    id: 'valmiuslaki', proposal: 'HE 294/2026 vp', cover: 'waves',
    frames: ['intro', 'powers'],
    names: ['Valmius\u00adlaki', 'Beredskap', 'Emergency powers'],
  },
  {
    id: 'rajaturvallisuuslaki', proposal: 'HE 148/2026 vp', cover: 'border',
    frames: ['intro', 'parliament'],
    names: ['Rajalain jatko', 'Gränssäkerhet', 'Border security'],
  },
  {
    id: 'ihmiskauppa', proposal: 'HE 127/2026 vp', cover: 'register',
    frames: ['intro', 'recording'],
    names: ['Ihmis\u00adkauppa', 'Människo\u00adhandel', 'Trafficking'],
  },
  {
    id: 'sosiaalihuoltolaki', proposal: 'HE 180/2026 vp', cover: 'discussion',
    frames: ['intro', 'access'],
    names: ['Sosiaali\u00adhuolto', 'Socialvård', 'Social welfare'],
  }
].map(story => [story.id, story]));

export const previousStories = [
  {
    "id": "sports",
    "proposal": "HE 65/2026 vp",
    "cover": "insurance",
    "names": ["Urheilijoiden eläketurva", "Idrotts\u00adpensioner", "Sports pensions"],
    "frames": [
      "intro",
      "outcome",
      "requests",
      "deadline",
      "versions",
      "reasons",
      "disclosures"
    ]
  },
  {
    "id": "gambling",
    "proposal": "HE 16/2025 vp",
    "cover": "lottery",
    "names": ["Rahapelit", "Penningspel", "Gambling reform"],
    "news": [
      ["Yle", "2025-12-20", "https://yle.fi/a/74-20200811",
        ["Rahapelilaki ja SM-liigan Veikkaus-sopimus", "Penningspelslagen och ligans avtal med Veikkaus", "Gambling Act and the hockey league’s Veikkaus deal"]]
    ],
    "frames": [
      "intro",
      "outcome",
      "requests",
      "versions",
      "pool-betting",
      "register"
    ]
  }
];

export const featuredStory = {
  id: 'vuokravakuus',
  status: ['Voimassa 1.10.2026 alkaen.', 'I kraft sedan 1 oktober 2026.', 'In force since 1 October 2026.'],
  source: 'https://www.finlex.fi/fi/lainsaadanto/saadoskokoelma/2026/531',
  titles: ['Milloin vuokravakuus on palautettava?', 'När ska hyressäkerheten betalas tillbaka?', 'When is a rental deposit due back?'],
  summaries: [
    'Vakuus on palautettava tai vapautettava viipymättä. Palautuksen tai kirjallisen pidätysilmoituksen määräaika on yleensä 14 päivää.',
    'Säkerheten ska återbetalas eller frigöras utan dröjsmål. Fristen för återbetalning eller skriftligt meddelande om innehållande är normalt 14 dagar.',
    'The deposit must be returned or released without delay. The usual deadline for returning it or giving written notice that it is being withheld is 14 days.'
  ],
  photo: {
    credit: 'Tuula Sipilä / Helsingin kaupunginmuseo',
    source: 'https://finna.fi/Record/hkm.67f38be5-bb3c-45d4-8b6b-6aafa743cfc6',
    license: 'https://creativecommons.org/licenses/by/4.0/',
    alt: ['Asuinkerrostaloja Helsingin Jätkäsaaressa', 'Bostadshus i Busholmen i Helsingfors', 'Apartment buildings in Jätkäsaari, Helsinki']
  }
};
