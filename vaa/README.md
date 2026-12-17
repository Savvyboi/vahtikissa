# Vaalikone

Run `node scripts/vaa/preview.mjs` from the repository root to open the development preview at `http://127.0.0.1:4181/vaalikone`. Set `VAA_PREVIEW_PORT` to use another local port.

The Finnish and Swedish preview includes both interactive questionnaires, results and the draft methodology. Switch engines or change language, theme or reading mode without losing answers. Answers stay in page memory and clear on reload. No submission, telemetry or automatic sharing is enabled.

The theme selector follows the main site's eight palettes. Automatic mode follows the system appearance with Novus or Novus dark. The preview stores the choice under `vahtikissa-theme` on the current origin. The masthead, logo, Barlow Condensed font and [1980 Parliament House photograph](https://www.finna.fi/Record/hkm.00DADD32-029D-409A-A008-0841FFAB1466) use the front page assets. The photograph is by Volker von Bonin / Helsinki City Museum, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), cropped by CSS for each screen size.

The [voting record preview](http://127.0.0.1:4181/vaalikone/teot) uses the 14 existing vote-matcher questions and expandable AI overviews. The 2027 selection is still pending. Review and edit answers before comparing, or change them in the results. The local server reads `data/parliament.json` on first comparison and checks the division ID, bill, individual ballots and official counts. Restart it after refreshing the data. No user answers are sent with the request.

The chamber groups recorded ballots by choice, independently of seating. The comparison uses the group recorded on each ballot. Abstentions count as zero on the −1 to +1 scale and absences are excluded. At least three comparable answers are required for an individual or group percentage. The public vote matcher retains its separate majority-based method.

The [blind policy preview](http://127.0.0.1:4181/vaalikone/ohjelmat) demonstrates nine paraphrased proposals from three Finnish-language 2023 election programmes across education, energy and taxation. It is a historical sample. Cards in `preview/policies.js` are shuffled once per attempt. `preview/reveal.js` is requested only after explicit reveal and maps each opaque ID to a Pohtiva source and passage. The share denominator excludes skipped topics, deselected topics and “none of these”.

Run `node --test tests/vaa*.test.mjs tests/vote-match.test.mjs tests/participation-tools.test.mjs` and `node scripts/vaa/check-preview.mjs` from the repository root. The latter uses Playwright Chromium and axe-core.

When changing a question in `vote-match-questions.js`, check the corresponding roll call in `vote-match-overviews.js`. Keep the Finnish, Swedish and English text short and neutral. Verify each direct article link, publisher, publication year and original language. Distinguish estimates from observed outcomes. Run `node --test tests/vote-match.test.mjs` to check coverage.

## Publication

The historical preview is listed on the homepage, in the main menu and in the sitemap. The local development template remains excluded from indexing. The 2027 questionnaire is still under review. Its earliest launch date is **27 January 2027 in Helsinki**.

`npm run build:data` runs `node scripts/vaa/build.mjs` to validate the 14 divisions and generate the four static page routes and the shared records file. Run `node scripts/vaa/check-preview.mjs --built` to test the generated files.

## Data for the first reviewed questionnaires

- Start the roll-call shortlist from `data/parliament.json`. Join `votes[].id` to the vote ID in `ballots`, using the party recorded on each ballot. Use the vote's official result, minutes and document links to check what the vote decided. Keep raw and thesis-mapped tallies available for comparison during review.
- The existing `data/programmes.json` is the 2023 collection. Collect original 2027 party publications separately and record which official passage supports each anonymous option. Store the options and the party reveal mapping in separate files.
