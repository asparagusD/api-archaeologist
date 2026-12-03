# Pre-publication audit (C11.6b)

Date: 2026-12-03. Scope: the whole git history, not only `HEAD`: every ref (`main`,
`chunk/C11-release` and the 10 remote chunk branches), 213 commits, 4,557 file versions, every
commit message, and what GitHub shows next to the code (pull requests, issues, Actions). This
file names what was found and where; it never repeats the personal data itself.

Verdict: **not ready to make public as it is.** Nothing secret was found, but three findings
need the owner's decision first (P1–P3); two of them can only be fixed by rewriting history.

Owner's decision (2026-12-03): the exposure in P1 and P2 is accepted, history is not
rewritten, and the repository was made public. P3 and P4 were fixed beforehand.

Owner's decision, later the same day (C11.9): keep the repository **private**; it was set back
to private on 2026-12-03 (no forks, stars or watchers at the time). History is still not
rewritten, so the email (P1) and the P2 screenshots stay in old commits and PR refs, now visible
to collaborators only. Making it public again reopens P1 and P2 unless history is rewritten first
(see below).

Removed from `main` on 2026-12-03 (C11.7c), at the owner's request: all five P2 screenshots.
They remain in earlier commits, the `v0.1.0` tag and GitHub's pull-request refs; only a history
rewrite (below) takes them out of those.

## Method

| Check | How | Result |
|---|---|---|
| Secrets in text | Own regex scan over every text blob and commit message (no third-party scanner installed; none downloaded): AWS, GitHub, OpenAI/Anthropic, Slack, Google, Stripe, npm, Context7, Hugging Face and GitLab tokens, private keys and certificates, JWTs, `password/secret/token = "…"` | Only test values: `CANARY-*` strings, a synthetic `sk_live_CANARY…` key and one hand-made JWT in tests and fixtures |
| Risky file names | Every path ever committed (2,989) | No `.env`, key, credential, log, dump or `settings.local` file. `.mcp.json`: every version read, no key or header |
| Local paths and names | Windows and MSYS user paths, drive letters, the machine and account names | None in any text file. The design prototypes use the placeholder `C:\Users\you` |
| Emails and IPs | Every address in text; every IPv4 outside private ranges | Emails: fictional examples (`*.test`, `*.example`, sample names in vendored skills). IPs: 3 Microsoft server addresses recorded in the WebView2 connection tests (TEST_REPORT, THREAT_MODEL, one commit message) |
| HAR fixtures | Every `.har` ever committed (8) | Only reserved names (`*.test`, `example.com`) |
| Images | All 432 project image versions extracted from history and looked at (contact sheets; the 30 desktop captures one by one); PNG/JPEG text metadata | See P2; no image metadata found |
| Commit identities | Author and committer of every commit | See P1 |
| GitHub | PR titles, bodies and comments (11 PRs); issues (0); releases (0); Actions secrets (0) and artifacts (0) | Clean. 158 Actions runs on GitHub-hosted runners; their logs become public with the repo |

## Findings

### P1. A personal email address in commit metadata (high)

202 of 213 commits carry the owner's personal email address as author and committer. The other
11 are the GitHub merge commits, which carry the account's noreply address and its display name
(already public on the GitHub profile). Fix: rewrite authors to the noreply address
(`git filter-repo --mailmap`); every commit hash changes.

### P2. Screenshots of the owner's desktop (high, one file; low, three files)

- `design/shots/desktop/c7-4-overwrite-question.png` (removed from `HEAD` in C11.7c): a Windows Save dialog
  showing the Windows user name inside a temp path, the OneDrive account entry and a listing of
  the Documents folder. Fix: delete it from every commit; if the evidence is needed, retake it
  with a neutral folder.
- Low risk, the owner's call: `c8-5-custom-bar-maximized.png` shows the Windows taskbar
  (pinned apps, weather without a place, date and time); `c9-9-export-stopped.png` shows edges
  of the Claude app behind the window (a tool summary and model name); `c9-9-minimum-dark.png`
  and `-light.png` show unreadable fragments of other windows at the edge.

Every other image (design handoff, lab and harness shots, README screenshots, browser shots,
icons) shows only the app or its prototypes with synthetic data.

### P3. Third-party content without its licence text (medium; fixed in `HEAD`)

- `.claude/skills/` holds 10 vendored skills (MIT or Apache-2.0, listed in
  `docs/design/SKILL_NOTES.md`) and the impeccable agents in `.claude/agents/`. Only `stageshow`
  ships its `LICENSE`; the other 9 are redistributed without the notice both licences require.
- `design-taste-frontend` also ships 151 photos and images. Its own catalogue credits them
  under mixed terms (Unsplash Licence, CC0, CC BY and CC BY-SA in several versions), some of
  which need attribution with every copy.
- Fixed 2026-12-03 (owner's choice: add the licences): each vendored skill now carries the
  upstream `LICENSE` copied unchanged from its pinned commit, plus impeccable's `NOTICE.md` and
  the MIT licence of the platform references it derives from; `design-taste-frontend/NOTICE.md`
  points to the photo credit files (all 75 bundled photographs have an entry);
  `.claude/agents/NOTICE.md` covers the impeccable agents. web-design-guidelines' repo declares
  MIT in its README with no licence text; its `LICENSE` is the one of the bundled rules
  (`vercel-labs/web-interface-guidelines`) and its `NOTICE.md` says so. Older commits still
  lack these files; a history rewrite could add them or drop the skills from old commits.

### P4. Other points before going public (low)

- Fixed 2026-12-03: the repository had no `LICENSE`; it is now MIT (ADR-0041), taking effect
  when the owner publishes. Whether an employer agreement covers the code is the owner's to check.
- Fixed 2026-12-03: `src-tauri/icons/` and `public/favicon.png` were the default Tauri logo;
  `npm run icons` now draws them from the app's own section mark. Older commits still hold the
  Tauri logo, which Tauri ships with its scaffold under its own licence.
- The 3 Microsoft IP addresses are public servers, not the owner's; keeping them is fine.

## Rewriting history on GitHub

GitHub keeps `refs/pull/1` to `refs/pull/11` (one per merged PR) and they cannot be
force-pushed. After a rewrite pushed to this repository, the old commits, with the email and the
screenshot, would stay reachable through those refs once the repository is public. Two ways out:

1. **Recommended:** rewrite a fresh clone, push it to a **new** repository and make that one
   public; keep this one private (or delete it once the new one is checked). Old PRs and
   Actions logs stay behind.
2. Rewrite and force-push here, then ask GitHub Support to remove the cached views and pull
   refs before changing the visibility.

Either way: one rewrite covering P1, P2 and (if chosen) P3; then `npm run verify`, `npm run
e2e` and this audit's scans again on the result; `CLAUDE.md`'s "never rewrite pushed history"
gets this one recorded exception.

## Decisions for the owner

1. Rewrite history (P1, P2) and where to publish it (new repository or this one).
2. Which of the low-risk screenshots in P2 to drop as well.
3. Vendored skills (P3): licences added in `HEAD`; whether a rewrite also fixes old commits.
4. The project's licence (P4): MIT chosen in ADR-0041; the employer-agreement question is yours.
5. Whether to make the repository public.
