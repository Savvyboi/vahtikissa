const repository = 'https://github.com/Savvyboi/vahtikissa';
const formspreeFormId = '';

// Reassemble the public contact address only on interaction to deter basic scrapers.
function contactAddress() {
  return [...'moc.liamg@savvas.sidinavias'].reverse().join('');
}

export function mountAboutProject(container, L) {
  const endpoint = formspreeFormId ? `https://formspree.io/f/${encodeURIComponent(formspreeFormId)}` : '';
  const pageLabel = L('Sivun osoite', 'Sidans adress', 'Page URL');
  const optional = L('valinnainen', 'frivilligt', 'optional');
  container.classList.add('about-project');
  container.innerHTML = `
    <div class="about-intro">
      <p>${L(
        'Vahtikissa ja sen sisarsivustot kuuluvat henkilökohtaisiin projekteihini, joita olen pitkään halunnut toteuttaa. Vasta nyt olen löytänyt niille aikaa.',
        'Vaktkatt och dess systersajter ingår i en serie personliga projekt som jag länge velat förverkliga. Först nu har jag haft tid att göra det.',
        'Vahtikissa and its sister sites are part of a series of personal projects I’ve wanted to work on for years and have finally found time for.'
      )}</p>
      <p>${L(
        `Vahtikissan <a href="${repository}">lähdekoodi on GitHubissa</a> sallivalla <a href="${repository}/blob/main/LICENSE">MIT-lisenssillä</a>. Sivusto pysyy aina maksuttomana, mainoksettomana ja poliittisesti riippumattomana.`,
        `Vaktkatts <a href="${repository}">källkod finns på GitHub</a> under den tillåtande <a href="${repository}/blob/main/LICENSE">MIT-licensen</a>. Sajten kommer alltid att vara gratis, reklamfri och politiskt oberoende.`,
        `Vahtikissa’s <a href="${repository}">source code is on GitHub</a> under the permissive <a href="${repository}/blob/main/LICENSE">MIT License</a>. The site will always be free to use, ad-free and politically independent.`
      )}</p>
    </div>
    <div class="about-project-grid">
      <section class="about-project-card" aria-labelledby="about-contact-title">
        <h2 id="about-contact-title">${L('Yhteystiedot', 'Kontakt', 'Contact')}</h2>
        <p>${L(
          'Jos haluat pyytää tietojen poistamista, ota minuun yhteyttä sähköpostitse. Puhun sujuvasti ruotsia, suomea ja englantia.',
          'Kontakta mig gärna via e-post om du vill begära att uppgifter tas bort. Jag talar flytande svenska, finska och engelska.',
          'Email me if you’d like to request a removal. I speak Swedish, Finnish and English fluently.'
        )}</p>
        <p>${L(
          'Otan mielelläni vastaan kehitysehdotuksia ja teen yhteistyötä uutismedioiden, tutkijoiden, ajatushautomoiden ja muiden puolueettomien toimijoiden kanssa.',
          'Jag tar gärna emot förbättringsförslag och samarbetar gärna med nyhetsmedier, forskare, tankesmedjor och andra opartiska organisationer.',
          'I welcome suggestions for improvements and am open to working with news outlets, researchers, think tanks and other impartial organisations.'
        )}</p>
        <button class="about-action" type="button" data-about-reveal>${L('Näytä sähköpostiosoite', 'Visa e-postadressen', 'Show email address')}</button>
      </section>
      <section class="about-project-card" aria-labelledby="about-report-title">
        <h2 id="about-report-title">${L('Ilmoita virheestä', 'Rapportera ett fel', 'Report an issue')}</h2>
        <p>${L(
          `Jos huomaat sivustolla vian tai virheellistä tietoa, täytä lomake tai <a href="${repository}/issues/new">tee julkinen ilmoitus GitHubissa</a>. Ilmoita tietoturvaongelmista lomakkeella tai sähköpostitse.`,
          `Om du hittar ett tekniskt fel eller en felaktig uppgift kan du fylla i formuläret eller <a href="${repository}/issues/new">öppna ett offentligt ärende på GitHub</a>. Rapportera säkerhetsproblem via formuläret eller e-post.`,
          `Found a bug or inaccurate information? Use this form or <a href="${repository}/issues/new">open a public issue on GitHub</a>. Report security issues through this form or by email.`
        )}</p>
        <form class="about-report-form" method="post"${endpoint ? ` action="${endpoint}"` : ''}>
          <label>${L('Ilmoituksen tyyppi', 'Typ av ärende', 'Report type')}
            <select name="type">
              <option value="bug">${L('Tekninen vika', 'Tekniskt fel', 'Bug')}</option>
              <option value="correction">${L('Virheellinen tieto', 'Felaktig uppgift', 'Inaccurate information')}</option>
              <option value="security">${L('Tietoturvaongelma', 'Säkerhetsproblem', 'Security issue')}</option>
            </select>
          </label>
          <label>${pageLabel} (${optional})
            <input name="page" type="url" maxlength="4096" placeholder="https://">
          </label>
          <label>${L('Tietueen tunniste', 'Postens ID', 'Record ID')} (${optional})
            <input name="record" type="text" maxlength="250">
          </label>
          <label>${L('Kuvaus', 'Beskrivning', 'Description')}
            <textarea name="message" rows="4" maxlength="1500" required aria-describedby="about-report-hint"></textarea>
          </label>
          <p id="about-report-hint">${L(
            'Kerro, mitä huomasit. Jos ilmoitat virheellisestä tiedosta, lisää lähde, jos se on saatavilla.',
            'Berätta vad du upptäckte. Bifoga gärna en källa om du rapporterar en felaktig uppgift.',
            'Describe what you found. If you’re reporting inaccurate information, include a source if you have one.'
          )}</p>
          ${endpoint ? `<label>${L('Sähköposti vastausta varten', 'E-postadress för svar', 'Email for a reply')} (${optional})
            <input name="email" type="email" autocomplete="email" maxlength="254">
          </label>
          <input type="text" name="_gotcha" hidden tabindex="-1" autocomplete="off">
          <p>${L('Formspree käsittelee ilmoitukset.', 'Formspree hanterar rapporterna.', 'Formspree processes submissions.')}</p>` : ''}
          <button class="about-action" type="submit">${endpoint
            ? L('Lähetä ilmoitus', 'Skicka rapporten', 'Send report')
            : L('Avaa sähköpostiluonnos', 'Öppna ett e-postutkast', 'Open email draft')}
          </button>
          ${endpoint ? '' : '<p role="status" data-about-report-status></p>'}
        </form>
      </section>
    </div>`;

  const reveal = container.querySelector('[data-about-reveal]');
  reveal.addEventListener('click', () => {
    const address = contactAddress();
    const link = document.createElement('a');
    link.href = `mailto:${address}`;
    link.textContent = address;
    reveal.replaceWith(link);
    link.focus();
  });

  const form = container.querySelector('form');
  const description = form.elements.message;
  const report = new URLSearchParams(location.hash.split('?')[1]);
  const page = report.get('page');
  if (page && page.startsWith(location.origin + '/') && page.length <= 4096) {
    form.elements.type.value = 'correction';
    form.elements.page.value = page;
    form.elements.record.value = (report.get('record') || '').slice(0, 250);
    description.focus();
  }
  description.addEventListener('input', () => description.setCustomValidity(''));
  form.addEventListener('submit', event => {
    const message = description.value.trim();
    if (!message) {
      event.preventDefault();
      description.setCustomValidity(L('Kirjoita kuvaus.', 'Skriv en beskrivning.', 'Enter a description.'));
      description.reportValidity();
      return;
    }
    if (endpoint) return;

    event.preventDefault();
    const page = form.elements.page.value.trim();
    const subject = `Vahtikissa · ${form.elements.type.selectedOptions[0].textContent}`;
    const record = form.elements.record.value.trim();
    const fields = [page && `${pageLabel}: ${page}`, record && `ID: ${record}`].filter(Boolean);
    const body = [...fields, message].join('\n\n').replace(/\r?\n/g, '\r\n');
    location.href = `mailto:${contactAddress()}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    form.querySelector('[data-about-report-status]').textContent = L(
      'Viimeistele lähetys sähköpostisovelluksessasi. Voit myös kopioida kuvauksen ja lähettää sen Yhteystiedot-kohdassa olevaan osoitteeseen.',
      'Skicka utkastet från ditt e-postprogram. Du kan också kopiera beskrivningen och skicka den till adressen under Kontakt.',
      'Send the draft from your email app. You can also copy the description and send it to the address under Contact.'
    );
  });
}

export function renderAbout({ ui, header, t, e }) {
  const sections=ui([
    ['Osallistuminen','Osallistumisprosentti = (JAA + EI + TYHJÄÄ) / kaikki edustajalle kirjatut nimetyt äänestykset. POISSA ei kerro poissaolon syytä. Taustalla voi olla esimerkiksi äänestyspari eli pariutuminen, sairausloma, ministeritehtävä tai muu hyväksyttävä este.'],
    ['Ryhmälinja','Ryhmälinja vertaa edustajan JAA-, EI- tai TYHJÄÄ-ääntä oman eduskuntaryhmän saman äänestyksen enemmistövalintaan. Tasatilanteet, poissaolot ja äänestykset ilman selvää ryhmäenemmistöä jätetään laskennan ulkopuolelle. Luku on kuvaileva, ei arvio edustajan työn laadusta.'],
    ['Luokittelut ja puheanalyysi','Aihealueet luokitellaan automaattisesti otsikoiden ja päiväjärjestysasioiden avainsanoista, joten sama asia voi saada useita tunnisteita. Valiokuntatiedot ovat Eduskunnan aineistosta. Puheen pituus on puhetekstin sanamäärä; esiintymistiheys on puheenvuorojen lukumäärä. Muutosehdotus on hakua helpottava heuristinen luokitus eikä oikeudellinen määritelmä.'],
    ['Päivitykset ja virheet','Eduskunnan, Valtiokonttorin, Tilastokeskuksen ja Avoimuusrekisterin tiedoista muodostetaan staattiset tilannekuvat päivittäin. Epäonnistunut synkronointi ei korvaa viimeistä hyväksyttyä aineistoa. Jokainen näkymä näyttää aineiston päivityspäivän.']
  ],[
    ['Deltagande','Deltagandeprocenten = (JA + NEJ + BLANKT) / alla namnupprop som registrerats för ledamoten. FRÅNVARANDE berättar inte orsaken. Bakgrunden kan vara till exempel kvittning, sjukfrånvaro, ministeruppdrag eller ett annat godtagbart hinder.'],
    ['Grupplinje','Grupplinjen jämför ledamotens JA-, NEJ- eller BLANKT-röst med den vanligaste rösten i den egna riksdagsgruppen. Oavgjorda gruppresultat, frånvaro och omröstningar utan tydlig gruppmajoritet lämnas utanför. Siffran är beskrivande och bedömer inte arbetets kvalitet.'],
    ['Klassificeringar och anförandeanalys','Ämnesområden klassificeras automatiskt med nyckelord i rubriker och dagordningsärenden, så samma ärende kan få flera etiketter. Utskottsuppgifterna kommer från riksdagens data. Anförandets längd är ordmängden och frekvensen är antalet anföranden. Ändringsförslag är en heuristisk sökklassificering, inte en juridisk definition.'],
    ['Uppdateringar och fel','Statiska ögonblicksbilder skapas dagligen av riksdagens, Statskontorets, Statistikcentralens och Öppenhetsregistrets data. En misslyckad synkronisering ersätter inte det senast godkända materialet. Varje vy visar materialets uppdateringsdatum.']
  ],[
    ['Participation','The participation rate is the share of recorded roll-call votes in which an MP voted yes, no or abstained. An absence entry can reflect voting pairs, sick leave, ministerial duties or other reasons.'],
    ['Party alignment','Party alignment compares an MP’s yes, no or abstention vote with the majority choice in their parliamentary group in the same vote. The calculation excludes ties, absences and votes without a clear group majority. The figure describes voting patterns.'],
    ['Classification and speech analysis','Topics are classified automatically using keywords in titles and agenda items. An item can have several tags. Committee information comes from Parliament’s data. Speech length is measured in words and frequency is measured by the number of speeches. The amendment label is a search aid based on automated classification.'],
    ['Updates and errors','Daily snapshots draw on data from Parliament, the State Treasury, Statistics Finland and the Transparency Register. If a sync fails, the last approved dataset stays available. Each view shows the date of the data update.']
  ]);
  const sources=[
    ['https://api.eduskunta.fi/',ui('Eduskunnan avoin data','Riksdagens öppna data','Parliament’s open data')],
    ['https://avoindata.tutkihallintoa.fi/',ui('Valtiokonttorin avoin data','Statskontorets öppna data','State Treasury open data')],
    ['https://pxdata.stat.fi/',ui('Tilastokeskus','Statistikcentralen','Statistics Finland')],
    ['https://www.avoimuusrekisteri.fi/',ui('Avoimuusrekisteri','Öppenhetsregistret','Transparency Register')]
  ];
  return `<div class="page about-page">
    ${header(t('parliament'),ui('Tietoa Vahtikissasta','Om Vaktkatt','About Vahtikissa'))}
    <div data-about-project></div>
    <section class="section">
      <h2>${ui('Laskentamenetelmät','Beräkningsmetoder','Methods')}</h2>
      <p class="lead">${ui('Vahtikissa järjestää viranomaisten avointa dataa helpommin tutkittavaan muotoon. Tilastot ovat kuvailevia eivätkä mittaa poliittisen työn laatua.','Vaktkatt ordnar myndigheternas öppna data i en mer lättillgänglig form. Statistiken är beskrivande och mäter inte kvaliteten på det politiska arbetet.','Vahtikissa makes official open data easier to explore. Its statistics describe recorded parliamentary activity.')}</p>
      <div class="method-grid">${sections.map(([title,body])=>`<section><h3>${e(title)}</h3><p>${e(body)}</p></section>`).join('')}</div>
    </section>
    <section class="section source-register">
      <h2>${ui('Lähteet ja tarkistaminen','Källor och verifiering','Sources and verification')}</h2>
      <p>${ui('Äänestyksissä, puheissa ja lakiasioissa näytetään linkki viralliseen lähteeseen aina, kun lähdeaineisto sisältää yksilöivän tunnisteen. Virallinen lähde on ensisijainen, jos palvelun ja lähteen tiedoissa on eroa.','Omröstningar, anföranden och riksdagsärenden länkas till den officiella källan när källmaterialet innehåller en identifierare. Den officiella källan gäller om uppgifterna skiljer sig åt.','Votes, speeches and parliamentary matters link to the official source when the data includes an identifier. If records differ, the official source takes precedence.')}</p>
      <div class="source-links">${sources.map(([url,label])=>`<a href="${url}" target="_blank" rel="noreferrer">${e(label)} ↗</a>`).join('')}</div>
    </section>
  </div>`;
}
