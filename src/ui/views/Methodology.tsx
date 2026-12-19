import type { Prepared } from '../../model/prepare';
import type { PostureKey } from '../../model/types';
import { fmtDate } from '../../format';
import { Panel } from '../parts/bits';
import { Glyph, POSTURE_LABEL } from '../parts/posture';
import { Timeline } from '../Shell';
import { IR8547, LAST_DAY_112, LAST_DAY_VULNERABLE, SP131A, SP57 } from '../../posture/classify';

/** One row per posture, in canonical order. Plain statements of the rule, with the publication it rests on. */
const RULES: { p: PostureKey; when: string; basis: string }[] = [
  {
    p: 'unknown',
    when: 'The CBOM does not say enough to identify the algorithm, or it names one no published decision covers (a random number generator that is not a NIST DRBG, a non-cryptographic checksum, a scheme of its own). Never read as safe.',
    basis: 'No rule applies',
  },
  {
    p: 'disallowed',
    when: `NIST no longer allows it today, independent of quantum computing: SHA-1 in any use, MD5, DES, Triple DES, RC4 and similar; anything with a classical strength below 112 bits. After ${fmtDate(LAST_DAY_112)}, 112-bit strength too; after ${fmtDate(LAST_DAY_VULNERABLE)}, every quantum-vulnerable algorithm.`,
    basis: `${SP131A}; ${SP57}; ${IR8547}`,
  },
  {
    p: 'vulnerable',
    when: "Classical public-key cryptography: RSA, finite-field and elliptic-curve Diffie-Hellman, DSA, ECDSA, EdDSA and the like. Shor's algorithm solves the problem each rests on, at any key size. NIST deprecates them after 2030 and disallows them after 2035. Also an algorithm TQ's table cannot rate, when the CBOM is one of Transilvania Quantum's and states that Shor's algorithm breaks it.",
    basis: `${IR8547}; for a stated one, the CBOM's own sources`,
  },
  {
    p: 'hybrid',
    when: 'A combination of a classical and a post-quantum algorithm (X25519MLKEM768, X-Wing, composite ML-DSA). It is judged on its post-quantum part: it stays secure while either part holds.',
    basis: `${IR8547}; the combiner's own specification`,
  },
  {
    p: 'safe',
    when: 'A NIST post-quantum standard (ML-KEM, ML-DSA, SLH-DSA, LMS, XMSS) or a symmetric algorithm or hash at 128-bit strength or more (AES, SHA-2, SHA-3, HMAC). Other post-quantum and symmetric designs are shown as Quantum-safe with their standing named: “not a NIST standard”.',
    basis: `FIPS 203, 204, 205; NIST SP 800-208; ${IR8547}`,
  },
];

/** Our properties, as the viewer reads them (docs/tq-properties.md has the full description). */
const TQ_PROPS: [string, string, string][] = [
  ['category', 'assets', 'The Categories view, a filter and a grouping: the place in the checklist the asset belongs to.'],
  ['checklist:<category>, …:later', 'metadata', 'The Categories view: the answer for each category, with the assets it names linked, and what isn’t covered yet.'],
  ['basis', 'assets', 'How it is known: measured in a run, observed in the signed release, or inferred from code and binaries. A filter, and the asset page.'],
  ['builds, builds:shown', 'assets, libraries', 'Which builds contain it, and which show it in their own binaries or runs. A filter, and a table on the asset page.'],
  ['levels:shor', 'algorithms', 'Quantum-vulnerable where TQ’s table decides nothing; a noted contradiction where the table says Quantum-safe.'],
  ['levels:note, levels:sources, levels:unrated', 'algorithms', 'Shown beside the viewer’s posture as the CBOM’s own rating, with its sources linked.'],
  ['weakness', 'assets', 'Known weaknesses, apart from posture: on the asset page, as a filter and on the Overview, with CWE linked.'],
  ['catch-all-hits', 'assets', 'Counted beside the occurrences: findings that point to the asset but are not listed.'],
  ['evidence:outside-source', 'assets (1.6 copies)', 'A note on the evidence: occurrences this copy leaves out.'],
  ['builds, build:*, surface, code:*, scope:code:*', 'metadata', 'The Overview: what was analysed, and the scope of the code scan.'],
  ['release:artifact, binaries:artifact, runtime:*', 'metadata', 'The Overview: the files read and scanned, and which builds were run.'],
  ['source-commit', 'metadata', 'Pins links to source lines to this commit, rather than the purl’s tag.'],
  ['unused', 'metadata', 'The Overview: cryptography that is there but never used.'],
  ['image', 'tools', 'The tool’s container image, beside the tool.'],
];

/** The files cbom-tools writes beside the CBOM, and what the viewer does with each (Stage 3). */
const DELIVERABLES: [string, string][] = [
  [
    'migration.yaml',
    'The Migration view: each item with its status, what is known, who can fix it, what to move to and the assets it concerns, in the order of report.md (by group, then by status). An asset’s items are on its page and in the drawer, and Assets can filter and group by item.',
  ],
  [
    'inventory.yaml',
    'The matchers that bind findings to each asset and library, and the findings set aside: not cryptography (false_positives) or present but unused, each with its reason. On the Findings view and the asset page.',
  ],
  ['findings/*.json', 'The Findings view: every finding of each surface, what became of it, and what the run says about itself: the tools, the commit, the files scanned, the builds run.'],
  ['scope.yaml', 'The question behind each category, the builds with their targets, the output policy and who did the analysis: on the Overview and the Categories view.'],
  [
    'summary.md, report.md, provenance.md, README.md',
    'Documents, as written, with links between them and to the assets they name. HTML in them is shown as text, and images are not loaded.',
  ],
  ['evidence/*, builds/*', 'Listed in Documents. A build’s CBOM opens in the viewer with the same files, its findings narrowed to that build.'],
  ['levels.yaml, checklist.yaml', 'Shown as written. The CBOM already carries what they say (each algorithm’s levels, each category’s answer), and the viewer reads it there.'],
];

export function Methodology({ prep, refDate }: { prep?: Prepared; refDate: string }) {
  return (
    <div class="cv-stack cv-method">
      <div class="cv-head">
        <div class="tq-label">Methodology</div>
        <h1 class="report-title cv-title">How the viewer reads a CBOM</h1>
        <p class="report-body cv-lede">
          The viewer shows what a CycloneDX cryptography bill of materials states and makes one judgment of its own: the quantum posture of each asset.
          Everything else is the document's own content, arranged so that an absent field reads as “not stated” rather than as nothing.
        </p>
      </div>

      <Panel title="Quantum posture" right={<span class="small cv-muted">evaluated at {fmtDate(refDate)}</span>}>
        <table class="tq-table cv-rules cv-st">
          <colgroup>
            <col class="cv-c-rule" />
            <col />
            <col class="cv-c-basis" />
          </colgroup>
          <thead>
            <tr>
              <th>Posture</th>
              <th>When</th>
              <th>Basis</th>
            </tr>
          </thead>
          <tbody>
            {RULES.map((r) => (
              <tr key={r.p}>
                <td>
                  <span class="tq-posture tq-posture--plain" data-p={r.p}>
                    <Glyph p={r.p} />
                    {POSTURE_LABEL[r.p]}
                  </span>
                </td>
                <td class="cv-wrap">{r.when}</td>
                <td class="small cv-ink2" data-l="Basis">{r.basis}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Panel>

      <div class="cv-cols">
        <Panel title="How an algorithm is classified">
          <ol class="cv-steps report-body">
            <li>
              <b>Identify it</b> from, in turn, its name when the name says it is a hybrid, its <code>algorithmFamily</code>, its OID, its name, and
              finally its elliptic curve. The asset page says which field identified it.
            </li>
            <li>
              <b>Hybrids first</b>, judged on the post-quantum part.
            </li>
            <li>
              <b>Disallowed</b> if NIST no longer allows the algorithm, or its classical strength is below 112 bits. Strength is the stated{' '}
              <code>classicalSecurityLevel</code> when there is one, otherwise derived from key size, curve or digest size ({SP57}).
            </li>
            <li>
              <b>Quantum-vulnerable</b> for classical public-key cryptography. When the key size is not stated the asset stays Quantum-vulnerable and
              says the size is missing: a small key would make it Disallowed.
            </li>
            <li>
              <b>Quantum-safe</b> for NIST post-quantum standards and approved symmetric algorithms and hashes; other designs name their standing.
            </li>
            <li>
              <b>Stated by the CBOM</b> when none of these applies but the CBOM is one of Transilvania Quantum's and states that Shor's algorithm breaks it
              (<code>tq:cbom:levels:shor</code>, with its sources): Quantum-vulnerable, marked as stated by the CBOM.
            </li>
            <li>
              <b>Not assessed</b> otherwise.
            </li>
          </ol>
          <p class="small cv-muted cv-note">
            A stated <code>nistQuantumSecurityLevel</code> is shown but never decides a posture on its own. When it contradicts the table, the table wins
            and the asset page notes the contradiction as a data-quality issue. The same holds for a stated <code>tq:cbom:levels:shor</code>.
          </p>
        </Panel>

        <Panel title="Keys, certificates and protocols">
          <div class="report-body cv-prose">
            <p>These take the worst posture of what they are for or use, in the order Disallowed, Quantum-vulnerable, Not assessed, Hybrid, Quantum-safe:</p>
            <ul class="cv-bullets">
              <li>a key or other material: the algorithms it is a key for or made with;</li>
              <li>a certificate: its signature algorithm and the key it certifies;</li>
              <li>a protocol: the algorithms and cipher suites it uses, by reference or by name.</li>
            </ul>
            <p>
              A handshake protocol (TLS, DTLS, QUIC, SSH, IPsec, IKE) whose key exchange the CBOM does not state gets a “key exchange (not stated)”
              part, Not assessed, so it can never read as Quantum-safe on its symmetric parts alone. An RSA or finite-field key whose stated size falls
              below 112 bits of strength is Disallowed whatever its algorithm says.
            </p>
          </div>
        </Panel>
      </div>

      <Panel
        title="Transilvania Quantum's own properties"
        id="tq"
        right={
          <span class="small cv-muted">
            {prep ? (prep.tq ? `${prep.fileName} uses ${prep.tq.prefix}` : `${prep.fileName} has none`) : 'tq:cbom: or internal:cbom:'}
          </span>
        }
      >
        <p class="report-body cv-prose">
          CycloneDX lets a producer add properties under its own namespace. Ours are under <code>tq:cbom:</code> (or <code>internal:cbom:</code>, the
          default of the tools that write them). They record what the standard has no field for: where an asset is used, how it is known, which builds
          have it, why its levels are what they are, and how the analysis was done. The viewer reads these; any other property of ours is shown raw.
        </p>
        <table class="tq-table tq-table--compact cv-tq-props cv-st">
          <thead>
            <tr>
              <th>Property</th>
              <th>On</th>
              <th>What the viewer does with it</th>
            </tr>
          </thead>
          <tbody>
            {TQ_PROPS.map(([p, on, what]) => (
              <tr key={p}>
                <td class="tq-mono">{p}</td>
                <td class="cv-muted">{on}</td>
                <td>{what}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Panel>

      <Panel
        title="The files beside the CBOM"
        id="deliverables"
        right={<span class="small cv-muted">{prep?.deliverables ? `${prep.deliverables.files.length} files opened with ${prep.fileName}` : 'open a folder to read them'}</span>}
      >
        <p class="report-body cv-prose">
          cbom-tools writes the CBOM with the decisions and documents behind it. Opened as a folder, or embedded with it, the viewer reads them too. They are
          TQ’s decisions, reviewed by people; the posture beside each asset stays the viewer’s, from NIST’s decisions.
        </p>
        <table class="tq-table tq-table--compact cv-tq-props cv-files-table cv-st">
          <thead>
            <tr>
              <th>File</th>
              <th>What the viewer does with it</th>
            </tr>
          </thead>
          <tbody>
            {DELIVERABLES.map(([f, what]) => (
              <tr key={f}>
                <td class="tq-mono">{f}</td>
                <td>{what}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div class="cv-sub report-body cv-prose">
          <div class="tq-label">How a finding is bound to an asset</div>
          <p>
            An inventory entry claims a finding when one of its matchers holds: the same rule; a <code>path</code> equal to the finding’s file, or a folder
            that holds it when the path ends in <code>/</code>; every other key equal to the finding’s parameter, compared as text; a key ending in{' '}
            <code>~</code> a pattern, in Python’s syntax, that the whole value must match. These are cbom-tools’ rules, written again in the viewer, which
            shares no code with cbom-tools.
          </p>
          <p>
            A finding the CBOM cites as an occurrence is evidence. A catch-all rule finds a name wherever it appears: its hits are counted toward the asset,
            not listed. The rest is set aside by the inventory, as not cryptography or as present but unused. In a build’s CBOM, findings claimed for
            assets of other builds are shown as not in this CBOM. A finding none of these accounts for is shown as such.
          </p>
        </div>
        <div class="cv-sub report-body cv-prose">
          <div class="tq-label">The self-check</div>
          <p>
            With the CBOM, the inventory and the findings open together, the viewer checks its reading against the CBOM: every occurrence must name a
            finding, the matchers must bind the same findings to the same assets as the CBOM cites, and each asset’s catch-all count must be the one the CBOM
            states. The Findings view says whether they agree, and where they don’t. The CBOM is shown as it is either way.
          </p>
        </div>
      </Panel>

      <Panel title="Reference date" id="dates">
        <p class="report-body cv-prose">
          NIST's transition changes postures on fixed dates, so every posture is evaluated at today's date where the viewer runs: {fmtDate(refDate)}. These
          are the transition dates, each with its source.
        </p>
        <Timeline refDate={refDate} />
      </Panel>

      <div class="cv-cols">
        <Panel title="Conventions">
          <ul class="cv-bullets report-body">
            <li>An asset is identified by its bom-ref. Two assets may share a name; the viewer then shows what tells them apart.</li>
            <li>A field the CBOM leaves out is shown as “not stated”. A component without a dependencies entry has unknown dependencies, not none.</li>
            <li>
              Occurrence counts say how often a scanner found something, not how much it matters. Evidence is grouped by origin, then file, then line.
            </li>
            <li>When the CBOM has citations, a small mark beside a field names the source credited with it.</li>
            <li>
              Properties are shown as stated, grouped by namespace. The viewer reads Transilvania Quantum's own (below); it does not know what other
              vendors' properties mean, so none of them changes anything.
            </li>
            <li>CycloneDX 1.7 is read natively. 1.6 documents are read with their older field names; newer versions are read as 1.7.</li>
          </ul>
        </Panel>

        <Panel title="Your file stays here">
          <div class="report-body cv-prose">
            <p>
              The viewer is a single file. It makes no network requests: fonts and images are inside it, and a CBOM or folder you open is read in the
              browser and never sent anywhere. Served from a web server with <code>?cbom=</code>, it asks that server for the CBOM and the files of its
              folder, and nothing else. Links to source code, when a CBOM names its repository, open only when you follow them.
            </p>
            {prep && (
              <p class="small cv-muted">
                Open now: {prep.fileName}, CycloneDX {prep.model.doc.specVersion}.
              </p>
            )}
          </div>
        </Panel>
      </div>
    </div>
  );
}
