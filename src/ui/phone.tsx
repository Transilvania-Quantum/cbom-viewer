/**
 * The viewer on a phone: the same page and the same content, laid out for a
 * narrow screen. What CSS can't do alone is here: the filters and the drawer
 * become sheets over the view, and what a tooltip says is shown on a tap.
 */
import type { RefObject } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { CloseIcon } from './parts/bits';

/** A phone, or a tablet held upright: the same width as the one-column rules in app.css. */
const NARROW = '(max-width: 900px)';

function useMedia(query: string): boolean {
  const [on, setOn] = useState(() => matchMedia(query).matches);
  useEffect(() => {
    const m = matchMedia(query);
    const change = () => setOn(m.matches);
    change();
    m.addEventListener('change', change);
    return () => m.removeEventListener('change', change);
  }, [query]);
  return on;
}

export function useNarrow(): boolean {
  return useMedia(NARROW);
}

const inSheet = () => !!(history.state as { cvSheet?: boolean } | null)?.cvSheet;

/**
 * On a narrow screen, something open over the view: the page behind doesn't scroll,
 * focus goes in and comes back, and the phone's Back closes it, as it would a
 * page. Returns what its own close button does. On a wider screen it changes
 * nothing. `address` is for a sheet the address already names (a component):
 * Back closes that one without help.
 */
export function useSheet(open: boolean, close: () => void, ref: RefObject<HTMLElement | null>, address = false): () => void {
  const on = useNarrow() && open;
  const latest = useRef(close);
  latest.current = close;
  useEffect(() => {
    if (!on) return;
    const from = document.activeElement as HTMLElement | null;
    const at = location.href;
    document.documentElement.classList.add('cv-locked');
    ref.current?.focus({ preventScroll: true });
    if (!address && !inSheet()) history.pushState({ cvSheet: true }, '');
    // A link followed inside the sheet also fires popstate, at another address:
    // the sheet stays open behind it, and Back returns to it.
    const back = () => {
      if (location.href === at && !inSheet()) latest.current();
    };
    if (!address) window.addEventListener('popstate', back);
    return () => {
      window.removeEventListener('popstate', back);
      document.documentElement.classList.remove('cv-locked');
      if (from?.isConnected) from.focus({ preventScroll: true });
    };
  }, [on]);
  return () => (on && !address && inSheet() ? history.back() : close());
}

/**
 * A finger can't hover, so on a touch screen a tap on anything with a tooltip
 * (a term, a status, a tag) shows its words at the foot of the screen. Links
 * and buttons keep their own tap.
 */
export function TapNotes() {
  const touch = useMedia('(hover: none)');
  const [note, setNote] = useState<string>();
  useEffect(() => {
    if (!touch) return setNote(undefined);
    const tap = (e: Event) => {
      const el = e.target instanceof Element ? e.target : undefined;
      if (el?.closest('.cv-tapnote')) return;
      const has = el?.closest('a, button, summary, select, input, label, .cv-row') ? undefined : el?.closest('[title]');
      setNote(has?.getAttribute('title') || undefined);
    };
    document.addEventListener('click', tap);
    return () => document.removeEventListener('click', tap);
  }, [touch]);
  return (
    <div role="status">
      {note && (
        <div class="cv-tapnote">
          <p>{note}</p>
          <button type="button" class="cv-icon-toggle" onClick={() => setNote(undefined)} aria-label="Close">
            <CloseIcon />
          </button>
        </div>
      )}
    </div>
  );
}
