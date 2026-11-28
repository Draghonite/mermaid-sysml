/** True when the fence body is one of this package's diagrams. */
export function isSysmlSource(text) {
  let source = String(text).replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const frontmatter = /^---[ \t]*\n[\s\S]*?\n---[ \t]*(?:\n|$)/.exec(source);
  if (frontmatter) {
    source = source.slice(frontmatter[0].length);
  }
  source = source.replace(/%%[^\n]*/g, '').replace(/\/\*[\s\S]*?\*\//g, '');
  return /^\s*sysml(?:-beta)?\b/.test(source);
}

function escapeHtml(text) {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/** Preview HTML whose text content is the original fence, including `:>`. */
export function sysmlFenceHtml(code) {
  return `<pre class="sysml-diagram">${escapeHtml(String(code).replace(/\n+$/, ''))}</pre>\n`;
}
