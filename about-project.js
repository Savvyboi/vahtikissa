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
            <input name="page" type="url" maxlength="500" placeholder="https://">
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
    const body = (page ? `${pageLabel}: ${page}\n\n${message}` : message).replace(/\r?\n/g, '\r\n');
    location.href = `mailto:${contactAddress()}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    form.querySelector('[data-about-report-status]').textContent = L(
      'Viimeistele lähetys sähköpostisovelluksessasi. Voit myös kopioida kuvauksen ja lähettää sen Yhteystiedot-kohdassa olevaan osoitteeseen.',
      'Skicka utkastet från ditt e-postprogram. Du kan också kopiera beskrivningen och skicka den till adressen under Kontakt.',
      'Send the draft from your email app. You can also copy the description and send it to the address under Contact.'
    );
  });
}
