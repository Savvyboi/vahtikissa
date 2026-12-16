import { targetGroup,topicGroup } from '../network-dashboard-model.js';

export function dashboardLobbying(lobbying,records){
  const orgs=lobbying.organisations.map(o=>o.label);
  const orgIds=new Map(lobbying.organisations.map((o,i)=>[o.id,i]));
  const sectors=[], targets=[], years=new Map();
  const industries=new Map(records.map(row=>[String(row.id),row.industry||'']));
  const targetIds=new Map(lobbying.targets.map(t=>{
    const group=targetGroup(t);
    let id=targets.findIndex(x=>x[0]===group[0]);
    if(id===-1)id=targets.push(group)-1;
    return [t.id,id];
  }));
  for(const r of lobbying.relationships){
    const year=r.period.start.slice(0,4);
    if(!years.has(year))years.set(year,new Map());
    const rows=years.get(year), industry=industries.get(r.topicId)||'';
    let sector=sectors.indexOf(industry);
    if(sector===-1)sector=sectors.push(industry)-1;
    const tuple=[orgIds.get(r.organisationId),sector,topicGroup(r.topic),targetIds.get(r.targetId)??-1];
    const key=tuple.join('/');
    if(!rows.has(key))rows.set(key,[...tuple,0]);
    rows.get(key)[4]++;
  }
  return {directory:{orgs,sectors,targets,years:[...years.keys()].sort()},annual:Object.fromEntries([...years].map(([year,map])=>[year,[...map.values()]]))};
}

export function dashboardOpposition(votes,ballotsByVote){
  const cabinet=new Set(['kok','ps','kd','r']);
  const rows=new Map();
  for(const vote of votes){
    const date=vote.date.slice(0,10);
    if(date<'2023-06-20')continue;
    const choices=['yes','no','abstain'], persons=new Map();
    for(const ballot of ballotsByVote.get(vote.id)||[]){
      const [,id,party,choice]=ballot;
      if(!choices.includes(choice))continue;
      const prior=persons.get(id);
      persons.set(id,prior===undefined || (prior?.[2]===party&&prior?.[3]===choice)?ballot:null);
    }
    const ballots=[...persons.values()].filter(Boolean), counts={yes:0,no:0,abstain:0};
    for(const [,,party,choice] of ballots)if(cabinet.has(party))counts[choice]++;
    choices.sort((a,b)=>counts[b]-counts[a]);
    if(counts[choices[0]]===counts[choices[1]])continue;
    for(const [,id,party,choice] of ballots){
      if(!party||cabinet.has(party))continue;
      const key=id+'/'+party;
      if(!rows.has(key))rows.set(key,{id,party,common:0,agree:0,examples:[]});
      const row=rows.get(key);
      row.common++;
      if(choice===choices[0]){
        row.agree++;
        if(row.examples.length<8)row.examples.push([vote.id,choice]);
      }
    }
  }
  return [...rows.values()].filter(r=>r.common>=30).sort((a,b)=>b.agree/b.common-a.agree/a.common||b.common-a.common);
}

// Party name stems only. Never identify or rank people from a speech.
const patterns={
  kok:/\bkokoomu|\bsamlingsparti/iu,ps:/\bperussuomal|\bsannfinl/iu,
  sd:/\bsdp\b|\bsosiaalidemokra|\bsosialidemokra|\bsocialdemokra/iu,
  vihr:/\bvihre(?:ät|iden|itten)\b|\bde gröna\b/iu,vas:/\bvasemmistoli|\bvänsterförbund/iu,
  kesk:/\bkeskusta(?:puolue|lais)|\bsuomen keskusta|\bcentern\b/iu,
  kd:/\bkristillisdemokra|\bkristdemokra/iu,r:/\brkp\b|\bsfp\b|\bruotsalainen kansanpuolue|\bsvenska folkpart/iu,
  liik:/\bliike nyt\b|\brörelse nu\b/iu
};
export function dashboardSpeeches(speeches,texts){
  const map=new Map();
  for(const s of speeches){
    const parties=Object.keys(patterns).filter(key=>patterns[key].test(texts[s.id]||''));
    for(let i=0;i<parties.length;i++)for(let j=i+1;j<parties.length;j++){
      const a=parties[i],b=parties[j],key=a+'/'+b;
      if(!map.has(key))map.set(key,{a,b,count:0,examples:[]});
      const row=map.get(key);
      row.count++;
      if(row.examples.length<8)row.examples.push([s.id,s.date.slice(0,10),s.mpId,s.agenda]);
    }
  }
  return [...map.values()].sort((a,b)=>b.count-a.count);
}

export function dashboardEgo(committee,voting){
  const members={},bodies={},appointments=[];
  for(const {bodyId,mpId,names,days,sourceUrl,from,to} of committee.memberships){
    if(!/valiokunta/iu.test(names?.fi))continue;
    bodies[bodyId]=[names.fi,names.sv];
    appointments.push([bodyId,mpId,days,sourceUrl,from,to]);
  }
  for(const {a,b,agree,common} of voting.pairs){
    if(common<30)continue;
    (members[a]??=[]).push([b,agree,common]);
    (members[b]??=[]).push([a,agree,common]);
  }
  for(const id of Object.keys(members)){
    members[id]=members[id].sort((a,b)=>b[1]/b[2]-a[1]/a[2]||b[2]-a[2]).slice(0,40);
  }
  return {bodies,appointments,members};
}
