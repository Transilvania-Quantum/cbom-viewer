/**
 * Markdown, for the documents beside a CBOM (summary.md, report.md,
 * provenance.md). marked reads it into tokens; this file turns them into
 * elements, never into HTML: a document cannot put markup or scripts into
 * the page, and raw HTML in it is shown as text.
 */
import { Fragment, type ComponentChildren } from 'preact';
import { lexer, type Token, type Tokens } from 'marked';

export interface MdLinks {
  /** Where a link of the document goes: an address in the viewer, an outside address, or nowhere (shown as text with a reason). */
  href(href: string): { to: string; external?: boolean } | { none: string };
  /** A code span that names something the viewer can show: an asset, a file of the folder. */
  code?(text: string): ComponentChildren | undefined;
  /** The id of a heading, so that #section links find it. */
  headingId(text: string): string;
}

/** GitHub's heading ids: lower case, spaces to dashes, punctuation dropped. */
export function slug(text: string): string {
  return text
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s_-]/gu, '')
    .replace(/\s/g, '-');
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0', mdash: '\u2014', ndash: '\u2013', hellip: '\u2026' };
export function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === '#') {
      const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : m;
    }
    return ENTITIES[e.toLowerCase()] ?? m;
  });
}

function plainText(tokens: Token[] | undefined): string {
  return (tokens ?? [])
    .map((t) => {
      const tt = t as Tokens.Generic;
      return Array.isArray(tt.tokens) ? plainText(tt.tokens as Token[]) : typeof tt.text === 'string' ? decodeEntities(tt.text) : '';
    })
    .join('');
}

export function Markdown({ text, links }: { text: string; links: MdLinks }) {
  const tokens = lexer(text);
  return <div class="cv-md">{blocks(tokens, links)}</div>;
}

function blocks(tokens: Token[], links: MdLinks): ComponentChildren[] {
  return tokens.map((t, i) => block(t, links, i));
}

function block(t: Token, links: MdLinks, key: number): ComponentChildren {
  switch (t.type) {
    case 'space':
    case 'def':
      return null;
    case 'heading': {
      const h = t as Tokens.Heading;
      const id = links.headingId(plainText(h.tokens));
      const Tag = (`h${Math.min(6, Math.max(1, h.depth))}`) as 'h1';
      return (
        <Tag key={key} id={id} class={`cv-md-h${h.depth}`}>
          {inline(h.tokens, links)}
        </Tag>
      );
    }
    case 'paragraph':
      return <p key={key}>{inline((t as Tokens.Paragraph).tokens, links)}</p>;
    case 'text': {
      const tt = t as Tokens.Text;
      return <Fragment key={key}>{tt.tokens ? inline(tt.tokens, links) : decodeEntities(tt.text)}</Fragment>;
    }
    case 'list': {
      const l = t as Tokens.List;
      const items = l.items.map((it, j) => <li key={j}>{blocks(it.tokens, links)}</li>);
      return l.ordered ? (
        <ol key={key} start={typeof l.start === 'number' && l.start !== 1 ? l.start : undefined}>
          {items}
        </ol>
      ) : (
        <ul key={key}>{items}</ul>
      );
    }
    case 'blockquote':
      return <blockquote key={key}>{blocks((t as Tokens.Blockquote).tokens, links)}</blockquote>;
    case 'code':
      return (
        <pre key={key} class="cv-md-code">
          <code>{(t as Tokens.Code).text}</code>
        </pre>
      );
    case 'hr':
      return <hr key={key} />;
    case 'table': {
      const tb = t as Tokens.Table;
      const align = (a: string | null) => (a === 'right' ? 'num' : a === 'center' ? 'cv-center-cell' : undefined);
      return (
        <div key={key} class="cv-md-table">
          <table class="tq-table tq-table--compact">
            <thead>
              <tr>
                {tb.header.map((c, j) => (
                  <th key={j} class={align(c.align)}>
                    {inline(c.tokens, links)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {tb.rows.map((r, j) => (
                <tr key={j}>
                  {r.map((c, k) => (
                    <td key={k} class={align(c.align)}>
                      {inline(c.tokens, links)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    }
    case 'html':
      return (
        <pre key={key} class="cv-md-code">
          {(t as Tokens.HTML).text}
        </pre>
      );
    default: {
      const g = t as Tokens.Generic;
      if (Array.isArray(g.tokens)) return <div key={key}>{blocks(g.tokens as Token[], links)}</div>;
      return typeof g.text === 'string' ? <p key={key}>{decodeEntities(g.text)}</p> : null;
    }
  }
}

function inline(tokens: Token[] | undefined, links: MdLinks): ComponentChildren[] {
  return (tokens ?? []).map((t, i) => {
    switch (t.type) {
      case 'text': {
        const tt = t as Tokens.Text;
        return <Fragment key={i}>{tt.tokens ? inline(tt.tokens, links) : decodeEntities(tt.text)}</Fragment>;
      }
      case 'escape':
        return <Fragment key={i}>{(t as Tokens.Escape).text}</Fragment>;
      case 'strong':
        return <strong key={i}>{inline((t as Tokens.Strong).tokens, links)}</strong>;
      case 'em':
        return <em key={i}>{inline((t as Tokens.Em).tokens, links)}</em>;
      case 'del':
        return <del key={i}>{inline((t as Tokens.Del).tokens, links)}</del>;
      case 'br':
        return <br key={i} />;
      case 'codespan': {
        const text = decodeEntities((t as Tokens.Codespan).text);
        const linked = links.code?.(text);
        return linked !== undefined ? (
          <Fragment key={i}>{linked}</Fragment>
        ) : (
          <code key={i} class="tq-mono">
            {text}
          </code>
        );
      }
      case 'link': {
        const l = t as Tokens.Link;
        const where = links.href(l.href);
        const body = inline(l.tokens, links);
        if ('none' in where)
          return (
            <span key={i} class="cv-md-deadlink" title={where.none}>
              {body}
            </span>
          );
        return where.external ? (
          <a key={i} href={where.to} target="_blank" rel="noopener noreferrer">
            {body}
          </a>
        ) : (
          <a key={i} href={where.to}>
            {body}
          </a>
        );
      }
      case 'image': {
        // No image is loaded: a document must not make the page fetch anything.
        const im = t as Tokens.Image;
        return (
          <span key={i} class="cv-muted" title={im.href}>
            [{im.text || 'image'}]
          </span>
        );
      }
      case 'html':
      case 'tag':
        return <Fragment key={i}>{(t as Tokens.Tag).text}</Fragment>;
      case 'checkbox':
        return <Fragment key={i}>{(t as Tokens.Checkbox).checked ? '[x] ' : '[ ] '}</Fragment>;
      default: {
        const g = t as Tokens.Generic;
        if (Array.isArray(g.tokens)) return <Fragment key={i}>{inline(g.tokens as Token[], links)}</Fragment>;
        return <Fragment key={i}>{typeof g.text === 'string' ? decodeEntities(g.text) : ''}</Fragment>;
      }
    }
  });
}
