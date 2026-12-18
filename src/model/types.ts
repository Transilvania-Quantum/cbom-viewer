/**
 * The viewer's model of a CycloneDX document. Built once from the JSON
 * (build.ts); the UI reads only this. Field names follow CycloneDX where they
 * carry its meaning, so the code reads against the specification.
 */

export type Json = null | boolean | number | string | Json[] | { [k: string]: Json };
export type JsonObject = { [k: string]: Json };

/** The four kinds of cryptographic asset (cryptoProperties.assetType). */
export type AssetType = 'algorithm' | 'related-crypto-material' | 'certificate' | 'protocol';

/** The five postures of the TQ visual system, in their canonical order. */
export type PostureKey = 'unknown' | 'disallowed' | 'vulnerable' | 'hybrid' | 'safe';
export const POSTURE_ORDER: readonly PostureKey[] = ['unknown', 'disallowed', 'vulnerable', 'hybrid', 'safe'];

export interface Property {
  name: string;
  value: string;
  /** JSON Pointer of this property in the document. */
  ptr: string;
}

export interface Occurrence {
  location: string;
  line?: number;
  offset?: number;
  symbol?: string;
  additionalContext?: string;
  bomRef?: string;
  ptr: string;
}

/**
 * Anything with an identity in the document: a component (at any nesting
 * depth), a service, or the system the BOM describes (metadata.component).
 */
export interface Node {
  /** Unique in the model: the bom-ref when it is present and unique, otherwise a synthetic key. */
  key: string;
  /** The bom-ref exactly as the document states it, if it states one. */
  ref?: string;
  kind: 'component' | 'service' | 'system';
  /** The component type (library, cryptographic-asset, …); 'service' for services. */
  type: string;
  name: string;
  /** True when the document gives no name. */
  unnamed: boolean;
  version?: string;
  group?: string;
  description?: string;
  scope?: string;
  purl?: string;
  cpe?: string;
  /** JSON Pointer of the object in the document. */
  ptr: string;
  /** Key of the enclosing component, for nested components. */
  parent?: string;
  properties: Property[];
  occurrences: Occurrence[];
  raw: JsonObject;
  /** Present on cryptographic assets only. */
  asset?: AssetFacts;
}

/** What a cryptographic asset states, read from cryptoProperties (1.6 and 1.7 field names). */
export interface AssetFacts {
  /** The stated assetType; 'unknown' when missing or not one of the four. */
  assetType: AssetType | 'unknown';
  statedAssetType?: string;
  oid?: string;
  /** The sub-object for the asset type (algorithmProperties, …), or {} when absent. */
  props: JsonObject;
  algorithm?: AlgorithmFacts;
  material?: MaterialFacts;
  certificate?: CertificateFacts;
  protocol?: ProtocolFacts;
}

export interface AlgorithmFacts {
  primitive?: string;
  family?: string;
  /** ellipticCurve (1.7), or the deprecated curve (1.6). */
  curve?: string;
  curveField?: 'ellipticCurve' | 'curve';
  parameterSet?: string;
  mode?: string;
  padding?: string;
  functions: string[];
  classicalLevel?: number;
  quantumLevel?: number;
  executionEnvironment?: string;
  implementationPlatform?: string;
  certificationLevel: string[];
}

export interface MaterialFacts {
  type?: string;
  id?: string;
  state?: string;
  size?: number;
  format?: string;
  value?: string;
  creationDate?: string;
  activationDate?: string;
  updateDate?: string;
  expirationDate?: string;
  securedBy?: { mechanism?: string; algorithmRef?: string };
  fingerprint?: { alg?: string; content?: string };
}

export interface CertificateFacts {
  serialNumber?: string;
  subjectName?: string;
  issuerName?: string;
  notValidBefore?: string;
  notValidAfter?: string;
  certificateFormat?: string;
  fileExtension?: string;
  fingerprint?: { alg?: string; content?: string };
  states: { state: string; reason?: string; description?: string }[];
  extensions: { name: string; value: string }[];
  creationDate?: string;
  activationDate?: string;
  deactivationDate?: string;
  revocationDate?: string;
  destructionDate?: string;
}

export interface CipherSuite {
  name?: string;
  algorithms: string[];
  identifiers: string[];
  tlsGroups: string[];
  tlsSignatureSchemes: string[];
}

export interface ProtocolFacts {
  type?: string;
  version?: string;
  cipherSuites: CipherSuite[];
  /** IKEv2 transforms by type (encr, prf, integ, ke, auth), as readable strings. */
  ikev2: { transform: string; text: string; ref?: string }[];
}

/**
 * What a link means. Each one is read from one field of the document; the
 * labels (links.ts) say it in words, in both directions.
 */
export type Rel =
  | 'uses' // protocol → asset (relatedCryptographicAssets, cryptoRefArray, cipher suites, IKEv2)
  | 'key-for' // related material → algorithm
  | 'signed-with' // certificate → signature algorithm
  | 'certifies-key' // certificate → public key
  | 'issued-by' // certificate → issuer certificate
  | 'secured-by' // related material → the algorithm that protects it
  | 'related' // any other relatedCryptographicAssets entry
  | 'provides' // component → asset it implements (dependencies.provides)
  | 'depends-on'; // dependencies.dependsOn

export interface Link {
  from: string;
  /** Key of the target, or undefined when the reference resolves to nothing. */
  to?: string;
  /** The reference as written. */
  toRef: string;
  rel: Rel;
  /** The field it was read from, e.g. "relatedCryptographicAssets", "cryptoRefArray". */
  field: string;
  /** relatedCryptographicAssets[].type, the cipher suite name, the IKEv2 transform… */
  detail?: string;
  /** JSON Pointer of the field holding the reference. */
  ptr: string;
}

export type CompositionAggregate =
  | 'complete'
  | 'incomplete'
  | 'incomplete_first_party_only'
  | 'incomplete_first_party_proprietary_only'
  | 'incomplete_first_party_opensource_only'
  | 'incomplete_third_party_only'
  | 'incomplete_third_party_proprietary_only'
  | 'incomplete_third_party_opensource_only'
  | 'unknown'
  | 'not_specified'
  | string;

/** An entity a citation can name: a tool, a data source, a person, an organisation… */
export interface Entity {
  ref: string;
  name: string;
  kind: 'tool' | 'data' | 'service' | 'person' | 'organization' | 'component' | 'unknown';
  version?: string;
  description?: string;
  /** The tool's own properties (metadata.tools.components[].properties). */
  properties?: Property[];
}

export interface Citation {
  ref?: string;
  pointers: string[];
  expressions: string[];
  timestamp?: string;
  attributedTo?: string;
  process?: string;
  note?: string;
  ptr: string;
}

/** A source of cited fields: one attributedTo entity (or process). */
export interface Source {
  id: string;
  /** Short label for the mark beside a field. */
  label: string;
  name: string;
  kind: Entity['kind'] | 'process';
  notes: string[];
  timestamps: string[];
  pointerCount: number;
}

export interface Finding {
  level: 'warning' | 'notice';
  text: string;
  keys?: string[];
}

export interface DocumentInfo {
  bomFormat?: string;
  specVersion: string;
  serialNumber?: string;
  version?: number;
  timestamp?: string;
  lifecycles: string[];
  tools: Entity[];
  authors: string[];
  manufacturer?: string;
  supplier?: string;
  licenses: string[];
  tlp?: string;
  /** metadata.properties */
  properties: Property[];
}

export interface Model {
  doc: DocumentInfo;
  /** Every node by key, in document order. */
  nodes: Map<string, Node>;
  /** bom-ref → key (first node with that bom-ref). */
  byRef: Map<string, string>;
  /** The system the BOM describes (metadata.component), if stated. */
  system?: Node;
  /** Cryptographic assets, in document order. */
  assets: Node[];
  /** Components that are not cryptographic assets, and services. */
  others: Node[];
  links: Link[];
  outgoing: Map<string, Link[]>;
  incoming: Map<string, Link[]>;
  /** Whether the document has a dependencies section at all. */
  hasDependencies: boolean;
  /** dependencies[].ref values present in the graph. */
  inGraph: Set<string>;
  /** Composition aggregate for a node's dependencies, by key. */
  compositionOf: Map<string, CompositionAggregate>;
  entities: Map<string, Entity>;
  citations: Citation[];
  sources: Source[];
  /** JSON Pointer → indexes into sources. */
  citedBy: Map<string, number[]>;
  findings: Finding[];
  notices: string[];
  /** Where a line of code can be linked to, if the document says which repository and revision. */
  repo?: { base: string; label: string; commitUrl?: string };
  /** Size of the file read, in bytes, when known. */
  bytes?: number;
}
