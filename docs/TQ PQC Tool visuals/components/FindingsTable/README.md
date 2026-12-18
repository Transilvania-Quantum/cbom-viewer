# FindingsTable

The inventory table: one row per component (or per asset), algorithms as AlgoTokens, the worst posture as a PostureBadge, an evidence reference and the target date.

**Consumer provides:** rows, the column set, sort and selection. Typical columns are Component · Algorithms · Posture · Evidence · Migrate by.

- Rows are 32px (`row-h`), or 24px in compact density (`.tq-table--compact`). Hairline row rules, header on `panel-alt`, uppercase `label` headers.
- The first column is the identifier in mono, `ink` 600. Numeric columns are right-aligned with `.num`.
- The posture column shows the worst posture in the row. Default sort follows the PostureBar order (Not assessed first), then exposure.
- Selection: `aria-selected="true"` gives an `accent-soft` ground and a 3px `accent` inset rule on the first cell. Hover gives `panel-alt`.
- Every row has evidence. A finding without a source location is not shown as a finding; it becomes Not assessed.
