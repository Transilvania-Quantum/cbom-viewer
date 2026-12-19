import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vitest/config';
import { viteSingleFile } from 'vite-plugin-singlefile';

// The TQ PQC visual system: tokens, component styles and logos. The viewer
// reads it from where it lives, so a change to the system reaches the viewer.
const visuals = fileURLToPath(new URL('./docs/TQ PQC Tool visuals', import.meta.url));

/**
 * The visual system's bundle.css loads its fonts from Google Fonts. The viewer
 * must make no network requests (a CBOM can be confidential, and the page has
 * to work offline), so it embeds the same families (src/styles/fonts.css) and
 * drops that one @import line here, without touching the visual system's file.
 */
function dropRemoteFontImport(): Plugin {
  return {
    name: 'tq:drop-remote-font-import',
    enforce: 'pre',
    transform(code, id) {
      if (!id.replace(/\\/g, '/').includes('/TQ PQC Tool visuals/components/bundle.css')) return null;
      return { code: code.replace(/@import\s+url\(["']?https:\/\/fonts\.googleapis\.com[^)]*\)\s*;?/g, ''), map: null };
    },
  };
}

/**
 * The viewer ships as one HTML file, but the single-file plugin leaves
 * <link rel="icon"> pointing at a separate file. Inline each icon as a data: URI.
 */
function inlineIcons(): Plugin {
  const root = fileURLToPath(new URL('.', import.meta.url));
  return {
    name: 'tq:inline-icons',
    transformIndexHtml: {
      order: 'pre',
      handler: (html) =>
        html.replace(/(<link\s+rel="icon"[^>]*?\shref=")\/([^"]+\.png)"/g, (_, head: string, path: string) =>
          `${head}data:image/png;base64,${readFileSync(join(root, path)).toString('base64')}"`),
    },
  };
}

/**
 * The minifier writes the escape \0 as the character itself (U+0000), and
 * an HTML parser turns that character into U+FFFD inside an inline script.
 * js-yaml marks the end of its input with \0 and reads until it meets it, so
 * inlined it never stops. Every such character in the bundle goes back to an
 * escape, \x00, which means the same in strings, templates and patterns.
 */
function escapeNul(): Plugin {
  return {
    name: 'tq:escape-nul',
    generateBundle: {
      order: 'pre',
      handler(_, bundle) {
        for (const out of Object.values(bundle)) {
          if (out.type === 'chunk' && out.code.includes('\0')) out.code = out.code.replaceAll('\0', '\\x00');
        }
      },
    },
  };
}

export default defineConfig({
  base: './',
  resolve: { alias: { '@visuals': visuals } },
  oxc: { jsx: { runtime: 'automatic', importSource: 'preact' } },
  plugins: [dropRemoteFontImport(), inlineIcons(), escapeNul(), viteSingleFile({ removeViteModuleLoader: true })],
  build: {
    target: 'es2022',
    assetsInlineLimit: () => true,
    cssCodeSplit: false,
    reportCompressedSize: false,
  },
  test: {
    include: ['test/**/*.test.ts'],
    environment: 'node',
  },
});
