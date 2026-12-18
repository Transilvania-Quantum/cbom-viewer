import { arr, num, obj, ptrJoin, str, strs } from './read';
import type {
  AlgorithmFacts,
  AssetFacts,
  AssetType,
  CertificateFacts,
  Citation,
  CompositionAggregate,
  DocumentInfo,
  Entity,
  Finding,
  Json,
  JsonObject,
  Link,
  MaterialFacts,
  Model,
  Node,
  Occurrence,
  Property,
  ProtocolFacts,
  Rel,
  Source,
} from './types';

const ASSET_TYPES: readonly AssetType[] = ['algorithm', 'related-crypto-material', 'certificate', 'protocol'];
const SUB_OBJECT: Record<AssetType, string> = {
  algorithm: 'algorithmProperties',
  'related-crypto-material': 'relatedCryptoMaterialProperties',
  certificate: 'certificateProperties',
  protocol: 'protocolProperties',
};

/** Builds the viewer's model from a parsed CycloneDX document. Never throws on odd input. */
export function buildModel(json: JsonObject, notices: string[] = [], bytes?: number): Model {
  const findings: Finding[] = [];
  const nodes = new Map<string, Node>();
  const byRef = new Map<string, string>();
  const dupCount = new Map<string, number>();
  const metadata = obj(json.metadata) ?? {};

  // ---- nodes -------------------------------------------------------------
  function addNode(raw: JsonObject, ptr: string, kind: Node['kind'], parent?: string): Node {
    const ref = str(raw['bom-ref']);
    let key: string;
    if (ref === undefined) {
      key = '@' + ptr;
    } else if (byRef.has(ref)) {
      const n = (dupCount.get(ref) ?? 1) + 1;
      dupCount.set(ref, n);
      key = `${ref}#${n}`;
    } else {
      key = ref;
      byRef.set(ref, key);
    }
    const name = str(raw.name);
    const node: Node = {
      key,
      ref,
      kind,
      type: kind === 'service' ? 'service' : (str(raw.type) ?? 'unknown'),
      name: name ?? '(unnamed)',
      unnamed: name === undefined,
      version: str(raw.version),
      group: str(raw.group),
      description: str(raw.description),
      scope: str(raw.scope),
      purl: str(raw.purl),
      cpe: str(raw.cpe),
      ptr,
      parent,
      properties: readProperties(raw.properties, ptr),
      occurrences: readOccurrences(raw, ptr),
      raw,
    };
    if (node.type === 'cryptographic-asset') node.asset = readAsset(raw, findings, node);
    nodes.set(key, node);
    return node;
  }

  function walkComponents(list: Json | undefined, base: string, parent?: string) {
    arr(list).forEach((c, i) => {
      const o = obj(c);
      if (!o) return;
      const ptr = ptrJoin(base, i);
      const node = addNode(o, ptr, 'component', parent);
      if (Array.isArray(o.components)) walkComponents(o.components, ptrJoin(ptr, 'components'), node.key);
    });
  }

  function walkServices(list: Json | undefined, base: string, parent?: string) {
    arr(list).forEach((s, i) => {
      const o = obj(s);
      if (!o) return;
      const ptr = ptrJoin(base, i);
      const node = addNode(o, ptr, 'service', parent);
      if (Array.isArray(o.services)) walkServices(o.services, ptrJoin(ptr, 'services'), node.key);
    });
  }

  let system: Node | undefined;
  const sys = obj(metadata.component);
  if (sys) {
    system = addNode(sys, '/metadata/component', 'system');
    if (Array.isArray(sys.components)) walkComponents(sys.components, '/metadata/component/components', system.key);
  }
  walkComponents(json.components, '/components');
  walkServices(json.services, '/services');

  for (const [ref, n] of dupCount) {
    findings.push({
      level: 'warning',
      text: `The bom-ref “${ref}” is used by ${n} objects; a bom-ref must be unique. Links to it go to the first.`,
      keys: [...nodes.values()].filter((x) => x.ref === ref).map((x) => x.key),
    });
  }
  const unnamedRefs = [...nodes.values()].filter((n) => n.ref === undefined && n.kind !== 'system');
  if (unnamedRefs.length) {
    findings.push({
      level: 'notice',
      text: `${unnamedRefs.length} ${unnamedRefs.length === 1 ? 'component has' : 'components have'} no bom-ref, so nothing in the document can link to ${unnamedRefs.length === 1 ? 'it' : 'them'}.`,
      keys: unnamedRefs.map((n) => n.key),
    });
  }

  const all = [...nodes.values()];
  const assets = all.filter((n) => n.asset);
  const others = all.filter((n) => !n.asset && n.kind !== 'system');

  // ---- links -------------------------------------------------------------
  const links: Link[] = [];
  const resolve = (ref: string) => byRef.get(ref);
  function link(from: Node, toRef: string | undefined, rel: Rel, field: string, ptr: string, detail?: string) {
    if (!toRef) return;
    links.push({ from: from.key, to: resolve(toRef), toRef, rel, field, ptr, detail });
  }

  for (const a of assets) {
    const facts = a.asset!;
    const sub = facts.props;
    const subPtr = ptrJoin(a.ptr, 'cryptoProperties', facts.assetType === 'unknown' ? '' : SUB_OBJECT[facts.assetType]);
    const related = arr(sub.relatedCryptographicAssets);
    related.forEach((r, i) => {
      const o = obj(r);
      const ref = o ? str(o.ref) : str(r);
      const stated = o ? str(o.type) : undefined;
      if (!ref) return;
      const rel = relFor(a, ref, stated);
      link(a, ref, rel, 'relatedCryptographicAssets', ptrJoin(subPtr, 'relatedCryptographicAssets', i, 'ref'), stated);
    });
    switch (facts.assetType) {
      case 'related-crypto-material': {
        link(a, str(sub.algorithmRef), 'key-for', 'algorithmRef', ptrJoin(subPtr, 'algorithmRef'));
        const sb = obj(sub.securedBy);
        if (sb) link(a, str(sb.algorithmRef), 'secured-by', 'securedBy.algorithmRef', ptrJoin(subPtr, 'securedBy', 'algorithmRef'), str(sb.mechanism));
        break;
      }
      case 'certificate':
        link(a, str(sub.signatureAlgorithmRef), 'signed-with', 'signatureAlgorithmRef', ptrJoin(subPtr, 'signatureAlgorithmRef'));
        link(a, str(sub.subjectPublicKeyRef), 'certifies-key', 'subjectPublicKeyRef', ptrJoin(subPtr, 'subjectPublicKeyRef'));
        break;
      case 'protocol': {
        strs(sub.cryptoRefArray).forEach((ref, i) => link(a, ref, 'uses', 'cryptoRefArray', ptrJoin(subPtr, 'cryptoRefArray', i)));
        arr(sub.cipherSuites).forEach((cs, i) => {
          const o = obj(cs);
          if (!o) return;
          strs(o.algorithms).forEach((ref, j) =>
            link(a, ref, 'uses', 'cipherSuites.algorithms', ptrJoin(subPtr, 'cipherSuites', i, 'algorithms', j), str(o.name) ?? 'cipher suite'),
          );
        });
        const ike = obj(sub.ikev2TransformTypes);
        if (ike) {
          for (const t of ['encr', 'prf', 'integ', 'ke', 'auth']) {
            arr(ike[t]).forEach((e, i) => {
              const o = obj(e);
              const ref = o ? str(o.algorithm) : str(e);
              link(a, ref, 'uses', 'ikev2TransformTypes', ptrJoin(subPtr, 'ikev2TransformTypes', t, i), `IKEv2 ${t}`);
            });
          }
        }
        break;
      }
    }
  }

  function relFor(from: Node, toRef: string, stated?: string): Rel {
    const to = nodes.get(resolve(toRef) ?? '');
    const toType = to?.asset?.assetType;
    const s = (stated ?? '').toLowerCase();
    switch (from.asset?.assetType) {
      case 'protocol':
        return 'uses';
      case 'related-crypto-material':
        return toType === 'algorithm' || (!to && s === 'algorithm') ? 'key-for' : 'related';
      case 'certificate': {
        if (toType === 'algorithm' || (!to && /algorithm/.test(s))) return 'signed-with';
        if (toType === 'related-crypto-material') {
          const mt = to?.asset?.material?.type;
          return mt === 'public-key' || /public/.test(s) ? 'certifies-key' : 'related';
        }
        if (toType === 'certificate' && to) {
          const issuer = dn(from.asset?.certificate?.issuerName);
          const subject = dn(to.asset?.certificate?.subjectName);
          if (issuer && subject && issuer === subject && to.key !== from.key) return 'issued-by';
        }
        return 'related';
      }
      default:
        return 'related';
    }
  }

  // dependencies
  const inGraph = new Set<string>();
  const hasDependencies = Array.isArray(json.dependencies);
  arr(json.dependencies).forEach((d, i) => {
    const o = obj(d);
    const ref = o && str(o.ref);
    if (!o || !ref) return;
    inGraph.add(ref);
    const key = resolve(ref);
    const fromNode: Node | undefined = key ? nodes.get(key) : undefined;
    const base = ptrJoin('/dependencies', i);
    const from = fromNode ?? ({ key: `?${ref}` } as Node);
    strs(o.dependsOn).forEach((t, j) => link(from, t, 'depends-on', 'dependencies.dependsOn', ptrJoin(base, 'dependsOn', j)));
    strs(o.provides).forEach((t, j) => link(from, t, 'provides', 'dependencies.provides', ptrJoin(base, 'provides', j)));
  });

  const outgoing = new Map<string, Link[]>();
  const incoming = new Map<string, Link[]>();
  for (const l of links) {
    push(outgoing, l.from, l);
    if (l.to) push(incoming, l.to, l);
  }
  const dangling = links.filter((l) => !l.to);
  if (dangling.length) {
    const refs = [...new Set(dangling.map((l) => l.toRef))];
    findings.push({
      level: 'warning',
      text: `${dangling.length} ${dangling.length === 1 ? 'reference points' : 'references point'} to a bom-ref that nothing in the document has (${refs
        .slice(0, 3)
        .map((r) => `“${r}”`)
        .join(', ')}${refs.length > 3 ? `, and ${refs.length - 3} more` : ''}).`,
      keys: [...new Set(dangling.map((l) => l.from).filter((k) => nodes.has(k)))],
    });
  }
  const strangers = links.filter((l) => !nodes.has(l.from));
  if (strangers.length) {
    const refs = [...new Set(strangers.map((l) => l.from.slice(1)))];
    findings.push({
      level: 'warning',
      text: `The dependency graph has entries for ${refs.length} bom-ref${refs.length === 1 ? '' : 's'} that no component or service has (${refs
        .slice(0, 3)
        .map((r) => `“${r}”`)
        .join(', ')}).`,
    });
  }

  // compositions
  const compositionOf = new Map<string, CompositionAggregate>();
  arr(json.compositions).forEach((c) => {
    const o = obj(c);
    const agg = o && str(o.aggregate);
    if (!o || !agg) return;
    for (const ref of strs(o.dependencies)) {
      const key = resolve(ref);
      if (key) compositionOf.set(key, agg);
    }
  });

  // ---- document, entities, citations --------------------------------------
  const doc = readDocument(json, metadata);
  const entities = new Map<string, Entity>();
  for (const t of doc.tools) entities.set(t.ref, t);
  for (const n of nodes.values()) {
    if (n.ref && !entities.has(n.ref)) entities.set(n.ref, { ref: n.ref, name: n.name, kind: n.kind === 'service' ? 'service' : 'component', version: n.version });
  }
  for (const [field, kind] of [
    ['manufacturer', 'organization'],
    ['supplier', 'organization'],
    ['manufacture', 'organization'],
  ] as const) {
    const o = obj(metadata[field]);
    if (o) {
      const r = str(o['bom-ref']);
      if (r) entities.set(r, { ref: r, name: str(o.name) ?? r, kind });
      arr(o.contact).forEach((p) => {
        const po = obj(p);
        const pr = po && str(po['bom-ref']);
        if (po && pr) entities.set(pr, { ref: pr, name: str(po.name) ?? pr, kind: 'person' });
      });
    }
  }
  arr(metadata.authors).forEach((p) => {
    const po = obj(p);
    const pr = po && str(po['bom-ref']);
    if (po && pr) entities.set(pr, { ref: pr, name: str(po.name) ?? pr, kind: 'person' });
  });

  const citations: Citation[] = arr(json.citations)
    .map((c, i): Citation | undefined => {
      const o = obj(c);
      if (!o) return undefined;
      return {
        ref: str(o['bom-ref']),
        pointers: strs(o.pointers),
        expressions: strs(o.expressions),
        timestamp: str(o.timestamp),
        attributedTo: str(o.attributedTo),
        process: str(o.process),
        note: str(o.note),
        ptr: ptrJoin('/citations', i),
      };
    })
    .filter((c): c is Citation => c !== undefined);

  const sources: Source[] = [];
  const sourceIndex = new Map<string, number>();
  const citedBy = new Map<string, number[]>();
  for (const c of citations) {
    const id = c.attributedTo ? `to:${c.attributedTo}` : c.process ? `process:${c.process}` : 'unattributed';
    let si = sourceIndex.get(id);
    if (si === undefined) {
      si = sources.length;
      sourceIndex.set(id, si);
      const ent = c.attributedTo ? entities.get(c.attributedTo) : undefined;
      const name = ent?.name ?? c.attributedTo ?? c.process ?? 'Unattributed';
      sources.push({
        id,
        label: shortLabel(c.attributedTo ?? c.process, name),
        name,
        kind: c.attributedTo ? (ent?.kind ?? 'unknown') : c.process ? 'process' : 'unknown',
        notes: [],
        timestamps: [],
        pointerCount: 0,
      });
    }
    const s = sources[si];
    if (c.note && !s.notes.includes(c.note)) s.notes.push(c.note);
    if (c.timestamp && !s.timestamps.includes(c.timestamp)) s.timestamps.push(c.timestamp);
    s.pointerCount += c.pointers.length;
    for (const p of c.pointers) push(citedBy, p, si);
  }
  const withExpressions = citations.filter((c) => c.expressions.length > 0).length;
  if (withExpressions) {
    findings.push({
      level: 'notice',
      text: `${withExpressions} citation${withExpressions === 1 ? ' names' : 's name'} fields by path expression (JSONPath); the viewer shows only citations by JSON Pointer beside fields.`,
    });
  }

  findings.push(...deprecatedFieldFindings(doc.specVersion, assets));

  return {
    doc,
    nodes,
    byRef,
    system,
    assets,
    others,
    links,
    outgoing,
    incoming,
    hasDependencies,
    inGraph,
    compositionOf,
    entities,
    citations,
    sources,
    citedBy,
    findings,
    notices,
    repo: repoFromPurl(system?.purl),
    bytes,
  };
}

// ---- readers ---------------------------------------------------------------

function push<K, V>(m: Map<K, V[]>, k: K, v: V) {
  const l = m.get(k);
  if (l) l.push(v);
  else m.set(k, [v]);
}

/**
 * Distinguished names compared loosely: case, spacing around separators, and
 * the order of the parts (RFC 4514 writes them in the reverse of OpenSSL's order).
 */
function dn(s: string | undefined): string | undefined {
  if (!s) return undefined;
  const flat = s.toLowerCase().replace(/\s*([=,+])\s*/g, '$1').replace(/\s+/g, ' ').trim();
  return flat
    .split(/(?<!\\),/)
    .filter(Boolean)
    .sort()
    .join(',');
}

function readProperties(v: Json | undefined, base: string): Property[] {
  const out: Property[] = [];
  arr(v).forEach((p, i) => {
    const o = obj(p);
    if (!o) return;
    const name = str(o.name);
    if (!name) return;
    out.push({ name, value: typeof o.value === 'string' ? o.value : (str(o.value) ?? ''), ptr: ptrJoin(base, 'properties', i) });
  });
  return out;
}

function readOccurrences(raw: JsonObject, base: string): Occurrence[] {
  const ev = obj(raw.evidence);
  if (!ev) return [];
  const out: Occurrence[] = [];
  arr(ev.occurrences).forEach((o, i) => {
    const oo = obj(o);
    const location = oo && str(oo.location);
    if (!oo || !location) return;
    out.push({
      location,
      line: num(oo.line),
      offset: num(oo.offset),
      symbol: str(oo.symbol),
      additionalContext: str(oo.additionalContext),
      bomRef: str(oo['bom-ref']),
      ptr: ptrJoin(base, 'evidence', 'occurrences', i),
    });
  });
  return out;
}

function readAsset(raw: JsonObject, findings: Finding[], node: Node): AssetFacts {
  const cp = obj(raw.cryptoProperties) ?? {};
  const stated = str(cp.assetType);
  const assetType = ASSET_TYPES.includes(stated as AssetType) ? (stated as AssetType) : 'unknown';
  if (assetType === 'unknown') {
    findings.push({
      level: 'warning',
      text: stated
        ? `“${node.name}” has assetType “${stated}”, which is not one of the four CycloneDX asset types.`
        : `“${node.name}” is a cryptographic asset with no cryptoProperties.assetType.`,
      keys: [node.key],
    });
  }
  const props = assetType === 'unknown' ? {} : (obj(cp[SUB_OBJECT[assetType]]) ?? {});
  if (assetType !== 'unknown') {
    const others = ASSET_TYPES.filter((t) => t !== assetType && obj(cp[SUB_OBJECT[t]]));
    if (others.length) {
      findings.push({
        level: 'notice',
        text: `“${node.name}” is a${assetType === 'algorithm' ? 'n' : ''} ${assetType} but also carries ${others.map((t) => SUB_OBJECT[t]).join(', ')}; the viewer reads ${SUB_OBJECT[assetType]}.`,
        keys: [node.key],
      });
    }
  }
  const facts: AssetFacts = { assetType, statedAssetType: stated, oid: str(cp.oid), props };
  if (assetType === 'algorithm') facts.algorithm = readAlgorithm(props);
  if (assetType === 'related-crypto-material') facts.material = readMaterial(props);
  if (assetType === 'certificate') facts.certificate = readCertificate(props);
  if (assetType === 'protocol') facts.protocol = readProtocol(props);
  return facts;
}

function readAlgorithm(p: JsonObject): AlgorithmFacts {
  const ec = str(p.ellipticCurve);
  const legacy = str(p.curve);
  return {
    primitive: str(p.primitive),
    family: str(p.algorithmFamily),
    curve: ec ?? legacy,
    curveField: ec ? 'ellipticCurve' : legacy ? 'curve' : undefined,
    parameterSet: str(p.parameterSetIdentifier),
    mode: str(p.mode),
    padding: str(p.padding),
    functions: strs(p.cryptoFunctions),
    classicalLevel: num(p.classicalSecurityLevel),
    quantumLevel: num(p.nistQuantumSecurityLevel),
    executionEnvironment: str(p.executionEnvironment),
    implementationPlatform: str(p.implementationPlatform),
    certificationLevel: strs(p.certificationLevel),
  };
}

function hashOf(v: Json | undefined) {
  const o = obj(v);
  return o ? { alg: str(o.alg), content: str(o.content) } : undefined;
}

function readMaterial(p: JsonObject): MaterialFacts {
  const sb = obj(p.securedBy);
  return {
    type: str(p.type),
    id: str(p.id),
    state: str(p.state),
    size: num(p.size),
    format: str(p.format),
    value: str(p.value),
    creationDate: str(p.creationDate),
    activationDate: str(p.activationDate),
    updateDate: str(p.updateDate),
    expirationDate: str(p.expirationDate),
    securedBy: sb ? { mechanism: str(sb.mechanism), algorithmRef: str(sb.algorithmRef) } : undefined,
    fingerprint: hashOf(p.fingerprint),
  };
}

function readCertificate(p: JsonObject): CertificateFacts {
  return {
    serialNumber: str(p.serialNumber),
    subjectName: str(p.subjectName),
    issuerName: str(p.issuerName),
    notValidBefore: str(p.notValidBefore),
    notValidAfter: str(p.notValidAfter),
    certificateFormat: str(p.certificateFormat),
    fileExtension: str(p.certificateFileExtension) ?? str(p.certificateExtension),
    fingerprint: hashOf(p.fingerprint),
    states: arr(p.certificateState)
      .map((s) => obj(s))
      .filter((s): s is JsonObject => !!s)
      .map((s) => ({ state: str(s.state) ?? str(s.name) ?? 'unknown', reason: str(s.reason), description: str(s.description) })),
    extensions: arr(p.certificateExtensions)
      .map((e) => obj(e))
      .filter((e): e is JsonObject => !!e)
      .map((e) => ({
        name: str(e.commonExtensionName) ?? str(e.customExtensionName) ?? 'extension',
        value: str(e.commonExtensionValue) ?? str(e.customExtensionValue) ?? '',
      })),
    creationDate: str(p.creationDate),
    activationDate: str(p.activationDate),
    deactivationDate: str(p.deactivationDate),
    revocationDate: str(p.revocationDate),
    destructionDate: str(p.destructionDate),
  };
}

function readProtocol(p: JsonObject): ProtocolFacts {
  const ike = obj(p.ikev2TransformTypes);
  const ikev2: ProtocolFacts['ikev2'] = [];
  if (ike) {
    for (const t of ['encr', 'prf', 'integ', 'ke', 'auth']) {
      for (const e of arr(ike[t])) {
        const o = obj(e);
        if (o) {
          const bits = [str(o.name), o.group !== undefined ? `group ${str(o.group)}` : undefined, num(o.keyLength) ? `${num(o.keyLength)} bits` : undefined].filter(Boolean);
          ikev2.push({ transform: t, text: bits.join(' · ') || '(unnamed)', ref: str(o.algorithm) });
        } else if (str(e)) {
          ikev2.push({ transform: t, text: str(e)!, ref: str(e) });
        }
      }
    }
    if (ike.esn !== undefined) ikev2.push({ transform: 'esn', text: ike.esn ? 'extended sequence numbers' : 'no extended sequence numbers' });
  }
  return {
    type: str(p.type),
    version: str(p.version),
    cipherSuites: arr(p.cipherSuites)
      .map((c) => obj(c))
      .filter((c): c is JsonObject => !!c)
      .map((c) => ({
        name: str(c.name),
        algorithms: strs(c.algorithms),
        identifiers: strs(c.identifiers),
        tlsGroups: strs(c.tlsGroups),
        tlsSignatureSchemes: strs(c.tlsSignatureSchemes),
      })),
    ikev2,
  };
}

function entityKind(type: string | undefined): Entity['kind'] {
  if (type === 'data') return 'data';
  return 'tool';
}

function readDocument(json: JsonObject, m: JsonObject): DocumentInfo {
  const tools: Entity[] = [];
  const t = m.tools;
  if (Array.isArray(t)) {
    // CycloneDX 1.4 style, deprecated since 1.5: [{vendor, name, version}]
    t.forEach((x, i) => {
      const o = obj(x);
      if (!o) return;
      const name = [str(o.vendor), str(o.name)].filter(Boolean).join(' ') || 'tool';
      tools.push({ ref: str(o['bom-ref']) ?? `@/metadata/tools/${i}`, name, kind: 'tool', version: str(o.version) });
    });
  } else {
    const to = obj(t);
    if (to) {
      arr(to.components).forEach((x, i) => {
        const o = obj(x);
        if (!o) return;
        tools.push({
          ref: str(o['bom-ref']) ?? `@/metadata/tools/components/${i}`,
          name: str(o.name) ?? 'tool',
          kind: entityKind(str(o.type)),
          version: str(o.version),
          description: str(o.description),
          properties: readProperties(o.properties, `/metadata/tools/components/${i}`),
        });
      });
      arr(to.services).forEach((x, i) => {
        const o = obj(x);
        if (!o) return;
        tools.push({ ref: str(o['bom-ref']) ?? `@/metadata/tools/services/${i}`, name: str(o.name) ?? 'service', kind: 'service', version: str(o.version) });
      });
    }
  }
  const licenses = arr(m.licenses)
    .map((l) => {
      const o = obj(l);
      if (!o) return undefined;
      const lic = obj(o.license);
      return str(o.expression) ?? (lic ? (str(lic.id) ?? str(lic.name)) : undefined);
    })
    .filter((x): x is string => !!x);
  const dc = obj(m.distributionConstraints);
  return {
    bomFormat: str(json.bomFormat),
    specVersion: str(json.specVersion) ?? '',
    serialNumber: str(json.serialNumber),
    version: num(json.version),
    timestamp: str(m.timestamp),
    lifecycles: arr(m.lifecycles)
      .map((l) => {
        const o = obj(l);
        return o ? (str(o.phase) ?? str(o.name)) : undefined;
      })
      .filter((x): x is string => !!x),
    tools,
    authors: arr(m.authors)
      .map((a) => {
        const o = obj(a);
        return o ? (str(o.name) ?? str(o.email)) : undefined;
      })
      .filter((x): x is string => !!x),
    manufacturer: str(obj(m.manufacturer)?.name) ?? str(obj(m.manufacture)?.name),
    supplier: str(obj(m.supplier)?.name),
    licenses,
    tlp: dc ? str(dc.tlp) : undefined,
    properties: readProperties(m.properties, '/metadata'),
  };
}

/** A short label for a citation source: the part of its bom-ref after the last colon, or its name's last path segment. */
function shortLabel(ref: string | undefined, name: string): string {
  const uuidish = ref && /^[0-9a-f-]{20,}$/i.test(ref.replace(/^urn:uuid:/, ''));
  if (ref && !uuidish && ref.includes(':')) {
    const tail = ref.slice(ref.lastIndexOf(':') + 1);
    if (tail) return tail;
  }
  const seg = name.split('/').pop() ?? name;
  return seg.replace(/\.(ya?ml|json|py|txt|md)$/i, '') || name;
}

/**
 * Where code lines can be linked: a repository host and a revision, from the
 * system's purl. A commit, when the document states one (tq:cbom:source-commit),
 * pins the revision more firmly than the purl's tag.
 */
export function repoFromPurl(purl: string | undefined, commit?: string): Model['repo'] {
  if (!purl) return undefined;
  const m = /^pkg:(github|gitlab|bitbucket)\/([^@?#]+)@([^?#]+)/i.exec(purl);
  if (!m) return undefined;
  const type = m[1].toLowerCase();
  const path = m[2].split('/').map(decodeURIComponent).join('/');
  const tag = decodeURIComponent(m[3]);
  const rev = commit && /^[0-9a-f]{7,64}$/i.test(commit) ? commit : tag;
  const enc = encodeURIComponent(rev);
  const at = rev === tag ? tag : `${tag}, commit ${rev.slice(0, 12)}`;
  switch (type) {
    case 'github':
      return { base: `https://github.com/${path}/blob/${enc}/`, label: `github.com/${path} at ${at}`, commitUrl: `https://github.com/${path}/commit/${enc}` };
    case 'gitlab':
      return { base: `https://gitlab.com/${path}/-/blob/${enc}/`, label: `gitlab.com/${path} at ${at}`, commitUrl: `https://gitlab.com/${path}/-/commit/${enc}` };
    case 'bitbucket':
      return { base: `https://bitbucket.org/${path}/src/${enc}/`, label: `bitbucket.org/${path} at ${at}`, commitUrl: `https://bitbucket.org/${path}/commits/${enc}` };
  }
  return undefined;
}

function deprecatedFieldFindings(spec: string, assets: Node[]): Finding[] {
  if (!/^1\.([7-9]|\d{2,})/.test(spec)) return [];
  const used = new Map<string, string[]>();
  for (const a of assets) {
    const p = a.asset!.props;
    const add = (f: string) => {
      const l = used.get(f) ?? [];
      l.push(a.key);
      used.set(f, l);
    };
    for (const f of ['curve', 'algorithmRef', 'signatureAlgorithmRef', 'subjectPublicKeyRef', 'cryptoRefArray', 'certificateExtension']) {
      if (p[f] !== undefined) add(f);
    }
  }
  if (!used.size) return [];
  return [
    {
      level: 'notice',
      text: `The document is CycloneDX ${spec} but uses fields deprecated in 1.7: ${[...used.entries()]
        .map(([f, ks]) => `${f} (${ks.length})`)
        .join(', ')}. The viewer reads them as before.`,
      keys: [...new Set([...used.values()].flat())],
    },
  ];
}
