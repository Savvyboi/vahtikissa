const escape = s => String(s ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const dataRoot = new URL('./data/lawmaking/diffs/', import.meta.url);
let indexRequest;
function getIndex() {
  if (!indexRequest) indexRequest = fetch(new URL('index.json',dataRoot)).then(r=>{
    if (!r.ok) throw new Error('Diff index unavailable');
    return r.json();
  }).catch(error=>{ indexRequest = undefined; throw error; });
  return indexRequest;
}
const changeNames = {AMENDED:'Muutettu',ADDED:'Lisätty',REPEALED:'Kumottu'};
function span(h) {
  const value = escape(h.text);
  if (h.type === 'equal') return value;
  const tag = h.type === 'delete' ? 'del' : 'ins';
  const sign = h.type === 'delete' ? '−' : '+';
  return `<${tag} class="ld-${h.type}"><span class="ld-sign" aria-hidden="true">${sign}</span><span class="ld-sr">${h.type === 'delete' ? 'Poistettu: ' : 'Lisätty: '}</span>${value}</${tag}>`;
}
// A rewritten phrase often alternates between deletions and insertions at
// each word. Preserve the wording of both versions, including their spaces.
function runs(hunks) {
  const result = [];
  let before = '', after = '';
  const flush = () => {
    if (before && !before.trim()) result.push({ type:'equal', text:before });
    else if (before) result.push({ type:'delete', text:before });
    if (after && !after.trim()) result.push({ type:'equal', text:after });
    else if (after) result.push({ type:'insert', text:after });
    before = after = '';
  };
  for (const hunk of hunks) {
    if (hunk.type === 'equal' && (hunk.text.trim() || hunk.text.includes('\n') || (!before && !after))) {
      flush();
      result.push(hunk);
    } else {
      if (hunk.type !== 'insert') before += hunk.text;
      if (hunk.type !== 'delete') after += hunk.text;
    }
  }
  flush();
  return result;
}

export function diffMarkup(hunks, mode = 'unified') {
  if (mode === 'side') {
    const column = type => {
      const blocks = [];
      for (const h of hunks) {
        if (h.type === (type === 'old' ? 'insert' : 'delete')) continue;
        const previous = blocks.at(-1);
        if (previous?.type === h.type) previous.text += h.text;
        else blocks.push({ ...h });
      }
      return blocks.map(span).join('');
    };
    return `<div class="ld-columns"><section><h4>Ennen</h4><div class="ld-text">${column('old') || '<span class="ld-empty">Ei tekstiä</span>'}</div></section><section><h4>Jälkeen</h4><div class="ld-text">${column('new') || '<span class="ld-empty">Ei tekstiä</span>'}</div></section></div>`;
  }
  const lines = [[]];
  for (const h of runs(hunks)) {
    const parts = h.text.split('\n');
    parts.forEach((part,i)=>{
      if (i) lines.push([]);
      if (part) lines.at(-1).push({...h,text:part});
    });
  }
  return `<div class="ld-text ld-unified">${lines.map((line,i)=>`<div class="ld-line"><span class="ld-line-number" aria-hidden="true">${i+1}</span><div>${line.map(span).join('') || '&nbsp;'}</div></div>`).join('')}</div>`;
}

// The host remains hidden for matters without a verified comparison.
export async function mountLawDiff(host, id) {
  host.hidden = true;
  host.replaceChildren();
  try {
    const index = await getIndex(), file = index[id];
    if (typeof file !== 'string' || !/^he-\d+-\d{4}-vp\.json$/.test(file)) return false;
    const response = await fetch(new URL(file,dataRoot));
    if (!response.ok) return false;
    const record = await response.json();
    if (record.matter !== id || !Array.isArray(record.sections) || !record.sections.length) return false;
    host.classList.add('law-diff');
    let selected = 0, mode = 'unified';
    const draw = () => {
      const section = record.sections[selected];
      host.innerHTML = `<div class="ld-controls">
        <label>Vertailtava säännös <select data-ld-section>${record.sections.map((s,i)=>`<option value="${i}" ${i===selected?'selected':''}>${escape(s.statute_name)} · ${escape(s.section_label)}</option>`).join('')}</select></label>
        <div class="ld-modes" role="group" aria-label="Vertailun näkymä">
          <button type="button" data-ld-mode="unified" aria-pressed="${mode==='unified'}">Yhtenäinen</button>
          <button type="button" data-ld-mode="side" aria-pressed="${mode==='side'}">Rinnakkain</button>
        </div></div>
        <p class="ld-meta"><strong>${escape(changeNames[section.change_type])}</strong> · ${escape(section.statute_name)} (${escape(section.statute_id)}) · ${escape(section.section_label)}</p>
        <p class="ld-baseline">Vertailupohja · Finlexin versio ${escape(section.baseline)}. Vertailu koskee valittua säännöstä tai momenttia ja julkaistua muutossäädöstä.</p>
        <p class="ld-legend"><span>− Poistettu</span><span>+ Lisätty</span></p>
        ${diffMarkup(section.hunks,mode)}
        <p class="ld-sources">Lähteet · <a href="${escape(section.source_before)}" target="_blank" rel="noreferrer">Finlex, aiempi versio ↗</a> · <a href="${escape(section.source_after)}" target="_blank" rel="noreferrer">Finlex, säädös ${escape(section.amendment_id)} ↗</a></p>`;
      host.querySelector('[data-ld-section]').onchange = e => {
        selected = Number(e.target.value);
        draw();
        host.querySelector('[data-ld-section]').focus();
      };
      for (const button of host.querySelectorAll('[data-ld-mode]')) button.onclick = () => {
        mode = button.dataset.ldMode;
        draw();
        host.querySelector(`[data-ld-mode="${mode}"]`).focus();
      };
    };
    draw();
    host.hidden = false;
    return true;
  } catch {
    host.hidden = true;
    return false;
  }
}
