/** Classifier keyword set selected from Mermaid's `sysml` config. */
export type SysmlNotation = 'sysmlv2' | 'cameo';

export type SysmlViewKind = 'bdd' | 'ibd';

interface SysmlDiagramConfig {
  notation?: string;
}

type ConfigReader = () => { sysml?: SysmlDiagramConfig } | undefined;

let readConfig: ConfigReader = () => undefined;

/** Mermaid calls this from `injectUtils` with its live `getConfig`. */
export function bindMermaidConfig(reader: ConfigReader): void {
  readConfig = reader;
}

/** `'cameo'` when configured, otherwise the SysML v2 keyword set. */
export function sysmlNotation(): SysmlNotation {
  return readConfig()?.sysml?.notation === 'cameo' ? 'cameo' : 'sysmlv2';
}
