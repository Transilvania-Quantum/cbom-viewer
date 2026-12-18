The visual system for Transilvania Quantum's post-quantum tools: the CBOM explorer, and the inventory, migration-planning and reporting tools that follow it. It is a sibling of the transilvania-quantum.com theme ("Navy Institutional"), not a copy. The website is a supervisory briefing. The tools are the instrument behind the briefing. They need to be dense, exact and traceable, and calm enough to put on a boardroom screen in front of a CISO.

**Serif speaks, sans works, mono proves.**

## What carries over from the website, and what changes

Carries over: the navy shell around a light body, Source Serif 4 / Source Sans 3 / JetBrains Mono, steel blue as the one interaction accent, hairline rules instead of shadows, small square-ish radii, strong left alignment, the regulatory timeline as the shared signature device, and no alarm styling.

Changes, deliberately:

- **A posture scale.** The website allows one semantic colour per view and no red. An inventory tool cannot work that way: users must tell five states apart across a thousand rows. The tools add the five `posture-*` families. They are muted, and each one is backed by a glyph and a fixed word taken from NIST's own vocabulary.
- **Density.** UI body is 13px (`body`), not 16px. Spacing is on a 4px step (`space-1`…`space-7`). Rows are 32px (`row-h`).
- **Mono is first-class.** On the website it is a spice. In the tools, every cryptographic identifier is mono (`mono`), because these identifiers are the evidence.
- **Two themes.** `light` (Paper) is the default, for client sessions, screen-share and exports. `dark` (Console) is for long analyst sessions. Both keep the navy shell.
- **Serif is reserved for figures and titles.** Panel headings are sans (`heading`). The serif marks findings: KPI figures (`figure-xl`), timeline dates (`figure-md`), report titles (`report-title`) and the tool name (`tool-title`).
- **Primary buttons in Paper use white text** on `accent-fill` (#2A5F8F). The website's rule of Navy 900 on steel blue applies only to the lighter #5B8DB8 fill, which Console uses. Navy text on the darker Paper fill would fail contrast.

## Content fundamentals

- The voice is calibrated, not alarmist. Name the mechanism, the authority and the date, not the fear. Write "ECDHE P-256 key exchange — quantum-vulnerable; NIST deprecates it after 2030. TQ recommends migrating by 2027", not "Critical quantum threat!".
- Never overstate. Use NIST's terms (disallowed, deprecated, approved) for what NIST has decided, and say "TQ recommends" for TQ's own judgements. Symmetric and hash algorithms that NIST keeps approved are never presented as a quantum problem.
- Words not used in TQ's own voice: critical, danger, alert, threat, attack, urgent. Quoting a regulation's or standard's own term is allowed, in its own words: DORA's "critical or important functions", a standard's "attack". No exclamation marks. No emoji.
- Posture labels are fixed strings, in the order the tools show them:
  - EN: Not assessed · Disallowed · Quantum-vulnerable · Hybrid · Quantum-safe
  - RO: Neevaluat · Interzis · Vulnerabil cuantic · Hibrid · Rezistent cuantic

  Never paraphrase them.
- Use sentence case everywhere. Uppercase appears only through the `label` style (CSS `text-transform`), never typed in caps.
- Algorithm names are written exactly as the standard writes them, in mono: `ML-KEM-768`, `SLH-DSA-SHA2-128s`, `secp256r1`, `TLS_AES_256_GCM_SHA384`. Cite regulation the same way: `RTS 2024/1774`, `OUG 155/2024`, `NIST IR 8547`.
- Every number has a context line that says what it means. Every date and every verdict has a source (EvidenceRef).
- Tools are bilingual. Number and date formats follow the report language: EN `1,284 · 31 Dec 2026`, RO `1.284 · 31 dec. 2026`. Source Sans 3 covers ș ț ă î â. Never use cedilla forms (ş ţ).
- Evidence names roles, not people ("Head of PKI, interview 12 Dec").
- No countdowns ("T−13 days", ticking clocks) anywhere. A date is shown as a date.

## Colour

- Frame every tool in `shell` (app bar) and `shell-raised` (timeline rail). Text there is `on-shell` and `on-shell-muted`. Put the white logo only on the shell.
- The workspace is `ground`. Content sits in `panel` with a `line` hairline border. `panel-alt` is for table headers, zebra rows and hover.
- Text: `ink` for headings, figures and first-column identifiers. `ink-2` for body and cells. `ink-muted` for captions, column headers and metadata. All three pass 4.5:1 on `panel`, `panel-alt` and `ground` in both themes.
- Interaction uses only `accent`: links, selection, focus, active tab. Selected rows and chips use `accent-soft`. Primary buttons use `accent-fill` with `on-accent` text. Allow one primary per view.
- Focus is a solid 2px `focus` ring, offset 2px, at least 3:1 on every ground. Inside the shell, use `focus-on-shell`.
- Control borders (inputs, quiet buttons, chips) use `line-strong` (3:1 or more). Structural rules use `line`.
- `error` is only for form validation and failed imports. It never appears in data.

## Posture: the core semantic

Posture is the one place the tools make a security claim, so it follows NIST's published decisions: NIST IR 8547 (final, October 2026) for quantum-vulnerable public-key algorithms and SP 800-131A for disallowed ones.

Each posture has three tokens: `posture-<p>` (bar fills and glyphs on `panel`), `posture-<p>-soft` (chip and row ground) and `posture-<p>-ink` (label text, and glyphs inside a chip).

| key | label | glyph | members |
|---|---|---|---|
| `unknown` | Not assessed | dashed ring | unparsed, proprietary, parameters missing |
| `disallowed` | Disallowed | filled square | SP 800-131A disallowed today: MD5, SHA-1 signatures, DES/3DES, RC4, RSA/DH/DSA < 2048, ECC < 224. After 2030 also 112-bit symmetric |
| `vulnerable` | Quantum-vulnerable | filled diamond | RSA, DSA, DH, ECDH, ECDSA, EdDSA, MQV at any key size (NIST: deprecated after 2030, disallowed after 2035) |
| `hybrid` | Hybrid | half-filled circle | X25519MLKEM768, SecP256r1MLKEM768, composite ML-DSA signatures |
| `safe` | Quantum-safe | filled circle | ML-KEM, ML-DSA, SLH-DSA, LMS/HSS, XMSS at every parameter set; AES-128/192/256, SHA-2, SHA-3, SHAKE, HMAC, Ascon |

- **The glyph's shape carries meaning on its own:** angular means action is needed, round means no quantum action is needed. Glyphs are 12px inline SVG (10px inside AlgoTokens), never CSS shapes or icon-font characters.
- **The canonical order is Not assessed first, then Disallowed → Quantum-vulnerable → Hybrid → Quantum-safe.** Not assessed leads because coverage comes first: discovery is often the largest piece of work, and nothing else is known about an asset until it is parsed. In bars it is set apart by a 4px gap. Use this order in bars, legends, filters and default sort.
- **The palette has measured properties, not claims.** Every posture fill is at least 3:1 on `panel` in both themes. Along the bar, adjacent fills alternate dark and light: at least 2:1 between neighbours in both themes, and 2:1 between Not assessed and Disallowed. Every `-ink` is at least 4.5:1 on its soft ground and on `panel`. The bar therefore still separates in greyscale print, and the legend (glyph, word, count) is always shown anyway.
- **Policy flags are not postures.** A client may adopt a stricter policy than NIST: CNSA 2.0, BSI TR-02102 or an internal standard. Assets that are Quantum-safe but below that policy (ML-KEM-768 or AES-128 under CNSA 2.0) keep their posture and get an outlined `.tq-policy` flag ("Below CNSA 2.0" / „Sub nivelul CNSA 2.0") in neutral `policy` ink. Show flags only when the engagement has a declared policy.
- **Posture is evaluated against a reference date:** today's local calendar day, or the report date as a plain `YYYY-MM-DD` string (see TimelineRail for the rule; never derive it with `toISOString()`). When 2031 arrives, 112-bit symmetric moves to Disallowed. When 2036 arrives, Quantum-vulnerable becomes Disallowed. Tools compute this from the date; it is not stored.
- Posture colours never paint buttons, links, selection, KPI figures, graph edges or the shell.

### Assigning posture from a CycloneDX 1.6 CBOM

Classify by **algorithm family plus parameter set**, never by security level alone.

1. Identify the algorithm from `name`, `oid`, `cryptoProperties.algorithmProperties.primitive`, `parameterSetIdentifier` and `curve`, matched against TQ's classification table. No match, or a required parameter missing (an RSA key without a size), gives `unknown`.
2. **Hybrids first.** A hybrid named group, `primitive: combiner` or a composite signature is `hybrid`, judged on its post-quantum component alone: the classical half does not pull it down, even when that half is not NIST-approved (X25519 in X25519MLKEM768). If the post-quantum component is missing or unidentified, the result is `unknown`.
3. If SP 800-131A disallows it at the reference date, it is `disallowed`, whatever else is true.
4. If it is classical public-key (RSA, DSA, DH, ECDH, ECDSA, EdDSA, MQV), it is `vulnerable`.
5. If it is a NIST PQC standard (ML-KEM, ML-DSA, SLH-DSA, LMS/HSS, XMSS), or an approved symmetric or hash algorithm, it is `safe` at every parameter set. That includes ML-KEM-512 (category 1) and ML-DSA-44 (category 2).
6. `nistQuantumSecurityLevel` only refines the result. It drives policy flags (CNSA 2.0 wants ML-KEM-1024, ML-DSA-87, AES-256, SHA-384+). A level that contradicts the family table is reported as a data-quality finding, and the table wins.

Missing data is never `safe`.

## Data visualisation

- Counts and density use the single-hue ramp `seq-1`…`seq-5`. Neighbouring steps differ by about 1.35–1.9:1, which is enough to read shape, not exact values: always print the count on the cell or in a tooltip. **Zero is a different kind of cell:** `panel` with a `line` outline and a centred `·`, never `seq-1`. Numbers on cells use `on-seq-light` (steps 1–3) or `on-seq-dark` (steps 4–5).
- Charts get navy/slate structure (`ink-muted` axes, `line` gridlines), one emphasised series in `accent`, and the rest in `seq-2`/`seq-3`. Use posture colours only when the series *is* a posture.
- No donuts, gauges, 3D, gradients or glow. Prefer stacked bars (PostureBar), small multiples, heat grids, and the layered DependencyGraph.

## Type

- Load the Google families in the weights the system uses: Source Serif 4 500/600, Source Sans 3 400/600, JetBrains Mono 400 (`components/bundle.css` imports them).
- Styles: `figure-xl`, `figure-md`, `report-title`, `tool-title` (serif); `heading`, `body`, `body-strong`, `report-body`, `small`, `label` (sans); `mono`, `mono-sm` (mono).
- All numbers use tabular figures (`font-variant-numeric: tabular-nums`) so columns align.
- Cap prose (`report-body`) at 72 characters per line. Tables have no measure limit.

## Space, shape, layout

- Use the 4px steps: `space-2` inside chips and cells, `space-4` panel padding, `space-5` workspace gutter, `space-7` report margins.
- Radii: `radius-sm` (4px) on buttons, inputs, panels and graph nodes; `radius-xs` (2px) on tokens, chips and heat cells; `radius-0` on bars, rules and any single-sided border.
- Borders are `hairline` (1px). Status and timeline rules are `rule` (3px). No shadows and no gradients anywhere. Elevation is a `line` border plus a ground change. Popovers sit on `panel` with a `line-strong` border.
- Layout: app bar (`appbar-h`), then timeline rail (`rail-h`), then Tabs. Below them, a left filter column of 240px, the workspace, and the EvidenceDrawer (360px) on the right when something is selected. Everything is left-aligned, and nothing is centred except empty states.
- Motion is limited to 120ms opacity or colour changes on hover and selection. No entrances, no pulsing, no animated graph flow, no spinners or shimmer, and every transition stops under `prefers-reduced-motion`.

## Exports and print

- Reports export in Paper only, A4 portrait, with `space-7` margins. Cover: the shell-navy band with the white lockup, `report-title`, client, scope and scan date, then the TimelineRail evaluated at the report date.
- Posture glyphs, words and the lightness-alternating bar all survive greyscale printing.
- Every exported table keeps its EvidenceRef column. The CBOM itself always ships beside the report as CycloneDX JSON.

## Logo and iconography

- Logo files live in `assets/Logos/`. They are the brand's own files; never redraw, recolour (beyond the black/white pair), outline or put the mark in a badge.
  - `tq-mark-white.png`: the shell (app bar, report cover band), 24px tall in tools. Only on `shell`, `shell-raised` or Console `ground`.
  - `tq-mark-black.png`: Paper surfaces (report pages, printed exports), never on posture or accent fills.
  - `tq-lockup-black.png` / `tq-lockup-white.png`: mark plus wordmark, for report covers, title slides and export headers where the tool name doesn't appear. Minimum 120px wide.
  - In the app bar, use the mark plus "Transilvania Quantum" set in the serif (`.tq-wordmark`), not the lockup image: the tool name follows it and the line must align.
- Clear space around the mark is at least 40% of its height. Never below 24px tall on screen.
- Icons are 16px line icons with a 1.5px stroke, monochrome, in the surrounding text colour. Use them only where a label alone would be ambiguous. Posture glyphs are their own SVG set and are never replaced by icons.
- No stock photography, padlocks, hooded figures or quantum sparkle.

## Using this system

Load `project/tokens.css` (themes switch on `<html data-theme="light|dark">`), then `project/components/bundle.css`. Components are plain HTML/SVG with `tq-` classes. Each folder under `components/` has a guideline and a live preview to copy from:

- **Layout:** AppShell, Tabs, EvidenceDrawer, EmptyState
- **Regulatory:** TimelineRail
- **Posture:** PostureBadge, PostureBar
- **Data:** AlgoToken, EvidenceRef, KpiFigure, FindingsTable, HeatGrid, DependencyGraph
- **Actions:** Button, FilterChip, SearchInput
