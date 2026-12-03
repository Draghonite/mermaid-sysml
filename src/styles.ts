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
 * Theme-aware CSS for SysML compartment boxes.
 * Mermaid calls this with the active theme's variables when the diagram is registered.
 */
export function styles(theme: SysmlThemeVariables = {}): string {
  const fontFamily = pick(theme.fontFamily, 'inherit');
  const fontSize = pick(theme.fontSize, '16px');
  const text = pick(theme.nodeTextColor, pick(theme.primaryTextColor, pick(theme.textColor, 'currentColor')));
  const header = pick(theme.primaryColor, pick(theme.nodeBkg, pick(theme.tertiaryColor, 'transparent')));
  const body = pick(theme.secondaryColor, pick(theme.mainBkg, pick(theme.background, 'transparent')));
  const border = pick(theme.primaryBorderColor, pick(theme.nodeBorder, pick(theme.lineColor, 'currentColor')));
  const line = pick(theme.lineColor, border);
  const muted = pick(theme.lineColor, text);

  return `
    .sysml-diagram-title {
      font-family: ${fontFamily};
      font-size: ${fontSize};
      font-weight: 600;
      fill: ${text};
      stroke: none;
    }
    .sysml-diagram-frame {
      fill: ${pick(theme.background, pick(theme.mainBkg, '#ffffff'))};
      stroke: ${border};
      stroke-width: 1.5;
    }
    .sysml-diagram-header {
      fill: ${pick(theme.background, pick(theme.mainBkg, '#ffffff'))};
      stroke: ${border};
      stroke-width: 1.5;
    }
    .sysml-diagram-heading {
      font-family: ${fontFamily};
      font-size: 14px;
      fill: ${text};
      stroke: none;
    }
    .sysml-diagram-kind {
      font-weight: 700;
    }
    .sysml-block-frame {
      fill: ${pick(theme.background, pick(theme.mainBkg, body))};
      stroke: ${border};
      stroke-width: 1.5;
    }
    .sysml-compartment-divider {
      stroke: ${line};
      stroke-width: 1;
    }
    .sysml-block-stereotype,
    .sysml-package-stereotype {
      font-family: ${fontFamily};
      font-size: 11px;
      fill: ${muted};
      stroke: none;
    }
    .sysml-block-name,
    .sysml-package-name {
      font-family: ${fontFamily};
      font-size: 14px;
      font-weight: 700;
      fill: ${text};
      stroke: none;
    }
    .sysml-usage-name {
      font-family: ${fontFamily};
      font-size: 14px;
      font-weight: 700;
      fill: ${text};
      stroke: none;
    }
    .sysml-usage-underline {
      stroke: ${text};
      stroke-width: 1;
    }
    .sysml-compartment-label {
      font-family: ${fontFamily};
      font-size: 10px;
      font-style: italic;
      fill: ${text};
      stroke: none;
      text-anchor: middle;
    }
    .sysml-item {
      font-family: ${fontFamily};
      font-size: 14px;
      fill: ${text};
      stroke: none;
    }
    .sysml-port {
      fill: ${pick(theme.background, pick(theme.mainBkg, header))};
      stroke: ${border};
      stroke-width: 1.5;
    }
    .sysml-port-arrow {
      fill: none;
      stroke: ${border};
      stroke-width: 1.25;
      stroke-linecap: round;
      stroke-linejoin: round;
    }
    .sysml-port-label {
      font-family: ${fontFamily};
      font-size: 12px;
      fill: ${text};
      stroke: none;
    }
    .sysml-package-body {
      fill: ${pick(theme.background, pick(theme.mainBkg, 'transparent'))};
      stroke: ${border};
      stroke-width: 1.5;
    }
    .sysml-package-tab {
      fill: ${header};
      stroke: ${border};
      stroke-width: 1.5;
    }
    .sysml-package-doc {
      font-family: ${fontFamily};
      font-size: 12px;
      font-style: italic;
      fill: ${text};
      stroke: none;
    }
    .sysml-edge {
      fill: none;
      stroke: ${border};
      stroke-width: 1.5;
    }
    .sysml-edge-end {
      fill: none;
    }
    .sysml-arrowhead {
      fill: ${border};
      stroke: none;
    }
    .sysml-edge-label {
      font-family: ${fontFamily};
      font-size: 12px;
      fill: ${text};
      stroke: none;
    }
    .sysml-composition-diamond {
      fill: ${text};
      stroke: ${border};
      stroke-width: 1;
    }
    .sysml-specialization-triangle {
      fill: ${pick(theme.background, pick(theme.mainBkg, body))};
      stroke: ${border};
      stroke-width: 1.5;
    }
  `;
}
