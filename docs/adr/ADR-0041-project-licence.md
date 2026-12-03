# ADR-0041 The project is under the MIT licence

Status: accepted, 2026-12-03 (C11.6b, PUBLICATION_AUDIT P4). Takes effect when the owner
publishes the repository or a release; until then the repository stays private.

## Context
Which licence should the project's own code and documentation carry before the repository is
made public? Facts, checked: every shipped dependency allows binary distribution with notice
(THIRD_PARTY_NOTICES: npm MIT/ISC, 177 Rust crates permissive or MPL-2.0 file-level and
unmodified, fonts OFL); no GPL-family licence. The vendored skills carry their own MIT or
Apache-2.0 files. Tauri CLI 2.12.5's schema has `bundle.license`, `bundle.copyright` and
`bundle.licenseFile` (the last adds a licence page to the installer). Not checked: whether
the owner has an employer agreement covering this code; only the owner can answer it.

## Options
A. MIT. B. Apache-2.0. C. MIT OR Apache-2.0 (the Tauri and Rust convention). D. No licence:
source visible, all rights reserved.

## Decision
A. `LICENSE` is the unmodified MIT text, "Copyright (c) 2026 asparagusD
(https://github.com/asparagusD)"; the same text ships in `public/licenses/`; `package.json`
(still `private`), `Cargo.toml` and `bundle.license` say MIT, `bundle.copyright` names the
holder; no `licenseFile`, so installing needs no acceptance. The README's Licence section says
what MIT covers and what keeps its own terms. The licence never appears in an export.

## Because
One author, no contributors, value in the TypeScript engine where MIT is the norm; the simplest
terms to comply with; compatible with every shipped dependency. The handle, not a legal name,
keeps personal data out (audit P1). D contradicts the README's promise and leaves nobody free
to reuse the code.

## What the second opinion argued and how you answered it
Agree with changes. One root licence cannot cover the vendored photos, brand artwork and fonts:
answered with the README section and an untouched `LICENSE` that licence detection can read.
MIT has no patent grant; C adds it for two files: kept as the alternative, see below. Package
metadata would read UNLICENSED and the app shipped without its own licence: both fixed. An
export must never claim the app's licence: tested. The holder must match the author identity
after the history rewrite: noted below.

## Consequences
Tests in `tests/config/licence.test.ts` keep the text, the shipped copy, the three manifests
and the export code in line. If the P1 rewrite uses another author name, the copyright line
follows it.

## Revisit when
The first outside contribution, or a request to reuse code as a Rust or Tauri crate: then move
to MIT OR Apache-2.0 (C) in a new ADR.
