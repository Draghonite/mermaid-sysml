import type { DiagramDefinition } from 'mermaid/dist/diagram-api/types.js';
import { parser } from './parser/sysmlParser.js';
import { styles } from './styles.js';
import { bindMermaidConfig } from './sysmlConfig.js';
import { SysmlDB } from './sysmlDb.js';
import { renderer } from './sysmlRenderer.js';

/**
 * SysML diagram implementation. `db` is a getter so each Mermaid render receives
 * a new {@link SysmlDB} and cannot observe another diagram's parsed model.
 */
export const diagram: DiagramDefinition = {
  parser,
  get db() {
    return new SysmlDB();
  },
  renderer,
  styles,
  injectUtils(_log, _setLogLevel, _getConfig) {
    bindMermaidConfig(() => _getConfig?.() as { sysml?: { notation?: string } } | undefined);
  },
};
