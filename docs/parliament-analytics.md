# Parliament analytics

Open **Äänestyskartta ja ryhmäkuri** from the vote or MP directory, or visit `#/analyysi/ideologia`. On an MP profile, select **Analyysi**. Both reading modes provide the map and profile comparisons in Finnish. Attendance labels are also available in Swedish and English.

## Build and verification

`npm run build:data` and the local development server generate the analytics alongside the versioned Parliament shards. The build reads the local Parliament snapshot, speech transcripts, member profiles and first-signatory backfill. It requires no additional network services. Run `npm run check` for unit and source checks, then `npm run test:analytics` for desktop and mobile interactions with Playwright.

| File in `data/parliament/` | Contents |
| --- | --- |
| `ideology-rebellion.json` | Map coordinates, pair comparisons, group discipline, roll-call evidence and cross-bloc votes |
| `rhetoric-scorecard.json` | Topic rankings, linked ballots, monthly question and motion counts by MP and group |
| `vote-anomalies.json` | Flagged votes with Helsinki timestamps and per-MP attendance context |

Each file carries the Parliament snapshot timestamp. A profile loads its own analytics in its existing member shard. Only the map requests the full comparison dataset. The landing page uses the compact role and flagged-vote data in `core.json`.

## Interpretation

- **Voting map.** PCA uses roll calls with at least 5% on the smaller side of the yes/no vote. Yes and no are encoded as +1 and −1. Abstentions, absences and missing ballots are zero. Attendance and time in office can therefore affect the coordinates. The axes have no predefined political meaning. Similarity percentages use at least 30 shared yes/no votes.
- **Discipline.** The group is taken from each ballot. A yes/no line requires at least half the group's participating members and no tie. Only opposite yes/no ballots count as deviations. The existing group-line statistic also compares abstentions, so its percentage may differ. The map shows the latest recorded group. The coalition configuration in `etl/pipelines/ideology.mjs` covers the Orpo cabinet from 21 June 2023 and must be updated for a change of government.
- **Speech topics.** The 14 topics in `etl/config/topics.json` use stem matches weighted by TF-IDF. Each matching transcript and written-question title contributes to its highest-scoring topic. The profile shows up to three recent distinct government bills per topic with identifiable second-reading approval/rejection votes. A shared subject does not establish a speaker's position.
- **Initiatives.** Monthly counts use the first signatory and their recorded group. The denominator for approval rates includes only explicit approvals and rejections. Future Parliament syncs retain first signatories. To reproduce the backfill for older snapshots, run `node etl/pipelines/rhetoric-signatories.mjs` with access to the Eduskunta API. It joins only exact KK and TAA identifiers in the local snapshot and stores the result in `data/rhetoric-signatories.json`.
- **Attendance.** Individual attendance percentages use ballots cast during the MP's official mandate, excluding recorded interruptions. When the source provides a mandate and the MP has ballots in the snapshot, no eligible in-term ballots yields no percentage and a zero denominator. The Parliament aggregate is a fallback when term-scoped ballot data is unavailable. Minister and Speaker badges count distinct voting dates covered by official role periods. Ministers and the Speaker are excluded from attendance comparisons in the MP directory and party member tables by default on the latest voting day. Party summaries retain Parliament’s group aggregate. The directory remains complete otherwise. Role badges and rates do not explain individual absences. Late votes start at 22:00 and end before 06:00 in Helsinki. Low participation means fewer than 100 yes, no and abstention ballots combined. A close vote has a margin of at most ten. A record with no votes cast displays a data note instead of a close-vote badge. Vote start times must carry a UTC offset or UTC marker to be used for late-night flags.

## Shared ETL helpers

The Node modules in `etl/lib/` provide identifier normalization, MP resolution, conditional HTTP requests and dated JSON snapshots. Fuzzy name matching requires corroborating party and constituency data. Ambiguous results remain unresolved. Manual overrides in `etl/config/mp_overrides.json` use `name`, `mp_id` and optional `party` and `constituency` fields. The daily Eduskunta sync commits source data under `data/`, and the Pages workflow rebuilds Parliament analytics from those snapshots. The disclosure watchdog uses its own CI cache checkpoint and publishes its history through the site build. It does not share state with these analytics.
