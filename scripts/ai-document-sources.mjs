import {createHash,randomUUID} from 'node:crypto';
import {readFile,writeFile,mkdir,rename} from 'node:fs/promises';
import {retryDelayMs} from './http-retry.mjs';
const API='https://api.eduskunta.fi/api/v1/asiakirjat/eduskuntatunnus/';
const MATTER_API='https://api.eduskunta.fi/api/v1/valtiopaivaasiat/';
const validIdentifier=(id,language)=>typeof id==='string' && id.endsWith(language==='sv'?' rd':' vp') && DOCUMENT_ID.test(id);
const DOCUMENT_ID=/^[A-Za-zÅÄÖåäö]+\s+\d+\/\d{4}\s+(?:vp|rd)$/;
const hash=value=>createHash('sha256').update(value).digest('hex');
export function selectDocumentExcerpt(text){
 const clean=String(text||'').replace(/\r/g,'').replace(/[\t ]+/g,' ').replace(/\n{3,}/g,'\n\n').trim();
 const heading=/ESITYKSEN PÄÄASIALLINEN SISÄLTÖ|PROPOSITIONENS HUVUDSAKLIGA INNEHÅLL/i.exec(clean);
 const body=heading?clean.slice(heading.index+heading[0].length).split(/\n\s*(?:PERUSTELUT|MOTIVERING)\s*\n/i)[0].trim():clean;
 if(body.length<100)return '';
 const excerpt=body.slice(0,10000);
 const boundary=excerpt.lastIndexOf('\n');
 return body.length>10000 && boundary>5000?excerpt.slice(0,boundary):excerpt;
}
function originalDocuments(payload,identifier,language='fi'){
 const rows=Array.isArray(payload)?payload:payload?.asiakirjat;
 if(!Array.isArray(rows))throw new Error('Invalid Parliament document response');
 return rows.filter(d=>d.eduskuntatunnus===identifier && d.kielikoodi===language && typeof d.fullText==='string')
  .sort((a,b)=>(Date.parse(b.viimeisinJulkaisuajankohta)||0)-(Date.parse(a.viimeisinJulkaisuajankohta)||0));
}
export function selectOriginalDocument(payload,identifier){
 return originalDocuments(payload,identifier)[0];
}

function createSourceReader(fetchImpl,wait=ms=>new Promise(resolve=>setTimeout(resolve,ms))){
 let nextRequest=0, rateLimitedUntil=0, turn=Promise.resolve();
 return async url=>{
  for(let attempt=1;attempt<=3;attempt++){
   const start=turn.then(async()=>{
    let remaining=Math.max(nextRequest,rateLimitedUntil)-Date.now();
    while(remaining>0){
     await wait(remaining);
     remaining=Math.max(nextRequest,rateLimitedUntil)-Date.now();
    }
    nextRequest=Date.now()+400;
   });
   turn=start;
   await start;
   let response, problem;
   try{
    response=await fetchImpl(url,{signal:AbortSignal.timeout(60000)});
    if(response.status===404 || response.status===410)return null;
    if(response.ok)return await response.json();
    problem=new Error('HTTP '+response.status);
    if(response.status===429)rateLimitedUntil=Math.max(rateLimitedUntil,Date.now()+retryDelayMs(response,attempt));
   }catch(error){problem=error;}
   const status=response?.status;
   const retryable=!status || response.ok || status===408 || status===429 || status>=500;
   if(!retryable || attempt===3)throw new Error('Parliament source lookup failed for '+decodeURIComponent(new URL(url).pathname)+': '+problem.message,{cause:problem});
   if(status!==429)await wait(Math.min(retryDelayMs(response,attempt),60000));
  }
 };
}

function versionsOf(cached){
 if(!cached)return [];
 const {versions=[], ...latest}=cached;
 return [latest,...versions].filter(document=>document.text && document.sourceHash===hash(document.text));
}
const validAt=(document,cutoff)=>!cutoff || Date.parse(document.publishedAt)<=Date.parse(cutoff);
const newestFirst=(a,b)=>(Date.parse(b.publishedAt)||0)-(Date.parse(a.publishedAt)||0);

function documentSource(original,text,now=new Date().toISOString()){
 const path=original.kielikoodi==='sv'?'sv/arenden-och-omrostningar/riksdagsarenden/handlingar':'asiat-ja-aanestykset/valtiopaivaasiat/asiakirjat';
 return {document:original.eduskuntatunnus,title:original.nimeketeksti,language:original.kielikoodi,edkId:original.edktunnus,url:'https://www.eduskunta.fi/'+path+'/edktunnus/'+original.edktunnus,text,sourceHash:hash(text),publishedAt:original.viimeisinJulkaisuajankohta||null,fetchedAt:now,scope:'document-excerpt'};
}

export function createDocumentLoader({base,fetchImpl=fetch,readSource=createSourceReader(fetchImpl)}={}){
 const cacheReads=new Map(), requests=new Map();
 return async (identifier,{updatedAt,publishedBy,language='fi'}={})=>{
  if(!validIdentifier(identifier,language))return [];
  const file=base&&new URL('ai-sources/'+hash(identifier)+'.json',base);
  if(file&&!cacheReads.has(identifier))cacheReads.set(identifier,readFile(file,'utf8').then(JSON.parse).catch(error=>{
   if(error.code!=='ENOENT' && !(error instanceof SyntaxError))throw error;
  }));
  const cached=await cacheReads.get(identifier);
  const history=versionsOf(cached).filter(document=>document.document===identifier && document.language===language);
  const archive=history.filter(document=>document.scope!=='review-excerpts');
  const fetchedAt=Date.parse(cached?.fetchedAt);
  if(archive.length && Date.now()-fetchedAt<86400000 && (!updatedAt || fetchedAt>=Date.parse(updatedAt))){
   const usable=(publishedBy?[...archive].sort(newestFirst):archive).find(document=>validAt(document,publishedBy));
   if(usable)return [usable];
   if(cached.versions)return [];
  }
  if(!requests.has(identifier))requests.set(identifier,(async()=>{
   const payload=await readSource(API+encodeURIComponent(identifier));
   const now=new Date().toISOString();
   const received=payload===null?[]:originalDocuments(payload,identifier,language).flatMap(original=>{
    const text=selectDocumentExcerpt(original.fullText);
    if(!text || !/^EDK-\d{4}-AK-\d+$/.test(original.edktunnus))return [];
    return [documentSource(original,text,now)];
   });
   if(!received.length)return {received,archive};
   const versions=new Map();
   for(const document of [...received,...history]){
    const key=JSON.stringify([document.edkId,document.publishedAt,document.sourceHash]);
    if(!versions.has(key))versions.set(key,document);
   }
   const all=[...versions.values()].sort(newestFirst);
   if(file){
    await mkdir(new URL('ai-sources/',base),{recursive:true});
    const temp=new URL(file.href+'.'+randomUUID()+'.tmp');
    await writeFile(temp,JSON.stringify({...received[0],versions:all.filter(document=>document!==received[0])})+'\n');
    await rename(temp,file);
   }
   return {received,archive:all.filter(d=>d.scope!=='review-excerpts')};
  })());
  const result=await requests.get(identifier);
  const document=(publishedBy?result.archive:result.received).find(document=>validAt(document,publishedBy));
  return document?[document]:[];
 };
}
export function documentPassages(documents){
 return documents.flatMap((document,index)=>{
  const passages=[];
  for(let start=0;start<document.text.length;){
   let end=Math.min(start+650,document.text.length);
   if(end<document.text.length){const boundary=document.text.lastIndexOf(' ',end);if(boundary>start+200)end=boundary;}
   const quote=document.text.slice(start,end).trim();
   if(quote.length>=20)passages.push({id:'document-'+(index+1)+'-passage-'+(passages.length+1),document:document.document,language:document.language,reservation:document.reservation,proposer:document.proposer,url:document.url,quote});
   start=end;
  }
  return passages;
 });
}
export function validateDocumentEvidence(value,passages){
 if(!passages.length)return [];
 if(!Array.isArray(value?.evidenceIds)||!value.evidenceIds.length||value.evidenceIds.length>8)throw new Error('Select source-document evidence for the brief');
 const allowed=new Map(passages.map(p=>[p.id,p]));
 return [...new Set(value.evidenceIds)].map(id=>{if(!allowed.has(id))throw new Error('Unknown document evidence ID');return allowed.get(id);});
}

// Reports are included only when the matter explicitly links them and the
// published version predates the vote; a later report must not explain an old vote.
export function selectVoteReport(matter,asOf,language='fi'){
 const suffix=language==='sv'?/UB$/:/VM$/;
 return (matter?.keskeisetAsiakirjat?.[language]||[]).filter(d=>suffix.test(d.asiakirjatyyppikoodi||'') && Date.parse(d.viimeisinJulkaisuajankohta||d.laadintapvm)<=Date.parse(asOf))
  .sort((a,b)=>String(b.laadintapvm||'').localeCompare(String(a.laadintapvm||'')))[0];
}

// A confidence ballot often names only the MP. A preceding ballot in the
// same sitting can explicitly identify that MP's numbered budget reservation.
export function confidenceReservations(vote,votes,language){
 const sv=language==='sv',key=sv?'questionSv':'question';
 const question=vote[key]||'';
 if(!vote.document || !vote.sessionNumber || !(sv?/förtroende för statsrådet|misstroende mot statsrådet/i:/luottamuslause valtioneuvostolle/i).test(question))return [];
 const names=[...question.matchAll(/(\p{Lu}[\p{L}-]+ \p{Lu}[\p{L}-]+)\s+(?:förslag|ehdotus)\b/gu)];
 const choices=votes.filter(v=>v.document===vote.document && v.year===vote.year && v.sessionNumber===vote.sessionNumber && Date.parse(v.date)<Date.parse(vote.date));
 return names.flatMap(([,name])=>{
  const numbers=new Set();
  for(const candidate of choices){
   const parts=(candidate[key]||'').split(name+' ');
   if(parts.length!==2)continue;
   const match=parts[1].match(sv?/^förslag i enlighet med reservation (\d+)\b/i:/^vastalauseen (\d+) mukai/i);
   if(match)numbers.add(match[1]);
  }
  return numbers.size===1?[{name,reservation:[...numbers][0]}]:[];
 });
}

// A long report's first pages often omit the actual counterproposal. Only use
// explicitly numbered sections, never another reservation or the bill's preamble.
export function reservationExcerpts(text,question,language,motions=[]){
 const sv=language==='sv';
 const numbers=new Set(Array.from(question.matchAll(sv?/\b(?:reservation(?:en)?|res\.)\s+(\d+)\b/gi:/\b(?:vastalause(?:en|essa)?|vl)\s+(\d+)\b/gi),m=>m[1]));
 const headers=[...text.matchAll(sv?/^Reservation[ \t]+(\d+)\b.*$/gmi:/^Vastalause[ \t]+(\d+)\b.*$/gmi)];
 return headers.flatMap((heading,i)=>{
  const motion=motions.find(m=>m.reservation===heading[1]);
  if((!motion&&!numbers.has(heading[1])) || headers.filter(h=>h[1]===heading[1]).length!==1)return [];
  const section=text.slice(heading.index,headers[i+1]?.index).trim();
  if(motion){
   const pattern=sv?/^Reservationens förslag till misstroendeförklaring\b/im:/^Vastalauseen epäluottamuslause-ehdotus\b/im;
   const start=section.search(pattern);
   if(start<0)return [];
   return [{...motion,text:section.slice(start).split(/\n\s*\n/)[0].slice(0,2400)}];
  }
  const number=question.match(sv?/förslag till uttalande\s+(\d+)\b/i:/lausumaehdotus\s+(\d+)\b/i)?.[1];
  if(number){
   const list=section.search(sv?/^Reservationens förslag till uttalanden\b/im:/^Vastalauseen lausumaehdotukset\b/im);
   if(list>=0){
    const body=section.slice(list);
    const items=[...body.matchAll(sv?/\b(\d+)\.\s+Riksdagen\b/gi:/\b(\d+)\.\s+Eduskunta\b/gi)];
    const index=items.findIndex(m=>m[1]===number);
    if(index<0 || items.filter(m=>m[1]===number).length!==1)return [];
    const passage=body.slice(items[index].index,items[index+1]?.index).split(/\n\s*\n/)[0].trim();
    return [{reservation:heading[1],text:passage.slice(0,2000)}];
   }
   const parts=[...section.matchAll(sv?/^Reservationens förslag till uttalande\s+(\d+)\b/gmi:/^Vastalauseen lausumaehdotus\s+(\d+)\b/gmi)];
   const index=parts.findIndex(m=>m[1]===number);
   if(index<0)return [];
   const passage=section.slice(parts[index].index,parts[index+1]?.index).split(/\n\s*\n/)[0];
   return [{reservation:heading[1],text:passage.slice(0,2000)}];
  }
  const proposal=section.search(sv?/^Förslag\s*$/mi:/^Ehdotus\s*$/mi);
  const start=proposal>1500?section.lastIndexOf(' ',proposal-1500)+1:0;
  return [{reservation:heading[1],text:section.slice(start,start+4800)}];
 });
}

export function createRecordDocumentLoader(options={}){
 const readSource=createSourceReader(options.fetchImpl||fetch);
 const load=createDocumentLoader({...options,readSource}),matters=new Map(),reports=new Map();
 return async(identifier,{updatedAt,publishedBy,includeReport=false,documentSv,question='',questionSv='',motions={}}={})=>{
  const versions=[['fi',identifier,question||''],['sv',documentSv,questionSv||'']];
  const documents=[];
  for(const [language,id,prompt] of versions){
   if(!validIdentifier(id,language))continue;
   documents.push(...await load(id,{updatedAt,publishedBy,language}));
   if(!includeReport || !publishedBy || !validIdentifier(identifier,'fi'))continue;
   if(!matters.has(identifier))matters.set(identifier,readSource(MATTER_API+encodeURIComponent(identifier)));
   const report=selectVoteReport(await matters.get(identifier),publishedBy,language);
   const reportId=report?.eduskuntatunnus;
   if(!validIdentifier(reportId,language)||reportId===id)continue;
   if(motions[language]?.length || /(?:vastalause(?:en|essa)?|vl|reservation(?:en)?|res\.)\s+\d+/i.test(prompt)){
    if(!reports.has(reportId))reports.set(reportId,readSource(API+encodeURIComponent(reportId)));
    const payload=await reports.get(reportId);
    const raw=payload&&originalDocuments(payload,reportId,language).find(d=>Date.parse(d.viimeisinJulkaisuajankohta)<=Date.parse(publishedBy));
    if(raw && /^EDK-\d{4}-AK-\d+$/.test(raw.edktunnus)){
     for(const {text,reservation,name} of reservationExcerpts(raw.fullText,prompt,language,motions[language])){
      const excerpt={...documentSource(raw,text),reservation,proposer:name};
      // Distinct reservations from the same report must never overwrite one another
      // or be reused as an ordinary report excerpt for an unrelated ballot.
      if(options.base){
       await mkdir(new URL('ai-sources/',options.base),{recursive:true});
       const key=hash(reportId+'\n'+excerpt.sourceHash);
       const file=new URL('ai-sources/'+key+'.json',options.base);
       const temp=new URL(file.href+'.'+randomUUID()+'.tmp');
       await writeFile(temp,JSON.stringify(excerpt)+'\n');
       await rename(temp,file);
      }
      documents.push(excerpt);
     }
    }
   }else documents.push(...await load(reportId,{updatedAt,publishedBy,language}));
  }
  return documents;
 };
}
