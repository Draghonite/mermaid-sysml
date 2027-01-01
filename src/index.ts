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

/** Mermaid's `ExternalDiagramDefinition`, spelled out so the package's types work without Mermaid installed. */
export interface SysmlDiagramPlugin {
  id: string;
  detector: (text: string) => boolean;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  loader: () => Promise<{ id: string; diagram: any }>;
}

const loader: ExternalDiagramDefinition['loader'] = async () => {
  const { diagram } = await import('./diagram.js');
  return { id, diagram };
};

/** External Mermaid plugin. Mermaid lazy-loads {@link loader} after {@link detector} matches. */
export const sysmlDiagram: SysmlDiagramPlugin = {
  id,
  detector,
  loader,
} satisfies ExternalDiagramDefinition;

/**
 * Draw SysML v2 text in `container` without Mermaid, replacing its content.
 * The container must be in the document. Rejects on a syntax error and leaves the container as it was.
 */
export async function renderSysml(container: Element, text: string): Promise<SVGSVGElement> {
  const { drawModel, parseModel } = await import('./standalone.js');
  return drawModel(container, parseModel(text));
}
