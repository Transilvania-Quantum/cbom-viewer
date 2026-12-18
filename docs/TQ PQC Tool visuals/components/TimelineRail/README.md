# TimelineRail

The website's signature regulatory timeline, drawn the same way inside tools and in exported reports so the two read as siblings.

**Consumer provides:** an ordered list of `{due, date, short, label, kind, source}` (`short` is the two- or three-word form for the app-bar strip) and the reference date (today, or the report date in an export). `kind` is `obligation` for a binding legal requirement (a DORA or NIS2 article, a DNSC order) or `milestone` for a recommended target (the EU PQC roadmap, NIST transition dates).

**Status is computed, never stored.** This preview runs the reference implementation, `dateStatus(list, ref)`. `ref` is either the report date as a plain `YYYY-MM-DD` string, used as-is, or a `Date`, converted with its *local* calendar day (never `toISOString()`, which is UTC and would make 1 Jan 2027 in Bucharest evaluate as 31 Dec 2026). Dates before the reference date are `past`, the first date on or after it is `next`, and later ones are `future`. Tools must use this function (or a port of it) rather than writing statuses into data. Posture evaluation (the 2031 and 2036 changes) uses the same reference-date rule. On 1 Jan 2027 the Dec 2026 segment becomes `past` and 2030 becomes `next` with no edits.

- Each segment is a left-ruled column: a 3px square rule (`rule`, `radius-0`), the date in `figure-md` serif, one line of `small` sans, its kind ("Obligation" / "Roadmap milestone"), then an EvidenceRef with the source. A date without a source is not shown.
- Never call a milestone a deadline, an obligation or "binding". The accent marks what comes next, not what is mandatory.
- Rule colours on panels: `ink` for past, `accent` for next, `line-strong` for future. On the shell, use the compact form in AppShell with the `date-*` tokens; its "Sources" link points here.
- No red or amber state, no countdowns.
