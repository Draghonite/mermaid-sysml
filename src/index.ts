import type { ExternalDiagramDefinition } from 'mermaid';
import type { DiagramDetector } from 'mermaid/dist/diagram-api/types.js';

const id = 'sysml';

/** Drop YAML frontmatter and Mermaid/line comments so detection sees the diagram keyword. */
export function stripFrontmatterAndComments(text: string): string {
  let source = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const frontmatter = /^---[ \t]*\n[\s\S]*?\n---[ \t]*(?:\n|$)/.exec(source);
  if (frontmatter) {
    source = source.slice(frontmatter[0].length);
  }
  return source.replace(/%%[^\n]*/g, '').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\n)[ \t]*\/\/[^\n]*/g, '$1');
}

const detector: DiagramDetector = (text) => /^\s*sysml(?:-beta)?\b/.test(stripFrontmatterAndComments(text));

const loader: ExternalDiagramDefinition['loader'] = async () => {
  const { diagram } = await import('./diagram.js');
  return { id, diagram };
};

/** External Mermaid plugin. Mermaid lazy-loads {@link loader} after {@link detector} matches. */
export const sysmlDiagram: ExternalDiagramDefinition = {
  id,
  detector,
  loader,
};
