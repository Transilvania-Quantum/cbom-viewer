import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import { parseCbomText } from '../model/load';
import { buildModel } from '../model/build';
import { prepare, type Prepared } from '../model/prepare';
import { chooseCbom, decodeText, type FileSet } from '../model/files';
import { readDeliverables, withDeliverables } from '../model/folder';
import { TapNotes } from './phone';
import { folderDownload, saveBlob, saveFolder, setFromDrop, setFromFiles, setFromPage, setFromServer } from './files';
import type { PostureKey } from '../model/types';
import { localDay } from '../posture/posture';
import { fmtDate } from '../format';
import { serviceUrl } from './service';
import { AppBar, Tabs, Workspace, type TabId, type Theme } from './Shell';
import { Overview } from './views/Overview';
import { Assets } from './views/Assets';
import { AssetPage } from './views/AssetPage';
import { Components } from './views/Components';
import { Methodology } from './views/Methodology';
import { Categories } from './views/Categories';
import { Migration } from './views/Migration';
import { Documents } from './views/Documents';
import { Findings } from './views/Findings';
import { emptyFilters, type AssetFilters } from './views/filters';

interface Route {
  tab: TabId;
  /** #/asset/<key>: the full asset page. */
  asset?: string;
  /** #/components/<key>: a component in the drawer. */
  component?: string;
  /** #/methodology/<anchor>, #/categories/<category>, #/migration/<item> */
  anchor?: string;
  /** #/documents/<path>: a file of the folder. */
  doc?: string;
}

const TABS: TabId[] = ['overview', 'assets', 'categories', 'components', 'migration', 'findings', 'documents', 'methodology'];

function parseHash(hash: string): Route | undefined {
  const parts = hash.replace(/^#\/?/, '').split('/');
  const head = parts[0];
  const rest = parts.slice(1).join('/');
  const tail = rest ? safeDecode(rest) : undefined;
  if (head === 'asset' && tail) return { tab: 'assets', asset: tail };
  if (head === 'components') return { tab: 'components', component: tail };
  if (head === 'methodology') return { tab: 'methodology', anchor: tail };
  if (head === 'categories') return { tab: 'categories', anchor: tail && `cat-${tail}` };
  if (head === 'migration') return { tab: 'migration', anchor: tail && `item-${tail}` };
  if (head === 'documents') return { tab: 'documents', doc: tail };
  if (head === 'findings') return { tab: 'findings', anchor: tail && `fnd-${tail}` };
  if ((TABS as string[]).includes(head)) return { tab: head as TabId };
  return undefined;
}

function safeDecode(s: string) {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}

interface Loading {
  name: string;
  done: number;
  total: number;
  step: string;
}

interface ImportError {
  title: string;
  message: string;
  name?: string;
}

const THEME_KEY = 'tq-cbom-viewer:theme';

function initialTheme(): Theme {
  try {
    const t = localStorage.getItem(THEME_KEY);
    if (t === 'light' || t === 'dark') return t;
  } catch {
    /* storage unavailable: file:// in some browsers */
  }
  return 'light';
}

/**
 * Lets the browser paint between the steps of opening a large file. A tab in
 * the background gets no animation frames, so a short timeout also moves on.
 */
function nextPaint() {
  return new Promise<void>((resolve) => {
    let done = false;
    const go = () => {
      if (done) return;
      done = true;
      setTimeout(resolve, 0);
    };
    requestAnimationFrame(go);
    setTimeout(go, 50);
  });
}

export function App() {
  const [refDate] = useState(localDay);
  const [theme, setTheme] = useState<Theme>(initialTheme);
  const [prep, setPrep] = useState<Prepared>();
  const [loading, setLoading] = useState<Loading>();
  const [error, setError] = useState<ImportError>();
  const [route, setRoute] = useState<Route | undefined>(() => parseHash(location.hash));
  const [filters, setFilters] = useState<AssetFilters>(emptyFilters);
  const [selAsset, setSelAsset] = useState<string>();
  const [dragging, setDragging] = useState(false);
  /** The CBOM as it was read, byte for byte, to download when it was opened alone; and whether our server gave it. */
  const [source, setSource] = useState<{ blob: Blob; name: string; served: boolean }>();
  const [saving, setSaving] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const folderInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    // A phone's browser draws its own bar in this colour: the shell's.
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', getComputedStyle(document.documentElement).getPropertyValue('--shell').trim());
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {
      /* not kept between visits */
    }
  }, [theme]);

  useEffect(() => {
    const onHash = () => setRoute(parseHash(location.hash));
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  // A full page (asset, methodology anchor) starts at its top or at its anchor,
  // also when the address is opened before the CBOM has been read.
  const ready = !!prep && !loading;
  useEffect(() => {
    if (route?.anchor) document.getElementById(route.anchor)?.scrollIntoView({ block: 'start' });
    else if (route?.asset || route?.doc || ['methodology', 'categories', 'migration', 'documents', 'findings'].includes(route?.tab ?? '')) window.scrollTo(0, 0);
  }, [route?.tab, route?.asset, route?.anchor, route?.doc, ready]);

  /**
   * Opens the CBOM among the files given (one file, or a folder of
   * deliverables) and, when there are more files, what cbom-tools writes
   * beside it.
   */
  const openSet = useCallback(
    async (set: FileSet, cbomPath?: string) => {
      setError(undefined);
      const path = cbomPath ?? chooseCbom([...set.files.keys()]);
      const shown = set.folder ? `${set.folder}/${path ?? ''}` : (path ?? set.files.keys().next().value ?? 'files');
      if (!path || !set.files.has(path)) {
        setLoading(undefined);
        setError({
          title: 'No CBOM among these files',
          message: `The viewer looks for cbom.cdx.json, or another *.cdx.json or bom.json, at the top of the folder. ${set.files.size} file${set.files.size === 1 ? '' : 's'} given, none of them a CBOM.`,
          name: set.folder,
        });
        return;
      }
      const name = path.split('/').pop()!;
      const more = set.files.size > 1 || !!set.fetch;
      const total = more ? 5 : 3;
      try {
        setLoading({ name: shown, done: 0, total, step: 'Reading the JSON' });
        await nextPaint();
        const bytes = await set.files.get(path)!.bytes();
        const r = parseCbomText(decodeText(bytes));
        if (!r.ok) {
          setLoading(undefined);
          setError({ title: r.title, message: r.message, name: shown });
          return;
        }
        setLoading({ name: shown, done: 1, total, step: 'Linking assets, components and evidence' });
        await nextPaint();
        const model = buildModel(r.json, r.notices, bytes.length);
        setLoading({ name: shown, done: 2, total, step: 'Classifying quantum posture' });
        await nextPaint();
        let p = prepare(model, name, refDate);
        if (more) {
          let done = 3;
          const d = await readDeliverables(set, path, p, async (step) => {
            setLoading({ name: shown, done: done++, total, step });
            await nextPaint();
          });
          p = withDeliverables(p, d);
        }
        setPrep(p);
        setSource({ blob: new Blob([bytes], { type: 'application/json' }), name, served: !!set.served });
        setFilters(emptyFilters());
        setSelAsset(undefined);
        setLoading(undefined);
        document.title = `${set.folder ? set.folder + ' · ' : ''}${name} · CBOM Viewer`;
        // Keep the tab the reader is on, unless the address names something this file doesn't have.
        const r0 = parseHash(location.hash);
        const d = p.deliverables;
        if (
          !r0 ||
          (r0.component && !model.nodes.has(r0.component)) ||
          (r0.asset && !model.nodes.get(r0.asset)?.asset) ||
          (r0.tab === 'migration' && !d?.migration) ||
          (r0.tab === 'findings' && !d?.findings) ||
          (r0.tab === 'documents' && !d) ||
          (r0.tab === 'categories' && !p.tq?.categories.length)
        )
          // In place of this entry, not after it: Back then leaves at the first press.
          location.replace('#/overview');
      } catch (e) {
        setLoading(undefined);
        setError({
          title: 'This file could not be read',
          message: `The viewer stopped while reading it: ${e instanceof Error ? e.message : String(e)}. The file may be damaged or not a CycloneDX BOM.`,
          name: shown,
        });
      }
    },
    [refDate],
  );

  // A CBOM embedded in the page (scripts/embed.mjs), or ?cbom= next to it when served over http(s).
  useEffect(() => {
    const page = setFromPage();
    if (page) {
      void openSet(page.set, page.cbomPath).catch((e: unknown) =>
        setError({ title: 'The CBOM inside this page is damaged', message: e instanceof Error ? e.message : String(e), name: page.cbomPath }),
      );
      return;
    }
    const param = new URLSearchParams(location.search).get('cbom');
    if (!param) return;
    if (location.protocol !== 'http:' && location.protocol !== 'https:') {
      setError({ title: 'The CBOM in the address could not be fetched', message: 'A ?cbom= address works only when the viewer is served over http or https. Open the file instead.' });
      return;
    }
    let url: URL;
    try {
      url = new URL(param, location.href);
    } catch {
      setError({ title: 'The CBOM address is not valid', message: `“${param}” is not an address.` });
      return;
    }
    if (url.origin !== location.origin) {
      setError({
        title: 'The CBOM address points elsewhere',
        message: 'The viewer fetches a CBOM only from the server it was loaded from, so a file never comes from, or reveals anything to, another site.',
      });
      return;
    }
    const name = decodeURIComponent(url.pathname.split('/').pop() || 'CBOM');
    setLoading({ name, done: 0, total: 3, step: 'Fetching' });
    fetch(url, { credentials: 'same-origin' })
      .then(async (res) => {
        if (!res.ok) throw new Error(`the server answered ${res.status} ${res.statusText}`.trim());
        const served = await setFromServer(url, await res.blob());
        await openSet(served.set, served.cbomPath);
      })
      .catch((e: unknown) => {
        setLoading(undefined);
        setError({ title: 'The CBOM could not be fetched', message: `${url.pathname}: ${e instanceof Error ? e.message : String(e)}.`, name });
      });
  }, [openSet]);

  // Drop a file anywhere on the window.
  useEffect(() => {
    let depth = 0;
    const hasFiles = (e: DragEvent) => !!e.dataTransfer && [...e.dataTransfer.types].includes('Files');
    const enter = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      depth++;
      setDragging(true);
    };
    const over = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      e.dataTransfer!.dropEffect = 'copy';
    };
    const leave = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      depth = Math.max(0, depth - 1);
      if (!depth) setDragging(false);
    };
    const drop = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      depth = 0;
      setDragging(false);
      setFromDrop(e.dataTransfer!)
        .then((set) => (set.files.size ? openSet(set) : undefined))
        .catch((err: unknown) => setError({ title: 'What was dropped could not be read', message: err instanceof Error ? err.message : String(err) }));
    };
    window.addEventListener('dragenter', enter);
    window.addEventListener('dragover', over);
    window.addEventListener('dragleave', leave);
    window.addEventListener('drop', drop);
    return () => {
      window.removeEventListener('dragenter', enter);
      window.removeEventListener('dragover', over);
      window.removeEventListener('dragleave', leave);
      window.removeEventListener('drop', drop);
    };
  }, [openSet]);

  const pickFile = () => fileInput.current?.click();
  const pickFolder = () => folderInput.current?.click();

  /** What was opened is what is saved: the CBOM alone, or its whole folder. */
  const download = async () => {
    const d = prep?.deliverables;
    if (!d) {
      if (source) saveBlob(source.blob, source.name);
      return;
    }
    setSaving(true);
    try {
      await saveFolder(d.set, d.cbomPath);
    } catch (e) {
      setError({ title: 'The folder could not be downloaded', message: e instanceof Error ? e.message : String(e), name: d.folder });
    } finally {
      setSaving(false);
    }
  };

  const showAssets = (patch: Partial<AssetFilters>) => {
    setFilters({ ...emptyFilters(), groupBy: filters.groupBy, compact: filters.compact, ...patch });
    setSelAsset(undefined);
    location.hash = '#/assets';
  };

  const tab: TabId = route?.tab ?? 'overview';
  const showingEmpty = !prep && tab !== 'methodology';
  const sys = prep?.model.system;

  let body;
  if (loading) {
    body = (
      <Workspace>
        <div class="tq-loading cv-center" role="status">
          <div class="tq-row">
            <span>
              Opening {loading.name} · {loading.step}
            </span>
            <span class="tq-mono">
              {loading.done} / {loading.total}
            </span>
          </div>
          <div class="tq-progress">
            <span style={{ width: `${Math.round((100 * loading.done) / loading.total)}%` }} />
          </div>
          <div class="small cv-muted cv-gap-top">The files are read in this browser and stay on this device.</div>
        </div>
      </Workspace>
    );
  } else if (error && !prep) {
    body = (
      <Workspace>
        <ErrorState error={error} onOpen={pickFile} onOpenFolder={pickFolder} />
      </Workspace>
    );
  } else if (showingEmpty) {
    body = (
      <Workspace>
        <div class="tq-empty cv-center">
          <h3>No CBOM open yet</h3>
          <p>
            Open a CycloneDX 1.6 or 1.7 cryptography bill of materials in JSON, or the folder it came in, with the deliverables beside it
            <span class="cv-hover-only">, or drop either on this window</span>. Files are read in this browser and never leave this device.
          </p>
          <button type="button" class="tq-btn tq-btn--primary" onClick={pickFile}>
            Open CBOM
          </button>{' '}
          <button type="button" class="tq-btn" onClick={pickFolder}>
            Open a folder
          </button>{' '}
          <a class="tq-btn" href="#/methodology">
            How the viewer reads a CBOM
          </a>
        </div>
      </Workspace>
    );
  } else if (tab === 'methodology' || !prep) {
    body = (
      <Workspace>
        <Methodology prep={prep} refDate={refDate} />
      </Workspace>
    );
  } else if (tab === 'overview') {
    body = (
      <Workspace>
        <Overview
          prep={prep}
          onPosture={(p: PostureKey) => showAssets({ posture: new Set([p]) })}
          onKind={(k: string) => showAssets({ kind: new Set([k]) })}
          onWeakness={() => showAssets({ weakness: new Set(['yes']) })}
        />
      </Workspace>
    );
  } else if (tab === 'assets' && route?.asset) {
    const node = prep.model.nodes.get(route.asset);
    body = (
      <Workspace>
        {node?.asset ? (
          <AssetPage prep={prep} node={node} />
        ) : (
          <div class="tq-empty cv-center">
            <h3>No asset with this bom-ref in {prep.fileName}</h3>
            <p class="cv-wrap">
              The address names <span class="tq-mono">{route.asset}</span>, which this CBOM does not have. It may come from another file.
            </p>
            <a class="tq-btn" href="#/assets">
              Show all assets
            </a>
          </div>
        )}
      </Workspace>
    );
  } else if (tab === 'categories') {
    body = (
      <Workspace>
        {prep.tq?.categories.length ? (
          <Categories prep={prep} onList={(c) => showAssets({ category: new Set([c]), groupBy: 'posture' })} />
        ) : (
          <div class="tq-empty cv-center">
            <h3>This CBOM states no categories</h3>
            <p>Categories come from the producer's own property, tq:cbom:category, which {prep.fileName} does not have.</p>
            <a class="tq-btn" href="#/assets">
              Show all assets
            </a>
          </div>
        )}
      </Workspace>
    );
  } else if (tab === 'migration') {
    body = (
      <Workspace>
        {prep.deliverables?.migration ? (
          <Migration prep={prep} onList={(item) => showAssets({ item: new Set([item]), groupBy: 'posture' })} />
        ) : (
          <NotInFolder what="No migration items" file="migration.yaml" prep={prep} />
        )}
      </Workspace>
    );
  } else if (tab === 'documents') {
    body = (
      <Workspace>
        {prep.deliverables ? (
          <Documents
            prep={prep}
            path={route?.doc}
            onOpenCbom={(path) => {
              const set = prep.deliverables!.set;
              location.hash = '#/overview';
              void openSet(set, path);
            }}
          />
        ) : (
          <NotInFolder what="No documents" file="summary.md or report.md" prep={prep} />
        )}
      </Workspace>
    );
  } else if (tab === 'findings') {
    body = (
      <Workspace>
        {prep.deliverables?.findings ? <Findings prep={prep} /> : <NotInFolder what="No findings" file="findings/*.json" prep={prep} />}
      </Workspace>
    );
  } else if (tab === 'assets') {
    body = <Assets prep={prep} filters={filters} setFilters={setFilters} selected={selAsset} setSelected={setSelAsset} />;
  } else {
    body = (
      <Components
        prep={prep}
        selected={route?.component}
        setSelected={(k) => (location.hash = k ? `#/components/${encodeURIComponent(k)}` : '#/components')}
      />
    );
  }

  return (
    <div class="cv-app">
      <AppBar
        crumb={
          prep
            ? {
                file: prep.deliverables?.folder ? `${prep.deliverables.folder}/${prep.deliverables.cbomPath}` : prep.fileName,
                scope: sys ? `${sys.name}${sys.version ? ' ' + sys.version : ''}` : 'system not stated',
                date: fmtDate(prep.model.doc.timestamp),
              }
            : undefined
        }
        // Beside the website's own examples, never beside a CBOM the reader brought.
        service={source?.served ? serviceUrl(import.meta.env.VITE_SERVICE_URL, document.referrer, location.origin) : undefined}
        onOpen={pickFile}
        onOpenFolder={pickFolder}
        download={
          source && prep && !loading
            ? {
                ...(prep.deliverables ? folderDownload(prep.deliverables.set) : { label: 'Download CBOM', title: 'The file as it was opened' }),
                busy: saving,
                run: () => void download(),
              }
            : undefined
        }
        theme={theme}
        onTheme={() => setTheme(theme === 'light' ? 'dark' : 'light')}
      />
      <Tabs
        active={loading || showingEmpty ? undefined : tab}
        enabled={!!prep && !loading}
        counts={
          prep
            ? {
                assets: prep.model.assets.length,
                categories: prep.tq?.categories.length,
                components: prep.model.others.length + (sys ? 1 : 0),
                migration: prep.deliverables?.migration?.items.length,
                // Findings has no count here: they are raw tool results, and a visitor would read it as so many problems.
                documents: prep.deliverables?.files.filter((f) => f.role !== 'cbom').length,
              }
            : undefined
        }
        has={{
          categories: !!prep?.tq?.categories.length,
          migration: !!prep?.deliverables?.migration,
          findings: !!prep?.deliverables?.findings,
          documents: !!prep?.deliverables?.files.some((f) => f.role !== 'cbom'),
        }}
      />
      <div class="cv-body">
        {error && prep && !loading && <ErrorBanner error={error} onDismiss={() => setError(undefined)} />}
        {body}
      </div>
      <input
        ref={fileInput}
        type="file"
        accept=".json,.cdx,.xml,.yaml,.yml,.md,application/json"
        multiple
        class="cv-sr"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(e) => {
          const input = e.target as HTMLInputElement;
          const files = input.files ? [...Array.from(input.files)] : [];
          input.value = '';
          if (files.length) void openSet(setFromFiles(files));
        }}
      />
      <input
        ref={folderInput}
        type="file"
        // true, not '': Preact sets the DOM property, where '' means false and the picker takes files only.
        {...{ webkitdirectory: true }}
        class="cv-sr"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(e) => {
          const input = e.target as HTMLInputElement;
          const files = input.files ? [...Array.from(input.files)] : [];
          input.value = '';
          if (files.length) void openSet(setFromFiles(files));
        }}
      />
      <TapNotes />
      {dragging && (
        <div class="cv-drop" aria-hidden="true">
          <div class="cv-drop-box">
            <h3>Drop the CBOM, or its folder, to open it</h3>
            <p>A CycloneDX JSON file, or the folder with its deliverables. They are read here and stay on this computer.</p>
          </div>
        </div>
      )}
    </div>
  );
}

function ErrorState({ error, onOpen, onOpenFolder }: { error: ImportError; onOpen: () => void; onOpenFolder: () => void }) {
  return (
    <div class="tq-empty cv-center cv-import-error" role="alert">
      <h3>{error.title}</h3>
      {error.name && <p class="tq-mono cv-muted">{error.name}</p>}
      <p class="tq-field-msg cv-error-msg">{error.message}</p>
      <button type="button" class="tq-btn tq-btn--primary" onClick={onOpen}>
        Open another file
      </button>{' '}
      <button type="button" class="tq-btn" onClick={onOpenFolder}>
        Open a folder
      </button>
    </div>
  );
}

/** An import error while another CBOM stays open: the open one is kept. */
function ErrorBanner({ error, onDismiss }: { error: ImportError; onDismiss: () => void }) {
  return (
    <div class="cv-error-banner" role="alert">
      <div>
        <b>{error.title}</b>
        {error.name && <span class="tq-mono"> · {error.name}</span>}
        <div class="tq-field-msg">{error.message}</div>
        <div class="small cv-muted">The CBOM you had open is still shown.</div>
      </div>
      <button type="button" class="tq-btn tq-btn--ghost" onClick={onDismiss}>
        Dismiss
      </button>
    </div>
  );
}

/** A view whose file is not among those opened. */
function NotInFolder({ what, file, prep }: { what: string; file: string; prep: Prepared }) {
  return (
    <div class="tq-empty cv-center">
      <h3>{what} beside this CBOM</h3>
      <p>
        This view shows {file} from the CBOM's folder. {prep.deliverables ? 'The folder opened has none.' : `${prep.fileName} was opened alone: open its folder to see it.`}
      </p>
      <a class="tq-btn" href="#/overview">
        Back to the overview
      </a>
    </div>
  );
}
