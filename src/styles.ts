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

  return `
    .sysml-diagram-title {
      font-family: ${fontFamily};
      font-size: ${fontSize};
      font-weight: 600;
      fill: ${text};
    }
    .sysml-block-frame {
      fill: ${body};
      stroke: ${border};
      stroke-width: 1.5;
    }
    .sysml-block-header {
      fill: ${header};
      stroke: none;
    }
    .sysml-compartment-divider {
      stroke: ${border};
      stroke-width: 1;
    }
    .sysml-block-stereotype {
      font-family: ${fontFamily};
      font-size: 11px;
      fill: ${text};
    }
    .sysml-block-name {
      font-family: ${fontFamily};
      font-size: ${fontSize};
      font-weight: 600;
      fill: ${text};
    }
    .sysml-compartment-label {
      font-family: ${fontFamily};
      font-size: 11px;
      font-style: italic;
      fill: ${text};
    }
    .sysml-item {
      font-family: ${fontFamily};
      font-size: 14px;
      fill: ${text};
    }
    .sysml-port {
      fill: ${header};
      stroke: ${border};
      stroke-width: 1.5;
    }
    .sysml-port-label {
      font-family: ${fontFamily};
      font-size: 12px;
      fill: ${text};
    }
    .sysml-edge {
      fill: none;
      stroke: ${border};
      stroke-width: 1.5;
    }
    .sysml-edge-label {
      font-family: ${fontFamily};
      font-size: 12px;
      fill: ${text};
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
