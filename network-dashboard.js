import { escapeHTML as e } from './app-utils.js';
import { methodology,sourceChip,partyBadge,partyCode,partyColor } from './civic-ui.js';
import { relationshipNavigation } from './relationship-navigation.js';
import { clusterParties,radialLinks,targetGroup,topicGroup,topics,totals } from './network-dashboard-model.js';
import { flowLayout,paintFlow,paintOrbit } from './network-dashboard-canvas.js';

export async function renderDashboard(root,{lang,current,loader}) {
  const idx=lang==='en'?2:lang==='sv'?1:0;
  const t=(...labels)=>labels[idx];
  const n=x=>x.toLocaleString(lang==='en'?'en-GB':lang+'-FI');
  const pct=x=>n(Math.round(x*1000)/10)+' %';
  const count=rows=>rows.reduce((a,r)=>a+r.count,0);
  const title=t('Verkostot','Nätverk','Networks');
  const loading=t('Ladataan…','Laddar…','Loading…');
  const error=t('Tietoja ei voitu ladata.','Kunde inte läsa data.','Could not load data.');
  const retry=t('Yritä uudelleen','Försök igen','Try again');
  const empty=t('Ei tuloksia','Inga resultat','No results');
  const all=t('Kaikki','Alla','All');
  const more=t('Näytä lisää','Visa fler','Show more');
  const source=t('Lähteet','Källor','Sources');
  const links=t('Yhteydet','Kopplingar','Links');
  const modes=[t('Lobbaus','Lobbning','Lobbying'),t('Äänestykset','Omröstningar','Voting alignment'),t('Lähiverkosto','Närnätverk','Explore connections')];
  const stories=[t('15 aktiivisinta 2025–2026','Topp 15 aktörer 2025–2026','Top 15 lobbyists 2025–2026'),t('Metsät ja luonto','Skog och natur','Forests & nature'),t('Oppositio hallituksen linjalla','Opposition med regeringen','Opposition voting with government'),t('Puolueet samassa puheessa','Partier i samma anförande','Party mentions in speeches')];
  const orgLabel=t('Organisaatio','Organisation','Organisation');
  const labels={org:orgLabel,sector:t('Toimiala','Bransch','Sector'),target:t('Kohde','Mottagare','Target'),topic:t('Aihe','Ämne','Topic'),year:t('Vuosi','År','Year'),count:links};
  const action=(key,i,label,pressed)=>`<button type="button" data-${key}="${e(i)}"${pressed===undefined?'':` aria-pressed="${pressed}"`}>${label}</button>`;
  const options=(values,selected)=>values.map(([id,text])=>`<option value="${e(id)}" ${String(id)===String(selected)?'selected':''}>${e(text)}</option>`).join('');
  const head=`<div class="page nd"><h1>${title}</h1>`;
  const advanced=relationshipNavigation(lang);
  root.innerHTML=head+`<p role="status">${loading}</p>${advanced}</div>`;
  let manifest;
  try { manifest=await loader.manifest(); }
  catch {
    if(current()){
      root.innerHTML=head+`<p role="alert">${error}</p>${action('retry',0,retry)}${advanced}</div>`;
      root.querySelector('[data-retry]').onclick=()=>renderDashboard(root,{lang,current,loader});
    }
    return;
  }
  if(!current())return;
  const members=new Map(manifest.members.map(m=>[String(m.id),m]));
  const name=id=>members.has(String(id))?[members.get(String(id)).firstName,members.get(String(id)).lastName].join(' '):id;
  const intro=t('Tutki avoimuusrekisterin ilmoituksia ja eduskunnan äänestystietoja.','Utforska anmälningar i öppenhetsregistret och riksdagens omröstningar.','Explore Transparency Register disclosures and parliamentary voting records.');
  const method=t(
    'Lobbaus kattaa vain eduskuntaan liittyvät ilmoitukset suljetuilta kausilta. Sama ilmoitus, aihe ja kohdetunnus lasketaan kerran. Vuosi on kauden alkamisvuosi. Toimiala ja vastaanottajan yksikkö ovat ilmoituksesta. Aihe on ensimmäinen osuva avainsanaryhmä. Luvut eivät mittaa tapaamisia tai vaikutusta. Rahamääriä ei ole.',
    'Endast riksdagsanknutna anmälningar från avslutade perioder ingår. Varje kombination av anmälan, ämne och mottagar-ID räknas en gång under periodens startår. Bransch och enhet följer registret. Ämne är första matchande nyckelordsgrupp. Antalet mäter varken möten eller inflytande. Belopp saknas.',
    'Only Parliament-related filings from closed periods are covered. Each filing, normalised topic and target ID combination counts once in the start year. Industry and recipient unit follow the register. Topics use the first matching keyword group. Counts measure neither meetings nor impact. No financial amounts are available.');
  const votingMethod=t(
    'Yhtenevyys = samat valinnat / yhteiset äänestykset. Jaa, ei ja tyhjä lasketaan. Poissaolot ja tasatilanteet ohitetaan. Ryhmän kanta on yleisin valinta. Ryhmät järjestetään keskimääräisen yhtenevyyden mukaan.',
    'Likhet = lika val / gemensamma omröstningar. Ja, nej och blankt ingår. Frånvaro och lika röstetal utesluts. Partiets vanligaste val används. Grupper ordnas efter genomsnittlig likhet.',
    'Agreement = matching choices / shared votes. Yes, no and abstentions count. Absence and ties are excluded. Party positions use the most common choice. Clusters join by highest average agreement.');
  root.innerHTML=head+`<p>${intro}</p><div data-method></div>
    <div class="nd-modes" role="group" aria-label="${title}">${modes.map((m,i)=>action('mode',i,m,i===0)).join('')}</div>
    <div class="nd-tools nd-stories">${stories.map((m,i)=>action('story',i,m,false)).join('')}</div>
    <section data-board></section>${advanced}
    <dialog aria-label="${source}"><form method="dialog"><strong>${source}</strong><button aria-label="${t('Sulje','Stäng','Close')}">×</button></form><div data-content></div></dialog></div>`;
  const page=root.querySelector('.nd'),board=page.querySelector('[data-board]'),drawer=page.querySelector('dialog'),content=drawer.querySelector('[data-content]');
  let mode=0,story=-1,revision=0,sourceId=0,scope='all',minimum=0,centre='',two=false;
  let directory,records,ego,speech,parties;
  let filters={},search='',flow=false,byOrg=false,sort='count',direction=-1,limit=20;
  const show=html=>{
    content.innerHTML=html;
    drawer.showModal();
    drawer.scrollTop=0;
    return ++sourceId;
  };
  const lookup=async fn=>{
    const token=show(loading);
    try {
      const result=await fn();
      if(token===sourceId&&current())content.innerHTML=result;
    } catch { if(token===sourceId)content.textContent=error; }
  };
  const label=(key,id)=>id===null?t('Muut','Övriga','Others'):
    (key==='org'?directory.orgs[id]:key==='target'?directory.targets[id]?.[idx===1?1:0]||directory.targets[id]?.[0]:
    key==='sector'?directory.sectors[id]:key==='topic'?topics[id][idx]:id)||t('Ei ilmoitettu','Ej angivet','Unspecified');
  async function loadLobby(){
    if(records)return;
    directory=await loader.load('dashboard-lobby.json');
    const annual=await Promise.all(directory.years.map(year=>loader.load('dashboard-lobby-'+year+'.json')));
    records=annual.flatMap((rows,i)=>rows.map(([org,sector,topic,target,count])=>({org,sector,topic,target,count,year:directory.years[i],
      text:[label('org',org),label('sector',sector),label('topic',topic),label('target',target),directory.years[i]].join(' ').toLocaleLowerCase('fi')})));
  }
  const link=(url,text)=>/^https:\/\//.test(url)?`<a href="${e(url)}" target="_blank" rel="noopener">${e(text)} ↗</a>`:e(text);
  function lobbyInspector(rows,title){
    const orgs=totals(rows,'org');
    const header=`<h2>${e(title)}</h2><strong>${links} · ${n(count(rows))}</strong><details><summary>${labels.sector}</summary>${totals(rows,'sector').map(([id,c])=>e(label('sector',id))+' ('+n(c)+')').join(' · ')}</details>`;
    if(orgs.length>1){
      show(header+orgs.map(([id,c])=>action('filings',id,e(label('org',id))+' · '+n(c))).join(''));
      content.querySelectorAll('[data-filings]').forEach(button=>button.onclick=()=>{
        lobbyInspector(rows.filter(r=>r.org===+button.dataset.filings),label('org',+button.dataset.filings));
      });
      return;
    }
    lookup(async()=>{
      const id=orgs[0][0], data=await loader.load('lobbying-'+id+'.json');
      const targets=new Map(data.targets.map(target=>[target.id,targetGroup(target)[0]]));
      const industries=new Map(data.sourceRecords.map(r=>[String(r.id),r.industry||'']));
      const filings=new Map();
      for(const row of data.relationships){
        const topic=data.topicTexts[row.topicId];
        if(!rows.some(r=>r.year===row.period.start.slice(0,4)&&directory.targets[r.target]?.[0]===targets.get(row.targetId)&&r.topic===topicGroup(topic)&&directory.sectors[r.sector]===industries.get(row.topicId)))continue;
        if(!filings.has(row.topicId))filings.set(row.topicId,{row,topic,targets:[]});
        filings.get(row.topicId).targets.push(row.targetLabel);
      }
      return header+`<p>${e(label('org',id))} · ${e(data.organisation.id)}</p>`+[...filings.values()].map(({row,topic,targets})=>
        `<article><b>${e(row.period.start)} – ${e(row.period.end)} · ${n(targets.length)}</b><p>${e(topic)}</p>${sourceChip(lang,`${link(row.sourceUrl,'Avoimuusrekisteri')} · ${e(row.diaryNumber)} (#${e(row.notificationId)})<p>${e(targets.join(', '))}</p><a href="./data/networks/${manifest.id}/lobbying-${id}.json" target="_blank" rel="noopener">JSON ↗</a>`)}</article>`).join('');
    });
  }

  function lobby(){
    const flowText=t('Virtauskaavio','Flödesdiagram','Flow view');
    const reset=t('Tyhjennä','Rensa','Reset');
    const storyText=story===0?t('Eniten ilmoitettuja yhteyksiä kausilla 2025–2026.','Flest rapporterade kopplingar under perioderna 2025–2026.','The 15 organisations with the most declared links in 2025–2026.'):story===1?t('Kuka ilmoitti metsä- tai luontoaiheita? Rajaus perustuu avainsanoihin.','Vem tog upp skog eller natur? Urvalet bygger på nyckelord.','Who raised forest or nature issues? Based on declared topic keywords.'):'';
    const prompt=t('Hae organisaatiota, kohdetta tai aihetta','Sök organisation, mottagare eller ämne','Search organisations, targets or topics');
    board.innerHTML=`<h2>Avoimuusrekisteri</h2><p>${storyText} ${t('Yhteys on ilmoitettu aihe ja kohde. Valitse palkki rajataksesi kaikkia tuloksia.','En koppling är ett anmält ämne och en mottagare. Välj en stapel för att filtrera hela vyn.','A link is a declared topic and recipient. Select a bar to filter all results.')}</p>
      <div class="nd-tools"><input type="search" aria-label="${prompt}" placeholder="${prompt}" value="${e(search)}">${action('clear',0,reset)}${action('flow',0,flowText,flow)}</div><div data-results></div>`;
    const result=board.querySelector('[data-results]');
    const ranked=new Set(totals(records.filter(r=>['2025','2026'].includes(r.year)),'org').slice(0,15).map(([id])=>id));
    const base=story===0?records.filter(r=>['2025','2026'].includes(r.year)&&ranked.has(r.org)):story===1?records.filter(r=>r.topic==='forest'):records;
    const keys=['org','sector','topic','target','year','count'];
    const collator=new Intl.Collator(lang);
    function paint(){
      const term=search.trim().toLocaleLowerCase('fi');
      const active=Object.entries(filters);
      const rows=base.filter(row=>(!term||row.text.includes(term))&&active.every(([key,v])=>row[key]===v));
      const bars=(key,title,max=5,include=()=>true)=>{
        const list=totals(rows,key).filter(([id])=>include(id));
        if(!list.length)return '';
        if(key==='year')list.sort((a,b)=>a[0].localeCompare(b[0]));
        const largest=Math.max(...list.map(x=>x[1]));
        return `<section><h3>${title}</h3>${list.slice(0,max).map(([id,value])=>
          action('bar',key+'/'+id,`<span>${e(label(key,id))}</span><b>${n(value)}</b><i style="width:${100*value/largest}%"></i>`,filters[key]===id)).join('')}
          ${list.length>max?`<select data-facet="${key}" aria-label="${labels[key]}"><option value="">${all} (${list.length})</option>${options(list.map(([id])=>[id,label(key,id)]))}</select>`:''}</section>`;
      };
      const headers=keys.map(k=>`<th scope="col" aria-sort="${sort!==k?'none':direction===1?'ascending':'descending'}">${action('sort',k,labels[k]+(sort===k?direction===1?' ↑':' ↓':''))}</th>`).join('');
      const sorted=rows.slice().sort((a,b)=>direction*(sort==='count'?a.count-b.count:collator.compare(label(sort,a[sort]),label(sort,b[sort]))));
      result.innerHTML=`<div class="nd-summary" role="status"><strong>${n(count(rows))} ${t('yhteyttä','kopplingar','links')}</strong> · ${n(totals(rows,'org').length)} ${t('organisaatiota','organisationer','organisations')}</div>
      <div class="nd-tools">${active.map(([k,v])=>action('bar',k+'/'+v,e(label(k,v))+' ×',true)).join('')}</div>
      ${!rows.length?`<p>${empty}</p>`:`
      <div class="nd-charts">${bars('sector',t('Toimialat','Branscher','Sectors'))}
      ${bars('target',t('Ministeriöt ja toimielimet','Ministerier och organ','Ministries & bodies'),5,id=>directory.targets[id]?.[2]!=='group')}
      ${bars('target',t('Eduskuntaryhmät','Riksdagsgrupper','Parliamentary groups'),5,id=>directory.targets[id]?.[2]==='group')}
      ${bars('year',t('Ilmoitusvuodet','Rapporteringsår','Reporting years'))}</div>
      ${story===0?`<div class="nd-charts nd-ranking">${bars('org',stories[0],15)}</div>`:''}
      ${flow?`<section class="nd-flow"><div class="nd-tools">${action('by',0,labels.sector,!byOrg)}${action('by',1,orgLabel,byOrg)} → ${labels.topic} → ${labels.target}</div>
      <div class="nd-scroll"><canvas aria-label="${flowText}"></canvas></div><details><summary>${links} · ${source}</summary><div data-key></div></details></section>`:''}
      <div class="nd-scroll"><table><caption>${t('Ilmoitetut yhteydet','Rapporterade kopplingar','Declared links')} · ${n(sorted.length)} ${t('riviä','rader','rows')}</caption><thead><tr>${headers}</tr></thead><tbody>
      ${sorted.slice(0,limit).map((r,i)=>`<tr><td>${action('record',i,e(label('org',r.org))+' ↗')}</td>${keys.slice(1,-1).map(k=>`<td>${e(label(k,r[k]))}</td>`).join('')}<td>${n(r.count)}</td></tr>`).join('')}</tbody></table></div>${sorted.length>limit?action('more',0,more):''}`}`;
      const bind=(key,fn)=>result.querySelectorAll('[data-'+key+']').forEach(button=>button.onclick=()=>fn(button.dataset[key]));
      const select=(key,val)=>{
        const id=['topic','year'].includes(key)?val:+val;
        if(filters[key]===id)delete filters[key];else filters[key]=id;
        limit=20;paint();
      };
      bind('bar',key=>select(...key.split('/')));
      result.querySelectorAll('select').forEach(input=>input.onchange=()=>{if(input.value)select(input.dataset.facet,input.value);});
      bind('record',i=>lobbyInspector([sorted[i]],label('org',sorted[i].org)));
      bind('more',()=>{limit+=30;paint();result.querySelector('[data-record="'+(limit-30)+'"]')?.focus();});
      bind('sort',key=>{direction=key===sort?-direction:key==='count'?-1:1;sort=key;paint();});
      bind('by',id=>{byOrg=id==='1';paint();});
      if(flow&&rows.length){
        const layout=flowLayout(rows,[byOrg?'org':'sector','topic','target']);
        const node=item=>label(item.key,item.id);
        const title=item=>item.left?node(item.left)+' → '+node(item.right):node(item);
        const inspect=item=>lobbyInspector(item.rows,title(item));
        paintFlow(result.querySelector('canvas'),layout,node,inspect);
        const items=[...layout.columns.flat(),...layout.links];
        result.querySelector('[data-key]').innerHTML=items.map((item,i)=>action('line',i,e(title(item))+' · '+n(item.count))).join('');
        bind('line',i=>inspect(items[i]));
      }
    }
    board.querySelector('input').oninput=event=>{search=event.target.value;limit=20;paint();};
    board.querySelector('[data-clear]').onclick=()=>openMode(0);
    board.querySelector('[data-flow]').onclick=event=>{
      flow=!flow; event.currentTarget.setAttribute('aria-pressed',flow);paint();
      board.querySelector('.nd-flow')?.scrollIntoView({block:'nearest'});
    };
    paint();
  }

  const votesLabel=t('Äänestykset','Omröstningar','Roll calls');
  const voteSources=async ids=>{
    const index=await loader.load('vote-index.json');
    const files=new Map(index.map(row=>[row.id,row.file]));
    const votes=await Promise.all(ids.filter(id=>files.has(id)).map(id=>loader.load(files.get(id))));
    return votes.map(({vote})=>`<article><b>${e(vote.date.slice(0,10))}</b><p>${e(lang==='sv'&&vote.titleSv||vote.title)}</p>${sourceChip(lang,link(vote.resultUrl,vote.document+' · '+vote.id))}</article>`).join('');
  };
  const partyInspector=pair=>lookup(async()=>`<h2>${partyBadge(pair.a)} · ${partyBadge(pair.b)}</h2><strong>${n(pair.agree)} / ${n(pair.common)} · ${pct(pair.agreement)}</strong>
    <p>${votingMethod}</p><h3>${t('Esimerkkejä samoista valinnoista','Exempel på lika val','Examples of matching choices')}</h3>${await voteSources(pair.voteIds.agreement)}
    <h3>${t('Eri valinnat','Olika val','Different choices')}</h3>${await voteSources(pair.voteIds.disagreement)}
    <a href="#/relationships?feature=party-heatmap&period=${scope}">${votesLabel} →</a>`);
  function voting(pairs,opposition){
    const groups=clusterParties(pairs);
    const scopeList=manifest.scopes.filter(s=>s.id==='all'||s.id.startsWith('year-')).map(s=>[s.id,s.id==='all'?all:s.label]);
    // Exclude non-affiliated MPs rather than presume opposition membership.
    opposition=opposition?.filter(row=>['sd','kesk','liik','vas','vihr'].includes(row.party));
    board.innerHTML=`${opposition?`<h2>${stories[2]}</h2><p>${t('Osuus yhteisistä äänestyksistä, joissa edustaja valitsi kuten Orpon hallituspuolueiden yleisin valinta (KOK, PS, RKP, KD) 20.6.2023 alkaen. Vähintään 30 yhteistä ääntä per edustaja ja ryhmä (SDP, KESK, LIIK, VAS, VIHR).','Andel gemensamma röster i linje med Orpos regeringspartiers vanligaste val (KOK, PS, RKP, KD) sedan 20.6.2023. Minst 30 gemensamma röster per ledamot och grupp (SDP, KESK, LIIK, VAS, VIHR).','Share matching the most common choice of Orpo coalition MPs (KOK, PS, RKP, KD) since 20 June 2023. At least 30 common votes per MP and group (SDP, KESK, LIIK, VAS, VIHR).')}</p><div class="nd-list">${opposition.slice(0,15).map((r,i)=>action('opposition',i,partyBadge(r.party)+' '+e(name(r.id))+' <b>'+pct(r.agree/r.common)+'</b>')).join('')}</div>`:''}
      <h2>${t('Kuinka usein puolueet äänestivät samoin?','Hur ofta röstade partierna lika?','How often did parties vote alike?')}</h2>
      <div class="nd-tools"><label>${labels.year} <select>${options(scopeList,scope)}</select></label>
      <label>${t('Vähintään','Minst','At least')} <output>${minimum} %</output><input type="range" min="0" max="100" value="${minimum}"></label></div>
      <p>${votingMethod} ${t('• Alle 30 yhteistä ääntä','• Färre än 30 gemensamma röster','• Fewer than 30 common votes')}</p><div class="nd-scroll nd-matrix"></div>`;
    board.querySelectorAll('[data-opposition]').forEach((btn,i)=>btn.onclick=()=>{
      const row=opposition[i];
      lookup(async()=>`<h2>${e(name(row.id))} ${partyBadge(row.party)}</h2><strong>${n(row.agree)} / ${n(row.common)} · ${pct(row.agree/row.common)}</strong><p>${stories[2]}</p>${await voteSources(row.examples.map(v=>v[0]))}`);
    });
    function matrix(){
      const cell=(a,b)=>{
        const i=pairs.findIndex(p=>(p.a===a&&p.b===b)||(p.a===b&&p.b===a));
        const pair=pairs[i];
        if(!pair||pair.agreement*100<minimum)return '<td>—</td>';
        return `<td><button type="button" aria-label="${e(a+' / '+b+' '+pct(pair.agreement))}" data-cell="${i}" style="--level:${Math.round(100*pair.agreement)}%">${pct(pair.agreement)}${pair.lowSupport?' •':''}</button></td>`;
      };
      board.querySelector('.nd-matrix').innerHTML=`<table><thead><tr><th>%</th>${groups.map(id=>`<th scope="col">${partyBadge(id)}</th>`).join('')}</tr></thead><tbody>${groups.map(a=>`<tr><th scope="row">${partyBadge(a)}</th>${groups.map(b=>cell(a,b)).join('')}</tr>`).join('')}</tbody></table>`;
      board.querySelectorAll('[data-cell]').forEach(button=>button.onclick=()=>partyInspector(pairs[button.dataset.cell]));
    }
    matrix();
    board.querySelector('input').oninput=event=>{minimum=+event.target.value;board.querySelector('output').value=minimum+' %';matrix();};
    board.querySelector('select').onchange=event=>{scope=event.target.value;openMode(1,story);};
  }

  function explore(){
    const co=story===3;
    const kinds={m:t('Edustaja','Ledamot','MP'),p:t('Puolue','Parti','Party'),c:t('Valiokunta','Utskott','Committee'),o:orgLabel,g:labels.target};
    const names=new Map();
    const add=(prefix,id,text)=>names.set(prefix+id,text);
    if(!co){
      for(const id of members.keys())add('m',id,name(id));
      for(const [id,body] of Object.entries(ego.bodies))add('c',id,body[idx===1?1:0]||body[0]);
      directory.orgs.forEach((value,i)=>add('o',i,value));
      directory.targets.forEach((_,i)=>add('g',i,label('target',i)));
    }
    const pairs=co?speech:parties;
    for(const key of new Set(pairs.flatMap(row=>[row.a,row.b])))add('p',key,partyCode(key));
    const pretty=id=>kinds[id[0]]+' · '+names.get(id);
    const group=id=>id[0]==='p'?id.slice(1):id[0]==='m'?members.get(id.slice(1))?.party:'';
    if(co)centre='p'+pairs[0]?.a;
    if(!names.has(centre))centre='';
    const byId=new Map();
    function adjacent(id){
      if(byId.has(id))return byId.get(id);
      const key=id.slice(1);
      const list=[];
      if(id[0]==='m'){
        for(const [other,agree,common] of ego.members[key]||[])list.push({id:'m'+other,agree,common,value:agree/common,type:'member'});
      }else if(id[0]==='p'){
        for(const pair of pairs.filter(p=>p.a===key||p.b===key))list.push({id:'p'+(pair.a===key?pair.b:pair.a),value:co?pair.count:pair.agreement,pair,type:co?'speech':'party'});
      }else if(id[0]==='c'){
        const grouped=new Map();
        for(const row of ego.appointments.filter(r=>r[0]===key)){
          if(!grouped.has(row[1]))grouped.set(row[1],[]);
          grouped.get(row[1]).push(row);
        }
        for(const [mp,items] of grouped)list.push({id:'m'+mp,type:'committee',items,value:items.reduce((a,r)=>a+r[2],0)});
      }else{
        const org=id[0]==='o', field=org?'target':'org';
        const subset=records.filter(row=>row[org?'org':'target']===+key);
        for(const [i,value] of totals(subset,field))list.push({id:(org?'g':'o')+i,value,type:'lobby',rows:subset.filter(row=>row[field]===i)});
      }
      list.sort((a,b)=>b.value-a.value);
      byId.set(id,list);
      return list;
    }
    const message=t('Valitse edustaja, puolue, valiokunta tai lobbaaja','Välj en ledamot, ett parti, ett utskott eller en lobbyist','Choose one MP, party, committee or lobbyist');
    const text=t('Saman puheen puoluenimien maininnat lasketaan kerran paria kohti. Hakusanat eivät tavoita kaikkia taivutusmuotoja. Yhteismaininta ei merkitse kannatusta.','Partinamn i samma anförande räknas en gång per par. Sökord missar vissa böjningar. Samomnämnande betyder inte stöd.','Each speech naming both parties counts once per pair. Keyword stems miss some inflections. A joint mention does not imply support.');
    const hops=t('Askeleet','Steg','Hops');
    board.innerHTML=`<h2>${co?stories[3]:message}</h2>${co?`<p>${text}</p><div class="nd-tools">${pairs.slice(0,5).map((r,i)=>action('mentions',i,partyBadge(r.a)+' + '+partyBadge(r.b)+' · '+n(r.count))).join('')}</div>`:''}
      <div class="nd-tools"><input type="search" aria-label="${t('Hae','Sök','Search')}" placeholder="${t('Hae nimellä','Sök med namn','Search by name')}"><select aria-label="${co?kinds.p:message}"></select>
      <label>${hops} <select data-hops>${options([[1,1],[2,2]],two?2:1)}</select></label></div><div data-orbit></div>`;
    const selector=board.querySelector('select'),orbit=board.querySelector('[data-orbit]');
    const value=item=>['member','party'].includes(item.type)?pct(item.value):n(item.value);
    const info=item=>`<h2>${e(names.get(item.from))} → ${e(names.get(item.id))}</h2>${group(item.id)?partyBadge(group(item.id)):''}<strong> ${value(item)}</strong>`;
    function inspect(item){
      if(item.type==='lobby')return lobbyInspector(item.rows,names.get(item.from)+' → '+names.get(item.id));
      if(item.type==='party')return partyInspector(item.pair);
      if(item.type==='speech')return show(info(item)+`<p>${text}</p>`+item.pair.examples.map(([id,date,mp,agenda])=>
        `<article>${e(date)} · ${e(name(mp))}<p>${e(agenda)}</p>${sourceChip(lang,`<a href="#/speeches/${encodeURIComponent(id)}">${e(id)} →</a>`)}</article>`).join(''));
      if(item.type==='committee')return show(info(item)+item.items.map(([,mp,days,url,from,to])=>
        `<article>${e(from)} – &lt; ${e(to)} · ${n(days)}<p>${link(url,name(mp)+' · Eduskunta')}</p></article>`).join(''));
      const a=item.from.slice(1),b=item.id.slice(1);
      lookup(async()=>{
        const [left,right]=await Promise.all([a,b].map(id=>loader.load('ballots-'+id+'.json')));
        const other=new Map(right.map(row=>[row[0],row[3]]));
        const matched=left.filter(row=>['yes','no','abstain'].includes(row[3])&&other.get(row[0])===row[3]).slice(0,5);
        return info(item)+`<p>${n(item.agree)} / ${n(item.common)}</p><a href="#/relationships?feature=vote-neighbours&mp=${e(a)}&compare=${e(b)}">${votesLabel} →</a>${await voteSources(matched.map(row=>row[0]))}`;
      });
    }
    board.querySelectorAll('[data-mentions]').forEach((btn,i)=>btn.onclick=()=>inspect({pair:pairs[i],id:'p'+pairs[i].b,from:'p'+pairs[i].a,type:'speech',value:pairs[i].count}));
    function render(){
      if(!centre){orbit.innerHTML='';return;}
      const items=radialLinks(centre,adjacent,two);
      if(!items.length){orbit.textContent=empty;return;}
      const description=co?t('Puheita','Anföranden','Speeches'):centre[0]==='c'?t('Jäsenyyspäiviä','Medlemsdagar','Membership days'):['g','o'].includes(centre[0])?links:votingMethod;
      orbit.innerHTML=`<p>${description} · ${t('Enintään 20 lähintä ja yksi jatkoyhteys kustakin.','Högst 20 närmaste och en vidare koppling per nod.','Up to 20 closest links and one further link per neighbour.')}</p>
        <div class="nd-orbit"><canvas aria-label="${e(pretty(centre))}"></canvas><div class="nd-list">
        ${action('centre',0,e(pretty(centre))+' · '+source)}
        ${items.map((item,i)=>action('node',i,`<span>${i+1}. ${item.hop===2?e(names.get(item.from))+' → ':''}${e(names.get(item.id))} ${group(item.id)?partyBadge(group(item.id)):''}</span><b>${value(item)}</b>`)).join('')}</div></div>`;
      const inspectNode=item=>{
        if(item.id!==centre)return inspect(item);
        show(`<h2>${e(pretty(centre))}</h2>${group(centre)?partyBadge(group(centre)):''}<p>${links} · ${adjacent(centre).length}</p>`+items.filter(x=>x.hop===1).map((x,i)=>action('child',i,e(names.get(x.id))+' · '+value(x))).join(''));
        content.querySelectorAll('[data-child]').forEach((button,i)=>button.onclick=()=>inspect(items[i]));
      };
      paintOrbit(orbit.querySelector('canvas'),{id:centre},items,item=>names.get(item.id),item=>group(item.id)?partyColor(group(item.id)):'#117c72',inspectNode);
      orbit.querySelector('[data-centre]').onclick=()=>inspectNode({id:centre});
      orbit.querySelectorAll('[data-node]').forEach((btn,i)=>btn.onclick=()=>inspect(items[i]));
    }
    const choices=[...names.keys()].map(id=>[id,pretty(id)]);
    function filter(term=''){
      const matching=choices.filter(([,text])=>text.toLocaleLowerCase('fi').includes(term.toLocaleLowerCase('fi')));
      selector.innerHTML=options([['',matching.length?message:empty],...matching],centre);
    }
    filter();
    board.querySelector('input').oninput=event=>filter(event.target.value);
    selector.onchange=()=>{centre=selector.value;render();};
    board.querySelector('[data-hops]').onchange=event=>{two=event.target.value==='2';render();};
    render();
  }

  async function openMode(next,preset=-1){
    const token=++revision;
    mode=next;story=preset;
    if(mode===0){filters={};search='';limit=20;}
    if(mode===2){centre='';two=false;scope='all';}
    page.querySelectorAll('[data-mode]').forEach((btn,i)=>btn.setAttribute('aria-pressed',mode===i));
    page.querySelectorAll('[data-story]').forEach((btn,i)=>btn.setAttribute('aria-pressed',story===i));
    page.querySelector('[data-method]').innerHTML=methodology(lang,`<p>${method}</p><p>${votingMethod}</p>
      <details><summary>${labels.topic}</summary>${Object.entries(topics).map(([,row])=>`<p>${e(row[idx])} · ${e(row[3]?.source||'—')}</p>`).join('')}</details>`,mode===0?manifest.coverage.lobbyingSnapshot:manifest.coverage.parliamentSnapshot);
    board.innerHTML=`<p role="status">${loading}</p>`;
    try{
      if(mode===0){
        await loadLobby();
        if(token===revision&&current())lobby();
      }else if(mode===1){
        const [matrix,opposition]=await Promise.all([loader.load(scope+'-parties.json'),story===2?loader.load('dashboard-opposition.json'):null]);
        if(token===revision&&current())voting(matrix.partyPairs,opposition);
      }else{
        if(story===3)speech=await loader.load('dashboard-speech.json');
        else{
          const [,dataset,matrix]=await Promise.all([loadLobby(),loader.load('dashboard-ego.json'),loader.load('all-parties.json')]);
          ego=dataset;parties=matrix.partyPairs;
        }
        if(token===revision&&current())explore();
      }
    }catch(err){
      if(token!==revision||!current())return;
      board.innerHTML=`<p role="alert">${error}</p>${action('retry',0,retry)}`;
      board.querySelector('[data-retry]').onclick=()=>openMode(mode,story);
      console.warn('Network dashboard',err);
    }
  }
  page.querySelectorAll('[data-mode]').forEach((btn,i)=>btn.onclick=()=>openMode(i));
  page.querySelectorAll('[data-story]').forEach((btn,i)=>btn.onclick=()=>openMode([0,0,1,2][i],story===i?-1:i));
  await openMode(0);
}
