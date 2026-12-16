# mermaid-sysml

[![CI](https://github.com/Draghonite/mermaid-sysml/actions/workflows/ci.yml/badge.svg)](https://github.com/Draghonite/mermaid-sysml/actions/workflows/ci.yml)
[![CodeQL](https://github.com/Draghonite/mermaid-sysml/actions/workflows/codeql.yml/badge.svg)](https://github.com/Draghonite/mermaid-sysml/actions/workflows/codeql.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

An external [Mermaid](https://mermaid.js.org/) diagram plugin (`mermaid.registerExternalDiagrams`) providing **SysML v2** (`sysml-beta`) diagramming support. Diagram text is parsed with [ANTLR](https://www.antlr.org/) from the SysML v2 grammar in `src/grammars`, then laid out with [ELK](https://github.com/kieler/elkjs).

The notation follows [OMG SysML 2.0](https://www.omg.org/spec/SysML/2.0/) Part 1. Graphical symbols are specified in clause 8.2.3. A development copy of that document is in `dev/reference/` and is not included in the published package.

> Created in support of [mermaid-js/mermaid#6317](https://github.com/mermaid-js/mermaid/issues/6317).

![SysML v2 example](docs/images/vehicle-definitions-bdd.png)

## Capabilities

### Diagram
- **One view (`sysml` / `sysml-beta`):** Definitions, compartments, specialization, compositions, and package boundaries are drawn together with hierarchical part usages, boundary ports, and orthogonal `connect` / `interface ... connect` routing. A leftover `bdd` or `ibd` word after the diagram keyword is ignored.
- **SysML v2 graphical notation:** Definitions use OMG keywords (`«part def»`, `«port def»`, `«interface def»`, `«connection def»`, `«enum def»`, `«requirement»`). Diagrams are drawn without a frame. An explicit `title` is shown as a heading above the view.

### Supported SysML v2 Language Constructs

| Category | Syntax & Features |
| :--- | :--- |
| **Packages & Metadata** | `package Name { ... }` (rendered as tabbed boundary containers, including nested packages), `doc /* ... */`, and `private` / `public` `import` with `::*` wildcards |
| **Definitions** | `part def`, `port def` (`in` / `out` / `inout` flow features), `interface def` (`end` roles and `flow` bindings), `connection def` (`end part` features), and `enum def` (enumeration literals) |
| **Specialization** | Single and comma-separated multiple inheritance using either `:>` or `specializes` across all definition kinds, including cross-package references (`Pkg::Base`) |
| **Attributes & Values** | Typing (`:`), subsetting (`:>`), `redefines` and `:>>`, default values (`= 1750`), and units (`[kg]`) |
| **Multiplicities** | Exact, bounded, and unbounded ranges (`[1]`, `[0..1]`, `[2]`, `[1..*]`, `[*]`) on parts, attributes, and ports |
| **Requirements** | `requirement <'id'> name` with `doc`, `subject`, `frame`, and `require` / `assume` constraints, plus `satisfy ... by` dependencies |
| **Usages & Connectors** | Hierarchical `part` usages (including `:>` subsetting), conjugated ports (`~PortIF`), implicit boundary port synthesis from `part def`, `connect`, `connection ... connect`, and `interface ... connect` |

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

## Example: Definitions

```sysml
sysml-beta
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
sysml-beta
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

Contributions are welcome! See [CONTRIBUTING.md](CONTRIBUTING.md) for architecture details and open areas for expansion (`state def`, `action def`, `requirement def`, and `constraint def`).

## License

[MIT](LICENSE)

## Acknowledgments

Thanks to [antlr/grammars-v4](https://github.com/antlr/grammars-v4) for the ANTLR grammar collection this parser is built on.

Built and maintained by [Ivan Mercedes](https://github.com/Draghonite) with AI-assisted engineering workflows (Cursor & Gemini).
