# EU references, constitutional opinions and amendment comparisons

## EU references

For HE 52/2025 vp, the parliamentary source gives the same number for a directive and a regulation. The tracker explicitly notes a correction to [Directive (EU) 2023/2123](https://eur-lex.europa.eu/eli/dir/2023/2123/oj/eng) and retains [Regulation (EU) 2023/2131](https://eur-lex.europa.eu/eli/reg/2023/2131/oj/eng). The correction applies only to that bill and reference.

`eu_origin` requires a sentence stating that the proposal implements or
complements EU legislation. An act number alone can supply a link.
The regression tests use four excerpts checked against parliamentary bill text in
`etl/tests/eu_verified.json` and `tests/lawmaking-feature-audit.test.mjs`.

The checked proposals are [HE 20/2023](https://www.finlex.fi/fi/hallituksen-esitykset/2023/20),
[HE 27/2025](https://www.finlex.fi/fi/hallituksen-esitykset/2025/27),
[HE 195/2025](https://www.finlex.fi/fi/hallituksen-esitykset/2025/195),
and [HE 52/2025](https://www.finlex.fi/fi/hallituksen-esitykset/2025/52).
The first three explicitly describe implementation or supplementation.
HE 52/2025 explicitly says that implementing the directive requires no
legislative changes. It is the negative case. References are deduplicated by EUR-Lex CELEX where
possible.

The rule-based classifier still needs broader reviewed coverage. In
particular, an EU implementing proposal may refer to a directive by a common
name without an extractable CELEX. Such a proposal can receive an
`eu_origin` badge and evidence text while the exact legal-act link remains
absent.

## Constitutional opinions

The operative PeVL conclusion remains the primary label signal. A “vain,
jos” condition is labelled as a constitutional procedure condition. An
explicit special procedure is labelled the same way. An incidental reference
to a constitutional section alongside an ordinary-procedure conclusion does
not trigger that label. Recommendations continue to be found in the
committee's reasoning even when the operative clause allows ordinary
procedure. The existing 30-opinion validation fixture still passes its
95-percent acceptance threshold after this tightening.

## Finlex comparison baselines

The comparison data has 19 selected provisions across four HE matters.
Both historical expressions and enacted acts were re-fetched from Finlex's
public API during this audit and returned HTTP 200. The 320/2024 preamble
identifies prior versions 1202/2011 for 79 g § and 1071/2002 for 79 j §
and 115 §. The selected consolidated expression is 623/2021. The 203/2025
preamble identifies the prior versions of its changed provisions, including
1168/2022, and the selected expression is 1168/2022. The 840/2023 comparison
uses the original 9/2023 statute. The 528/2025 chapter 3 a provisions and
the 529/2025 fourth subsection are additions, so their prior text is empty.

Comparisons intentionally cover selected sections or moments. They should
not be read as a full statute rewrite, a complete amendment history, or legal
advice. Each viewer record exposes the exact Finlex XML sources and names its
baseline expression.
