# mermaid-sysml

[![CI](https://github.com/Draghonite/mermaid-sysml/actions/workflows/ci.yml/badge.svg)](https://github.com/Draghonite/mermaid-sysml/actions/workflows/ci.yml)
[![CodeQL](https://github.com/Draghonite/mermaid-sysml/actions/workflows/codeql.yml/badge.svg)](https://github.com/Draghonite/mermaid-sysml/actions/workflows/codeql.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

Comprehensive **SysML v2** diagrams for web pages and VS Code. Use it as an external [Mermaid](https://mermaid.js.org/) diagram plugin (`sysml` / `sysml-beta`, compatible with **Mermaid 12.x**), or draw diagrams directly without Mermaid.

Diagram text is parsed using [ANTLR](https://www.antlr.org/) (`antlr4ng`) against the SysML v2 grammar in `src/grammars`, then placed and routed with [ELK](https://github.com/kieler/elkjs).

The notation conforms to [OMG SysML 2.0](https://www.omg.org/spec/SysML/2.0/) Part 1. The normative metamodel and concrete graphical syntax are specified in clause 8.2.3. The specification is vendored for development reference at `dev/reference/sysml-v2-specification.pdf`. A complete element-by-element mapping is documented in `dev/reference/constructs-mapping.md`.

> Created in support of [mermaid-js/mermaid#6317](https://github.com/mermaid-js/mermaid/issues/6317).

![SysML v2 example](docs/images/vehicle-definitions.png)

---

## Project Status

This project is in **maintenance mode**. It works and remains available, but no major new features are planned.

- **Fixes:** Bug reports are welcome and are handled as time allows.
- **Mermaid versions:** The plugin is developed and tested with Mermaid 12, and its package also accepts Mermaid 11. Mermaid 13 is not supported, and support is not planned.
- **Without Mermaid:** The VS Code extension and [drawing without Mermaid](#without-mermaid) do not depend on any Mermaid version.

---

## Capabilities

### SysML v2 Graphical Notation
- **OMG Stereotype Keywords:** Definitions use standardized rectangular headers with OMG keywords (`«part def»`, `«port def»`, `«interface def»`, `«connection def»`, `«enum def»`, `«item def»`, `«requirement def»`, `«action def»`, `«constraint def»`, `«case def»`, `«verification def»`, `«use case def»`, `«view def»`, `«viewpoint def»`, `«rendering def»`, `«concern def»`, `«occurrence def»`, `«flow def»`, `«individual def»`, `«attribute def»`).
- **Metadata Prefixes:** Custom metadata prefixes render inside the guillemets, so `#Safety part def` is `«#Safety part def»` and `#Safety def` is `«#Safety def»`.
- **Declaration Prefixes:** `abstract`, `variation`, and `ref` render before the kind, as in `«abstract part def»`. A `ref` usage has a dashed outline, and a name missing from the model has a light dotted outline.
- **Usage Elements:** Usages (such as `«requirement»`, `«action»`, `«item»`, `«calc»`, `«constraint»`, `«case»`, `«analysis»`, `«verification»`, `«use case»`, `«viewpoint»`, `«rendering»`, `«concern»`, `«occurrence»`, `«flow»`, `«individual»`) are rendered with rounded corners.
- **Clean Layout:** Diagrams render cleanly without an outer diagram frame. Diagram titles defined with `title <Text>` render as top-level headings.

### Layout, Connectors & Relationships
- **Unified Diagrams (`sysml` / `sysml-beta`):** Definitions, internal compartments, specialization hierarchies, and package boundaries render harmoniously within one view.
- **Composition & Subsetting:** Nested parts of a `part def` stay within its `parts` compartment, except parts joined by a `connect` in that definition, which are boxes inside its frame. Composition diamonds appear for unresolved placeholder types. Subsetting (`:>`) renders with a hollow triangle, and redefinition (`:>>`) adds a bar behind the triangle.
- **Orthogonal Connector Routing:** `connect`, `connection ... connect`, and `interface ... connect` edges route orthogonally between ports and parts without overlapping obstacles. `connect (a, b, c)` joins its ends at a filled dot. A connection that names its ends in its body, as in `end part hub ::> h;`, renders the same way.
- **Dependencies & Allocations:** `dependency` renders as a dashed arrow from client to supplier (multiple clients/suppliers join at a filled dot). `allocate Source to Target` renders as a solid arrow labeled `«allocate»`.
- **Performed Actions & Requirements:** `perform`, `frame`, `assume`, and `require` of an element declared elsewhere render as solid arrows labeled `«perform»`, `«frame»`, `«assume»`, and `«require»`.
- **Flows & Messages:** Items and succession flows render as solid or dashed directed arrows attaching to nested boundary ports.
- **Annotations & Comments:** `comment ... about` and `rep` notes display as folded-corner notes linked by dashed lines to their annotated elements.
- **Standard Views (Clause 9.2.20, Table 34):**
  - General View (`gv`)
  - Interconnection View (`iv`)
  - Action Flow View (`afv`)
  - State Transition View (`stv`)
  - Sequence View (`sv`)
  - Geometry View (`gev`)
  - Grid View (`grv`)
  - Browser View (`bv`)

### Companion Tooling & VS Code Extension
The project includes a companion utility for VS Code (`extensions/vscode-sysml`):
- **Basic Syntax Highlighting:** TextMate grammar providing keyword, definition, usage, and string highlighting for `.sysml` files.
- **Standalone Preview:** Dedicated preview command (`SysML: Open Preview to the Side`) allowing you to inspect `.sysml` files directly beside your code.
- **Interactive View Switcher:** Toggles between the complete model, individual packages, custom views, or standard views (`gv`, `iv`, `afv`, `stv`, `sv`, `gev`, `grv`, `bv`).
- **Top Package Toggle:** Shows the frame of a top-level package that wraps the whole model. Off by default, so its contents use the full canvas.
- **Documentation Toggle:** Interactive toggle to show or hide `doc /* ... */` compartments.
- **Markdown Preview Integration:** Seamlessly renders ````mermaid sysml-beta ... ```` code blocks inside VS Code's built-in Markdown preview.

---

## Supported SysML v2 Language Constructs

| Category | Syntax & Features |
| :--- | :--- |
| **Packages & Metadata** | `package Name { ... }` (tabbed boundary containers, nested packages), `doc /* ... */` (displayed in `doc` compartments with the top-level `docs` directive), and `private` / `public` `import` with `::*` and `::**` wildcards |
| **Definitions** | `part def`, `port def` (`in` / `out` / `inout` features of any kind), `interface def` (`end` roles and flow bindings), `connection def` (`end` features and attributes), `enum def` (enumeration literals), `item def`, `allocation def`, `metadata def`, `calc def`, `analysis def`, `requirement def`, `constraint def`, `case def`, `verification def`, `use case def`, `view def`, `viewpoint def`, `rendering def`, `concern def`, `occurrence def` (`timeslice`, `snapshot`, `event occurrence`), `flow def`, `individual def`, `attribute def`, and metadata prefixes (`#Prefix def`) |
| **Actions & States** | `action def` (`in` / `out` / `inout` parameters with values, steps, succession `first`/`then`, perform actions, control nodes: fork, join, decide, merge, send, accept, assign, terminate, if, while, for), and `state def` and `state` (`entry`/`do`/`exit`, nested states, `parallel`, `exhibit state`, `exhibit`, transitions with triggers/guards/effects, with or without `first`, and `done`) |
| **Specialization** | Single and comma-separated multiple inheritance using `:>` or `specializes` across definitions, including qualified package references (`Pkg::Base`) |
| **Dependencies & Allocations** | `dependency Name from Client to Supplier`, multi-endpoint junction dots, and `allocate Source to Target` |
| **Comments & Representations** | Folded notes with `comment Name about Element /* ... */` and `rep Name language "..." /* ... */` |
| **Attributes & Multiplicities** | Typing (`:`), subsetting (`:>`), redefinition (`:>>`), defaults (`= 1750`), units (`[kg]`), and multiplicities (`[1]`, `[0..1]`, `[2]`, `[1..*]`, `[*]`) |
| **Requirements** | `requirement <'id'> name : Type` with attributes, `subject`, `actor`, `stakeholder`, `frame`, `require`/`assume` constraints, `frame`/`assume`/`require` references to other elements, `satisfy` and `not satisfy` edges with or without `by`, and `satisfy requirement name : Type` |
| **Calculations & Constraints** | `calc` and `constraint` definitions and usages with parameters, values, `return`, and a result expression; `assert constraint`, `assert name`, and `assert not` |
| **Connectors & Ports** | Hierarchical part usages, conjugated ports (`~PortIF`), boundary port synthesis, `connect a to b`, `connect (a, b, c)`, `connection c { end a ::> x; end b ::> y; }`, and `bind a = b` |

---

## Distribution & Usage

> **Note:** `mermaid-sysml` is not published to the public npm registry as a standalone package (there is no `npm install mermaid-sysml` from the registry). Instead, release artifacts (`.vsix`, `.tgz`, and `mermaid-sysml.min.js`) are published via [GitHub Releases](https://github.com/Draghonite/mermaid-sysml/releases), and the project can be run or built directly from source.

### 1. VS Code Extension

Download the pre-built `mermaid-sysml-preview.vsix` from [GitHub Releases](https://github.com/Draghonite/mermaid-sysml/releases) and install it into VS Code:

```bash
code --install-extension mermaid-sysml-preview.vsix
```

Or build and install locally from this repository:

```bash
npm run install:local
```

This activates:
- Basic syntax highlighting for `.sysml` files.
- The **SysML: Open Preview to the Side** command for standalone `.sysml` files.
- Native rendering of `sysml` / `sysml-beta` code blocks in VS Code's Markdown preview.

### 2. Adding SysML Diagrams to Your Own Web Page

This section is for developers building a web page or application. To view `.sysml` files, the VS Code extension above is all you need.

| | Choose it when |
| :--- | :--- |
| **[Without Mermaid](#without-mermaid)** | The page only needs SysML diagrams |
| **[With Mermaid 12.x](#with-mermaid-12x)** | The page already draws Mermaid diagrams, and `sysml-beta` blocks should work next to flowcharts and the rest |

Each works from a `<script>` tag or as an npm package.

#### From a Script Tag

Download `mermaid-sysml.min.js` from [GitHub Releases](https://github.com/Draghonite/mermaid-sysml/releases) (after 0.5.0) and place it next to your page. It is one file of about 2.5 MB (650 KB compressed) with everything included, so it needs no bundler and works offline:

```html
<div id="diagram"></div>
<script src="mermaid-sysml.min.js"></script>
<script>
  MermaidSysml.renderSysml(document.getElementById('diagram'), `
    part def Vehicle;
    part rover : Vehicle;
  `);
</script>
```

`MermaidSysml` has the same exports as the npm package, including `renderSysml`, and `sysmlDiagram` for pages that load Mermaid themselves.

#### As an npm Package

This needs a bundler such as Vite. Install the tarball from [GitHub Releases](https://github.com/Draghonite/mermaid-sysml/releases), replacing both `<version>` placeholders with the latest release:

```bash
npm install "https://github.com/Draghonite/mermaid-sysml/releases/download/v<version>/mermaid-sysml-<version>.tgz"
```

To use the current source instead, build the tarball in this repository, then install that file in your application:

```bash
npm ci && npm run build && npm pack
```

#### Without Mermaid

> `renderSysml` is available in releases after 0.5.0.

```ts
import { renderSysml } from 'mermaid-sysml';

const container = document.querySelector('#diagram');

await renderSysml(container, `
  part def Vehicle;
  part rover : Vehicle;
`);
```

`renderSysml(container, text)` replaces the content of `container` with the diagram and returns its `<svg>` element. The container must already be in the page. Text with a syntax error rejects with a message that gives the line and column, and leaves the container unchanged. The `sysml-beta` line is optional, and `title`, `docs`, `constraints`, and `metadata` lines work as they do in a Mermaid block, as does a `title:` in frontmatter. Other Mermaid settings are ignored. The diagram uses the page's font.

#### With Mermaid 12.x

Install Mermaid as well:

```bash
npm install mermaid@^12
```

Register `sysmlDiagram` before rendering:

```ts
import mermaid from 'mermaid';
import { sysmlDiagram } from 'mermaid-sysml';

mermaid.initialize({ startOnLoad: false });
await mermaid.registerExternalDiagrams([sysmlDiagram]);
await mermaid.run();
```

### 3. Building in an Air-Gapped Environment

For networks whose file scanner blocks source files or the `.vsix`, [GitHub Releases](https://github.com/Draghonite/mermaid-sysml/releases) after 0.5.0 also include the source code as six `.zip` files: `dev`, `extensions`, `scripts`, `src`, `tests`, and `root` (the files at the top level). Every file inside is renamed to a single `.txt` extension, and `__manifest-tsv.txt` lists the original names. The specification PDF and the images are left out, because the build does not need them.

1. Transfer all six files, named `mermaid-sysml-<version>-<name>.zip`, into one empty folder.
2. In that folder, restore the source. This needs `bash` and `unzip`; on Windows, use Git Bash.

   ```bash
   unzip mermaid-sysml-*-root.zip restore-sh.txt
   bash restore-sh.txt mermaid-sysml
   ```

   The script lists each `.zip` it restored, so check that all six appear. It stops if a file is missing or was changed in transit.
3. Build the extension. npm needs access to a registry mirror for the dependencies.

   ```bash
   cd mermaid-sysml
   npm ci
   npm run package:vsix
   ```

To create the six files from a local commit, run `npm run bundle:source`. It writes them to `dist/source/`.

---

## Examples

### Definitions & Interfaces

````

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
    doc /* Interface definition for mounting a Wheel to an Axle. */
    end axleMount: AxleMountIF;
    end hub: WheelHubIF;

    flow axleMount.transferredTorque to hub.appliedTorque;
  }
}
````

### Multi-Specialization & Package Boundaries

````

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
````

---

## Local Development

```bash
npm install
npm run dev        # Starts the live Vite gallery with interactive models at http://localhost:5173
npm test           # Runs Vitest test suite
npm run test:coverage # Runs Vitest with coverage report
npm run typecheck  # Runs strict TypeScript checks
npm run lint       # Runs ESLint checks
npm run build      # Compiles the ESM package, .d.ts types, and mermaid-sysml.min.js into dist/
npm run package:vsix # Builds and packages the VS Code .vsix extension
```

> **Note on Parser Generation:** `dev`, `test`, `typecheck`, and `build` automatically regenerate `src/parser/generated` from `src/grammars/*.g4` when the grammar files change. Parser generation uses the TypeScript-based `antlr-ng` tool and **does not require a Java runtime**.

---

## Specification & Standards

This project strictly adheres to:
- **OMG Systems Modeling Language (SysML) v2.0**, Part 1: Process and Metamodel (`dev/reference/sysml-v2-specification.pdf`).
- Canonical OMG specification: [https://www.omg.org/spec/SysML/2.0/](https://www.omg.org/spec/SysML/2.0/).
- Detailed mapping from the specification to the implementation: [`dev/reference/constructs-mapping.md`](dev/reference/constructs-mapping.md).

---

## License

[MIT](LICENSE)

## Acknowledgments

- Built on the grammar definitions inspired by [antlr/grammars-v4](https://github.com/antlr/grammars-v4).
- Built and maintained by [Ivan Mercedes](https://github.com/Draghonite) with AI-assisted engineering workflows (Cursor & Gemini).
