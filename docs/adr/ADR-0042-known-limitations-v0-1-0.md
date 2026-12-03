# ADR-0042 v0.1.0 ships without three planned items, as known limitations

Status: accepted, 2026-12-03 (C11.G, gate G7), after the second opinion below.

## Context
Which unbuilt items may v0.1.0 ship without? G7 found three, each planned and none built:
1. SPEC §5.3: "An export option to include original values must be off by default, must show
   a warning, and must reset to off after each export" (tested by §9.4.6). Deferred in C10.7.
2. A4 extras: form fields as typed parameters with names in `x-archaeologist`, multipart
   file-part reporting, and base64 text bodies decoded in the body view (they show as binary).
3. A3 "reported, never analysed": unsupported endpoints (WebSocket upgrades, GraphQL) are left
   out of exports since C11.G, but their detail view still infers parameters and schemas.
Checked: no item touches an invariant. Without item 1 no value the redaction rules withheld
can reach an export; form field values are still redacted (§9.4.2). §12 lists none of the
three. G3 and G5 passed with item 1 absent.

## Options
A. Build all three. B. Build item 1 only. C. Ship without them, each stated. D. Amend the SPEC.

## Decision
C. No export option for original values; form bodies stay a media type with redacted fields
in the body view; unsupported endpoints are analysed as plain HTTP and the app says so (notice,
diagnostic label, export report: "analyses only as plain HTTP"). Each item is in the README's
Known limitations and TEST_REPORT; §9.4.6 is reported as not met for the original-values option.

## Because
Privacy before completeness: item 1 is the one path by which withheld values leave the app,
and adding it at the release gate risks the redaction boundary G3 proved. Item 2 adds analysis
the SPEC's Feature 4 does not require (base SPEC Feature 5 treats base64 as binary). Item 3 is
honest once the copy says the traffic is analysed as plain HTTP. D would hide a gap.

## What the second opinion argued and how you answered it
Agree with changes. "Secrets cannot reach an export" overclaimed: now "no value the redaction
rules withheld", here and in TEST_REPORT. The README still said unsupported endpoints are
exported: corrected. The notice said "does not analyse" while the detail view analyses: the
notice, the diagnostic label and the export report now say "analyses only as plain HTTP", and
"Because" no longer calls item 3 added analysis. The review content now lives in this ADR.

## Consequences
SPEC §12 "Secrets are redacted by default in the UI and in exports" holds. Amendments A3, A4 and
A7 stay "partly implemented".

## Revisit when
A user asks to export original values, or form-heavy captures become the main use.
