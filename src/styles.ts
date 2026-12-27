/** Subset of Mermaid `themeVariables` this diagram's CSS reads. */
export interface SysmlThemeVariables {
  fontFamily?: string;
  fontSize?: string;
  textColor?: string;
  primaryTextColor?: string;
  primaryColor?: string;
  primaryBorderColor?: string;
  secondaryColor?: string;
  tertiaryColor?: string;
  lineColor?: string;
  background?: string;
  mainBkg?: string;
  nodeBkg?: string;
  nodeBorder?: string;
  nodeTextColor?: string;
}

function pick(value: string | undefined, fallback: string): string {
  return value && value.length > 0 ? value : fallback;
}

/**
 * Standard light diagram CSS with a single uniform neutral color for all connectors.
 */
export function styles(theme: SysmlThemeVariables = {}): string {
  const fontFamily = pick(theme.fontFamily, 'inherit');
  const fontSize = pick(theme.fontSize, '16px');

  return `
    .sysml-diagram-title {
      font-family: ${fontFamily};
      font-size: ${fontSize};
      font-weight: 600;
      fill: #0f172a;
      stroke: none;
    }
    .sysml-block-frame {
      fill: #ffffff;
      stroke: #1e293b;
      stroke-width: 1.5;
    }
    .sysml-compartment-divider {
      stroke: #cbd5e1;
      stroke-width: 1;
    }
    .sysml-block-stereotype,
    .sysml-package-stereotype {
      font-family: ${fontFamily};
      font-size: 11px;
      fill: #475569;
      stroke: none;
    }
    .sysml-block-name,
    .sysml-package-name {
      font-family: ${fontFamily};
      font-size: 14px;
      font-weight: 700;
      fill: #0f172a;
      stroke: none;
    }
    .sysml-usage-name {
      font-family: ${fontFamily};
      font-size: 14px;
      font-weight: 700;
      fill: #0f172a;
      stroke: none;
    }
    .sysml-compartment-label {
      font-family: ${fontFamily};
      font-size: 10px;
      font-style: italic;
      fill: #64748b;
      stroke: none;
      text-anchor: middle;
    }
    .sysml-item {
      font-family: ${fontFamily};
      font-size: 14px;
      fill: #1e293b;
      stroke: none;
    }
    .sysml-port {
      fill: #ffffff;
      stroke: #1e293b;
      stroke-width: 1.5;
    }
    .sysml-port-arrow {
      fill: none;
      stroke: #64748b;
      stroke-width: 1.25;
      stroke-linecap: round;
      stroke-linejoin: round;
    }
    .sysml-port-label {
      font-family: ${fontFamily};
      font-size: 12px;
      fill: #334155;
      stroke: none;
    }
    .sysml-package-body {
      fill: #ffffff;
      stroke: #1e293b;
      stroke-width: 1.5;
    }
    .sysml-package-tab {
      fill: #ffffff;
      stroke: #1e293b;
      stroke-width: 1.5;
    }
    .sysml-imported .sysml-package-tab,
    .sysml-imported .sysml-package-body {
      stroke-dasharray: 6 4;
    }
    .sysml-package-doc {
      font-family: ${fontFamily};
      font-size: 12px;
      font-style: italic;
      fill: #475569;
      stroke: none;
    }
    .sysml-edge {
      fill: none;
      stroke: #64748b;
      stroke-width: 1.5;
    }
    .sysml-edge-expose,
    .sysml-edge-succession,
    .sysml-edge-import,
    .sysml-edge-dependency,
    .sysml-edge-annotation {
      stroke-dasharray: 6 4;
    }
    .sysml-redefine-bar {
      fill: none;
      stroke: #64748b;
      stroke-width: 1.5;
    }
    .sysml-edge-end {
      fill: none;
    }
    .sysml-arrowhead {
      fill: none;
      stroke: #64748b;
      stroke-width: 1.25;
      stroke-linecap: round;
      stroke-linejoin: round;
    }
    .sysml-arrowhead-filled {
      fill: #64748b;
      stroke: none;
    }
    .sysml-arrowhead-message {
      fill: #ffffff;
      stroke: #64748b;
      stroke-width: 1.25;
      stroke-linejoin: round;
    }
    .sysml-edge-succession-flow {
      stroke-dasharray: 6 4;
    }
    .sysml-lifeline {
      fill: none;
      stroke: #64748b;
      stroke-width: 1.5;
      stroke-dasharray: 6 4;
    }
    .sysml-sequence-event {
      fill: #64748b;
      stroke: none;
    }
    .sysml-axis {
      fill: none;
      stroke: #64748b;
      stroke-width: 1.5;
    }
    .sysml-browser-mark {
      fill: #64748b;
      stroke: none;
    }
    .sysml-browser-branch {
      cursor: pointer;
    }
    .sysml-shape,
    .sysml-grid-cell {
      fill: #ffffff;
      stroke: #1e293b;
      stroke-width: 1.5;
    }
    .sysml-ref,
    .sysml-swimlane {
      stroke-dasharray: 6 4;
    }
    .sysml-unresolved {
      stroke: #64748b;
      stroke-dasharray: 1 4;
      stroke-linecap: round;
    }
    .sysml-note {
      fill: #ffffff;
      stroke: #1e293b;
      stroke-width: 1.5;
    }
    .sysml-note-fold {
      fill: none;
      stroke: #64748b;
      stroke-width: 1.25;
    }
    .sysml-control-fork rect,
    .sysml-control-join rect {
      fill: #64748b;
      stroke: none;
    }
    .sysml-control-decide polygon,
    .sysml-control-merge polygon,
    .sysml-control-terminate circle,
    .sysml-control-terminate line {
      fill: #ffffff;
      stroke: #64748b;
      stroke-width: 1.5;
    }
    .sysml-done-ring {
      fill: #ffffff;
      stroke: #64748b;
      stroke-width: 1.5;
    }
    .sysml-done-dot,
    .sysml-dependency-dot,
    .sysml-portion-mark {
      fill: #64748b;
      stroke: none;
    }
    .sysml-edge-label {
      font-family: ${fontFamily};
      font-size: 12px;
      fill: #475569;
      stroke: none;
    }
    .sysml-composition-diamond {
      fill: #64748b;
      stroke: none;
    }
    .sysml-specialization-triangle,
    .sysml-subset-triangle,
    .sysml-redefine-triangle {
      fill: #ffffff;
      stroke: #64748b;
      stroke-width: 1.5;
    }
  `;
}
