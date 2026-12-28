// Foreign register numbers stay searchable but never participate in Finnish ID joins.
export function filingKey(value) {
  const raw = String(value || '').trim().toUpperCase().replace(/\s/gu,'');
  const finnish = /^(?:FI)?(\d{7})-?(\d)$/u.exec(raw);
  if (finnish) return finnish[1] + '-' + finnish[2];
  return /^[A-Z]{2}[A-Z0-9-]{2,30}$/u.test(raw) ? raw : '';
}

export function organizationLink(item, escape) {
  const key = filingKey(item.companyId);
  return key ? '<a href="#/organisaatio/' + key + '">' + escape(item.actor) + '</a>' : escape(item.actor);
}

export function findOrganizations(rows, query) {
  const q = query.trim().toLocaleLowerCase('fi');
  const key = filingKey(query);
  return rows.filter(r=>r.id===key || r.id.toLowerCase().includes(q) || r.id.replace('-','').includes(q) ||
    [r.name, ...(r.aliases || [])].some(name=>name.toLocaleLowerCase('fi').includes(q)))
    .sort((a,b)=>Number(b.id===key)-Number(a.id===key) || a.name.localeCompare(b.name,'fi'));
}
