// Finlex Akoma Ntoso subset reader. Only element text and attributes are needed.
const decode = s => s.replace(/&(#x[\da-f]+|#\d+|amp|lt|gt|quot|apos|nbsp);/gi, (_, v) => {
  const named = { amp:'&', lt:'<', gt:'>', quot:'"', apos:"'", nbsp:' ' };
  return v[0] === '#' ? String.fromCodePoint(v[1]?.toLowerCase() === 'x' ? parseInt(v.slice(2),16) : Number(v.slice(1))) : named[v] ?? _;
});

export function parseXml(xml) {
  if (/<!DOCTYPE|<!ENTITY/i.test(xml)) throw new Error('Unsupported XML declarations');
  const root = { tag:'root', attrs:{}, children:[] }, stack = [root];
  for (const token of xml.match(/<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<!\[CDATA\[[\s\S]*?\]\]>|<[^>]+>|[^<]+/g) ?? []) {
    if (token.startsWith('<!--') || token.startsWith('<?')) continue;
    if (token.startsWith('<![CDATA[')) { stack.at(-1).children.push(token.slice(9,-3)); continue; }
    if (token.startsWith('</')) {
      const name = token.slice(2,-1).trim().split(':').at(-1);
      if (stack.length < 2 || stack.pop().tag !== name) throw new Error('Unbalanced XML');
    } else if (token.startsWith('<')) {
      const name = token.match(/^<([^\s/>]+)/)?.[1]?.split(':').at(-1);
      if (!name) throw new Error('Invalid XML');
      const attrs = Object.fromEntries([...token.matchAll(/([^\s=]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)].map(m=>[m[1],decode(m[2] ?? m[3])]));
      const node = {tag:name, attrs, children:[]};
      stack.at(-1).children.push(node);
      if (!token.endsWith('/>')) stack.push(node);
    } else stack.at(-1).children.push(decode(token));
  }
  if (stack.length !== 1) throw new Error('Incomplete XML');
  return root;
}

export function descendants(node, tag) {
  if (typeof node === 'string') return [];
  return node.children.flatMap(n => typeof n === 'string' ? [] : [...(n.tag === tag ? [n] : []), ...descendants(n,tag)]);
}
const text = n => typeof n === 'string' ? n : n.children.map(text).join('');
const clean = s => s.replace(/\s+/gu,' ').trim();
const direct = (n, tag) => n.children.find(c=>typeof c !== 'string' && c.tag === tag);
const label = n => clean(text(direct(n,'num') ?? ''));
export function sections(xml) {
  const root = parseXml(xml), body = descendants(root,'body')[0];
  if (!body) throw new Error('Missing act body');
  const found = [];
  function visit(n, chapter = '') {
    if (typeof n === 'string') return;
    if (n.tag === 'chapter') chapter = clean(text(direct(n,'num') ?? ''));
    if (n.tag === 'section') {
      const sectionLabel = label(n);
      if (/^\d+\s*[a-zåäö]?\s*§$/iu.test(sectionLabel)) {
        const subsections = n.children.filter(c=>typeof c !== 'string' && c.tag === 'subsection');
        found.push({
          chapter, label:sectionLabel, heading:clean(text(direct(n,'heading') ?? '')),
          subsections:subsections.map(c=>blockLines(c)),
          items:subsections.map(c=>descendants(c,'paragraph').map(p=>({number:label(p), lines:blockLines(p)}))),
          paragraphs:n.children.filter(c=>typeof c !== 'string' && !['num','heading'].includes(c.tag)).flatMap(blockLines)
        });
      }
      return;
    }
    for (const c of n.children) visit(c, chapter);
  }
  visit(body);
  return found;
}
function blockLines(n) {
  if (typeof n === 'string') return [];
  if (n.tag === 'hcontainer' && n.attrs.name === 'omission') return [];
  if (['p','intro','wrapUp'].includes(n.tag)) return [clean(text(n))].filter(Boolean);
  if (n.tag === 'paragraph') {
    const num = label(n);
    const lines = n.children.filter(c=>typeof c !== 'string' && c.tag !== 'num').flatMap(blockLines);
    if (lines.length && num) lines[0] = num + ' ' + lines[0];
    return lines;
  }
  return n.children.flatMap(blockLines);
}

// LCS over words, preserving punctuation and spaces. Deterministic ties prefer deletion.
export function diffWords(before, after) {
  const tokens = s => s.match(/\s+|[^\s]+/gu) ?? [];
  const a=tokens(before), b=tokens(after);
  if (a.length*b.length > 4_000_000) throw new Error('Section too large for word diff');
  const table = Array.from({length:a.length+1},()=>new Uint32Array(b.length+1));
  for (let i=a.length-1;i>=0;i--) for(let j=b.length-1;j>=0;j--)
    table[i][j] = a[i] === b[j] ? 1+table[i+1][j+1] : Math.max(table[i+1][j],table[i][j+1]);
  const hunks=[];
  const add=(type,t)=>{ if(hunks.at(-1)?.type===type) hunks.at(-1).text+=t; else hunks.push({type,text:t}); };
  let i=0,j=0;
  while(i<a.length || j<b.length) {
    if(i<a.length && j<b.length && a[i]===b[j]) { add('equal',a[i++]); j++; }
    else if(i<a.length && (j===b.length || table[i+1][j]>=table[i][j+1])) add('delete',a[i++]);
    else add('insert',b[j++]);
  }
  return hunks;
}

export const finlexXml = (kind,id,version='') => {
  const m = /^(\d+)\/(\d{4})$/.exec(id);
  if (!m || !['statute','statute-consolidated'].includes(kind) || !/^\d*$/.test(version)) throw new Error('Invalid Finlex identifier');
  return 'https://opendata.finlex.fi/finlex/avoindata/v1/akn/fi/act/' + kind + '/' + m[2] + '/' + m[1] + '/fin%40' + version;
};

// Each pair identifies the enacted statute and its target explicitly. Versions
// are Finlex expression identifiers from before the amendment.
export const comparisons = [
  { matter:'HE 1/2023 vp', act:'840/2023', statute:'9/2023', version:'', name:'Luonnonsuojelulaki',
    sections:[
      {label:'67 §', old:1, next:1},
      {label:'137 §', items:['21)','22)','23)'], type:'ADDED'}
    ] },
  { matter:'HE 32/2024 vp', act:'320/2024', statute:'1501/1993', version:'20210623', name:'Arvonlisäverolaki',
    sections:[
      {label:'79 g §', old:1, next:1},
      {label:'79 j §', old:2, next:1, suffix:'2 momentti'},
      {label:'115 §', old:2, next:1, suffix:'2 momentti'}
    ] },
  { matter:'HE 195/2024 vp', act:'203/2025', statute:'1224/2004', version:'20221168', name:'Sairausvakuutuslaki',
    sections:[
      {chapter:'1 luku',label:'1 §',old:1,next:1,suffix:'1 momentti'},
      {chapter:'2 luku',label:'1 §',old:1,next:1,suffix:'1 momentti'},
      {chapter:'3 luku',label:'4 §',old:2,next:1,suffix:'2 momentti'},
      {chapter:'3 luku',label:'5 §',old:2,next:1,suffix:'2 momentti'},
      ...['2 a §','2 b §','4 a §'].map(label=>({chapter:'3 luku',label,type:'ADDED'}))
    ] },
  { matter:'HE 36/2025 vp', act:'528/2025', statute:'1224/2004', version:'20250203', name:'Sairausvakuutuslaki',
    sections:['1 §','2 §','3 §','4 §','5 §','6 §'].map(label=>({chapter:'3 a luku',label,type:'ADDED'})) },
  { matter:'HE 36/2025 vp', act:'529/2025', statute:'1412/1997', version:'20240847', name:'Laki toimeentulotuesta',
    sections:[{label:'7 b §',next:1,type:'ADDED',suffix:'4 momentti'}] }
];

const normalizedLabel = s => clean(s).toLowerCase().replace(/\s+/gu,'');
function findSection(rows, spec) {
  const hits = rows.filter(s=>normalizedLabel(s.label)===normalizedLabel(spec.label)
    && (!spec.chapter || normalizedLabel(s.chapter)===normalizedLabel(spec.chapter)));
  if (hits.length !== 1) throw new Error('Ambiguous or missing section ' + (spec.chapter ?? '') + ' ' + spec.label);
  return hits[0];
}
function moment(row, n) {
  if (!row.subsections[n-1]?.length) throw new Error('Missing subsection ' + row.label + ' ' + n);
  return row.subsections[n-1].join('\n');
}
export function makeComparisons(config, oldXml, actXml) {
  const root = parseXml(actXml);
  const proposal = '/akn/fi/doc/government-proposal/' + config.matter.match(/\d+\/\d{4}/)?.[0].split('/').reverse().join('/');
  if (!descendants(root,'ref').some(n=>n.attrs.href===proposal)) throw new Error('HE reference mismatch');
  const target = '/akn/fi/act/statute/' + config.statute.split('/').reverse().join('/');
  if (!descendants(root,'affectedDocument').some(n=>n.attrs.href===target)) throw new Error('Target statute mismatch');
  const old = sections(oldXml), next = sections(actXml);
  return config.sections.map(spec=>{
    const n = findSection(next,spec);
    let before = '', after;
    if (spec.items) {
      const items = n.items.flat().filter(p=>spec.items.includes(p.number));
      if (items.length !== spec.items.length) throw new Error('Missing added items');
      const previous = findSection(old,spec).items.flat();
      if (previous.some(p=>spec.items.includes(p.number))) throw new Error('Added item already exists');
      after = items.map(p=>p.lines.join('\n')).join('\n');
    } else {
      after = spec.next ? moment(n,spec.next) : n.paragraphs.join('\n');
      if (spec.type !== 'ADDED') {
        const o = findSection(old,spec);
        before = spec.old ? moment(o,spec.old) : o.paragraphs.join('\n');
      } else if (!spec.suffix && old.some(s=>normalizedLabel(s.label)===normalizedLabel(spec.label)
        && (!spec.chapter || normalizedLabel(s.chapter)===normalizedLabel(spec.chapter)))) {
        throw new Error('Added section already exists');
      }
    }
    if (!after || (spec.type !== 'ADDED' && !before)) throw new Error('Empty section text');
    return {
      statute_id:config.statute, statute_name:config.name,
      section_label:[spec.chapter,spec.label,spec.suffix].filter(Boolean).join(' · '),
      change_type:spec.type ?? 'AMENDED', amendment_id:config.act,
      baseline:config.version ? config.version.slice(4).replace(/^0+/,'') + '/' + config.version.slice(0,4) : config.statute,
      source_before:finlexXml('statute-consolidated',config.statute,config.version),
      source_after:finlexXml('statute',config.act),
      hunks:diffWords(before,after)
    };
  });
}
