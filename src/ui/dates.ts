/**
 * The transition dates in the Methodology timeline. Each has a source;
 * a date without one is not shown. Status (past, next, future) is computed
 * from the reference date, never stored (visual system, TimelineRail).
 *
 * The viewer is for any CBOM, so the list holds the general transition
 * dates only; sector obligations (DORA, NIS2) belong to engagement tools.
 */
export interface DateEntry {
  due: string;
  date: string;
  short: string;
  label: string;
  kind: 'obligation' | 'milestone';
  source: string;
}

export const DATES: DateEntry[] = [
  {
    due: '2026-12-31',
    date: 'Dec 2026',
    short: 'Inventory',
    label: 'First steps: national strategies and cryptographic inventories (CBOM) started',
    kind: 'milestone',
    source: 'EU PQC roadmap (NIS Cooperation Group), Jun 2025',
  },
  {
    due: '2030-12-31',
    date: '2030',
    short: 'High-risk migrated',
    label: 'High-risk use cases migrated; NIST deprecates quantum-vulnerable algorithms after 2030',
    kind: 'milestone',
    source: 'EU PQC roadmap (NIS Cooperation Group), Jun 2025; NIST IR 8547',
  },
  {
    due: '2035-12-31',
    date: '2035',
    short: 'Full transition',
    label: 'As many systems as feasible migrated; NIST disallows quantum-vulnerable algorithms after 2035',
    kind: 'milestone',
    source: 'EU PQC roadmap (NIS Cooperation Group), Jun 2025; NIST IR 8547',
  },
];

export type DateStatus = 'past' | 'next' | 'future';

/** The visual system's reference implementation: ref is a plain YYYY-MM-DD string. */
export function dateStatus(list: DateEntry[], ref: string): (DateEntry & { status: DateStatus })[] {
  let nextSet = false;
  return list.map((d) => {
    const status: DateStatus = d.due < ref ? 'past' : nextSet ? 'future' : ((nextSet = true), 'next');
    return { ...d, status };
  });
}
