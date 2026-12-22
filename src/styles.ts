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
 * Fixed light diagram CSS.
 * Mermaid still passes theme variables; only the font is read from them.
 */
export function styles(theme: SysmlThemeVariables = {}): string {
  const fontFamily = pick(theme.fontFamily, 'inherit');
  const fontSize = pick(theme.fontSize, '16px');

  return `
    .sysml-diagram-title {
      font-family: ${fontFamily};
      font-size: ${fontSize};
      font-weight: 600;
      fill: #000000;
      stroke: none;
    }
    .sysml-block-frame {
      fill: #ffffff;
      stroke: #000000;
      stroke-width: 1.5;
    }
    .sysml-compartment-divider {
      stroke: #000000;
      stroke-width: 1;
    }
    .sysml-block-stereotype,
    .sysml-package-stereotype {
      font-family: ${fontFamily};
      font-size: 11px;
      fill: #000000;
      stroke: none;
    }
    .sysml-block-name,
    .sysml-package-name {
      font-family: ${fontFamily};
      font-size: 14px;
      font-weight: 700;
      fill: #000000;
      stroke: none;
    }
    .sysml-usage-name {
      font-family: ${fontFamily};
      font-size: 14px;
      font-weight: 700;
      fill: #000000;
      stroke: none;
    }
    .sysml-compartment-label {
      font-family: ${fontFamily};
      font-size: 10px;
      font-style: italic;
      fill: #000000;
      stroke: none;
      text-anchor: middle;
    }
    .sysml-item {
      font-family: ${fontFamily};
      font-size: 14px;
      fill: #000000;
      stroke: none;
    }
    .sysml-port {
      fill: #ffffff;
      stroke: #000000;
      stroke-width: 1.5;
    }
    .sysml-port-arrow {
      fill: none;
      stroke: #000000;
      stroke-width: 1.25;
      stroke-linecap: round;
      stroke-linejoin: round;
    }
    .sysml-port-label {
      font-family: ${fontFamily};
      font-size: 12px;
      fill: #000000;
      stroke: none;
    }
    .sysml-package-body {
      fill: #ffffff;
      stroke: #000000;
      stroke-width: 1.5;
    }
    .sysml-package-tab {
      fill: #ffffff;
      stroke: #000000;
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
      fill: #000000;
      stroke: none;
    }
    .sysml-edge {
      fill: none;
      stroke: #000000;
      stroke-width: 1.5;
    }
    .sysml-redefine-bar {
      fill: none;
      stroke: #000000;
      stroke-width: 1.5;
    }
    .sysml-edge-end {
      fill: none;
    }
    .sysml-arrowhead {
      fill: none;
      stroke: #000000;
      stroke-width: 1.25;
      stroke-linecap: round;
      stroke-linejoin: round;
    }
    .sysml-arrowhead-filled {
      fill: #000000;
      stroke: none;
    }
    .sysml-edge-succession-flow {
      stroke-dasharray: 6 4;
    }
    .sysml-lifeline {
      fill: none;
      stroke: #000000;
      stroke-width: 1.5;
      stroke-dasharray: 6 4;
    }
    .sysml-sequence-event {
      fill: #000000;
      stroke: none;
    }
    .sysml-axis {
      fill: none;
      stroke: #000000;
      stroke-width: 1.5;
    }
    .sysml-browser-mark {
      fill: #000000;
      stroke: none;
    }
    .sysml-browser-branch {
      cursor: pointer;
    }
    .sysml-shape,
    .sysml-grid-cell {
      fill: #ffffff;
      stroke: #000000;
      stroke-width: 1.5;
    }
    .sysml-state-ref,
    .sysml-unresolved,
    .sysml-swimlane {
      stroke-dasharray: 6 4;
    }
    .sysml-edge-satisfy,
    .sysml-edge-verify,
    .sysml-edge-include,
    .sysml-edge-assert,
    .sysml-edge-import,
    .sysml-edge-dependency,
    .sysml-edge-annotation {
      stroke-dasharray: 6 4;
    }
    .sysml-note {
      fill: #ffffff;
      stroke: #000000;
      stroke-width: 1.5;
    }
    .sysml-note-fold {
      fill: none;
      stroke: #000000;
      stroke-width: 1.25;
    }
    .sysml-control-fork rect,
    .sysml-control-join rect {
      fill: #000000;
      stroke: none;
    }
    .sysml-control-decide polygon,
    .sysml-control-merge polygon,
    .sysml-control-terminate circle,
    .sysml-control-terminate line {
      fill: #ffffff;
      stroke: #000000;
      stroke-width: 1.5;
    }
    .sysml-dependency-dot,
    .sysml-portion-mark {
      fill: #000000;
      stroke: none;
    }
    .sysml-edge-label {
      font-family: ${fontFamily};
      font-size: 12px;
      fill: #000000;
      stroke: none;
    }
    .sysml-composition-diamond {
      fill: #000000;
      stroke: none;
    }
    .sysml-specialization-triangle {
      fill: #ffffff;
      stroke: #000000;
      stroke-width: 1.5;
    }
  `;
}
