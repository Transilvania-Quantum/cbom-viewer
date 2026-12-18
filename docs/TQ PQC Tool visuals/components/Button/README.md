# Button

Three variants. **Primary** (`accent-fill` with `on-accent` text) appears at most once per view, for the thing the view exists to do. **Default** is a quiet outline (`line-strong` border on `panel`). **Ghost** is accent text, for in-context actions inside panels and tables.

**Consumer provides:** a verb-first, sentence-case label ("Export CBOM", not "CBOM Export") and an optional format hint in `.tq-kbd`.

- 32px tall (`control-h`), `radius-sm`. No icons unless the action is ambiguous without one; icons are 16px line icons in the text colour.
- Destructive actions (delete scan) use a default button and a confirmation dialog, never red.
