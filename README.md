# Eduskunta-vahti

A static, privacy-friendly Finnish civic dashboard. It combines Parliament data from **2 April 2023 onward** with the state budget since 2020, the official 2023 parliamentary election results, MPs' financial-interest and gift disclosures, and declared lobbying contacts in a searchable Finnish and Swedish interface, with English navigation, key guidance and budget controls.

The visual and information hierarchy is inspired by the public-facing `mijnkamer.be` service, but this repository contains an original implementation and visual system. The separate GitHub repository currently found at `GustaveCurtil/mijn_kamer` has no declared license, so none of its code or assets are included here. The live `mijnkamer.be` service appears to be a different implementation than that repository; this project only borrows its general civic-information structure.

See the [implementation review](docs/implementation-audit.md) for all 13 disclosure, legislation and parliamentary analytics features, verification steps and coverage limits.

## What is included

- Overview with current dataset totals and latest votes
- Vote list and vote detail, including party breakdowns
- MP list and MP detail with participation, party-line and speech statistics
- Include/exclude checkboxes, search, date/value ranges and ascending/descending sorting throughout the Parliament and civic data views
- CSV and JSON export controls on tables, vote ballots and filtered result lists
- Policy-topic and official committee filters for votes and parliamentary matters
- Party comparison and party detail
- Speech browser with topic filters plus MP and party frequency/word-count analytics
- Parliamentary matter pages connecting matters, votes and amendments
- Plenary session index covering published votes and speeches, including sessions without roll-call votes
- State budget explorer for 2020 onward, with clickable treemaps, bar charts, ministry/chapter/moment drill-down, original/current budgets, actuals and year comparisons
- **Eduskunnan joulurahat** at `#/budget/joulurahat` compares the Finance Committee’s earmarked additions for budget years 2020–2027. Search in Finnish by project, organisation, place or budget code. Compare two years in euros or as shares of each year’s total, then download the matching rows as CSV or JSON.
- Parliamentary party programmes from Pohtiva’s 2023 election collection, with document type/language search, verified current representation and original source links
- Official 2023 parliamentary election results by party, district and elected candidate
- 2027 parliamentary election poll trends and a district seat simulator with shareable scenarios
- Searchable MP financial interests, outside income declarations, gift disclosures and lobbying contacts
- Grouped navigation with descriptions for all fourteen primary views, a persistent desktop sidebar, a compact drawer, and Finnish, Swedish and English labels
- Keyboard-accessible global search with a visible shortcut (`Ctrl/Cmd + K`)
- Ten-second data-loading deadline with retry, including stalled response bodies
- Budget navigation beside the results, always-readable item lists, plain-language hierarchy and reset controls
- Responsive layout, keyboard focus retention, named controls, screen-reader announcements, reduced-motion support and readable light/dark/high-contrast themes
- Automated browser interaction and axe accessibility checks
- Daily Parliament, budget, election, gift, lobbying and party-programme ingestion via GitHub Actions
- Free GitHub Pages deployment workflow
- Netlify configuration as an alternative
- Node's dependency-free test suite

## Finnish members of the European Parliament

Open `#/meps` for the Finnish delegation in parliamentary term 10. The directory includes former members and limits totals to each mandate. Use the search button to search across profiles, votes, debate transcripts and legislative resolutions. The lists support language-specific links, filters and exports.

- `npm run sync:meps` refreshes the [European Parliament open data](https://data.europarl.europa.eu/en/developer-corner/opendata-api) snapshot. The scheduled civic job revisits 45 days of roll calls and refreshes the other sources in full. Run `node scripts/sync-meps.mjs --full` for older vote corrections.
- `npm run build:data` produces separate Finnish, Swedish and English indexes and detail files. A vote requires a published subject and ballot label. A speech requires the original transcript and topic in the selected language. Machine translations and mixed-language transcripts are excluded. Legislation requires a legislative resolution with an official title, description and issued PDF in that language.
- A missing ballot is unrecorded. It does not establish absence. Links between resolutions and votes require the same date and a matching report reference or subject. Some resolutions have no matching published roll call.
- AI overviews are unofficial. The initial summaries use official English PDFs. The scheduled AI job adds more using up to the first eight pages of each official English resolution and the existing shared request budget. A change to the English PDF issue timestamp hides the previous summary until it is replaced.

## Interactive civic tools

Run `npm run dev` to preview these routes. The Finnish, Swedish and English interfaces include a methodology drawer and links to the underlying records.

| Route | What to try |
| --- | --- |
| `#/tools/budget-game` | Select a treemap tile, lock chapters and redistribute spending. Share links carry the year and euro changes. Income and the assumed tax rate stay in the browser. |
| `#/games/budget-challenge` | Choose two or three goals, respond to a simulated shock and open the result in the sandbox. The policy effects and confidence points are game assumptions. |
| `#/tools/vote-match` | Choose a constituency, answer at least three decisions and compare weighted answers with recorded votes. The map shows support for the selected proposals. |
| `#/tools/promise-index` | Compare government delivery with voting alignment, then select a party or topic for dated evidence. Both `promise-indice` and `promise-indices` redirect here. |
| `#/relationships` | Filter disclosures by sector, target or year, explore party voting agreement or inspect a focused network. |

Review the question text and ballot directions in `vote-match-questions.js` and the selected commitments in `pledge-data.js` when refreshing editorial coverage. The pledge sample uses short Finnish excerpts and original source links. It is separate from the Yle candidate questionnaire. Bill identifiers and roll calls must agree before the site scores a party or flags a contradiction. Missing evidence is excluded from the relevant denominator. The 2023 budget comparison uses 2025 constant prices. The current snapshot contains no complete party shadow budgets, player telemetry or lobbying expenditure data.

Run `npm run check` for unit tests and data validation, then `npm run test:civic-upgrade` for the cross-tool browser journeys, theme checks and network interactions.

## Search metadata and site icons

The homepage delivers a readable Finnish introduction and source links in its HTML, before JavaScript runs. It remains visible while the initial homepage data loads. Titles, descriptions and Open Graph/Twitter metadata follow the current view and interface language. The page includes `WebSite` and `WebApplication` structured data and uses `https://vahtikissa.fi/` as its stable canonical URL.

`npm run build:search` generates `sitemap.xml` and linked HTML directories for tracked MPs, legislative stories, and related roll-call votes. Record pages work without JavaScript and include canonical URLs, social metadata, structured data, and links to original records. Legislative stories use the same copy as the interactive reader, with reciprocal Finnish, Swedish and English `hreflang` links. The interactive hash routes share the homepage canonical.

The vote pages include named roll calls and links to MP profiles. The Finnish budget and election pages provide readable tables and links to the interactive tools. The legislative directory includes a small pilot for income tax, inheritance and gift tax, social assistance, and student housing support. Use Search Console queries and impressions to choose future additions.

For vote, pilot bill, budget, and election pages, `lastmod` tracks substantive changes to the page content. Production builds compare against the previous public fingerprints and preserve dates for unchanged pages. If the previous dates are unavailable, the build publishes the sitemap without reporting unverified dates.

`robots.txt` allows crawling and points to the production sitemap. Submit `https://vahtikissa.fi/sitemap.xml` in Google Search Console and Bing Webmaster Tools, then use URL Inspection on a representative MP, vote and translated story. Bing Webmaster Tools reports citations from its AI search experiences. [Bing AI Performance](https://blogs.bing.com/webmaster/2026/2/Introducing-AI-Performance-in-Bing-Webmaster-Tools-Public-Preview/).

The square cat favicons are derived from `assets/cat-logo.svg`, with SVG, PNG, multi-size ICO and Apple touch icon variants. Regenerate after changing the logo with `npm run build:favicons`. This uses the development Playwright dependency; set `BROWSER_CHANNEL=msedge` or `chrome` if using an installed browser instead of Playwright's bundled Chromium. The site deploys the generated files directly and needs no browser at deployment time.

Run `npm run test:seo` for browser checks of static content, icon delivery, localized metadata, route changes and canonical URLs. The dependency-free `npm test` suite also checks the static SEO assets and metadata helpers.

## Installing Vahtikissa

Open the site over HTTPS or on localhost. Use the install button in the footer when the browser offers installation. On iPhone and iPad, open the site in Safari, tap Share, choose Add to Home Screen and enable Open as Web App if shown.

The installed app opens the overview in a standalone window. The service worker saves only the offline retry page. Browsing the data requires a connection. When changing `offline.html`, bump the cache version in `sw.js`. Run `npm run build:favicons` to regenerate the app icons, including the maskable version.

Run `npm run test:pwa` with Playwright Chromium installed to check the manifest, icons, install controls and offline recovery.

## Data source and caveats

The homepage month calendar uses a static snapshot of Eduskunta’s published events in Finnish, Swedish, and English. The daily Parliament workflow refreshes it with `npm run sync:calendar`. A failed refresh retains the last valid snapshot. Dates and times use Helsinki time. Election dates come from the [City of Helsinki’s 2027 election timetable](https://www.hel.fi/en/decision-making/get-involved/elections-and-voting/parliamentary-elections-2027).

The Parliament importer uses the current structured API at `https://api.eduskunta.fi/api/v1`. It creates asynchronous yearly dataset exports for the `aanestys`, `puheenvuoro` and `valtiopaivaasia` categories, downloads the resulting NDJSON, and publishes a static dataset. The shared member importer reads current MP IDs from `/reference-data/kansanedustajat` and fetches authoritative records from `/kansanedustajat/{id}` for current MPs and former MPs tracked in the dataset, with at most six requests in flight and request starts spaced 400 ms apart to stay below the API limit of 180 GET requests per minute per IP. The API no longer exposes the bulk `/kansanedustajat` route. Finnish and Swedish matter titles, stages, document identifiers and agenda metadata are retained. Speech text is preserved in full and shown in the language in which Parliament publishes the transcript. This avoids thousands of legacy table requests and keeps the scheduled run bounded. The prior low-level table implementation is retained as `scripts/sync-data-legacy.mjs` for reference only.

The additional applications use these official sources:

- State Treasury's State Budget Finances API for annual and monthly budget figures
- Statistics Finland's PXWeb API for 2023 election votes, shares, turnout and elected candidates
- Parliament's open-data API for MPs' financial interests, outside income and gift disclosures
- FSD / Tampere University’s Pohtiva collection at https://www.fsd.tuni.fi/pohtiva/vaalit/6 for parliamentary party programmes
- The Finnish Transparency Register's public API for self-reported lobbying activities and targets

Lobbying entries are grouped by declaration topic in the interface while preserving all reported targets. A contact in this dataset means a contact declared by the reporting organisation; it is not an independently verified finding. Policy domains are broad keyword-based discovery tags, while committee filters use the official committee names associated with a matter by Parliament's API. Speech word totals are derived from published transcript text. Detailed budget classifications currently follow the source's Finnish terminology, while controls and top-level guidance are available in Finnish and Swedish. English covers navigation, key page guidance and budget controls; original records and some detailed controls retain their source language.

“Amendment” is a transparent heuristic: a vote is marked as an amendment when its Finnish title includes terms such as `ehdotus`, `vastalause` or `lausuma`. This is useful for discovery, but not a legal classification. Participation and party-line scores are descriptive and should not be interpreted as measures of political quality.

## Simple reading mode

The **Helppo näkymä / Enkel vy / Simple view** switch opens a separate, calmer presentation of the same local data. It offers question-led entry points, short explanations, searchable cards and smaller result pages for votes, MPs, speeches, proposals, the state budget, gifts and lobbying. Sessions, parties, programmes and election results remain available from the simple home page. Both MP views have direct section navigation to votes, speeches, official background, and interests/gifts. Official education and employment history are open initially, with sources, retrieval dates and missing-data labels; current roles remain separate from historical employment. Official vote alternatives, original titles and full speech transcripts remain available.

The switch preserves the current route and remembers the choice in this browser. Share the [simple site](https://vahtikissa.fi/?view=simple#/overview) or the [detailed site](https://vahtikissa.fi/?view=full#/overview); an explicit URL takes precedence over the remembered setting. Each simple page also offers a button for its detailed view. Interface guidance is available in Finnish, Swedish and English; official records keep their published language.

Route links and budget drill-downs preserve the current scroll position, within the available height of the destination. Back and Forward restore each history entry's saved position. Loading a dataset, changing filters, switching tabs and opening search do not force the reader to the top. The skip link and deliberate profile-section links still move to their requested content.

## Local development

Requires Node.js 22 or newer.

```bash
npm test
npm run sync
npm run sync:committees
npm run build:speech-analytics
npm run sync:civic:all
npm run sync:finance
npm run sync:programmes
npm run dev
```

Open `http://localhost:4173`.

**Työkalut / Verktyg / Tools** contains the real-vote quiz, reporting, data downloads, promise comparisons and the budget game. Reports support CSV, JSON and printing. The download catalogue documents the columns and keys used to join Parliament records. The budget game uses published appropriations with fixed revenue and debt interest.

Speech and session links open Parliament’s original player. The daily Parliament sync checks recent and unmatched recordings. Run `node scripts/sync-speech-videos.mjs` to refresh all linked sessions, or pass session IDs such as `2026-104` to refresh selected sittings.

Campaign finance is available in the main menu, election results, and MP and party profiles in both reading modes. `npm run sync:finance` refreshes VTV’s disclosures for the list and card views. Individual donor rows retain the name and amount VTV discloses. The generated snapshot stays outside Git history and omits candidate and donor records after VTV’s publication windows. GitHub Pages generates and verifies the snapshot when deploying.

`npm run sync` can take several minutes because it downloads Parliament's yearly datasets and rebuilds the committee and speech-analysis indexes. The two narrower commands rebuild those derived files independently. `npm run sync:civic:all` rebuilds every budget year from 2020 and the election and influence snapshots. Scheduled civic runs refresh **all budget years**, elections and influence in independent steps. To run one source locally, use `npm run sync:civic -- --only=budget --all`, `--only=elections`, or `--only=influence`. Generated files are committed under `data/` so the public site has no server, database, secrets or runtime API dependency.

Browser checks use development-only Playwright and axe dependencies:

```bash
npm ci
npx playwright install chromium
npm run test:browser
```

Run `npm run test:links` to check internal links from the homepage and generated reference pages against the local data. Add `-- --external` to check the HTTP status of the Finlex, Parliament and State Treasury links on those pages. The external check reports redirects and access errors separately and stops requesting a host if it rate limits the check.

On Windows with Microsoft Edge installed, use `$env:BROWSER_CHANNEL='msedge'` before the browser test instead of downloading Chromium. Checks cover the Finnish and Swedish data views, details, 320px layouts, light/dark/high-contrast themes, inclusion/exclusion behavior, sorting, pagination and keyboard focus. Automated checks help catch regressions; they do not replace usability testing with people who use assistive technology.

Member pages link to Parliament’s records. The public build excludes the local portrait archive.

The ASCII logo and basket-cat character are sampled directly from the owner's two reference photos. The basket image uses 240 columns of ASCII characters, with colours and brightness sampled from a rectangular crop of `DSC_0001.jpg` that retains the basket, toys, cat's original pose and hanging paw. Contrast and exposure are adjusted for text rendering. No features or outlines are drawn by hand. The SVGs contain only ASCII text and a background; plain-text versions are included under `assets/`. The footer thumbnail is rendered from the ASCII SVG to avoid text aliasing at small sizes; clicking it opens the detailed SVG. To regenerate the assets from the photos, run `node scripts/create-cat-ascii.mjs basket-photo.jpg face-photo.jpg` after setting up the browser checks.

Gift and lobbying search, period and ordering controls stay visible in both reading views. Gifts offer **Uusimmat ensin**, **Suurimmat lahjat ensin**, **Pienimmät lahjat ensin** and a labelled minimum value. Period choices include available years, the current year when present in the data, the tracked parliamentary term from 5 April 2023, and all available records. The selection summary and URL retain search, period, order, minimum value and advanced filters across reloads and reading-mode changes. For example, `#/influence?tab=gifts&period=2026&order=amount%3Adesc&min=100` opens the largest gifts declared in 2026 worth at least €100. Gift periods use the declaration date; the source’s period of use is separate and is not treated as a receipt date. Lobbying periods use the reported period, and recipient counts do not count meetings or influence.

Other search, filter and sort panels start collapsed in both reading views. Open **Haku, rajaukset ja järjestys / Sök, avgränsa och sortera / Search, filter and sort** to reveal the controls; active-filter counts remain visible when closed. Panels stay open while editing and filtering. Open **Sisällytä, sulje pois ja rajaa / Inkludera, uteslut och avgränsa / Include, exclude and refine** for multiple include/exclude selections and ranges. Selections within one group use OR, different groups use AND, and exclusions take precedence. Data exports follow the active filters and order.

**Verkostot / Nätverk / Networks** opens the dashboard with links to the transparency map and the voting and speech analyses. Vote lists in both reading views show unique roll-call IDs and the official voting alternatives, including amendment numbers and proposers when present in the source.

Relationship source actions open a native dialog immediately, including loading and retry states. Speech samples use one compact count button per row; the dialog displays the full first transcript and lets readers choose the other stored speeches. Closing returns focus and keeps the results at their previous position. Source buttons keep their labels on one line at mobile widths. Run `node scripts/check-relationship-mobile.mjs` for touch-device checks of these behaviors in FI/SV/EN and both reading views.

Run `npm run test:improvements` for the gift sharing, date semantics, MP navigation/background and dated-programme acceptance checks, including mobile/desktop accessibility checks in all three themes and both reading views. The script uses the same Playwright setup as the existing browser checks; screenshots and its report are saved under the ignored `.hermes-tmp.improvements/` folder.

## Free deployment (recommended: GitHub Pages)

1. Create a new GitHub repository.
2. Push this directory to its `main` branch.
3. In **Settings → Pages**, choose **GitHub Actions** as the source.
4. Run **Actions → Daily Eduskunta data sync → Run workflow** once.
5. The Pages workflow publishes the site; the sync workflow runs daily at 02:17 UTC and commits changed JSON.

This is free for a public repository under normal GitHub Pages/Actions limits and is the simplest option because the scheduled updater and hosting live together.

### Netlify alternative

Import the repository in Netlify. `netlify.toml` publishes the repository root. Keep the GitHub daily-sync workflow enabled: whenever it commits fresh data, Netlify deploys again automatically. Netlify's free tier is convenient for custom domains and previews, but GitHub Pages avoids relying on a second provider.

### Cloudflare Pages alternative

Connect the repository, use no framework preset, leave the build command empty (or `npm run check`) and set the output directory to `/`. Keep the scheduled GitHub Action for data updates.

### About page report form

The correction form opens a mail draft with the referring URL and record ID. To suppress a disclosure before the next publication, add its exact ID to the corresponding array in `etl/config/editorial.json`. For AI summaries use `votes:<id>`, `legislation:<id>` or the content-addressed JSON filename in `suppress.ai`. To mark a reviewed summary, use its filename as the key in `reviews` with `human_reviewed: true`, the editor’s name in `reviewer` and an ISO timestamp in `reviewed_at`. An updated summary has a different filename and requires a separate review. Rebuild the public site to apply the policy.

The form opens a prefilled email draft by default. To accept submissions directly on any static host, create a Formspree form with email notifications to your inbox. Copy the ID from the Integration tab into `formspreeFormId` in `about-project.js` and redeploy. Keep Formspree’s spam protection enabled and send a test report from the deployed site. [Formspree setup](https://help.formspree.io/articles/building-your-form/building-an-html-form)

## Automation details

- `.github/workflows/daily-sync.yml`: tests, downloads Parliament votes, full speeches, matters, members, sessions, committees and derived indexes daily at 02:17 UTC; validates before committing.
- `.github/workflows/daily-civic-sync.yml`: refreshes every budget year, elections, interests, gifts, lobbying and party programmes daily at 03:43 UTC. A source failure retains its last published snapshot while allowing other valid sources to update; the run reports failure so maintainers can investigate.
- Both scheduled writers share a concurrency group, use complete Git history and retry rebased pushes.
- `.github/workflows/pages.yml`: validates and publishes the latest `main`, including valid updates committed by bot workflows. This explicit `workflow_run` trigger is needed because bot-token pushes do not start ordinary push workflows.
- `.github/workflows/browser-check.yml`: browser and accessibility regression checks on code changes.
- `EDUSKUNTA_API` can override the API base URL for testing.
- If the upstream API fails, the sync exits non-zero and does not replace the last valid dataset.

Schedules are requested times, not guaranteed delivery times. GitHub can delay scheduled runs, and public-repository schedules are disabled after 60 days without activity; see [GitHub's schedule documentation](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule). Check the Actions tab after prolonged inactivity and re-enable workflows if needed. All refresh workflows also support manual execution. Source publication delays can mean there is no new data even after a successful daily refresh. The home, vote, speech and session pages show the last refresh separately from the latest recorded vote and speech dates. Session coverage is the union of published votes and speeches; sessions without either record are not inferred. Session details load only their own speech metadata. Validation rejects snapshots that omit a speech or vote from the session index.

## License

Application code: MIT. Parliament data remains subject to the source provider's terms and attribution requirements. The interface states that this is not an official Parliament service.

## Budget and programme methods

### Joulurahat

The Budget page in both reading modes opens a separate, manually reviewed [annual snapshot](data/joulurahat.json). Each year links to Parliament’s Finance Committee report (VaVM) from the preceding December. For instance, [VaVM 39/2026 vp](https://www.eduskunta.fi/asiat-ja-aanestykset/valtiopaivaasiat/asiakirjat/edktunnus/EDK-2026-AK-75479) contains proposals for **2027**. The series follows that same proposal stage for all years. The figures describe intended uses in nominal euros. A budget item can cover other spending as well, so adding this series to the Treasury totals would double count funds.

The compilation uses the committee majority’s item-specific additions. It excludes dissenting proposals, transfers between items, technical corrections and adjustments for pending government bills. Some descriptions condense the Finnish text. One row can cover several projects, and mentions of organisations in an open grant process do not establish that they received money. Annual totals are sums of the rows. The reports round some totals, including €39,550,000 for 2022 and €50,057,000 for 2027. For [2021](https://www.eduskunta.fi/asiat-ja-aanestykset/valtiopaivaasiat/asiakirjat/edktunnus/EDK-2020-AK-341438), the recreation list in 35.10.52 sums to €1.6 million against a €1.7 million subtotal. The €100,000 difference has `unitemised: true`.

To extend the series each December, append the budget year, report identifier, permanent URL and items to the snapshot. Check item codes and narrative additions against the report. Record each allocation once, retaining joint amounts where the report gives no split. Reconcile lists with their subtotals and document any gaps. Update the totals in `tests/joulurahat.test.mjs`, then run `node --test tests/joulurahat.test.mjs`. Advance `budgetThrough` once the Treasury snapshot includes the corresponding item paths. This series is independent of the daily Treasury sync.

### Annual budget and party programmes

The budget view uses the treemap and bar-chart interactions demonstrated in the Ministry of Finance’s Tutki budjettia video. Areas show monetary proportions; original and current budgets are distinct. Revenue excludes only net borrowing (budget moment 15.03.01) when calculating the deficit; repayments of loans to the state remain revenue. Actuals show their source month, and percentage comparisons of actuals are suppressed if the years cover different numbers of months. Small chart blocks have equivalent, readable links in the complete table.

Pohtiva documents are linked in their original language, with publication year, programme type and original source. The overview and party pages link directly to **Mitä puolueet lupaavat?**; party links select that party’s documents. The page deliberately represents the **2023 election collection**, which includes older documents, rather than each party’s newest programme. Representation and group seat counts are checked against Parliament’s current member reference list every day. Independent groups without matching documents in that collection are excluded. [Programme editions](docs/programme-collections.md) documents how future election collections must remain separate while preserving this archive and existing theme links.

Parliament’s bulk member endpoint currently stops at 1,000 historical records. The importers supplement it with individual records for every active MP and every MP in the tracked period. Any failed supplement stops that source from replacing its previous snapshot.

## Speech vocabulary and research

Every MP profile has a speech word cloud, including an explicit empty state when no vocabulary meets the thresholds. The daily Parliament sync and `npm run build:speech-analytics` regenerate `data/speech-wordclouds.json` from full transcripts. Finnish and Swedish function words, conversational fillers, parliamentary boilerplate, recorded MP surnames (including simple inflections) and bracketed editorial notes are excluded. Hyphenated compounds remain intact, while dangling prefixes such as “ulko-” are omitted. Tokens shorter than three letters are omitted except EU/YK/FN. The versioned list combines Snowball stopwords (BSD-3-Clause; see `THIRD_PARTY_NOTICES.md`) with curated additions in `speech-research.js`.

Clouds rank words by `sqrt(occurrences) * log2(relative frequency) * specificity`. Relative frequency compares `(MP occurrences + 0.5) / (MP filtered words + 1)` with the same rate among other MPs and must be at least 1.5. Specificity is `log2(1 + corpus speakers / speakers using this word)`, a factor that favours vocabulary used by fewer MPs. With no reference words, the score falls back to `sqrt(occurrences)`. At five or more speeches, a word requires three occurrences in at least two speeches. At 20 or more speeches, it requires five occurrences in three speeches on three different dates, reducing single-debate artefacts. Only one of transparent suffix variants (e.g. Nato/Naton) is selected; this is not lemmatization, and counts are not merged. Exports retain exact counts, speech/day/speaker counts, relative frequencies and scores. Size reflects this ranking, not political importance. The sidebar shows 24 words initially and links each word to that MP’s exact-word transcript search. Language mix and corpus size affect comparisons.

The speech browser supports substring/stem, whole-word and contiguous exact-phrase searches; transcript-only or transcript-plus-metadata scope; an excluded word/phrase; MP, party, topic, speech-type and date filters; normalized keyword-in-context excerpts; and reusable search links that preserve filters and ordering. Case and punctuation are ignored, accents retained, and occurrences are non-overlapping. Context excerpts are explicitly normalized, while full-text downloads preserve the original published transcript.

The research summary and monthly CSV/JSON export use the same filtered corpus **before the positive query**, with the exclusion applied, as their denominator. Occurrences per 10,000 words use whitespace-separated tokens in the normalized search index (letters and numbers); these denominators differ from the letter-only vocabulary cloud. Metadata-only hits are listed but do not count as transcript occurrences. Monthly exports include corpus speech/word counts, matching speeches, occurrence counts, rates, query settings, all active filters and source-snapshot timestamp. Result CSV/JSON exports include every filtered result, its original full transcript, MP ID, recorded party at the time of the speech, documents, occurrence count and search settings. Topic tags remain heuristic discovery aids. The existing “who speaks most” ranking is explicitly labelled as the whole topic corpus.

## Official MP background information

`data/member-profiles.json` contains Parliament's published bilingual occupation, education, employment history, electoral district, municipality, birth year/place, parliamentary service and interruptions, dated committee roles, other body/ministerial histories and published email/phone. Both the public MP page and exact official API record are linked, with retrieval date. Current committee lists use start/end dates at retrieval; full histories retain ended appointments and substitute roles. Missing source values are labelled as unpublished. A published occupation or historical employment entry is not presented as verified current employment.

The regular Parliament importer reuses its authoritative member records to refresh profiles daily, supplementing the truncated bulk endpoint as before. To refresh profiles independently, run `npm run sync:profiles`. Missing requested official records fail the import before overwriting the published profile snapshot.

The budget's back control sits immediately above the visualization. The adjacent scrollable list exposes full names, codes, amounts and shares without hover, with equivalent drill-down links for tiny and non-positive chart entries.

### Profile contacts and budget navigation

The profile view separates published background information, current committee/body/ministerial roles, personal contacts and dated histories. Missing qualifications or work history are described as unpublished, and interrupted parliamentary service is shown explicitly. Whitespace and a stray slash before a closing parenthesis are cleaned without rewriting factual source content.

`npm run sync:contacts` refreshes `data/member-contacts.json` from the official directory’s structured page data for current MPs. Assistant names, email and published office/mobile numbers are displayed with their own source link and retrieval date. Personal phone numbers are never inferred from an assistant’s number. A failed directory request leaves the previous complete contact snapshot intact; the daily workflow continues other updates and reports the contact failure.

The budget supports whole-year search across ministries, chapters and moments, including dotted codes such as 33.10.54, plus a current-level search option. Search results preserve their full drill-down paths and ancestor names; overlapping levels are not summed. Map, bar and table views share filtering and sorting. Exact euro amounts appear in the table and at the selected moment, alongside original/current/actual figures. Tables become labelled cards on phones, while breadcrumbs and a back link retain the browsing context. Year comparisons retain monetary amounts in charts and show percentage changes separately; missing prior-year items and incompatible actual periods have no percentage comparison.

Release checks also cover malformed links, blocked browser storage, collapsed filter panels and spreadsheet-safe CSV exports. Run `npm run test:release` for the focused browser regression audit. CSV text that could be interpreted as a formula is prefixed with an apostrophe; numeric amounts and JSON exports retain their original values.

## Browser performance

`npm run build:data` derives a small Parliament entry point and separate vote, MP, speech and legislation payloads from the validated source snapshot. The development server prepares these automatically. GitHub Pages and Netlify also run `npm run build:search` during deployment. Generated `data/parliament/` files are ignored by Git and must be rebuilt after a snapshot changes. Other static hosts should run `npm run check && npm run build:data && npm run build:search` before publishing the repository root.

The home page and ordinary vote/MP lists avoid downloading or expanding the complete ballot and speech collections. A vote detail loads only its ballots and related matters; an MP detail loads only that MP’s ballots and speech metadata. The simple vote list uses precomputed party totals. Reading modes and civic modules load when used. Full speech metadata and the full-text search index are requested only when their views or search need them. Original snapshots, transcripts and exports remain complete.

A small back-to-top arrow appears after scrolling down. It works in both reading views, has Finnish/Swedish/English labels, supports keyboard input and respects reduced-motion preferences.

Run `npm run test:performance` for browser payload budgets, scoped-detail loading and back-to-top interaction checks on desktop and mobile.

## Programme themes and AI briefs

MP pages now offer browser-local following. **Seuratut / Följer / Following** combines followed MPs and existing programme themes, recent source records, and source-specific newly observed indicators. Selections can be exported/imported without accounts. The first successful source load establishes a baseline; source dates remain separate from browser observation times. See [following behaviour, storage, coverage and verification](docs/following.md). Run `npm run test:following` for the focused browser checks.

Programme-derived theme and promise tags connect party programmes with proposals and votes. Users can filter and follow themes locally. Proposal and vote pages include a collapsed AI brief panel with Finnish, Swedish and English tabs, an accuracy notice and original source links. Briefs currently summarise published record metadata; full legal text is not present in the dataset.

Generation uses an offline, cached OpenRouter pipeline with a free model and a server-side Actions secret. Add OPENROUTER_API_KEY, then run the Daily AI briefs and programme tags workflow to start the bounded backfill. No key is embedded in the site; no AI requests are made by visitors. See [setup, method and limits](docs/ai-insights.md).
# Parliamentary relationships

The dashboard opens on linked charts of disclosed associations. Every link represents a filing, normalised topic and target. Counts do not establish the number of meetings, financial scale or influence. The topic categories and speech co-mentions use keyword rules. Inspect the filings and speeches for context. The build prepares annual lobbying slices and separate voting, committee and speech summaries under the versioned network directory.

The advanced transparency explorer remains available at `#/relationships?feature=transparency`, including its three layouts, exports and disclosure search. See the [audit, demo commands and interpretation limits](docs/transparency-explorer.md).

The previous 14 voting, speech, institutional and declared-lobbying analyses
remain available through **Äänestykset & puheet** and existing `feature` links.
Their existing publication gates remain in place; see [methods and gates](docs/network-analytics.md).
Run `npm run build:data` to prepare both sets of immutable static payloads.

**Vaalit 2027 / Valet 2027 / 2027 election** opens the opinion poll tracker. Update `data/election-polls.json` by checking each release against its publisher and pollster report. Preserve the published shares, fieldwork dates, and source URLs. `node --test tests/election-polls.test.mjs` checks the snapshot format. The site reads the checked-in snapshot directly.

The seat simulator starts from a selected poll or the 2023 mainland result. It uses 2023 district vote patterns and turnout weights to fit the chosen national shares, then runs D’Hondt with the [official 2027 district seat counts](https://www.finlex.fi/en/legislation/collection/2026/968). It assumes standalone party lists. The pooled “Other” share is a residual and Åland contributes its own seat. A shared scenario URL records the inputs and model version.

The constituency map shows 200 seat dots and can shade districts by their leading party or seat changes relative to the selected comparison. Choose a district on the map or from the list to inspect its seats. The map uses Statistics Finland’s 2026 generalized boundaries under CC BY 4.0. Its 2027 classification confirms that the boundaries carry forward. [Statistics Finland](https://stat.fi/en/luokitukset/vaalipiiri/vaalipiiri_1_20270101)
