# Organization profiles

Choose a filer under **Vaikuttaminen → Lobbaus** in either reading mode, or search for a name or Business ID in the global search. The directory is available at `#/organisaatio`. For example, `#/organisaatio/1503388-4` opens Senaatti-kiinteistöt. The profile and source notes are in Finnish.

## Reading the figures

Each profile names its sources and dates. The four metrics measure different activities and time periods. A shared Business ID does not establish that lobbying or campaign funding influenced a decision.

- **Lobbying** counts declared target references associated with Parliament in the [Transparency Register](https://www.avoimuusrekisteri.fi/). Several targets can occur under one topic. Repeated topic text is grouped. The target ranking uses the first available name or organizational label.
- **Procurement** sums signed invoice lines in the state sector of [Hansel’s Tutkihankintoja dataset](https://avoindata.suomi.fi/data/dataset/ba96a638-67bf-4747-b084-c78ccfe052e9). The importer filters for `Valtio`, checks dates, and retains credits. The current files span 1 January 2023 to 21 December 2026. Some agencies and anonymized suppliers are absent. An invoice total measures purchases recorded in this source and can differ from contract award values.
- **Grants** use the State Treasury’s [Tutkiavustuksia report](https://www.tutkihallintoa.fi/valtionavustukset/tutkiavustuksia/). The aggregation uses award decision date, granting authority and awarded amount in euros. Disbursements may differ. Published source years are 2023 through the current year, with data reported from 1 October 2023. Missing Business IDs reduce coverage, particularly before 2025. A recorded zero is displayed separately from missing data.
- **Campaign donations** use itemized organization contributions to candidates in [VTV’s 2023 parliamentary election data](disclosures.md). Direct and transferred support are displayed as separate amounts and are not combined into one organization total. Some rows share an organization, candidate and amount across both categories, so the two figures must not be added together. The latest publication window is applied before individual profiles are generated. Donor-only profiles and campaign amounts drop out at expiry. Individual donors are excluded.

The directory includes filers, organizations that contributed to campaigns, registered organizations identified in the committee statements and the 500 largest state suppliers by total signed purchases over the covered years. The buyer and grantor meters use one scale within each profile. Credits retain their negative sign in the amount and use a distinct meter color. The [PRH open YTJ archive](https://avoindata.prh.fi/fi/ytj/swagger-ui) supplies a current company name, industry and registration status where possible. If a legal name is unavailable, the profile uses a disclosure or supplier name. Foreign filing identifiers have their own pages. Only validated Finnish Business IDs join the monetary datasets. A dash means no usable matching record. Annual totals include all agencies, while the chart groups the ten largest amounts in each series by matching agency name. An agency can appear in one series only.

## Refreshing the source aggregates

Use Node 22 or later and Python 3.11 or later with its standard library. The normal static site build uses the tracked snapshot and needs no Python installation. The online organization refresh requires several gigabytes of free space for the annual CSVs, the PRH archive and working files.

1. Refresh lobbying, committee statements and campaign disclosures with `npm run sync:civic -- --only=influence`, `npm run sync:lawmaking` and `npm run sync:finance`.
2. Run `npm run sync:organizations`. The collector streams invoices, caches the PRH archive monthly, and reads the public embedded grant report. The temporary report authorization stays in memory. Report schema or endpoint changes can interrupt a refresh. Inspect failures before replacing the published data.
3. For a repeat build from completed cached inputs, run `npm run sync:organizations -- --offline`. Add `--reindex` to re-read the cached company archive after the selected IDs change.
4. Run `npm run check`, `npm run build:site` and `npm run test:lawmaking` with `STATIC_SITE_DIR=dist` for browser checks on the staged files.

The Parliament workflow also refreshes organization data on the first day of each month and on manual runs. `data/finance/organization-sources.json` contains the selected source aggregates without donation amounts. It is an input to the build. Only the directory and individual profile files are published at `data/finance/org_loop_index.json` and `data/finance/org/<id>.json`. Monetary values in these files are integer cents. The bulk downloads and intermediate report responses remain in the ignored `etl/cache/` directory.
