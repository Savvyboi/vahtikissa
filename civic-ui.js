import { escapeHTML as escape } from './app-utils.js';

// Use party colours as swatches only. Labels inherit the current theme's text colour.
export const PARTY_COLORS = Object.freeze({
  KOK: '#0B288C', PS: '#FFD900', SDP: '#FF0032', KESK: '#01954B', VIHR: '#0C6846',
  VAS: '#BF1E24', RKP: '#007AC9', KD: '#2B67C9', LIIK: '#1020B0'
});

export function partyCode(code) {
  const name = String(code || '—').trim().toUpperCase();
  return ({ SD: 'SDP', R: 'RKP', SFP: 'RKP', KES: 'KESK', V: 'VIHR', LIIKE: 'LIIK' })[name] || name;
}

export const partyColor = code => PARTY_COLORS[partyCode(code)] || '#718096';

export function partyBadge(code) {
  return `<span class="civic-party" style="--swatch:${partyColor(code)}">${escape(partyCode(code))}</span>`;
}

function copy(lang) {
  return (fi, sv, en) => ({fi, sv, en})[lang] || fi;
}

export function sourceChip(lang, html) {
  const L = copy(lang);
  return `<details class="civic-source"><summary>${L('Virallinen lähde', 'Officiell källa', 'Official source')}</summary><div>${html}</div></details>`;
}

export function correctionLink(lang, subject = '') {
  const L = copy(lang);
  const title = L('Korjausehdotus', 'Rättelseförslag', 'Correction') + (subject ? ' · ' + subject : '');
  return `<a href="https://github.com/Savvyboi/vahtikissa/issues/new?title=${escape(encodeURIComponent(title))}" target="_blank" rel="noopener noreferrer">${L('Ilmoita virheestä tai ehdota korjausta', 'Rapportera fel eller föreslå rättelse', 'Report an error or suggest a correction')} ↗</a>`;
}

let drawerNumber = 0;
export function methodology(lang, html, timestamp, ai = false) {
  const L = copy(lang);
  const id = 'civic-method-' + ++drawerNumber;
  const title = L('Menetelmät ja lähteet', 'Metoder och källor', 'Methodology and sources');
  const date = new Date(timestamp);
  const refreshed = timestamp && Number.isFinite(date.getTime())
    ? new Intl.DateTimeFormat(lang, { dateStyle: 'medium', timeStyle: String(timestamp).includes('T') ? 'short' : undefined,
        timeZone: 'Europe/Helsinki' }).format(date)
    : L('Ei tiedossa', 'Okänt', 'Unknown');
  return `<button class="civic-method-trigger" type="button" popovertarget="${id}"><span aria-hidden="true">ⓘ</span> ${title}</button>
    <aside popover id="${id}" class="civic-method" aria-labelledby="${id}-heading">
      <div class="civic-method-top"><h2 id="${id}-heading">${title}</h2>
      <button autofocus type="button" popovertarget="${id}" popovertargetaction="hide" aria-label="${L('Sulje', 'Stäng', 'Close')}">×</button></div>
      <p class="civic-time">${L('Aineisto päivitetty', 'Data uppdaterade', 'Data updated')} · ${escape(refreshed)}${String(timestamp).includes('T') ? ' (Helsinki)' : ''}</p>
      ${html}
      ${ai ? `<p class="civic-ai">${L('Tekoälyä on käytetty aineiston tulkinnassa tai tiivistämisessä. Tarkista tulkinta alkuperäislähteestä.', 'AI har använts för att tolka eller sammanfatta materialet. Kontrollera tolkningen i originalkällan.', 'AI assisted with interpreting or summarising the material. Check the original source for context.')}</p>` : ''}
      <h3>${L('Avoimet tietolähteet', 'Öppna datakällor', 'Public data portals')}</h3>
      <ul><li><a href="https://www.eduskunta.fi/">Eduskunta</a></li>
      <li><a href="https://www.valtiokonttori.fi/">Valtiokonttori</a></li>
      <li><a href="https://stat.fi/">Tilastokeskus</a></li>
      <li><a href="https://avoimuusrekisteri.fi/">Avoimuusrekisteri</a></li></ul>
      <p>${correctionLink(lang)}</p>
    </aside>`;
}
