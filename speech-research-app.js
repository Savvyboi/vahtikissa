import { escapeHTML as e, normalizeSpeechSearchText } from './app-utils.js';
import { concordance, matchRanges, researchSummary } from './speech-research.js';
import { exportButtons, bindExportButtons } from './data-tools.js';
export { filterResearchSpeeches, matchRanges } from './speech-research.js';

export function speechDetail(root, speech, {header, memberName, t, href}) {
  root.innerHTML = `<div class="page">
    ${header(t('speeches'), memberName(speech) + ' · ' + speech.id)}
    <p><a href="#/speeches">← ${t('speeches')}</a>
    ${speech.session ? ` · <a href="${href('sessions', speech.session)}">${t('sessions')} · ${e(speech.session)} →</a>` : ''}</p>
    <div data-list></div>
    <section class="speech-analytics" data-speech-analytics aria-busy="true"></section>
  </div>`;
}

export function mountResearchControls(root, settings, onChange) {
  const L=(fi,sv,en)=>settings.lang==='en'?en:settings.lang==='sv'?sv:fi;
  const controls=document.createElement('section');
  controls.className='research-controls';
  controls.setAttribute('aria-label',L('Puheiden tutkimustyökalut','Forskningsverktyg för anföranden','Speech research tools'));
  controls.innerHTML='<div class="research-fields"><label class="filter-control"><span>'+L('Hakutapa','Söksätt','Search mode')+'</span><select data-speech-match><option value="contains">'+L('Sisältää (myös sanan osa)','Innehåller (även del av ord)','Contains (including part of a word)')+'</option><option value="word">'+L('Kokonainen sana','Helt ord','Whole word')+'</option><option value="phrase">'+L('Tarkka ilmaus','Exakt fras','Exact phrase')+'</option></select></label>'
    +'<label class="filter-control"><span>'+L('Hae kentistä','Sök i fält','Search in')+'</span><select data-speech-scope><option value="all">'+L('Puhe ja taustatiedot','Anförande och metadata','Speech and metadata')+'</option><option value="text">'+L('Vain puheteksti','Endast anförandetext','Speech text only')+'</option></select></label>'
    +'<label class="filter-control"><span>'+L('Sulje pois sana / ilmaus puhetekstistä','Uteslut ord / fras ur anförandetext','Exclude a word or phrase from the speech text')+'</span><input type="search" data-speech-exclude value="'+e(settings.exclude)+'"></label></div>'
    +'<p class="research-note">'+L('Haku ei erottele kirjainkokoa tai välimerkkejä. Tarkka ilmaus hakee peräkkäiset kokonaiset sanat. Kokeile sanan osaa, kun haluat mukaan taivutusmuotoja. Avaa lisärajaukset valitaksesi päivämäärät, puhetyypit ja vuodet.','Sökningen bortser från versaler och skiljetecken. Exakt fras söker hela ord i följd. Använd en orddel för böjningsformer. Öppna fler avgränsningar för datum, anförandetyper och år.','Search ignores case and punctuation. Exact phrases match consecutive whole words. Use part of a word to include inflected forms. Open more filters to choose dates, speech types and years.')+'</p>'
    +'<a data-research-link href="#/speeches">'+L('Linkki tähän hakuun','Länk till denna sökning','Link to this search')+'</a>';
  // Keep basic and research search options in the same disclosure.
  const searchControls=document.createElement('div');
  searchControls.className='speech-search-controls';
  const filters=root.querySelector('.speech-filters');
  filters.before(searchControls);
  searchControls.append(filters,controls);
  for(const key of ['match','scope']) {
    const field=controls.querySelector('[data-speech-'+key+']');
    field.value=settings[key==='match'?'mode':key];
    field.onchange=()=>{settings[key==='match'?'mode':key]=field.value;onChange();};
  }
  controls.querySelector('[data-speech-exclude]').oninput=event=>{settings.exclude=event.target.value;onChange();};
  const summary=document.createElement('section');summary.className='research-summary';summary.dataset.researchSummary='';
  root.querySelector('.speech-analytics').before(summary);
  return {
    update({corpus,filtered,texts,query,params,generatedAt}) {
      controls.querySelector('[data-research-link]').href='#/speeches/?'+params;
      if(!texts || !normalizeSpeechSearchText(query)) {summary.innerHTML='';return;}
      // Corpus uses the same speaker/topic/date/type filters and exclusion, before the positive query.
      const report=researchSummary(corpus,texts,query,settings.mode);
      const matching=filtered.filter(s=>matchRanges(texts[s.id],query,settings.mode).length);
      const months=report.months;
      const columns=[L('Kuukausi','Månad','Month'),L('Puheita','Anföranden','Speeches'),L('Osumapuheita','Träffande anföranden','Matching speeches'),L('Esiintymät','Förekomster','Occurrences'),L('Sanoja','Ord','Words'),L('/ 10 000 sanaa','/ 10 000 ord','Per 10,000 words')];
      summary.innerHTML='<div class="section-head"><h2>'+L('Hakutulokset tutkimukseen','Sökresultat för forskning','Research results')+'</h2>'+exportButtons('speech-months',settings.lang)+'</div>'
        +'<div class="research-stats"><div><strong>'+matching.length.toLocaleString(settings.lang)+'</strong><span>'+L('osumapuhetta /','träffande anföranden /','matching speeches /')+' '+corpus.length.toLocaleString(settings.lang)+'</span></div><div><strong>'+matching.reduce((n,s)=>n+matchRanges(texts[s.id],query,settings.mode).length,0).toLocaleString(settings.lang)+'</strong><span>'+L('esiintymää tulospuheissa','förekomster i resultatanföranden','occurrences in matching speeches')+'</span></div><div><strong>'+report.per10000Words.toLocaleString(settings.lang,{maximumFractionDigits:2})+'</strong><span>'+L('esiintymää / 10 000 sanaa','förekomster / 10 000 ord','occurrences per 10,000 words')+'</span></div></div>'
        +'<p class="research-note">'+L('Luvut koskevat vain puhetekstiä. Vertailuaineisto käyttää samoja rajauksia ja poissulkua ennen hakusanaa. Esiintymät eivät ole päällekkäisiä. Taustatietoihin osuneet tulokset voivat näkyä listassa ilman tekstiosumaa.','Siffrorna gäller endast anförandetext. Jämförelsematerialet använder samma avgränsningar och uteslutning före sökordet. Förekomster överlappar inte. Metadataträffar kan visas i listan utan textträff.','Counts cover speech text only. The comparison uses the same filters and exclusions before applying the search term. Matches do not overlap. Results matching only metadata may appear without a match in the speech text.')+'</p>'
        +'<details><summary>'+L('Kuukausittainen esiintymistiheys','Månatlig frekvens','Monthly frequency')+'</summary><div class="table-wrap"><table><caption>'+L('Samat rajaukset, ennen hakusanaa','Samma avgränsningar, före sökordet','Same filters before applying the search term')+'</caption><thead><tr>'+columns.map(label=>'<th scope="col">'+e(label)+'</th>').join('')+'</tr></thead><tbody>'+months.map(row=>'<tr>'+[row.month,row.speeches,row.matchingSpeeches,row.occurrences,row.words,row.per10000Words.toLocaleString(settings.lang,{maximumFractionDigits:2})].map((value,index)=>'<td data-label="'+e(columns[index])+'">'+e(value)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div></details>';
      bindExportButtons(summary,'speech-months',()=>months.map(row=>({...row,query,mode:settings.mode,scope:settings.scope,exclude:settings.exclude,generatedAt,filters:String(params)})),'vahtikissa-puheiden-kuukausitilasto');
    },
    annotate(items,texts,query) {
      if(!texts||!normalizeSpeechSearchText(query))return;
      root.querySelectorAll('[data-list] article.speech').forEach((article,index)=>{
        const speech=items[index];if(!speech)return;
        const contexts=concordance(texts[speech.id],query,settings.mode);
        if(!contexts.length)return;
        article.querySelector('h3').insertAdjacentHTML('afterend','<div class="concordance"><strong>'+L('Hakusana asiayhteydessä','Sökord i sitt sammanhang','Search term in context')+'</strong>'+contexts.map(c=>'<p>'+e(c.before)+'<mark>'+e(c.match)+'</mark>'+e(c.after)+'</p>').join('')+'<small>'+L('Normalisoitu hakuteksti: pienet kirjaimet, ei välimerkkejä. Enintään kolme osumaa.','Normaliserad söktext: gemener, inga skiljetecken. Högst tre träffar.','Search text in lowercase without punctuation. Up to three matches.')+'</small></div>');
      });
    }
  };
}
