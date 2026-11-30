# mermaid-sysml

[![CI](https://github.com/Draghonite/mermaid-sysml/actions/workflows/ci.yml/badge.svg)](https://github.com/Draghonite/mermaid-sysml/actions/workflows/ci.yml)
[![CodeQL](https://github.com/Draghonite/mermaid-sysml/actions/workflows/codeql.yml/badge.svg)](https://github.com/Draghonite/mermaid-sysml/actions/workflows/codeql.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

An external [Mermaid](https://mermaid.js.org/) diagram plugin (`mermaid.registerExternalDiagrams`) providing **SysML v2** (`sysml-beta`) diagramming support—built with a [Chevrotain](https://chevrotain.io/) parser and [ELK](https://github.com/kieler/elkjs) hierarchical layout engine.

> Created in support of [mermaid-js/mermaid#6317](https://github.com/mermaid-js/mermaid/issues/6317).

![SysML v2 BDD Example](docs/images/vehicle-definitions-bdd.png)

## Features

- **SysML v2 Structural Views:** Supports both **Block Definition Diagrams** (`sysml-beta bdd`, default) and **Internal Block Diagrams** (`sysml-beta ibd`).
- **OMG / Cameo Diagram Frame:** Renders standard chamfered SysML frame headers (`bdd [package] Name [Title]`).
- **Configurable Stereotype Notation:** Switch between native SysML v2 keyword stereotypes (`«part def»`, `«port def»`, `«interface def»`) and SysML v1 / Cameo labels (`«block»`, `«flowSpecification»`, `«interface»`).
- **Rich SysML v2 Textual Syntax:**
  - `package`, `doc /* ... */`, and `import` (`private` / `public`, `::*` wildcards)
  - `part def`, `port def` (`in` / `out` / `inout` flows), `enum def`, and `interface def` (`end` roles and `flow` bindings)
  - Attributes with typing (`:`), subsetting (`:>`), `redefines`, default values, and units (`= 1750 [kg]`)
  - Multiplicities (`[1]`, `[0..1]`, `[2]`, `[1..*]`, `[*]`) and specialization (`:>`)
  - Hierarchical `part` usages, boundary ports, implicit port resolution from `part def`, and `connect` / `interface ... connect` routing
- **VS Code Markdown Preview Extension:** Includes a lightweight companion extension in `extensions/vscode-sysml/` to render `sysml-beta` blocks natively in VS Code's Markdown preview.

## Installation

```bash
npm install mermaid mermaid-sysml
```

## Quick Start

Register `sysmlDiagram` before calling `mermaid.run()` or `mermaid.render()`:

```ts
import mermaid from 'mermaid';
import { sysmlDiagram } from 'mermaid-sysml';

mermaid.initialize({ startOnLoad: false });
await mermaid.registerExternalDiagrams([sysmlDiagram]);
await mermaid.run();
```

## Example: Block Definition Diagram (`bdd`)

```sysml
sysml-beta bdd
package VehicleDefinitions {
  doc
  /*
   * Example vehicle definitions model.
   */

  private import ScalarValues::*;
  private import ISQ::*;

  part def Vehicle {
    attribute mass :> ISQ::mass;
  }
  part def Axle {
    port leftMountingPoint: AxleMountIF;
    port rightMountingPoint: AxleMountIF;
  }
  part def Wheel {
    port hub: WheelHubIF;
  }

  port def AxleMountIF {
    out transferredTorque :> ISQ::torque;
  }
  port def WheelHubIF {
    in appliedTorque :> ISQ::torque;
  }

  interface def Mounting {
    doc /* The definition of the interface for mounting a Wheel to an Axle. */
    end axleMount: AxleMountIF;
    end hub: WheelHubIF;

    flow axleMount.transferredTorque to hub.appliedTorque;
  }
}
```

## Configuration Options

Configure SysML rendering via Mermaid's `init` directive or `mermaid.initialize()`:

```ts
mermaid.initialize({
  startOnLoad: false,
  sysml: {
    notation: 'sysmlv2', // 'sysmlv2' («part def») | 'cameo' («block»)
    showStereotypes: true,
  },
});
```

## Local Development

```bash
npm install
npm run dev        # Starts the live Markdown & diagram gallery at http://localhost:5173
npm test           # Runs Vitest parser & rendering regression tests
npm run typecheck  # Runs strict TypeScript checks
npm run build      # Compiles ESM bundle + .d.ts types into dist/
```

## Roadmap & Contributions

Contributions are welcome! See [CONTRIBUTING.md](CONTRIBUTING.md) for architecture details and open areas for expansion (`state def`, `action def`, `requirement def`, `constraint def`, and theme refinements).

## License

[MIT](LICENSE)

## Acknowledgments

Built and maintained by [Ivan Mercedes](https://github.com/Draghonite) with AI-assisted engineering workflows (Cursor & Gemini).
