# mermaid-sysml

[![CI](https://github.com/Draghonite/mermaid-sysml/actions/workflows/ci.yml/badge.svg)](https://github.com/Draghonite/mermaid-sysml/actions/workflows/ci.yml)
[![CodeQL](https://github.com/Draghonite/mermaid-sysml/actions/workflows/codeql.yml/badge.svg)](https://github.com/Draghonite/mermaid-sysml/actions/workflows/codeql.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

An external [Mermaid](https://mermaid.js.org/) diagram plugin (`mermaid.registerExternalDiagrams`) providing **SysML v2** (`sysml-beta`) diagramming support. Diagram text is parsed with [ANTLR](https://www.antlr.org/) from the SysML v2 grammar in `src/grammars`, then laid out with [ELK](https://github.com/kieler/elkjs).

The notation follows [OMG SysML 2.0](https://www.omg.org/spec/SysML/2.0/) Part 1. Graphical symbols are specified in clause 8.2.3. A development copy of that document is in `dev/reference/` and is not included in the published package.

> Created in support of [mermaid-js/mermaid#6317](https://github.com/mermaid-js/mermaid/issues/6317).

![SysML v2 example](docs/images/vehicle-definitions.png)

## Capabilities

### Diagram
- **One view (`sysml` / `sysml-beta`):** Definitions, compartments, specialization, and package boundaries are drawn together. A nested part stays in the owner's `parts` compartment, and a composition diamond is drawn only when the part type is an unresolved placeholder with hierarchical part usages, boundary ports, and orthogonal `connect` / `interface ... connect` routing. A `dependency` is a dashed arrow from the client to the supplier; several clients or suppliers meet at a filled dot. A `comment` is a note with a folded corner, joined by a dashed line when it names an element with `about`. A `rep` is the same note, labeled `«rep»`, with its language and a dashed line to the owning element. A `timeslice` or `snapshot` is a rounded usage joined to its occurrence by a filled portion mark. An `event occurrence` is a rounded usage with a solid `«event»` arrow. An `allocation` usage is rounded, and `allocate Source to Target` is a solid arrow labeled `«allocate»`. A `flow` and a `message` are solid arrows with a filled head. A `succession flow` is that arrow drawn dashed. `flow of Item from part.port to part.port` attaches to those nested ports. `bind a = b` is a solid edge labeled `=` between the two usages. `assert constraint` is a dashed `«assert»` arrow from the asserting usage or definition to a rounded `«assert constraint»` usage. An import is a dashed arrow between packages labeled `«import»`, `«import»*`, or `«import»**`. An alias is `«alias»` under the name. Subsetting between usages is an open arrow, and redefinition is that arrow with a bar. A variation lists its variants in a `variants` compartment. `#Name` before `part def` or `part` is drawn with that element, and a short name such as `<'id'>` is part of the identification. An interface end typed `~Port` keeps the conjugate mark. Sequence View (`sv`) draws part lifelines and a filled message arrow between event occurrences. Geometry View (`gev`) draws spatial items as wireframe shapes on a coordinate frame, with a quantity written on each item. Grid View (`grv`) draws a view rendered `asElementTable` as a table of exposed elements and a relationship matrix. Browser View (`bv`) draws a view rendered `asTreeDiagram` as an indented membership tree that collapses. Inside an `action def` or an `action` usage, fork and join are filled bars, decide and merge are hollow diamonds, terminate is a circled cross, and send, accept, assign, if, and loops are rounded nodes. An `action` usage is rounded and labeled `«action»`. A part that `perform`s those actions is a dashed swimlane, and the lanes share the top and bottom edges of the action flow. An unrestricted name is drawn in the single quotes that mark it. A state can contain its own states. `parallel` is marked `«parallel»`, a typed state is dashed, and `exhibit` is an arrow from a part to a state. `exhibit state` owns its nested states and transitions and is labeled `«exhibit-state»`. An analysis, verification, or use-case usage keeps its subject, actors, objective, and nested actions; `verify` and `include use case` are dashed arrows. A concern usage and a viewpoint usage keep subject, stakeholders, and frames compartments, and `satisfy` from a view usage to a viewpoint is a dashed arrow. `expose` is an arrow from an element into a view usage. A metadata feature is a folded note labeled `«metadata»`.
- **SysML v2 graphical notation:** Definitions use OMG keywords (`«part def»`, `«port def»`, `«interface def»`, `«connection def»`, `«enum def»`, `«item def»`, `«requirement def»`, `«action def»`, `«constraint def»`, `«case def»`, `«verification def»`, `«use case def»`, `«view def»`, `«viewpoint def»`, `«rendering def»`, `«concern def»`, `«occurrence def»`, `«flow def»`, `«individual def»`, `«attribute def»`). A metadata prefix before `def`, such as `#Safety def`, is drawn as `«Safety def»`. Usages such as `«requirement»`, `«action»`, `«item»`, `«calc»`, `«constraint»`, `«case»`, `«analysis»`, `«verification»`, `«use case»`, `«viewpoint»`, `«rendering»`, `«concern»`, `«occurrence»`, `«flow»`, and `«individual»` stay rounded. Diagrams are drawn without a frame. An explicit `title` is shown as a heading above the view.

### Supported SysML v2 Language Constructs

| Category | Syntax & Features |
| :--- | :--- |
| **Packages & Metadata** | `package Name { ... }` (rendered as tabbed boundary containers, including nested packages), `doc /* ... */` stored on the element and drawn as a `doc` compartment only when the fence has a top-level `docs` directive, and `private` / `public` `import` with `::*` wildcards |
| **Definitions** | `part def`, `port def` (`in` / `out` / `inout` flow features), `interface def` (`end` roles and `flow` bindings), `connection def` (`end part` features), `enum def` (enumeration literals), `item def`, `allocation def` (and `allocation Name allocate Source to Target`), `metadata def` (and a `metadata` feature as a folded `«metadata»` note), `calc def` (parameters and a result), `analysis def`, `requirement def`, `constraint def` (parameters and a Boolean result expression), `case def` (subject, actors, and an objective), `verification def` (subject, actors, objective, and `verify`), `use case def` (subject, actors, objective, and `include use case`), `view def` (`filter` and `render`; a `view` usage stays one rounded node, and `expose` is an arrow into it labeled `«expose»`, `«expose»*`, or `«expose»**`), `viewpoint def` (subject, stakeholders, and a require constraint), `rendering def`, `concern def` (subject, stakeholders, and a require constraint), `occurrence def` (with `timeslice`, `snapshot`, `event occurrence`, a portion mark, and an `«event»` arrow), `flow def` (and `flow`, `message`, and `succession flow` arrows), `individual def`, `attribute def`, a metadata prefix before `def` (such as `#Safety def`), `action def` (parameters, nested `action` steps, `first` / `then` succession, perform-action swimlanes, and control nodes: fork, join, decide, merge, send, accept, assign, terminate, if, while, and for), and `state def` (`entry` / `do` / `exit`, nested states, `parallel`, dashed state references, `exhibit state`, `exhibit` to a state, and `transition` labels with an effect after `/`) |
| **Specialization** | Single and comma-separated multiple inheritance using either `:>` or `specializes` across all definition kinds, including cross-package references (`Pkg::Base`) |
| **Dependencies** | `dependency Name from Client to Supplier` as a dashed open arrow. Several clients or suppliers meet at a filled dot |
| **Comments** | `comment Name about Element /* text */` as a folded note. A dashed line joins the note to each `about` element. A bare `/* text */` is the same note without `«comment»`. `rep Name language "text/plain" /* text */` is a folded `«rep»` note with `language = "text/plain"` and a dashed line to the owning element |
| **Attributes & Values** | Typing (`:`), subsetting (`:>`), `redefines` and `:>>`, default values (`= 1750`), and units (`[kg]`) |
| **Multiplicities** | Exact, bounded, and unbounded ranges (`[1]`, `[0..1]`, `[2]`, `[1..*]`, `[*]`) on parts, attributes, and ports |
| **Requirements** | `requirement <'id'> name` with `doc`, `subject`, `frame`, and `require` / `assume` constraints, plus `satisfy ... by` dependencies |
| **Usages & Connectors** | Hierarchical `part` usages (including `:>` subsetting), conjugated ports (`~PortIF`), implicit boundary port synthesis from `part def`, `connect`, `connection ... connect`, and `interface ... connect` |

### Tooling
- **VS Code Markdown Preview Extension:** Includes a lightweight companion extension in `extensions/vscode-sysml/` to render `sysml-beta` blocks natively in VS Code's Markdown preview. The standalone `.sysml` preview draws the model with the SysML graphical notation and offers one export control. When the model has more than one package, more than one view, or more than one standard view, a switcher can show one package, one view, a standard view (`gv`, `iv`, `afv`, `stv`), or the whole model. A Docs checkbox draws documentation compartments and stays off by default.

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

Contributions are welcome! See [CONTRIBUTING.md](CONTRIBUTING.md) for architecture details. Reference models for the constructs this plugin draws live in `dev/models/`.

## License

[MIT](LICENSE)

## Acknowledgments

Thanks to [antlr/grammars-v4](https://github.com/antlr/grammars-v4) for the ANTLR grammar collection this parser is built on.

Built and maintained by [Ivan Mercedes](https://github.com/Draghonite) with AI-assisted engineering workflows (Cursor & Gemini).
