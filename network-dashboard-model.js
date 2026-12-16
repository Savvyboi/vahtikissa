// Shared by the snapshot builder and the inspector. A topic enters only one
// category, so flows always conserve the number of disclosed associations.
export const topics = {
  forest: ['Metsät ja luonto','Skog och natur','Forests & nature', /metsä|luonnon|luonto|ennallist|biodivers|skog|naturvård|forest|biodiversity/iu],
  health: ['Sote ja hyvinvointi','Vård och välfärd','Health & welfare', /tervey|sote|sosiaali|hoito|lääk|hyvinvoint|vård|hälsa|health/iu],
  education: ['Koulutus ja tutkimus','Utbildning och forskning','Education & research', /koul|opisk|opet|tutkim|yliopisto|utbild|forsk|education/iu],
  energy: ['Energia ja ilmasto','Energi och klimat','Energy & climate', /energ|ilmasto|sähkö|päästö|tuuliv|klimat|climate/iu],
  labour: ['Työ ja eläkkeet','Arbete och pensioner','Work & pensions', /työ|eläke|palk|arbet|pension|employment/iu],
  mobility: ['Liikenne ja rakentaminen','Trafik och byggande','Transport & construction', /liiken|raken|väylä|asumi|rauta|trafik|bygg|transport/iu],
  economy: ['Talous ja verot','Ekonomi och skatt','Economy & taxation', /talo[uu]|budjet|vero|rahoit|yrity|invest|skatt|ekonomi|budget/iu],
  security: ['Turvallisuus','Säkerhet','Security', /turva|puolust|poliis|försvar|säkerhet|defen[cs]e/iu],
  other: ['Muut aiheet','Övriga frågor','Other topics']
};
export function topicGroup(text) {
  return Object.keys(topics).find(key=>topics[key][3]?.test(text)) || 'other';
}

export function targetGroup(t) {
  const fi=t?.fi, sv=t?.sv;
  const field=fi?.department==='Valiokuntasihteeristö' && fi.unit ? 'unit' :
    fi?.organization==='Eduskunta' && fi.department ? 'department' : 'organization';
  return [fi?.[field] || '',sv?.[field] || '',field==='department'?'group':field==='unit'?'committee':'office'];
}

export function totals(rows,key) {
  const counts=new Map();
  for(const row of rows)counts.set(row[key],(counts.get(row[key])||0)+row.count);
  return [...counts].sort((a,b)=>b[1]-a[1]);
}

// Start with the strongest pair, then add the party with the largest mean
// similarity to the most recently attached cluster (average linkage).
export function clusterParties(pairs) {
  const scores=new Map();
  for(const {a,b,agreement} of pairs){
    scores.set(a+'/'+b,agreement);
    scores.set(b+'/'+a,agreement);
  }
  const groups=[...new Set(pairs.flatMap(p=>[p.a,p.b]))].sort().map(id=>[id]);
  while(groups.length>1){
    let best=-1,left=0,right=1;
    for(let i=0;i<groups.length;i++)for(let j=i+1;j<groups.length;j++){
      const values=groups[i].flatMap(a=>groups[j].map(b=>scores.get(a+'/'+b))).filter(Number.isFinite);
      const mean=values.length ? values.reduce((a,b)=>a+b)/values.length : -1;
      if(mean>best){best=mean;left=i;right=j;}
    }
    groups[left].push(...groups.splice(right,1)[0]);
  }
  return groups.flat();
}

export function radialLinks(id,adjacency,twoHops=false) {
  const neighbours=adjacency(id).slice(0,20);
  const links=neighbours.map(item=>({...item,from:id,hop:1}));
  if(twoHops){
    const used=new Set([id,...links.map(item=>item.id)]);
    for(const node of neighbours){
      const next=adjacency(node.id).find(item=>!used.has(item.id));
      if(next){
        links.push({...next,from:node.id,hop:2});
        used.add(next.id);
      }
    }
  }
  return links;
}
