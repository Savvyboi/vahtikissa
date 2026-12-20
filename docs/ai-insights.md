# Programme themes and AI briefs

The site stays static. OpenRouter is called only by the offline importer or GitHub Actions; reading pages never sends visitors' data to an AI provider. The API key is read from the environment and never saved in public JSON, browser code or local storage.

## Enable generation

1. Add an OpenRouter key as the repository Actions secret **OPENROUTER_API_KEY**.
2. Optionally set repository variables **OPENROUTER_MODEL** and **AI_MAX_REQUESTS**. The model default is google/gemma-4-31b-it:free; this repository selects nvidia/nemotron-3.5-super-vl:free. Batch requests default to 150, sharing a hard ceiling of 475 per UTC day.
3. Run **Daily AI briefs and programme tags** from Actions. It also runs every 15 minutes, with programme source rechecks in the first available batch of each UTC day. Completed work is published between batches.
4. Allow the cached backfill to continue over successive runs. Programme analysis completes first; votes and proposals are then processed in alternating order, newest first. With about 10,000 records and free-provider quotas, a complete backfill takes many runs. The UI distinguishes unavailable briefs from completed analysis.

For local generation in PowerShell, set the environment without putting a real key in source files:

    $env:OPENROUTER_API_KEY = '<your OpenRouter key>'
    npm run sync:ai

Node reads the environment directly; no dotenv dependency or public settings screen is used. No key is included with this change. Without one, the importer reports a skip and preserves existing results.

Only models ending in :free are accepted. There is no paid fallback. OpenRouter documents 20 requests per minute and daily free-model allowances depending on account credits (50 or 1,000). The production workflow verifies that OpenRouter reports a daily free-model allowance of at least 475 before allocating requests. The daily ledger starts at the higher of its saved usage and the provider-reported account usage. Temporary HTTP/provider 408, 500, 502, 503 and 504 errors get up to two retries with backoff; every attempt counts against the run budget. Authentication errors, quota limits, exhausted server-error retries and truncated output stop generation without destroying completed results. Reaching the configured request budget is a normal pending backfill result. Direct-generation models get up to three attempts to correct malformed JSON or rejected evidence, translations and tags; every attempt counts against the same request budget. Validation remains strict after retries. A provider request may take up to five minutes before it times out; programme/chunk progress is logged without credentials, prompts or model response bodies. Successful records checkpoint individually and later runs resume. Model availability and free-tier terms can change.

Sources: [Gemma 4 31B free endpoint](https://openrouter.ai/google/gemma-4-31b-it:free), [OpenRouter limits](https://openrouter.ai/docs/api/reference/limits). The endpoint's provider terms apply; only already-public parliamentary and programme data is sent.

## Method and limits

The importer fetches each original Pohtiva programme body, excluding page navigation. Long documents are analysed in chunks of at most 6,000 characters, requesting at most four themes per chunk, and only complete programme analyses are published. The host divides each chunk into numbered verbatim source passages. The model selects a passage ID for each theme; the host inserts the original passage rather than asking the model to copy it. Unknown passage IDs are rejected. Each theme includes FI/SV/EN labels and an exact quote validated against the original source text. An explicit commitment is marked as a promise; other passages are marked as themes. Shared stable IDs connect the same policy themes across parties without treating opposing positions as equivalent.

Proposal/vote classification can use only IDs extracted from the programmes. Theme links indicate subject relevance, **not** support, opposition, promise fulfilment or a political score. Visitors can inspect source quotes, filter proposals/votes by a theme, and follow themes in this browser. The **Followed themes** filter is a saved local view for checking updates; there are no email notifications, accounts or background alerts. Tag filters use shareable ?tag=... hash-route parameters and work with the existing search, topic and status filters.

Briefs are available in Finnish, Swedish and English. The importer uses the official document API and matches identifiers and language codes independently for Finnish and Swedish. For government proposals it extracts “Esityksen pääasiallinen sisältö” or “Propositionens huvudsakliga innehåll”. Other documents use a bounded opening excerpt. Vote briefs use document versions published by the time of the vote, including a committee report when the matter explicitly links an eligible version. Previously generated vote briefs with later sources are queued for regeneration and withheld while pending. A confirmed absence of eligible source text yields a labelled metadata-only brief. Temporary source errors are retried and leave the record pending if the lookup still fails.

The AI brief panel starts collapsed with a visible mistakes notice. Opening it loads only that record's cached file; language tabs support arrows, Home and End. The panel sits after the vote result or matter summary. Its compact body leads with the brief; original sources, evidence and method details remain accessible in a secondary disclosure. Text is rendered as text/escaped HTML, never as model-generated markup. Failed requests can be retried. Browser storage failures do not prevent reading.

**data/ai-insights.json** holds the programme evidence and a compact tag/file index. Content-addressed brief files live in **data/ai/**. Record signatures invalidate tags and briefs when source metadata changes; old briefs are also checked against the complete source record when opened. Generated timestamps alone do not invalidate unchanged records. Changes to the model, prompt version or theme vocabulary queue regeneration. Existing content files are immutable; unreferenced historical files can be removed in a future storage-maintenance pass.

Run **npm run sync:ai -- --refresh-programmes** to re-fetch programme bodies and reanalyse changed texts. The daily schedule rechecks source bodies and reanalyses only changed documents. Local runs use cached analyses for unchanged programme metadata unless this flag is supplied. Update **PROMPT_VERSION** for programme analysis changes and **RECORD_PROMPT_VERSION** for brief-generation changes; upgrading record prompts preserves unchanged programme analyses. Programme source URLs, collection years and party identities come from the existing verified programme snapshot.

Run **npm run check** for syntax, unit and source-data checks, and **npm run test:ai-browser** for mocked end-to-end UI checks. Tests never need a live key and do not call OpenRouter.

## Choosing Gemma, Inkling Small or Nemotron

The deployed repository currently selects **nvidia/nemotron-3.5-super-vl:free** through OPENROUTER_MODEL. It uses NVIDIA sampling settings (temperature 1, top_p 0.95), reasoning disabled and bounded structured JSON output. See the [OpenRouter endpoint](https://openrouter.ai/nvidia/nemotron-3.5-super-vl:free) and [NVIDIA model card](https://huggingface.co/nvidia/NVIDIA-Nemotron-3.5-Super-VL-120B-A12B-BF16). The code default below applies only when the repository variable is absent.

The default is **google/gemma-4-31b-it:free**, using the direct-generation path. To choose Inkling instead, set OPENROUTER_MODEL to **thinkingmachines/inkling-small:free**. A repository variable named **OPENROUTER_MODEL** overrides the code and workflow defaults, so any existing variable must match your chosen model.

Inkling's [OpenRouter model page](https://openrouter.ai/thinkingmachines/inkling-small:free) says its free endpoint is restricted to agentic harnesses, supports tool calls, and does not support response_format. The importer therefore runs a bounded tool loop for Thinking Machines free models: the model reads the supplied source through read_source and submits its result through submit_analysis. The host validates source evidence, translations and tags, returning failed submissions for correction. Each analysis normally takes two API requests, with at most six turns. All turns count against AI_MAX_REQUESTS, so 150 requests will normally produce at most 75 completed analyses, fewer if retries are needed. Results are cached as before. This is a custom source-analysis harness; it does not impersonate another agent client.

This endpoint logs prompts and outputs for model improvement and prohibits confidential or personal data. Review the linked provider terms before use. The importer sends political source documents and proposal/vote metadata, never site visitors' information or individual MPs' ballot histories.

To use the original direct-generation path instead, set OPENROUTER_MODEL to **nvidia/nemotron-3-super-120b-a12b:free**. Switching models queues regeneration automatically; the same API secret is used.

For language quality, NVIDIA's [base model card](https://huggingface.co/nvidia/NVIDIA-Nemotron-3-Super-120B-A12B-Base-BF16) lists Finnish and Swedish, while its [instruction/chat model card](https://huggingface.co/nvidia/NVIDIA-Nemotron-3-Super-120B-A12B-BF16) lists only English, French, German, Italian, Japanese, Spanish and Chinese as supported languages. General multilingual benchmarks do not establish Finnish or Swedish parliamentary-summary accuracy. Review sample outputs in both languages before a large backfill.

## GitHub walkthrough

Before starting a batch, run [Diagnose OpenRouter access](https://github.com/Savvyboi/vahtikissa/actions/workflows/diagnose-openrouter.yml). It checks authentication and a tiny completion using the selected repository model. A successful key check followed by a provider error does not mean the key is invalid. The diagnostic never logs the key or provider response bodies.

1. Commit and push the local feature changes to main. The workflow must exist on GitHub's default branch before its manual Run workflow button appears.
2. Open [Actions variables](https://github.com/Savvyboi/vahtikissa/settings/variables/actions), choose New repository variable (or edit the existing one), set Name to OPENROUTER_MODEL and Value to your selected exact model ID above. This is a variable, not another secret. Keep OPENROUTER_API_KEY as the existing repository secret.
3. Open [Daily AI briefs and programme tags](https://github.com/Savvyboi/vahtikissa/actions/workflows/daily-ai-sync.yml), select Run workflow and branch main. Leave max_requests at 150 for a batch and refresh_programmes unchecked. Initial missing programme analyses are fetched automatically.
4. Open the run, then the Generate cached AI insights step. Programme evidence is generated first; a request-budget stop with pending work is expected. Rerun on later days to resume. HTTP 401 usually means authentication failed; 429 means a provider/platform rate limit; validation failures retain already completed results.
5. Check the automatic data commit and the Deploy to GitHub Pages run. A proposal/vote gets language tabs once its brief has been generated. Until then it explicitly says no AI brief is available. Briefs use bounded original document excerpts when available and explicitly labelled metadata otherwise.

References: [GitHub repository variables](https://docs.github.com/en/actions/how-tos/write-workflows/choose-what-workflows-do/use-variables), [manually running workflows](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/manually-run-a-workflow).

Version 7 supplies separate Finnish and Swedish metadata and labels each excerpt with its original language. One multilingual response must cite each available source language, retain the official proposer names and cite matched reservations. The importer rejects duplicated translations and embedded language headings. The brief tabs show matching evidence and flag unavailable translations. Older entries remain readable while the daily job refreshes them within the existing request budget.

For a numbered reservation the importer looks for the exact section and, where specified, the numbered statement. For a confidence vote it looks for an earlier unambiguous reference to the same MP’s reservation in the same sitting and matter. Only an explicit no-confidence passage from that section is used as the motion. If the record does not support a description of a counterproposal, the brief must say so. These checks cannot verify every claim made by the model.

### Review provenance

The initial 25 brief files were editorially reviewed against their published source metadata. Reviewed files carry `reviewedAt` and `reviewMethod` separately from the original generation timestamp and model. Corrections create new content-addressed files; the index points to the corrected versions. This review checks the stated voting alternatives, recorded counts, processing stages, translations and direct theme relevance without inferring missing legal effects. It does not imply that later automatically generated briefs have received the same review. The AI accuracy notice and metadata-only limitation remain applicable.

Original document excerpts are cached in **data/ai-sources/** with source hashes, timestamps and canonical links. A newer source-record timestamp or a cache older than a day requires a fresh fetch when that record is queued. The workflow publishes the source cache alongside completed briefs. Run **npm run test:vote-reading** for compact one-page vote rosters, party links, brief placement and unified collection controls.

The first 35 version-5 briefs were editorially reviewed against the cached original excerpts and recorded vote metadata. Corrections narrow benefit scope, retain proposal/committee distinctions, remove unsupported status claims and unrelated theme tags, and keep each language within 100 words. Separate review timestamps and methods preserve the original generation provenance. Later automatic briefs are not implied to have received this review.

The host rejects briefs longer than 180 words or 1,800 characters per language, or briefs that contain internal JSON fields or language-summary headings. The bounded correction loop can retry. Importer, source-extraction, request-budget, continuation and AI workflow changes start a batch. Scheduled and manually requested backfills remain available.

A record that still fails output validation after its three correction attempts is left unpublished and pending while the batch continues with other records. Length correction feedback names the language and word count and asks for a shorter rewrite; text is never cut off to meet the limit. Rejections remain visible in run logs and the Actions summary, and all attempts count against the unchanged request budget. Provider, authentication, quota and filesystem errors still stop the run and retain completed checkpoints. Programme-analysis failures also remain fatal because the shared vocabulary must be complete before record classification.

## Faster backfill and daily accounting

Production batches use up to 150 requests with ten analyses in flight. All initial calls, correction attempts and provider retries share one gate that waits at least 4.1 seconds between request starts (at most 15 starts in any minute). Provider latency can lower actual throughput. There is no paid fallback.

Before inference, the workflow verifies OpenRouter’s UTC-day free quota and commits a request reservation to **data/ai-request-budget.json**. Scheduled, push-triggered and manually dispatched runs share this ledger and a dedicated serialized AI concurrency group. This keeps frequent AI batches from displacing the normal Parliament and civic refresh jobs. A transition check lets older AI workflow runs finish before the new scheduler reserves any quota. Earlier account usage is included. The workflow stops allocating at 475. Completed batches refund unused reservations. An interrupted batch retains its full reservation, conservatively preventing a later run from spending the same quota again. The next UTC day starts a new ledger window from the provider’s current usage. An unavailable quota response or invalid ledger stops allocation.

Generation stops starting requests after 50 minutes or a UTC-day boundary, then drains in-flight work and checkpoints completed results within the 90-minute job limit. Failed briefs remain unpublished. Later scheduled batches resume unfinished work. Metadata-only rechecks are recorded in **data/ai-source-checks.json**. A batch dispatches Pages when the published brief index or a brief file changes.

The ledger records programme source checks only after the shared vocabulary is ready. The first available batch each UTC day rechecks those sources before spending the day’s quota on record briefs; later batches reuse the checked vocabulary. Interrupted checks are retried, and explicit manual programme refresh remains available.

Transient provider errors pause the shared request queue with the existing bounded backoff, including when other analyses are in flight. Exhausted provider retries remain visible as batch failures; completed briefs and accurate request accounting are committed before later batches resume.

After saving a batch and settling its reservation, the workflow directly dispatches the next batch while records remain pending and the daily budget has room. Provider failures that consumed requests also hand off after valid results and accounting have been pushed; a batch that consumes no requests does not create a retry loop. Publication failures do not block the handoff. The final batch is capped to the remaining daily allowance, and the next batch always verifies the provider quota again before inference. With a fresh daily budget and fully used batches, that means three batches of 150 and a final batch of 25. The chain stops at 475 used or reserved requests, or when the backfill finishes.

The quarter-hour schedule remains a daily wake-up and recovery trigger, with additional wake-ups after the normal Parliament and civic refresh workflows finish on main. A delayed scheduled event therefore delays the start of a chain rather than every individual batch. GitHub scheduled delivery and provider availability can still prevent a particular day from reaching the target; the workflow never bypasses quota verification to compensate.
