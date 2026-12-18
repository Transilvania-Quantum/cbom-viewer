# AppShell

The navy frame around every TQ tool: a 48px app bar and a 28px timeline rail, both on `shell` tokens, above the light workspace (`ground`).

**Consumer provides:** the tool name, the engagement breadcrumb (client · scope · scan date), up to two quiet actions, and the date list for the rail. The date list is the same data DeadlineRail uses.

- App bar: the white mark (`assets/Logos/tq-mark-white.png`, 24px tall, class `tq-logo`), then "Transilvania Quantum" in the serif at 500 (`.tq-wordmark`), a hairline separator, and the tool name in `tool-title` (`.tq-brand`). The mark stays the heaviest element; the words support it.
- The breadcrumb is `on-shell-muted`, with the current scope in `on-shell` 600.
- Actions in the bar are quiet outline buttons. The view's single primary action lives in the workspace, never in the shell.
- Rail dates get their status from `dateStatus()` (see TimelineRail), and the rail is labelled "Dates", not "Deadlines", because most entries are milestones. The rule colours are `date-past`, `date-next` (exactly one) and `date-future`, all at least 3:1 on `shell-raised`. Milestones carry a visible "Milestone" marker so the accented date never reads as a deadline. The strip has no room for sources, so it ends with a visible "Sources" link to the full TimelineRail (methodology view, report cover). No hover-only `title` tooltips: they don't print, don't work on touch and aren't reachable by keyboard.
- No countdowns, no "days left", nothing animated, no posture colours or banners in the shell.
