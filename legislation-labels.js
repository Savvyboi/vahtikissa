export const matterTypeNames = {
  HE: { fi: 'Hallituksen esitys', sv: 'Regeringens proposition', en: 'Government proposal' },
  LA: { fi: 'Lakialoite', sv: 'Lagmotion', en: 'Legislative motion' },
  KAA: { fi: 'Kansalaisaloite', sv: 'Medborgarinitiativ', en: 'Citizens’ initiative' },
  LVM: { fi: 'Lepäämään jätetty lakiehdotus', sv: 'Vilande lagförslag', en: 'Bill held in abeyance' },
  U: { fi: 'EU-asia', sv: 'EU-ärende', en: 'EU matter' },
  E: { fi: 'EU-selvitys', sv: 'EU-utredning', en: 'EU report' },
  VNT: { fi: 'Valtioneuvoston tiedonanto', sv: 'Statsrådets meddelande', en: 'Government statement' },
  VNS: { fi: 'Valtioneuvoston selonteko', sv: 'Statsrådets redogörelse', en: 'Government report' },
  VK: { fi: 'Valtioneuvoston kirjelmä', sv: 'Statsrådets skrivelse', en: 'Government communication' }
};

export const statuses = {
  fi: {ongoing:'Käsittelyssä',approved:'Hyväksytty',changed:'Hyväksytty muutettuna',rejected:'Hylätty',withdrawn:'Peruutettu',expired:'Rauennut',closed:'Käsitelty'},
  sv: {ongoing:'Under behandling',approved:'Godkänd',changed:'Godkänd med ändringar',rejected:'Förkastad',withdrawn:'Återtagen',expired:'Förfallen',closed:'Behandlad'},
  en: { ongoing: 'In progress', approved: 'Approved', changed: 'Approved with amendments', rejected: 'Rejected', withdrawn: 'Withdrawn', expired: 'Lapsed', closed: 'Completed' }
};

export const legislationSteps = {
  fi: ['Vireilletulo','Lähetekeskustelu','Valiokunta','Pöydällepano','1. käsittely','2. käsittely','Eduskunnan vastaus'],
  sv: ['Anhängig','Remissdebatt','Utskott','Bordläggning','1:a behandlingen','2:a behandlingen','Riksdagens svar'],
  en: ['Introduction','Referral debate','Committee','Report tabled','First reading','Second reading','Parliament’s response']
};

export const legislationStepNotes = {
  fi: ['Esitys tai aloite on saapunut eduskuntaan.','Täysistunto päättää, mihin valiokuntaan asia lähetetään.','Valiokunta kuulee asiantuntijoita ja valmistelee mietinnön.','Valmistunut mietintö annetaan kansanedustajien tutustuttavaksi.','Eduskunta päättää lakiehdotuksen sisällöstä ja mahdollisista muutoksista.','Eduskunta päättää lakiehdotuksen hyväksymisestä tai hylkäämisestä.','Eduskunnan päätös toimitetaan valtioneuvostolle.'],
  sv: ['Förslaget eller initiativet har kommit till riksdagen.','Plenum beslutar vilket utskott som ska behandla ärendet.','Utskottet hör sakkunniga och bereder ett betänkande.','Det färdiga betänkandet läggs på bordet för ledamöterna.','Riksdagen beslutar om lagförslagets innehåll och eventuella ändringar.','Riksdagen beslutar om lagförslaget ska godkännas eller förkastas.','Riksdagens beslut lämnas till statsrådet.'],
  en: ['A proposal or initiative has arrived in Parliament.','The plenary refers the matter to a committee.','The committee hears experts and prepares its report.','The completed report is made available to MPs.','Parliament decides the bill’s contents and amendments.','Parliament decides whether to approve or reject the bill.','Parliament’s decision is delivered to the Government.']
};
