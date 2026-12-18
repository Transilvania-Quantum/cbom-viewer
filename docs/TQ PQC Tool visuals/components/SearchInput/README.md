# SearchInput

The single text input in the tools: search across components, algorithms and OIDs. Forms (scan setup) reuse the same shell.

**Consumer provides:** a placeholder naming what can be searched, an optional shortcut hint (`/`), and a validation message when needed.

- 32px tall, `line-strong` border on `panel`, `radius-sm`. Focus: a 2px `focus` ring offset 2px on the whole control.
- Invalid: `error` border and a one-line `error` message under the field that says what is wrong, not "Invalid input". `error` never appears outside forms.
- Search matches mono identifiers exactly and labels loosely; show the match count in the table footer, not in the input.
