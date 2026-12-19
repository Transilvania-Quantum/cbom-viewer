import { buildModel, repoFromPurl } from './build';
import { summarize, type EvidenceSummary } from './evidence';
import { providersOf } from './links';
import { parseCbomText } from './load';
import { qualifiers } from './qualify';
import { categoryLabel, readTq, type Tq } from './tq';
import type { Model, Node, PostureKey } from './types';
import type { Deliverables } from './folder';
import { computePostures, localDay, type PostureResult } from '../posture/posture';

/** Everything the UI shows, computed once per opened file. */
export interface Prepared {
  model: Model;
  fileName: string;
  refDate: string;
  postures: Map<string, PostureResult>;
  qualifiers: Map<string, string>;
  evidence: Map<string, EvidenceSummary>;
  typeLabel: Map<string, string>;
  /** Short kind for filters: algorithm, key, other material, certificate, protocol. */
  kind: Map<string, string>;
  /** Grouping key below the asset type: primitive, material type, protocol type. */
  subtype: Map<string, string>;
  providers: Map<string, Node[]>;
  /** Lower-cased text searched for each asset (without occurrence locations). */
  haystack: Map<string, string>;
  /** Our own properties (tq:cbom:…), when the document has them. */
  tq?: Tq;
  /** Stage 3: the files beside the CBOM in its folder, when it was opened as one. */
  deliverables?: Deliverables;
}

export type OpenResult = { ok: true; prepared: Prepared } | { ok: false; title: string; message: string };

export function openText(text: string, fileName: string, refDate = localDay()): OpenResult {
  const r = parseCbomText(text);
  if (!r.ok) return r;
  const model = buildModel(r.json, r.notices, text.length);
  return { ok: true, prepared: prepare(model, fileName, refDate) };
}

export function prepare(model: Model, fileName: string, refDate: string): Prepared {
  const tq = readTq(model);
  if (tq?.doc.sourceCommit && model.system?.purl) model.repo = repoFromPurl(model.system.purl, tq.doc.sourceCommit) ?? model.repo;
  const postures = computePostures(
    model,
    refDate,
    tq &&
      ((n) => {
        const f = tq.nodes.get(n.key);
        return f?.shor === undefined ? undefined : { shor: f.shor, note: f.note, field: tq.prefix + 'levels:shor' };
      }),
  );
  const typeLabel = new Map<string, string>();
  const kind = new Map<string, string>();
  const subtype = new Map<string, string>();
  const evidence = new Map<string, EvidenceSummary>();
  const providers = new Map<string, Node[]>();
  const haystack = new Map<string, string>();
  for (const n of [...model.assets, ...model.others, ...(model.system ? [model.system] : [])]) evidence.set(n.key, summarize(n));
  for (const a of model.assets) {
    const [k, sub, label] = describeType(a);
    kind.set(a.key, k);
    subtype.set(a.key, sub);
    typeLabel.set(a.key, label);
    providers.set(a.key, providersOf(model, a));
    const f = a.asset!;
    const t = tq?.nodes.get(a.key);
    haystack.set(
      a.key,
      [
        a.name,
        a.description,
        a.ref,
        f.oid,
        f.algorithm?.family,
        f.algorithm?.curve,
        f.algorithm?.parameterSet,
        f.algorithm?.primitive,
        f.material?.type,
        f.certificate?.subjectName,
        f.certificate?.issuerName,
        f.protocol?.type,
        ...(f.protocol?.cipherSuites.map((c) => c.name) ?? []),
        label,
        t?.category,
        t?.category && categoryLabel(t.category),
        ...(t?.weaknesses.flatMap((w) => [w.id, w.text, ...w.cwe]) ?? []),
      ]
        .filter(Boolean)
        .join('\n')
        .toLowerCase(),
    );
  }
  return { model, fileName, refDate, postures, qualifiers: qualifiers(model), evidence, typeLabel, kind, subtype, providers, haystack, tq };
}

function describeType(a: Node): [string, string, string] {
  const f = a.asset!;
  switch (f.assetType) {
    case 'algorithm': {
      const p = f.algorithm?.primitive;
      return ['algorithm', p ?? 'not stated', p ? `algorithm · ${p}` : 'algorithm'];
    }
    case 'related-crypto-material': {
      const t = f.material?.type;
      const isKey = t ? /key/.test(t) : false;
      return [isKey ? 'key' : 'other material', t ?? 'not stated', t ? `${isKey ? 'key' : 'material'} · ${t}` : 'related material'];
    }
    case 'certificate':
      return ['certificate', f.certificate?.certificateFormat ?? 'not stated', 'certificate'];
    case 'protocol': {
      const t = f.protocol?.type;
      return ['protocol', t ?? 'not stated', t && t !== 'other' && t !== 'unknown' ? `protocol · ${t}` : 'protocol'];
    }
    default:
      return ['not stated', 'not stated', 'cryptographic asset'];
  }
}

export const KIND_ORDER = ['algorithm', 'key', 'other material', 'certificate', 'protocol', 'not stated'];

export function postureOf(p: Prepared, key: string): PostureKey {
  return p.postures.get(key)?.p ?? 'unknown';
}
