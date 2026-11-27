import { select } from 'd3';
import type { DiagramRenderer } from 'mermaid/dist/diagram-api/types.js';
import { SysmlDB, type SysmlBlock } from './sysmlDb.js';

const PADDING = 16;
const GAP = 28;
const HEADER_HEIGHT = 42;
const ROW_HEIGHT = 22;
const MIN_WIDTH = 260;

function rowsOf(block: SysmlBlock): string[] {
  return [
    ...block.parts.map((part) => `part ${part.name} : ${part.typeName}`),
    ...block.ports.map((port) => `port ${port.name}`),
  ];
}

function boxWidth(block: SysmlBlock, rows: string[]): number {
  const longest = Math.max(block.name.length + 2, ...rows.map((row) => row.length), 8);
  return Math.max(MIN_WIDTH, Math.ceil(longest * 8 + 36));
}

/** Draw one compartment box per part def, with nested part and port lines in the body. */
export const renderer: DiagramRenderer = {
  draw(_text, id, _version, diagram) {
    const db = diagram.db;
    if (!(db instanceof SysmlDB)) {
      throw new Error('sysml renderer expected a SysmlDB');
    }

    const host = document.getElementById(id);
    if (!host) {
      return;
    }

    const svg = select(host);
    // Mermaid inserts a <style> element before draw(). Keep it and replace only the graphics.
    host.querySelectorAll(':scope > g').forEach((node) => node.remove());

    const blocks = db.getBlocks();
    const title = db.getDiagramTitle();
    const titleHeight = title ? 36 : 0;
    const widths = blocks.map((block) => boxWidth(block, rowsOf(block)));
    const width = Math.max(MIN_WIDTH, ...widths, 0) + PADDING * 2;

    const root = svg.append('g').attr('class', 'sysml-root');
    if (title) {
      root
        .append('text')
        .attr('class', 'sysml-diagram-title')
        .attr('x', PADDING)
        .attr('y', 24)
        .text(title);
      svg.attr('aria-label', title);
    }
    svg.attr('role', 'img');

    let y = 8 + titleHeight;
    blocks.forEach((block, index) => {
      const rows = rowsOf(block);
      const blockWidth = widths[index] ?? MIN_WIDTH;
      const bodyHeight = Math.max(rows.length, 1) * ROW_HEIGHT + 14;
      const height = HEADER_HEIGHT + bodyHeight;
      const node = root
        .append('g')
        .attr('class', 'sysml-block')
        .attr('transform', `translate(${PADDING},${y})`);

      node
        .append('rect')
        .attr('class', 'sysml-block-frame')
        .attr('width', blockWidth)
        .attr('height', height)
        .attr('rx', 4);
      node
        .append('rect')
        .attr('class', 'sysml-block-header')
        .attr('width', blockWidth)
        .attr('height', HEADER_HEIGHT);
      node
        .append('text')
        .attr('class', 'sysml-block-stereotype')
        .attr('x', 12)
        .attr('y', 16)
        .text('«part def»');
      node
        .append('text')
        .attr('class', 'sysml-block-name')
        .attr('x', 12)
        .attr('y', 34)
        .text(block.name);
      node
        .append('line')
        .attr('class', 'sysml-compartment-divider')
        .attr('x1', 0)
        .attr('x2', blockWidth)
        .attr('y1', HEADER_HEIGHT)
        .attr('y2', HEADER_HEIGHT);

      const lines = rows.length > 0 ? rows : [' '];
      lines.forEach((row, rowIndex) => {
        node
          .append('text')
          .attr('class', 'sysml-item')
          .attr('x', 12)
          .attr('y', HEADER_HEIGHT + 18 + rowIndex * ROW_HEIGHT)
          .text(row);
      });

      y += height + GAP;
    });

    const height = Math.max(y, titleHeight + 16);
    svg.attr('width', width).attr('height', height).attr('viewBox', `0 0 ${width} ${height}`);
  },
};
