import { isSysmlSource, sysmlFenceHtml } from './fence.js';

/**
 * Markdown preview plugin. SysML fences are emitted as `.sysml-diagram` so VS Code's
 * built-in Mermaid preview does not try to parse them with stock Mermaid.
 */
export function activate() {
  return {
    extendMarkdownIt(md) {
      const previous = md.renderer.rules.fence;
      md.renderer.rules.fence = (tokens, idx, options, env, self) => {
        const token = tokens[idx];
        const lang = String(token.info ?? '')
          .trim()
          .split(/\s+/)[0] ?? '';
        const code = token.content ?? '';
        if (/^mermaid$/i.test(lang) && isSysmlSource(code)) {
          return sysmlFenceHtml(code);
        }
        if (previous) {
          return previous(tokens, idx, options, env, self);
        }
        return self.renderToken(tokens, idx, options);
      };
      return md;
    },
  };
}
