import { readFileSync, statSync } from 'node:fs';
import { defineConfig } from 'vite';

const FILE = 'mermaid-sysml.min.js';
const MAX_BYTES = 3_000_000;

const read = (path: string): string => readFileSync(new URL(path, import.meta.url), 'utf8').trim();
const { version } = JSON.parse(read('package.json')) as { version: string };

const notice = `/*!
mermaid-sysml ${version} | MIT | https://github.com/Draghonite/mermaid-sysml

Includes elkjs, under the Eclipse Public License 2.0 (https://www.eclipse.org/legal/epl-2.0/).
Source code: https://github.com/kieler/elkjs

Includes antlr4ng (https://github.com/mike-lischke/antlr4ng):
${read('node_modules/antlr4ng/LICENSE.txt')}

Includes d3-selection (https://github.com/d3/d3-selection):
${read('node_modules/d3-selection/LICENSE')}
*/`;

/** Builds the single-file version for a plain `<script>` tag, next to the output of `tsc`. */
export default defineConfig({
  build: {
    outDir: 'dist',
    emptyOutDir: false,
    lib: {
      entry: 'src/index.ts',
      name: 'MermaidSysml',
      formats: ['iife'],
      fileName: () => FILE,
    },
    rollupOptions: {
      output: { inlineDynamicImports: true, postBanner: notice },
    },
  },
  plugins: [
    {
      name: 'script-file',
      /** Escape non-ASCII characters, so the file also works on a page that does not declare UTF-8. */
      generateBundle(_options, bundle) {
        for (const chunk of Object.values(bundle)) {
          if (chunk.type === 'chunk') {
            chunk.code = chunk.code.replace(/[^\0-\x7f]/g, (char) => `\\u${char.charCodeAt(0).toString(16).padStart(4, '0')}`);
          }
        }
      },
      closeBundle() {
        const { size } = statSync(`dist/${FILE}`);
        if (size > MAX_BYTES) {
          throw new Error(`${FILE} is ${size} bytes, over the limit of ${MAX_BYTES}.`);
        }
      },
    },
  ],
});
