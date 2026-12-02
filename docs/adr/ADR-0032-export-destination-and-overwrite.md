# ADR-0032 Export destination and overwrite in the export dialog

Status: accepted, 2026-12-02 (C9.8). Extends ADR-0002.

## Context
How should the C9.8 export dialog choose where files go and handle a file that already exists?
The brief asks for the destination in the dialog and "overwrites ask first"; the handoff (S04a,
S04b, S04d) draws one folder field, "Open folder" and a retry. Facts: `save_export` opens one
native Save dialog per file and never returns the path (ADR-0002); rfd 0.17.2, the locked
version under tauri-plugin-dialog, never sets options on the Windows save dialog (its source,
`win_cid/file_dialog/dialog_ffi.rs`, checked); Microsoft documents FOS_OVERWRITEPROMPT as "a
default value for the Save dialog" (learn.microsoft.com, FILEOPENDIALOGOPTIONS, checked).

## Options
A. Keep ADR-0002: one native Save dialog per file, which asks before replacing; the dialog
   states the destination in words. B. A folder picked once and kept in Rust state, writes into
   it with an app-level "replace?" flag. B′. One call that picks a folder, writes with
   create-new and asks in a native message dialog, keeping no state. C. A without any
   destination text.

## Decision
A, with the second opinion's changes (below).

## Because
Privacy and security outrank polish: B leaves a folder writable from the page for the run, and
its replace flag is set by the page, so an injected script could rewrite files there (T14, the
reason ADR-0002 exists). B′ keeps ADR-0002's guarantee but adds a Rust command, a capability and a
native message dialog for a case (many origins at once) not yet seen; A is simplest and is
already the shipped path. C fails the brief.

## What the second opinion argued and how you answered it
It agreed with changes; its strongest alternative was B′, for exports of many origins (many
dialogs, files scattered, a cancel that skipped only one file). Adopted: a cancelled Save dialog
now stops the export and the rest are "not started", with Try again; the result says "saved
where you chose", never a name the user may have changed; failure copy never claims nothing was
overwritten (`std::fs::write` truncates first); browser outcomes say "handed to the browser".
It asked to verify the overwrite prompt: checked in the sources above, not yet in a running build.

## Consequences
- `saveThroughDialog` stops after a cancel. No Rust or capability change. Dropped from the
  handoff: the folder field, "Open folder" (no opener, untrusted-input rule 10), "Choose folder…".

## Revisit when
Multi-origin exports are common, or the desktop check finds no overwrite prompt: then B′.
