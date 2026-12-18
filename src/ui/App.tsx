import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import { parseCbomText } from '../model/load';
import { buildModel } from '../model/build';
import { prepare, type Prepared } from '../model/prepare';
import type { PostureKey } from '../model/types';
import { localDay } from '../posture/posture';
import { fmtBytes, fmtDate } from '../format';
import { AppBar, Tabs, Workspace, type TabId, type Theme } from './Shell';
import { Overview } from './views/Overview';
import { Assets } from './views/Assets';
import { AssetPage } from './views/AssetPage';
import { Components } from './views/Components';
import { Methodology } from './views/Methodology';
import { Categories } from './views/Categories';
import { emptyFilters, type AssetFilters } from './views/filters';

interface Route {
  tab: TabId;
  /** #/asset/<key>: the full asset page. */
  asset?: string;
  /** #/components/<key>: a component in the drawer. */
  component?: string;
  /** #/methodology/<anchor>, #/categories/<category> */
  anchor?: string;
}

const TABS: TabId[] = ['overview', 'assets', 'categories', 'components', 'methodology'];

function parseHash(hash: string): Route | undefined {
  const parts = hash.replace(/^#\/?/, '').split('/');
  const head = parts[0];
  const rest = parts.slice(1).join('/');
  const tail = rest ? safeDecode(rest) : undefined;
  if (head === 'asset' && tail) return { tab: 'assets', asset: tail };
  if (head === 'components') return { tab: 'components', component: tail };
  if (head === 'methodology') return { tab: 'methodology', anchor: tail };
  if (head === 'categories') return { tab: 'categories', anchor: tail && `cat-${tail}` };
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

/** Decodes the base64 that scripts/embed.mjs writes, back to the file's exact bytes. */
function fromBase64(s: string): Uint8Array<ArrayBuffer> {
  const bin = atob(s.replace(/\s+/g, ''));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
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
  /** The file as it was read, byte for byte, for Download CBOM. */
  const [source, setSource] = useState<{ blob: Blob; name: string }>();
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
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
    else if (route?.asset || route?.tab === 'methodology' || route?.tab === 'categories') window.scrollTo(0, 0);
  }, [route?.tab, route?.asset, route?.anchor, ready]);

  const open = useCallback(
    async (text: string, name: string, blob: Blob) => {
      setError(undefined);
      try {
        setLoading({ name, done: 0, total: 3, step: 'Reading the JSON' });
        await nextPaint();
        const r = parseCbomText(text);
        if (!r.ok) {
          setLoading(undefined);
          setError({ title: r.title, message: r.message, name });
          return;
        }
        setLoading({ name, done: 1, total: 3, step: 'Linking assets, components and evidence' });
        await nextPaint();
        const model = buildModel(r.json, r.notices, blob.size);
        setLoading({ name, done: 2, total: 3, step: 'Classifying quantum posture' });
        await nextPaint();
        const p = prepare(model, name, refDate);
        setPrep(p);
        setSource({ blob, name });
        setFilters(emptyFilters());
        setSelAsset(undefined);
        setLoading(undefined);
        document.title = `${name} · CBOM Viewer`;
        // Keep the tab the reader is on, unless the address names an asset or component of another file.
        const r0 = parseHash(location.hash);
        if (!r0 || (r0.component && !model.nodes.has(r0.component)) || (r0.asset && !model.nodes.get(r0.asset)?.asset)) location.hash = '#/overview';
      } catch (e) {
        setLoading(undefined);
        setError({
          title: 'This file could not be read',
          message: `The viewer stopped while reading it: ${e instanceof Error ? e.message : String(e)}. The file may be damaged or not a CycloneDX BOM.`,
          name,
        });
      }
    },
    [refDate],
  );

  const openFile = useCallback(
    async (file: File) => {
      setLoading({ name: file.name, done: 0, total: 3, step: `Reading ${fmtBytes(file.size)}` });
      try {
        const text = await file.text();
        await open(text, file.name, file);
      } catch (e) {
        setLoading(undefined);
        setError({ title: 'This file could not be opened', message: e instanceof Error ? e.message : String(e), name: file.name });
      }
    },
    [open],
  );

  // A CBOM embedded in the page (scripts/embed.mjs), or ?cbom= next to it when served over http(s).
  useEffect(() => {
    const el = document.getElementById('cbom-data');
    const embedded = el?.textContent?.trim();
    if (el && embedded) {
      const name = el.dataset.name || 'embedded CBOM';
      try {
        const bytes: Uint8Array<ArrayBuffer> = el.dataset.encoding === 'base64' ? fromBase64(embedded) : new TextEncoder().encode(embedded);
        void open(new TextDecoder().decode(bytes), name, new Blob([bytes], { type: 'application/json' }));
      } catch (e) {
        setError({ title: 'The CBOM inside this page is damaged', message: e instanceof Error ? e.message : String(e), name });
      }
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
        const blob = await res.blob();
        await open(await blob.text(), name, blob);
      })
      .catch((e: unknown) => {
        setLoading(undefined);
        setError({ title: 'The CBOM could not be fetched', message: `${url.pathname}: ${e instanceof Error ? e.message : String(e)}.`, name });
      });
  }, [open]);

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
      const f = e.dataTransfer!.files[0];
      if (f) void openFile(f);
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
  }, [openFile]);

  const pickFile = () => fileInput.current?.click();

  const download = () => {
    if (!source) return;
    const url = URL.createObjectURL(source.blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = source.name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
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
          <div class="small cv-muted cv-gap-top">The file is read in this browser and stays on this computer.</div>
        </div>
      </Workspace>
    );
  } else if (error && !prep) {
    body = (
      <Workspace>
        <ErrorState error={error} onOpen={pickFile} />
      </Workspace>
    );
  } else if (showingEmpty) {
    body = (
      <Workspace>
        <div class="tq-empty cv-center">
          <h3>No CBOM open yet</h3>
          <p>
            Open a CycloneDX 1.6 or 1.7 cryptography bill of materials in JSON, or drop it on this window. It is read in this browser and never leaves this
            computer.
          </p>
          <button type="button" class="tq-btn tq-btn--primary" onClick={pickFile}>
            Open CBOM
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
                file: prep.fileName,
                scope: sys ? `${sys.name}${sys.version ? ' ' + sys.version : ''}` : 'system not stated',
                date: fmtDate(prep.model.doc.timestamp),
              }
            : undefined
        }
        onOpen={pickFile}
        onDownload={source && prep && !loading ? download : undefined}
        theme={theme}
        onTheme={() => setTheme(theme === 'light' ? 'dark' : 'light')}
      />
      <Tabs
        active={loading || showingEmpty ? undefined : tab}
        enabled={!!prep && !loading}
        counts={
          prep ? { assets: prep.model.assets.length, categories: prep.tq?.categories.length, components: prep.model.others.length + (sys ? 1 : 0) } : undefined
        }
        categories={!!prep?.tq?.categories.length}
      />
      <div class="cv-body">
        {error && prep && !loading && <ErrorBanner error={error} onDismiss={() => setError(undefined)} />}
        {body}
      </div>
      <input
        ref={fileInput}
        type="file"
        accept=".json,.cdx,.xml,application/json"
        class="cv-sr"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(e) => {
          const input = e.target as HTMLInputElement;
          const f = input.files?.[0];
          input.value = '';
          if (f) void openFile(f);
        }}
      />
      {dragging && (
        <div class="cv-drop" aria-hidden="true">
          <div class="cv-drop-box">
            <h3>Drop the CBOM to open it</h3>
            <p>A CycloneDX JSON file. It is read here and stays on this computer.</p>
          </div>
        </div>
      )}
    </div>
  );
}

function ErrorState({ error, onOpen }: { error: ImportError; onOpen: () => void }) {
  return (
    <div class="tq-empty cv-center cv-import-error" role="alert">
      <h3>{error.title}</h3>
      {error.name && <p class="tq-mono cv-muted">{error.name}</p>}
      <p class="tq-field-msg cv-error-msg">{error.message}</p>
      <button type="button" class="tq-btn tq-btn--primary" onClick={onOpen}>
        Open another file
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
