# ADR-0002 How files get in and out

Status: accepted, 2026-12-01 (C1.4). Decision D2. Extended by ADR-0032 (export dialog).

## Context
How does a HAR enter the app and an export leave it? Feature 1 wants a picker and drop;
Feature 8 writes only where the user chooses; THREAT_MODEL T14 asks what an injected script could
do. Facts (all checked, context7): Tauri's `dragDropEnabled` defaults to true and gives only
paths, and must be off for HTML5 drop on Windows (tauri.app config); the dialog plugin's `save()`
adds the chosen path to the fs scope for the rest of the run, and its own doc comment advises a
dedicated command "when security is more important" (plugins-workspace v2); `fs:allow-write-file`
enables `write_file` with no pre-configured scope; the dialog's Rust side builds the dialog with
`dialog.file()...blocking_save_file()`; plugin commands are blocked unless granted. Not checked:
whether app commands need an ACL entry in this Tauri version (checked in C2.2).

## Options
A. File API import; export via JS `save()` then fs `writeFile` (starting position).
B. Dialog `open()` + fs read for import. C. A Rust command for both.
D. File API import; export via one Rust command `save_export(suggestedName, filters, bytes)` that
   opens the dialog and writes in one call and never returns the path.

## Decision
D. Changed from the starting position on the export side; import is unchanged.

## Because
Privacy and security outrank simplicity: with A, the path stays writable from the page for the
whole run, so one script injection (T1) could rewrite it at will. D makes every write need a fresh
dialog, removes the fs plugin, and costs a few dozen lines of Rust that do file access only
(§3.1 allows that). B and C would give the shell read access to the disk, which nothing needs.

## What the second opinion argued and how you answered it
It agreed with changes and named D as the strongest alternative: adopted. Also adopted: window-
level `dragover`/`drop` `preventDefault` so a stray drop cannot navigate the page away; folders,
several files or non-file drops become diagnostics; `file.size` is checked before reading; the
default file name is a sanitised slug (T8); a cancelled dialog is a silent no-op.

## Consequences
- `src-tauri` gets one command and the dialog plugin; no fs plugin. C2.1, C2.2, C7.4.
- `src/platform/tauri.ts` calls `invoke('save_export', ...)` with raw bytes; the browser adapter
  keeps the Blob download (A10).
- THREAT_MODEL T14, ARCHITECTURE ports table and the capability test list change accordingly.

## Revisit when
Tauri offers a scoped one-shot save in a plugin, or C2.2 finds custom commands need wider grants.
