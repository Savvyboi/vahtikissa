// The IDs and the display order carry no party information. Keep attribution in reveal.js.
export const topics = [
  {
    id: 'school', fi: 'Koulutus', sv: 'Utbildning',
    prompt: { fi: 'Mitä painottaisit peruskoulussa?', sv: 'Vad skulle du prioritera i grundskolan?' },
    options: [
      { id: 'b17', fi: 'Turvataan pysyvä tasa-arvorahoitus varhaiskasvatukseen ja perusopetukseen.', sv: 'Trygga varaktig finansiering för jämlikhet inom småbarnspedagogiken och grundskolan.' },
      { id: 'd82', fi: 'Vahvistetaan työrauhaa ja oppilaiden yksilöllistä tukea peruskoulussa.', sv: 'Stärk arbetsron och det individuella stödet till eleverna i grundskolan.' },
      { id: 'a43', fi: 'Lisätään peruskouluun yhteensä kaksi vuosiviikkotuntia perustaitojen tueksi.', sv: 'Öka undervisningen i grundskolan med sammanlagt två årsveckotimmar för att stärka basfärdigheterna.' }
    ]
  },
  {
    id: 'energy', fi: 'Energia', sv: 'Energi',
    prompt: { fi: 'Mitä energiapolitiikassa pitäisi tehdä ensin?', sv: 'Vilken energiåtgärd borde komma först?' },
    options: [
      { id: 'c27', fi: 'Puretaan pienydinvoimaloiden rakentamisen esteitä.', sv: 'Undanröj hinder för att bygga små kärnkraftverk.' },
      { id: 'e69', fi: 'Luovutaan fossiilisten polttoaineiden yritys- ja verotuista 2020-luvulla.', sv: 'Avveckla företags- och skattestöden för fossila bränslen under 2020-talet.' },
      { id: 'a52', fi: 'Tarjotaan koulutusta esimerkiksi tuulivoima-asentajille koko maassa.', sv: 'Erbjud utbildning för bland annat vindkraftsmontörer i hela landet.' }
    ]
  },
  {
    id: 'tax', fi: 'Verotus', sv: 'Beskattning',
    prompt: { fi: 'Minkä veromuutoksen asettaisit etusijalle?', sv: 'Vilken skatteändring skulle du prioritera?' },
    options: [
      { id: 'b38', fi: 'Siirretään verotuksen painopistettä työstä ympäristöhaittoihin, varallisuuteen ja kulutukseen.', sv: 'Flytta tyngdpunkten i beskattningen från arbete till miljöskador, förmögenhet och konsumtion.' },
      { id: 'a91', fi: 'Verotetaan ansio- ja pääomatuloja saman asteikon mukaan.', sv: 'Beskattningen av förvärvs- och kapitalinkomster ska följa samma skatteskala.' },
      { id: 'f04', fi: 'Kevennetään työn verotusta kaikissa tuloluokissa.', sv: 'Sänk skatten på arbete i alla inkomstklasser.' }
    ]
  }
];
