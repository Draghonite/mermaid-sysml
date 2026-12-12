# mermaid-sysml

[![CI](https://github.com/Draghonite/mermaid-sysml/actions/workflows/ci.yml/badge.svg)](https://github.com/Draghonite/mermaid-sysml/actions/workflows/ci.yml)
[![CodeQL](https://github.com/Draghonite/mermaid-sysml/actions/workflows/codeql.yml/badge.svg)](https://github.com/Draghonite/mermaid-sysml/actions/workflows/codeql.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

An external [Mermaid](https://mermaid.js.org/) diagram plugin (`mermaid.registerExternalDiagrams`) providing **SysML v2** (`sysml-beta`) diagramming support. Diagram text is parsed with [ANTLR](https://www.antlr.org/) from the SysML v2 grammar in `src/grammars`, then laid out with [ELK](https://github.com/kieler/elkjs).

> Created in support of [mermaid-js/mermaid#6317](https://github.com/mermaid-js/mermaid/issues/6317).

![SysML v2 BDD Example](docs/images/vehicle-definitions-bdd.png)

## Capabilities

### Diagram Views & Frame
- **Block Definition Diagrams (`sysml-beta bdd`, default):** Visualizes definitions, compartments, specialization hierarchies, compositions, and package boundaries.
- **Internal Block Diagrams (`sysml-beta ibd`):** Visualizes hierarchical part usages, boundary ports, and orthogonal `connect` / `interface ... connect` routing.
- **OMG / Cameo Diagram Frame:** Renders standard chamfered SysML frame headers (`bdd [package] Name [Title]`).
- **Configurable Stereotype Notation:** Switch between native SysML v2 keyword stereotypes (`«part def»`, `«port def»`, `«interface def»`, `«enum def»`) and SysML v1 / Cameo labels (`«block»`, `«flowSpecification»`, `«interface»`, `«enumeration»`).

### Supported SysML v2 Language Constructs

| Category | Syntax & Features |
| :--- | :--- |
| **Packages & Metadata** | `package Name { ... }` (rendered as tabbed boundary containers in BDDs, including nested packages), `doc /* ... */`, and `private` / `public` `import` with `::*` wildcards |
| **Definitions** | `part def`, `port def` (`in` / `out` / `inout` flow features), `interface def` (`end` roles and `flow` bindings), and `enum def` (enumeration literals) |
| **Specialization** | Single and comma-separated multiple inheritance using either `:>` or `specializes` across all definition kinds, including cross-package references (`Pkg::Base`) |
| **Attributes & Values** | Typing (`:`), subsetting (`:>`), `redefines`, default values (`= 1750`), and units (`[kg]`) |
| **Multiplicities** | Exact, bounded, and unbounded ranges (`[1]`, `[0..1]`, `[2]`, `[1..*]`, `[*]`) on parts, attributes, and ports |
| **Usages & Connectors** | Hierarchical `part` usages, conjugated ports (`~PortIF`), implicit boundary port synthesis from `part def`, `connect`, and `interface ... connect` |

### Tooling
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

## Example: Multi-Specialization & Package Boundaries

```sysml
sysml-beta bdd
title Hybrid Powertrain Inheritance
package PowertrainCore {
  part def CombustionEngine {
    attribute displacement : Real;
  }
  part def ElectricMotor {
    attribute peakPower : Real;
  }
}
package HybridModels {
  part def HybridDrive specializes PowertrainCore::CombustionEngine, PowertrainCore::ElectricMotor {
    attribute regenEfficiency : Real;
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

`dev`, `test`, `typecheck`, and `build` regenerate `src/parser/generated` from `src/grammars/*.g4` when those grammars change. Regeneration uses the `antlr-ng` tool and does not need a Java install. The generated parser is local build output and is not committed.

## Roadmap & Contributions

Contributions are welcome! See [CONTRIBUTING.md](CONTRIBUTING.md) for architecture details and open areas for expansion (`state def`, `action def`, `requirement def`, `constraint def`, and theme refinements).

## License

[MIT](LICENSE)

## Acknowledgments

Thanks to [antlr/grammars-v4](https://github.com/antlr/grammars-v4) for the ANTLR grammar collection this parser is built on.

Built and maintained by [Ivan Mercedes](https://github.com/Draghonite) with AI-assisted engineering workflows (Cursor & Gemini).
