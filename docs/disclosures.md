# Public disclosures

Open the links on the influence page in either reading mode.

| Page | What to look for |
| --- | --- |
| `#/elections/funding` | 2023 election disclosures, spending, financing and donor details |
| MP profile → Vaalirahoitus | Own funds, party support, other external support and loans. A donor badge opens the organisation's funding and lobbying records. |
| `#/rahoitus` | National parliamentary party organisations, 2025 and 2026. Filter contributions by donor type. Loan amounts appear separately. |
| `#/valiokunnat` | Current committee members and substitutes. Select a sector link to open the MP's declarations. |
| `#/muutosloki` | Finnish timeline of changes. Select an observation month and filter by source, event type, name or ID. |

## Refresh and verify

1. Run `npm run sync:finance` to refresh the [VTV campaign files](https://www.vaalirahoitusvalvonta.fi/fi/index/vaalirahoitus/haetietoavaalirahoitusilmoituksista/tutkitietoaineistoja.html) and [party files](https://www.vaalirahoitusvalvonta.fi/en/frontpage/politicalpartyfunding/searchpoliticalpartyfundingdisclosures/Exploredatasets.html). Check the per-source states in the ignored `data/campaign-finance.json`. A failed refresh can retain a previous verified snapshot.
2. Run `npm run build:site` to stage the site. This combines the current local Parliament profiles, interest declarations, lobbying records and VTV snapshot. The development server also builds these views at startup.
3. Run `npm run check` and `npm run test:disclosures`. Set `STATIC_SITE_DIR=dist` for the browser test to exercise the staged site. It checks both reading modes, including the organisation link when a matched donor is available.

## Matching and limits

Amounts in the finance file are integer cents. The chart groups party and party-association support together. Transferred contributions are already included in the underlying categories. The itemised rows cover named donors, so their sum can differ from total funding. The annual party files supply individual and organisation totals. The separate loan file does not reliably identify lender type.

Candidate matching uses names, constituencies and parties, using the earliest recorded 2023 parliamentary group when available. Unique matches only. See [the scoped name overrides](../etl/config/mp_overrides.json), including the published name changes for [Hanna Huttunen](https://www.suomenmaa.fi/uutiset/kansanedustaja-vaihtoi-sukunimensa/) and [Riitta Mäkinen](https://api.eduskunta.fi/documents/fi/D90AE221-9C45-C5A9-8651-9D76E2F00000.pdf#page=12).

On 23 December 2026, the VTV export contained 273 filings and covered all 200 candidates elected in 2023. It matched 194 of 200 sitting MPs in the local directory. The six unmatched MPs were Pertti Hemmilä, Mari Holopainen, Anette Karlsson, Hanna Laine-Nousimaa, Antti Rinne and Henrik Vuornos. None has a corresponding name in the exported 2023 filing rows. VTV says the parliamentary-election filing duty applies to MPs elected and alternates designated when the result is confirmed. A later replacement may therefore have no 2023 filing, and a missing match does not establish whether an individual had a filing duty. [VTV's filing-duty guidance](https://www.vaalirahoitusvalvonta.fi/fi/index/vaalirahoitus/vaalirahoitusilmoitus/ilmoitusvelvolliset.html). The refresh logs unmatched MP IDs for review. Similar names are not treated as matches. For example, the export's Hanna Holopainen is not matched to Mari Holopainen.

Organisation matches use a valid Finnish Business ID or an unambiguous exact organisation name from the Transparency Register. Only direct disclosures naming the MP or listing the campaign party's parliamentary group contribute to the related topics. The underlying data may postdate the campaign. A [written statement](lawmaking.md) link requires a matching Business ID and a seat on that committee on the statement date. These records cannot establish influence, attendance or a meeting.

The generated `data/finance/mp-interests.json` retains the latest declaration year and latest income year independently. The [classification rules](../etl/pipelines/interests.mjs) use identifiable roles, committee terms and sector words in the declaration or a uniquely linked register industry. Ambiguous multi-entry text, holdings, income alone and roles identified as past do not trigger badges. The source wording, matching words and direct parliamentary links let readers check each association. Free-text parsing can miss links. The classification makes no assessment of individual votes or conduct.

## Change log

The first build establishes a baseline. Each later build compares stable source identifiers, ignoring whitespace and the order of target and method sets. It compares lobbying topics and organisation IDs, declarations including the Swedish category and filing flag, campaign filing dates and totals, named organisation amounts with IDs, and annual party recipient totals, donor-type subtotals and row counts. Edits that preserve all compared values are invisible. Changes in source identifiers can appear as removals and additions.

The observation time is when Vahtikissa detected the change. The timeline also marks original 2023 campaign receipts after 5 June 2023, including in the baseline, using [VTV's election report, page 18](https://www.vaalirahoitusvalvonta.fi/material/sites/julkinenpalvelu/vaalirahoitus/vaalirahoituksen-eduskuntakertomukset/kg5jdozgg/VTV_EK2023_FI_K20-2023vp.pdf#page=18). Corrections alone never trigger that marker. Other datasets have no deadline rule.

The private comparison file is `etl/cache/watchdog/state.json`. The Pages workflow restores it before staging and caches the updated state after deployment. On cache loss, `PUBLISHED_WATCHDOG_URL` points to the last public index. Recovery loads the monthly history and reconstructs comparison rows from the deployed source files. A missing initial index permits the first deployment. Incomplete archives stop recovery.

Only the latest index and monthly files under `data/diffs/` are published from the change log. Months use Helsinki time. The log excludes individual campaign donor names. The 2023 campaign baseline and public events expire with the campaign publication window on 5 April 2028.
