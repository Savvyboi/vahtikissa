# Lakimuutosten vertailu

The viewer compares selected provisions of enacted Finnish amendments with a
historical Finlex expression. It currently covers HE 1/2023, 32/2024,
195/2024 and 36/2025. The latter covers two target statutes. The displayed
text is a historical comparison. Consult the
linked Finlex documents for authoritative context and commencement provisions.

## Updating

Refresh the lawmaking source cache with `npm run sync:lawmaking` as needed,
then run `node scripts/sync-law-diffs.mjs`. The latter requires network
access to the public Finlex open-data API. It reads cached parliamentary bills
and fetches Akoma Ntoso XML for the explicitly curated historical expressions
and enacted acts. Output is written to `data/lawmaking/diffs/`.

The curated mappings in `etl/pipelines/law-diffs.mjs` identify the target
statute, historical expression and exact chapter, section and subsection.
The enacted act's references must identify both the HE and target statute.
Ambiguous sections, missing subsections and existing purported additions stop
generation. New entries require checking the amendment's enacting clause and
the historical version before adding a mapping. The script does not infer a
target from an incidental citation in a bill.

For 840/2023 the baseline is 9/2023 as originally published. For 320/2024
the 623/2021 expression contains the earlier 79 g, 79 j and 115 provisions
identified in the enacted act's preamble as 1202/2011 and 1071/2002.
For 203/2025 the 1168/2022 expression includes the provisions identified in
the preamble as original, 437/2010, 1168/2022 and 622/2012. Only the specified
subsections are compared where the amendment omits other subsections.
The 528/2025 additions are a new chapter. The 529/2025 comparison shows
only the new fourth subsection of 7 b § against an empty prior text.
Other provisions and changes outside these selections are excluded.

The deterministic word comparison uses longest common subsequences and
preserves whitespace and punctuation. The interface offers unified and
side-by-side views. It hides the control for matters without a generated
comparison or when data cannot be loaded.

Run `node --test tests/law-diffs.test.mjs` for offline checks.
