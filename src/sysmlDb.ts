import type { DiagramDB } from 'mermaid/dist/diagram-api/types.js';

/** A usage of a part inside a part definition: `part <name> : <Type>;`. */
export interface SysmlPart {
  name: string;
  typeName: string;
}

/** A port owned by a part definition: `port <name>;`. */
export interface SysmlPort {
  name: string;
}

/** A `part def` block and the parts and ports nested directly inside it. */
export interface SysmlBlock {
  name: string;
  parts: SysmlPart[];
  ports: SysmlPort[];
}

/**
 * Per-render model for a SysML v2 block definition diagram.
 * Mermaid reads `db` through a getter that constructs a new instance, so parsed
 * state never leaks from one diagram into the next.
 */
export class SysmlDB implements DiagramDB {
  private blocks: SysmlBlock[] = [];
  private title = '';

  addBlock(block: SysmlBlock): void {
    this.blocks.push({
      name: block.name,
      parts: block.parts.map((part) => ({ ...part })),
      ports: block.ports.map((port) => ({ ...port })),
    });
  }

  getBlocks(): SysmlBlock[] {
    return this.blocks.map((block) => ({
      name: block.name,
      parts: block.parts.map((part) => ({ ...part })),
      ports: block.ports.map((port) => ({ ...port })),
    }));
  }

  setDiagramTitle(title: string): void {
    this.title = title;
  }

  getDiagramTitle(): string {
    return this.title;
  }

  clear(): void {
    this.blocks = [];
    this.title = '';
  }
}
