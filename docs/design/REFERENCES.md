# Design references: Stratum

Researched for CD1.0 on 2026-12-02. Every item gives the link, the principle we take and what
we will not copy. **Principles only:** no asset, logo, layout, icon, colour value or text from
any source enters the product. Study screenshots live in `design/references/` (git-ignored,
never shipped). Claims about a source are marked **Checked** (with how) or **Not checked**;
anything unmarked is our own reading of the page and is labelled as such.

Extended in C8.1 (2026-12-02, web search and page reads; no design-reference MCP server is
connected, `docs/MCP.md`): Proxyman added; Zed, HTTPie, HTTP Toolkit, pottery sections, map
legends, Emil Kowalski and Rauno Freiberg checked against their pages where reachable. Where
the handoff (`design/HANDOFF_SUMMARY.md`) already fixes a value, it wins over any reading here,
and over DIRECTION.md's CD1.1 notes (corner marks are ink 2, the Key toggles with Ctrl L).

## a. Developer tools with real craft

### Linear: the design reset and the LCH theme work
- Link: <https://linear.app/now/how-we-redesigned-the-linear-ui>
- Take: build themes in a perceptual colour space (Linear moved to LCH) so equal lightness
  steps *look* equal; surface elevation (background, panel, dialog) is a lightness ladder,
  not a set of unrelated greys. Reduce chrome so content carries the contrast.
- Checked: the LCH move is stated in the linked post (web-search summary, 2026-12-02; the
  post was not read in full).
- Will not copy: Linear's palette, its typeface choice, its sidebar layout or its purple accent.

### Zed
- Link: <https://zed.dev>
- Take: speed is a visible quality. A dense, keyboard-first surface where panes are split by
  hairlines, not boxes; monospace for code and values, proportional type for prose.
- Not checked: the type split is our reading of the site screenshot, not a documented Zed rule.
- Partly checked (C8.1, <https://zed.dev/docs/configuring-zed>): the default buffer font
  `.ZedMono` is an alias for Lilex (read); the default UI font `.ZedSans` is based on IBM Plex
  and ships with the app (from a summary of the page, not read word for word). Take: a dense, keyboard-first tool that ships its own Plex-based UI face
  instead of the system font. That supports our bundled IBM Plex Sans (handoff, Fonts).
- Will not copy: the editor layout, its themes or its marketing illustrations.

### Raycast
- Link: <https://www.raycast.com>
- Take: an action used many times a day opens with no animation, and shortcuts are shown
  where the eye already is (Stratum: `kbd` hints in buttons and fields). Raycast's single
  command surface is **not** adopted: v1 has no command palette; Ctrl K focuses the search.
- Not checked against Raycast: "no open/close animation" is secondhand, from Emil Kowalski's
  essay (section c).
- Will not copy: the launcher window shape, the gradient marketing art or its icon set.

### Yaak (Tauri + React desktop API client)
- Link: <https://yaak.app> · source <https://github.com/mountain-loop/yaak>
- Take: the domain's density conventions done calmly: method as a short monospace tag before
  the path, status code as a coloured monospace number at the row's end, a one-line summary
  of the pattern `<status> · <time> · <size>`. Local-first and no telemetry, stated plainly.
- Checked: method tag and status column seen on the yaak.app screenshot; "no telemetry" is
  stated in the project README (web search, 2026-12-02).
- Will not copy: its sidebar tree, colours, mascot or the request-editor layout. We never
  send a request, so nothing of its "send" affordance applies (CLAUDE.md constraint 3).

### HTTPie Desktop
- Link: <https://httpie.io/desktop>
- Take: a friendly, readable request/response pair where whitespace, not borders, separates
  regions; offline use without an account.
- Checked (C8.1): the brief calls it Tauri-based, but two third-party write-ups (dev.to
  "HTTPie for web and desktop", Softpedia) say Electron, and the README at
  <https://github.com/httpie/desktop> names no framework. Treat it as **not** a Tauri
  reference: we study its interface only, and Yaak stays our one Tauri + React comparison.
- Will not copy: its branding, colours or the request builder.

### Chrome DevTools Network panel (the domain's conventions)
- Link: <https://developer.chrome.com/docs/devtools/network/reference>
- Take: the conventions users already read fluently: a sortable table of requests, status
  column, numeric columns right-aligned, a detail pane with Headers / Payload / Response tabs.
  Matching these saves our users a learning step. Its field filter grammar (`method:`,
  `mime-type:`) is not adopted: SPEC Feature 3 defines search plus method and host filters.
- Will not copy: the waterfall (we show structure, not timing), its colours, its icons,
  "Edit and resend" (we never replay a request), or "Copy as cURL / fetch" (it would carry
  raw secrets out of the worker; CLAUDE.md constraints 3 and 4).

### HTTP Toolkit
- Link: <https://httptoolkit.com>
- Take: a request list in which each row states method, status, origin and path in fixed
  columns, and the detail view explains headers instead of only listing them.
- Checked (C8.1, <https://httptoolkit.com/docs/getting-started/inspecting/>): the list shows
  method, URL, source and status in arrival order; the detail pane has collapsible request,
  response and body sections; standard headers and methods carry an expandable short
  explanation linking to MDN. Take: in the Evidence list, entries keep arrival order (our find
  number is exactly that); the endpoint list keeps SPEC Feature 3's default sort, request count
  descending. Inline header explanations are **not** adopted: generic text beside captured
  data is not observed evidence (CLAUDE.md constraint 1) and would need a SPEC amendment.
- Will not copy: interception, rules or mocking features; MDN links; its colour-coded rows;
  its look or its texts.

### Proxyman
- Link: <https://proxyman.com>; columns tip
  <https://proxyman.com/posts/2022-06-18-Tips-Manage-custom-columns-on-the-main-table-view>
- Take: in a dense request table, column headers are named, real controls (sort by count is
  one). Not adopted for v1: showing, hiding and reordering columns from a header context menu
  (the handoff has no context menus in v1), persisted layout (not specified), and a
  field-addressed filter grammar (SPEC Feature 3 defines search plus method and host filters).
- Checked (web-search summaries of Proxyman's own posts and changelog, not read in full,
  2026-12-02): default Method and Status columns, header context menu to show and hide them,
  persisted column state.
- Not checked: the current menu paths (the posts are from 2021–2022).
- Will not copy: its macOS styling, colour tags, icons or any capture or replay feature.

## b. Archaeological and cartographic drawing

### Pottery drawing: profile, section, reconstruction
- Links: CIfA, *Introduction to Drawing Archaeological Pottery* (2017)
  <https://archaeologists.net/sites/default/files/2025-09/CIfA-Introduction-Drawing-Archaeological-Pottery_2017.pdf>;
  Orton & Hughes, *Pottery in Archaeology*, chapter "Illustration"
  <https://www.cambridge.org/core/books/pottery-in-archaeology/illustration/029B89076D6F7585A744383E05AE37FE>
- Take: one drawing carries two kinds of truth side by side. The surviving part is drawn in
  solid line; the reconstructed profile is a dashed line where only parts survive; the cut
  section is filled. Publications should carry a key that states the convention. This is the
  origin of two of our four line styles: solid = observed, dashed = inferred.
- Checked (via web-search summaries, not read in full): dashed reconstructed profile in the
  CIfA paper; the need for clear keys in archaeological publications.
- Not checked: no source we read fixes one hatching pattern for sections; our "hatched =
  withheld" is our own extension, and the key in the app must say so.
- Checked (C8.1, web search over the CIfA paper and teaching sources): the cut section is
  usually filled solid black, sometimes left as an outline, and which side it sits on varies
  by school. So a solid **fill** in pottery means "the cut", not "observed"; we take only the
  solid and dashed **lines**. Rule for Stratum: fills never carry line-grammar meaning (the
  pie wedge is a proportion, always with its k/n text; progress, status swatches, checkboxes,
  the open Key toggle and the app mark's base are plain fills), and the hatch stays reserved
  for withheld values, always with `[REDACTED]`.
- Will not copy: any published drawing, plate layout or figure.

### Pie symbols for how much survives (EVE)
- Links: Estimated Vessel Equivalents, <https://epress.nus.edu.sg/sitereports/scc/text/eve>;
  Orton, rim-chart method (cited there)
- Take: a small proportional sign beside the drawing says how much of the vessel is present
  (a rim fraction), so the reader weighs the reconstruction. We take the idea of a quiet
  support sign next to a claim, but only where a real whole exists: "k of n samples", where
  n is the samples the inference read (at most the 100-sample cap, SYSTEM.md), not all entries
  of the endpoint. A bare count has no whole, so it is shown as
  a number with no fraction glyph (a pie would imply a completeness the capture does not
  show; CLAUDE.md constraint 1).
- Will not copy: rim-chart graphics or any glyph design from a publication.

### Stratigraphic sections and the Harris matrix
- Links: <https://en.wikipedia.org/wiki/Harris_matrix>; E. C. Harris, *Principles of
  Archaeological Stratigraphy* (Academic Press, 2nd ed. 1989)
  <https://shop.elsevier.com/books/principles-of-archaeological-stratigraphy/harris/978-0-12-326651-4>
- Take: show *relationships and order*, not arbitrary measures; each unit is a box with its
  number, linked by lines to what lies directly above and below. A loop in the matrix signals
  a recording error, so the structure itself exposes mistakes. For us: origin → endpoint →
  path parameter as a strict hierarchy; a conflict is shown, never silently merged.
- Will not copy: any matrix diagram or section drawing.

### Context sheets and find numbers (single-context recording)
- Links: <https://en.wikipedia.org/wiki/Single_context_recording>; Historic England,
  *Archaeological Recording Manual* (2018)
  <https://historicengland.org.uk/content/docs/research/historic-england-archaeological-recording-manual-2018>;
  MoLAS *Archaeological Site Manual* (3rd ed., 1994, ISBN 0-904818-40-3)
- Take: one standard sheet per unit, same fields in the same place every time, each fact
  traceable to a number. Our find number (an entry's 1-based position) appears beside every
  claim, in the same slot, set in tabular monospace.
- Will not copy: sheet layouts, field labels or forms.

### Soil colour charts (Munsell notation)
- Links: USGS, Munsell code reference <https://pubs.usgs.gov/of/2006/1195/htmldocs/munsellcode.htm>;
  UGA, Munsell colour system <https://soils.uga.edu/soils-hydrology/munsell-color-system/>
- Take: colour named by three independent axes (hue, value, chroma) so a reading is
  reproducible, and earth colours are graded, low-chroma families. For us: tokens defined
  by lightness and chroma steps (pairs with Linear's LCH lesson); a muted earth ground with
  colour kept for meaning.
- Will not copy: chart pages, chip values or the Munsell trademark.

### Map legends
- Links: USGS, *Topographic Map Symbols*
  <https://pubs.usgs.gov/gip/TopographicMapSymbols/topomapsymbols.pdf>
- Take: every symbol on the map is in the legend, and the legend is always reachable; line
  style (solid, dashed, dotted) carries meaning on its own, so it survives without colour.
  For us: a permanent, compact legend for the line grammar and evidence levels; the dotted
  line for "uncertain" takes the map habit of a dotted line for an approximate or
  unconfirmed feature (our reading, not checked against a specific USGS symbol).
- Checked (C8.1, partly): legend text quoted in search results lists "Approximate or
  indefinite" contour variants and "Location approximate" and "Location doubtful" for survey
  lines, so the legend does give "not sure" its own line variant. Not checked: which
  variant is dashed and which is dotted. The USGS PDF refused automated reads (HTTP 403), and
  `https://www.usgs.gov/ngp-standards-and-specifications/us-topo-map-symbol-guide` is the
  page to read by hand.
- Will not copy: any USGS symbol or sheet design.

## c. Craft in objects and motion

### Braun and Dieter Rams
- Link: Vitsœ, *Good design* <https://vitsoe.com/us/about/good-design>
- Take: good design is honest and understandable (both in the ten principles; checked on
  the Vitsœ page via web search). From the products themselves, our reading, not checked
  against a source: labels sit next to the control they name, in small, even type.
- Will not copy: any product form, colourway, or the text of the ten principles.

### Teenage Engineering OP-1 field
- Link: <https://teenage.engineering/products/op-1>
- Take: a grid of controls where each key carries one simple line glyph, and colour is
  spent sparingly (on the product page the record key is the red one; the device's encoders
  are coloured too).
- Not checked: any rule behind the colour use; this is our reading of the product page.
- Will not copy: glyphs, the grid, the display graphics or the product imagery.

### Emil Kowalski: writing on interface animation
- Links: <https://emilkowal.ski/ui/great-animations>,
  <https://emilkowal.ski/ui/good-vs-great-animations>
- Take: an animation needs a purpose, is fast, interruptible and accessible; easing matters
  most (strong ease-out for entering); frequent and keyboard-started actions get no motion.
- Checked (C8.1, <https://emilkowal.ski/ui/you-dont-need-animations>, read in full): name the
  purpose before building (explain, keep spatial continuity, make a press feel answered);
  delight only where it is rarely seen; something opened many times a day does not animate
  (Raycast); keyboard-started actions never animate; UI motion under about 300 ms (a 180 ms
  dropdown feels quicker than 400 ms); tooltips keep a short first delay, then neighbours open
  instantly with no animation. Stratum's handoff values (140/180/120 ms, tooltip 400 ms then
  instant) sit inside these rules; the 400–560 ms signature motions are rare, skippable
  sequences (import, reconstruction), the essay's "rarely seen" case.
- Will not copy: demo components, code or text.

### Rauno Freiberg: *Invisible Details of Interaction Design*
- Link: <https://rauno.me/craft/interaction-design>
- Take: interactions should borrow from physical objects; motion keeps momentum and can be
  interrupted; the details users never notice are what makes a tool feel right.
- Checked (C8.1, page read; the second half only in summary): light actions may fire during
  a gesture, destructive ones wait for its end; feedback starts at once and animates only
  past a threshold; a thrown object keeps its velocity; a reversing gesture must be able to
  interrupt a transition in progress; command menus, app switchers and context menus are
  better without motion; where a view emerges from tells the user what it belongs to. For
  us: the press answers on pointer-down; the tooltip, popover and selection come out of their
  trigger; Ctrl K and Ctrl L never animate. The reveal hold (600 ms, release drains at once)
  is only an analogy to "destructive waits": a reveal is a disclosure, held because showing a
  secret must be a deliberate act (SPEC §5.3).
- Will not copy: demos, code or text.

## Ten design principles for API Archaeologist

1. **The line tells the truth.** Solid = observed, dashed = inferred, hatched = withheld,
   dotted = uncertain; never decoration. *Solid and dashed: pottery drawing (b); dotted: our
   reading of map legends (b), not checked against a symbol; hatched = withheld: our own
   extension, stated in the key.*
2. **Every drawing has its key.** The line-grammar and evidence legend is always one step
   away, and style carries meaning without colour. *Map legends (b), CIfA key rule (b).*
3. **Every fact carries its find number.** Same slot, same tabular figures, wherever it is
   shown; where the window is too narrow (1024 wide), it stays reachable through Evidence and
   Jump to №. *Context sheets (b).*
4. **Show how much survives.** A claim shows its support so the reader can weigh it: "k of
   n samples" with a pie only where n is a real whole, otherwise the bare count.
   *EVE pie symbols (b).*
5. **Relationships, not decoration.** Structure is shown as order and containment (origin,
   endpoint, parameter); conflicts are visible, never merged away. *Harris matrix (b).*
6. **Earth ground, colour for meaning.** Hand-picked low-chroma earth tokens (handoff), with
   contrast computed rather than eyeballed (SYSTEM.md); colour spent on focus, selection,
   status and the one primary action. Body
   text at least 4.5:1, line-grammar strokes and focus rings at least 3:1 against their
   ground, in both themes. *Munsell (b), Linear LCH (a), Teenage Engineering (c).*
7. **Speak the network panel's language.** Method tag, path, status code, right-aligned
   numbers and Headers / Payload / Response, where users expect them.
   *Chrome DevTools, Yaak, HTTP Toolkit (a).*
8. **Keyboard-complete, no motion on frequent actions.** Every action by keyboard; shortcuts
   shown in place; anything repeated many times a day appears instantly. *Raycast, Zed (a);
   Emil Kowalski (c).*
9. **Motion only explains.** Ease-out to enter and respond, ease-in-out to travel; micro
   140 ms, short 180 in / 120 out, selection travel 260 ms; rare signature sequences
   400–560 ms per layer, at most 1,200 ms, skipped by any key; interruptible, with a
   reduced-motion variant that keeps the meaning without movement. *Handoff, Motion; Emil
   Kowalski (under about 300 ms for UI), Rauno Freiberg (c).*
10. **Label beside the control, honestly.** Every control has a visible text label (or a
    tooltip plus accessible name for icon-only toolbar buttons) placed next to it; labels
    name what the control does to the capture, never more. *Braun / Rams (c); the
    "never more" half is CLAUDE.md constraint 1.*
