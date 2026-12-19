import type { Model, Property } from '../../model/types';
import { sourcesOf } from '../../model/citations';
import { SourceMarks } from './bits';

/** A property name's namespace: its first two segments when it has three or more (tq:cbom:levels:shor → tq:cbom). */
export function namespaceOf(name: string): string {
  const parts = name.split(':');
  if (parts.length >= 3) return parts.slice(0, 2).join(':');
  if (parts.length === 2) return parts[0];
  return '(no namespace)';
}

/**
 * Properties shown raw, grouped by namespace: what the viewer can't give a
 * meaning to. `hide` leaves out those it shows elsewhere, by pointer.
 */
export function RawProperties({ props, model, hide }: { props: Property[]; model: Model; hide?: Set<string> }) {
  const groups = new Map<string, Property[]>();
  for (const p of props) {
    if (hide?.has(p.ptr)) continue;
    const ns = namespaceOf(p.name);
    const l = groups.get(ns) ?? [];
    l.push(p);
    groups.set(ns, l);
  }
  return (
    <div class="cv-props">
      {[...groups.entries()].map(([ns, list]) => (
        <div key={ns} class="cv-props-group">
          <div class="tq-label">
            {ns} <span class="tq-count">{list.length}</span>
          </div>
          <table class="tq-table tq-table--compact cv-props-table cv-st">
            <tbody>
              {list.map((p) => (
                <tr key={p.ptr}>
                  <td class="tq-mono cv-prop-name">{p.name.startsWith(ns + ':') ? p.name.slice(ns.length + 1) : p.name}</td>
                  <td class="cv-prop-value">
                    {p.value}
                    <SourceMarks sources={sourcesOf(model, p.ptr)} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}
    </div>
  );
}
