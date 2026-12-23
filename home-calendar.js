import { escapeHTML as e, fetchJSONWithTimeout } from './app-utils.js';
import {
  calendarDay, calendarEventsOn, calendarLink, calendarTimeZone, calendarWeekUrl, calendarWindow, electionCalendar,
  electionEvents, mondayIndex, offsetDay, offsetMonth, officialCalendar, utcDay
} from './home-calendar-data.js';

const localized = (values, lang) => {
  const found = [lang, 'fi', 'sv', 'en'].find(key => values?.[key]);
  return found ? { value: values[found], lang: found } : { value: '', lang };
};
const text = (values, lang) => {
  const label = localized(values, lang);
  return label.value ? `<span lang="${label.lang}">${e(label.value)}</span>` : '';
};
const capitalize = value => value.charAt(0).toUpperCase() + value.slice(1);
let chosenDay;
let cachedAt = 0;
let calendarRequest;

function loadCalendar() {
  if (!calendarRequest || (cachedAt && Date.now() - cachedAt > 300000)) {
    cachedAt = 0;
    calendarRequest = fetchJSONWithTimeout('data/home-calendar.json', { cache: 'no-cache', timeout: 5000 }).then(snapshot => {
      if (!Array.isArray(snapshot.events) || !snapshot.from || !snapshot.until || !Number.isFinite(Date.parse(snapshot.updatedAt))) {
        throw new Error('Invalid calendar snapshot');
      }
      cachedAt = Date.now();
      return snapshot;
    }).catch(error => {
      calendarRequest = null;
      throw error;
    });
  }
  return calendarRequest;
}

export function mountHomeCalendar(anchor, lang, summary) {
  if (!anchor) return;
  const ui = (fi, sv, en) => lang === 'sv' ? sv : lang === 'en' ? en : fi;
  const locale = ui('fi-FI', 'sv-FI', 'en-GB');
  const now = new Date();
  const today = calendarDay(now);
  const { from, until } = calendarWindow(today);
  const inWindow = day => day >= from && day < until;
  const date = new Intl.DateTimeFormat(locale, { timeZone: 'UTC', dateStyle: 'full' });
  const month = new Intl.DateTimeFormat(locale, { timeZone: 'UTC', month: 'long', year: 'numeric' });
  const shortDate = new Intl.DateTimeFormat(locale, { timeZone: 'UTC', day: 'numeric', month: 'short' });
  const weekday = new Intl.DateTimeFormat(locale, { timeZone: 'UTC', weekday: 'short' });
  const weekdayFull = new Intl.DateTimeFormat(locale, { timeZone: 'UTC', weekday: 'long' });
  const clock = new Intl.DateTimeFormat(locale, { timeZone: calendarTimeZone, hour: 'numeric', minute: '2-digit', hourCycle: 'h23' });
  const checkedAt = new Intl.DateTimeFormat(locale, { timeZone: calendarTimeZone, dateStyle: 'medium', timeStyle: 'short' });
  const categories = {
    plenary: ui('Täysistunto', 'Plenum', 'Plenary'),
    committee: ui('Valiokunta', 'Utskott', 'Committee'),
    citizen: ui('Kansalaisinfo', 'Infocentrum', 'Visitor Centre'),
    event: ui('Muu tapahtuma', 'Annat evenemang', 'Other event'),
    election: ui('Vaalit', 'Val', 'Election')
  };
  const officialLabel = ui('Eduskunnan virallinen kalenteri', 'Riksdagens officiella kalender', 'Official Parliament calendar');
  let selected = inWindow(chosenDay) ? chosenDay : today;
  let events = electionEvents;
  let snapshot;
  let loading = true;
  let detailState = 'idle';
  const calendar = document.createElement('section');
  calendar.className = 'home-calendar';
  calendar.setAttribute('aria-labelledby', 'home-calendar-title');
  calendar.innerHTML = `
    <h2 id="home-calendar-title">${ui('Eduskunnan kalenteri', 'Riksdagens kalender', 'Parliament calendar')}</h2>
    <div class="home-calendar-layout">
      <div>
        <div class="home-calendar-toolbar">
          <div class="home-calendar-month-controls">
            <button type="button" class="home-calendar-arrow" data-calendar-action="previous" aria-label="${ui('Edellinen kuukausi', 'Föregående månad', 'Previous month')}">‹</button>
            <p id="home-calendar-month" aria-live="polite"></p>
            <button type="button" class="home-calendar-arrow" data-calendar-action="next" aria-label="${ui('Seuraava kuukausi', 'Nästa månad', 'Next month')}">›</button>
          </div>
          <button type="button" data-calendar-action="today">${ui('Tänään', 'I dag', 'Today')}</button>
        </div>
        <div class="home-calendar-grid" role="grid" aria-labelledby="home-calendar-month">
          <div role="row">${Array.from({ length: 7 }, (_, index) => {
            const day = utcDay(offsetDay('2026-01-05', index));
            return `<span role="columnheader" aria-label="${e(weekdayFull.format(day))}">${e(weekday.format(day))}</span>`;
          }).join(' ')}</div>
          <div role="rowgroup"></div>
        </div>
        <ul class="home-calendar-legend" aria-label="${ui('Tapahtumatyypit', 'Typer av evenemang', 'Event types')}" hidden></ul>
      </div>
      <div class="home-calendar-details">
        <h3 id="home-calendar-selected" tabindex="-1"></h3>
        <div class="home-calendar-events" aria-live="polite"></div>
        <button type="button" class="home-calendar-next-event" data-calendar-action="details" hidden></button>
        <button type="button" class="home-calendar-next-event" data-calendar-action="event" hidden></button>
      </div>
    </div>
    <div class="home-calendar-source">
      <p class="home-calendar-status" role="status"></p>
      <a href="${officialCalendar[lang]}">${officialLabel} ↗</a>
      <a href="https://www.eduskunta.fi/${ui('fi/avoin-data', 'sv/oppna-data', 'en/open-data')}">${ui('Avoin data', 'Öppna data', 'Open data')} · CC BY 4.0 ↗</a>
    </div>`;
  anchor.before(calendar);

  const monthLabel = calendar.querySelector('#home-calendar-month');
  const selectedLabel = calendar.querySelector('#home-calendar-selected');
  const grid = calendar.querySelector('.home-calendar-grid');
  const gridBody = grid.querySelector('[role="rowgroup"]');
  const legend = calendar.querySelector('.home-calendar-legend');
  const eventList = calendar.querySelector('.home-calendar-events');
  const nextEvent = calendar.querySelector('[data-calendar-action="event"]');
  const moreDetails = calendar.querySelector('[data-calendar-action="details"]');
  const status = calendar.querySelector('.home-calendar-status');
  const previousMonth = calendar.querySelector('[data-calendar-action="previous"]');
  const nextMonth = calendar.querySelector('[data-calendar-action="next"]');
  let nextEventDay;

  function eventCard(event) {
    let timing = '';
    if (event.startsAt) {
      const start = `<time datetime="${e(event.startsAt)}">${e(clock.format(new Date(event.startsAt)))}</time>`;
      const end = event.endsAt ? `<time datetime="${e(event.endsAt)}">${e(clock.format(new Date(event.endsAt)))}</time>` : '';
      timing = event.through
        ? `${e(shortDate.format(utcDay(event.date)))} ${start} – ${e(shortDate.format(utcDay(calendarDay(new Date(event.endsAt)))))} ${end}`
        : start + (end ? '–' + end : '');
    } else if (event.through) {
      timing = e(shortDate.formatRange(utcDay(event.date), utcDay(event.through)));
    }
    const tag = event.reserved ? ui('Istuntovaraus', 'Eventuellt plenum', 'Reserved sitting')
      : event.kind === 'plenary' && event.startsAt > now.toISOString() ? ui('Alustava', 'Preliminärt', 'Provisional') : '';
    const description = text(event.description, lang);
    const location = text(event.location, lang);
    const links = localized(event.links, lang);
    const publishedLinks = Array.isArray(links.value) ? links.value.flatMap(link => {
      const url = calendarLink(link.url);
      return url ? [`<a href="${e(url)}" lang="${links.lang}">${e(link.label)} <span aria-hidden="true">↗</span></a>`] : [];
    }) : [];
    return `<li class="home-calendar-event">
      <div class="home-calendar-event-meta">
        <span class="home-calendar-type" data-kind="${event.kind}">${categories[event.kind]}</span>
        ${timing ? `<span>${timing}</span>` : ''}
        ${tag ? `<span class="home-calendar-provisional">${tag}</span>` : ''}
      </div>
      <h4>${text(event.title, lang)}</h4>
      ${location ? `<p class="home-calendar-location">${location}</p>` : ''}
      ${description ? `<p>${description}</p>` : ''}
      ${publishedLinks.length ? `<div class="home-calendar-links">${publishedLinks.join('')}</div>` : ''}
    </li>`;
  }

  function drawMonth() {
    const first = selected.slice(0, 7) + '-01';
    const end = offsetMonth(first, 1);
    monthLabel.textContent = capitalize(month.format(utcDay(first)));
    previousMonth.disabled = !inWindow(offsetMonth(first, -1));
    nextMonth.disabled = !inWindow(end);
    const leading = mondayIndex(first);
    const length = utcDay(offsetDay(end, -1)).getUTCDate();
    const cells = Array.from({ length: Math.ceil((leading + length) / 7) * 7 }, (_, index) => {
      const number = index - leading + 1;
      if (number < 1 || number > length) return '<div role="gridcell"></div>';
      const day = offsetDay(first, number - 1);
      const matching = calendarEventsOn(events, day);
      const kinds = [...new Set(matching.map(event => event.kind))];
      const eventCount = ui(
        `${matching.length} ${matching.length === 1 ? 'tapahtuma' : 'tapahtumaa'}`,
        `${matching.length} evenemang`,
        `${matching.length} ${matching.length === 1 ? 'event' : 'events'}`
      );
      return `<div role="gridcell" aria-selected="${day === selected}">
        <button type="button" data-calendar-day="${day}" tabindex="${day === selected ? 0 : -1}"${day === today ? ' aria-current="date"' : ''}
          aria-label="${e(date.format(utcDay(day)))}, ${eventCount}">
          <span aria-hidden="true">${number}</span>
          <span class="home-calendar-dots" aria-hidden="true">${kinds.map(kind => `<i data-kind="${kind}"></i>`).join('')}</span>
        </button>
      </div>`;
    });
    const rows = [];
    for (let index = 0; index < cells.length; index += 7) rows.push(`<div role="row">${cells.slice(index, index + 7).join('')}</div>`);
    gridBody.innerHTML = rows.join('');
    const activeKinds = Object.keys(categories).filter(kind => events.some(
      event => event.kind === kind && (event.through || event.date) >= first && event.date < end
    ));
    legend.hidden = !activeKinds.length;
    legend.innerHTML = activeKinds.map(kind => `<li><i data-kind="${kind}" aria-hidden="true"></i>${categories[kind]}</li>`).join('');
  }

  function drawSelection() {
    const heading = capitalize(date.format(utcDay(selected)));
    const items = calendarEventsOn(events, selected);
    selectedLabel.textContent = selected === today ? ui('Tänään', 'I dag', 'Today') + ' · ' + heading : heading;
    const covered = snapshot && selected >= snapshot.from && selected < snapshot.until;
    const empty = loading ? ui('Ladataan tapahtumia…', 'Evenemangen laddas…', 'Loading events…')
      : covered ? ui('Tälle päivälle ei ole julkaistu tapahtumia.', 'Inga evenemang har publicerats för den här dagen.', 'No events have been published for this date.')
      : ui('Eduskunnan tapahtumatiedot eivät ole saatavilla tälle päivälle.', 'Riksdagens evenemangsuppgifter är inte tillgängliga för detta datum.', 'Parliament’s events are unavailable for this date.');
    const sources = [];
    if (items.some(event => event.kind !== 'election')) {
      sources.push(`<a href="${calendarWeekUrl(lang, selected)}">${ui('Viikon tapahtumat', 'Veckans evenemang', 'Events for this week')} ↗</a>`);
    }
    if (items.some(event => event.kind === 'election')) {
      sources.push(`<a href="${electionCalendar[lang]}">${ui('Vaalien aikataulu', 'Valtidtabellen', 'Election timetable')} ↗</a>`);
    }
    eventList.innerHTML = items.length
      ? `<ul aria-labelledby="home-calendar-selected">${items.map(eventCard).join('')}</ul><div class="home-calendar-links">${sources.join(' ')}</div>`
      : `<p class="home-calendar-empty">${empty}</p>`;
    nextEventDay = events.find(event => event.date > selected && event.date >= today && inWindow(event.date))?.date;
    nextEvent.hidden = !nextEventDay;
    if (nextEventDay) {
      const format = nextEventDay.slice(0, 4) === today.slice(0, 4) ? shortDate
        : new Intl.DateTimeFormat(locale, { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric' });
      nextEvent.textContent = ui('Seuraava tapahtuma', 'Nästa evenemang', 'Next event') + ' → ' + format.format(utcDay(nextEventDay));
    }
    moreDetails.hidden = detailState === 'ready' || !items.some(event => event.id);
    moreDetails.setAttribute('aria-disabled', String(detailState === 'loading'));
    moreDetails.textContent = detailState === 'loading' ? ui('Ladataan tietoja…', 'Uppgifterna laddas…', 'Loading details…')
      : detailState === 'error' ? ui('Yritä ladata tiedot uudelleen', 'Försök ladda uppgifterna igen', 'Retry loading details')
      : ui('Tapahtumien tiedot', 'Evenemangsuppgifter', 'Event details');
  }

  function select(day, focusDay = false) {
    if (!inWindow(day)) return;
    const changedMonth = day.slice(0, 7) !== selected.slice(0, 7);
    chosenDay = selected = day;
    if (changedMonth) drawMonth();
    else {
      for (const button of grid.querySelectorAll('[data-calendar-day]')) {
        const active = button.dataset.calendarDay === selected;
        button.tabIndex = active ? 0 : -1;
        button.parentElement.setAttribute('aria-selected', String(active));
      }
    }
    drawSelection();
    if (focusDay) grid.querySelector('[tabindex="0"]').focus();
    if (!moreDetails.hidden && detailState === 'idle') void refresh();
  }

  calendar.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button) return;
    if (button.dataset.calendarDay) select(button.dataset.calendarDay);
    const action = button.dataset.calendarAction;
    if (action === 'today') select(today);
    if (action === 'event') select(nextEventDay, true);
    if (action === 'previous' || action === 'next') {
      select(offsetMonth(selected, action === 'previous' ? -1 : 1));
      if (button.disabled) (action === 'previous' ? nextMonth : previousMonth).focus({ preventScroll: true });
    }
    if (action === 'retry') void refresh(true);
    if (action === 'details') void refresh();
  });

  grid.addEventListener('keydown', event => {
    const day = event.target.dataset.calendarDay;
    if (!day || event.altKey || event.ctrlKey || event.metaKey) return;
    const offsets = {
      ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7,
      Home: -mondayIndex(day), End: 6 - mondayIndex(day)
    };
    const target = Object.hasOwn(offsets, event.key) ? offsetDay(day, offsets[event.key])
      : event.key === 'PageUp' ? offsetMonth(day, event.shiftKey ? -12 : -1)
      : event.key === 'PageDown' ? offsetMonth(day, event.shiftKey ? 12 : 1) : null;
    if (!target) return;
    event.preventDefault();
    select(target, true);
  });

  async function refresh(retrying = false) {
    if (detailState === 'loading' || detailState === 'ready') return;
    detailState = 'loading';
    loading = !snapshot;
    if (loading) status.textContent = ui('Kalenteritietoja ladataan…', 'Kalenderuppgifterna laddas…', 'Loading calendar data…');
    drawSelection();
    let updated;
    try {
      updated = await loadCalendar();
    } catch {
      if (!calendar.isConnected) return;
      loading = false;
      detailState = 'error';
      if (!snapshot) {
        status.innerHTML = `${ui('Eduskunnan kalenteritietojen lataus epäonnistui.', 'Riksdagens kalender gick inte att ladda.', 'Parliament’s calendar could not be loaded.')}
          <button type="button" data-calendar-action="retry">${ui('Yritä uudelleen', 'Försök igen', 'Retry')}</button>`;
        if (retrying) status.querySelector('button').focus({ preventScroll: true });
      }
      drawSelection();
      return;
    }
    if (!calendar.isConnected) return;
    detailState = 'ready';
    const focusedDay = grid.contains(document.activeElement);
    const focusedDetails = document.activeElement === moreDetails;
    showSnapshot(updated);
    if (focusedDay || retrying) grid.querySelector('[tabindex="0"]').focus({ preventScroll: true });
    if (focusedDetails) selectedLabel.focus({ preventScroll: true });
  }

  function showSnapshot(data) {
    snapshot = data;
    loading = false;
    events = [...snapshot.events, ...electionEvents].sort((a, b) => a.date.localeCompare(b.date)
      || (a.startsAt || '').localeCompare(b.startsAt || ''));
    drawMonth();
    drawSelection();
    const stale = now - Date.parse(snapshot.updatedAt) > 3 * 86400000;
    status.innerHTML = `${ui('Tarkistettu', 'Kontrollerad', 'Checked')} <time datetime="${e(snapshot.updatedAt)}">${e(checkedAt.format(new Date(snapshot.updatedAt)))}</time>
      · ${ui('Suomen aika', 'Finländsk tid', 'Finnish time')}${stale ? '. ' + ui(
        'Tarkista ajantasaiset tiedot Eduskunnan kalenterista.', 'Kontrollera aktuella uppgifter i riksdagens kalender.', 'Check Parliament’s calendar for the latest schedule.'
      ) : ''}`;
  }

  if (summary) showSnapshot(summary);
  else {
    drawMonth();
    void refresh();
  }
}
