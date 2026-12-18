# EmptyState

What a view shows before it has data, and while a scan is running.

**Consumer provides:** a heading that says what is missing (not "Nothing here"), one sentence that says why and what to do, and at most one primary and one default action. For loading: what is running, determinate progress as `done / total` in mono, and what partial results mean.

- Empty states are the one centred layout in the system.
- Loading is determinate and static: a 4px `accent` progress bar, no spinners, no shimmer skeletons. Partial results render as they arrive, with unfinished items counted as Not assessed.
