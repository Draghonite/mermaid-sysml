# Agent guide

This repository renders SysML v2 text as one Mermaid diagram (`sysml` / `sysml-beta`). The hard requirements are the OMG specification vendored for development at `dev/reference/sysml-v2-specification.pdf` (SysML 2.0 Part 1, `formal/2026-03-02`, March 2026). The canonical copy is https://www.omg.org/spec/SysML/2.0/.

Open that PDF when a symbol, compartment, edge, or keyword is in question. Do not reconstruct specification text into source files, tests, or docs. Cite the clause and match the figure.

For a complete construct-by-construct mapping from the specification PDF to the application code, see `dev/reference/constructs-mapping.md`.

## Which clause to use

Clause 7 (page 47) is the informative language description. It explains how the constructs are used. It is not the graphical notation.

Clause 8 (page 195) is the normative metamodel. A model conforms when it meets the syntactic requirements in this clause. Concrete syntax, including both notations, is 8.2.

| Need | Clause | PDF page |
| :--- | :--- | ---: |
| Textual notation | 8.2.2 | 195 |
| Graphical notation | 8.2.3 | 225 |
| Graphical BNF overview | 8.2.3.1 | 225 |
| Elements and relationships | 8.2.3.2 | 226 |
| Packages | 8.2.3.5 | 229 |
| Definition and usage | 8.2.3.6 | 231 |
| Occurrences | 8.2.3.9 | 236 |
| Parts | 8.2.3.11 | 240 |
| Ports | 8.2.3.12 | 242 |
| Connections | 8.2.3.13 | 246 |
| Interfaces | 8.2.3.14 | 249 |
| Allocations | 8.2.3.15 | 251 |
| Flows | 8.2.3.16 | 252 |
| Actions | 8.2.3.17 | 255 |
| States | 8.2.3.18 | 265 |
| Calculations | 8.2.3.19 | 269 |
| Constraints | 8.2.3.20 | 270 |
| Requirements | 8.2.3.21 | 272 |
| Cases | 8.2.3.22 | 278 |
| Analysis cases | 8.2.3.23 | 278 |
| Verification cases | 8.2.3.24 | 280 |
| Use cases | 8.2.3.25 | 281 |
| Views and viewpoints | 8.2.3.26 | 283 |
| Metadata | 8.2.3.27 | 287 |
| Standard views a graphical tool must support | 9.2.20, Table 34 | 545 |

Table 34 names eight standard views. The preview offers General View (`gv`, 8.2.3.5), Interconnection View (`iv`, 8.2.3.11), Action Flow View (`afv`, 8.2.3.17), State Transition View (`stv`, 8.2.3.18), Sequence View (`sv`, 8.2.3.9), Geometry View (`gev`, 9.2.20.2.4), Grid View (`grv`, 9.2.20.2.5), and Browser View (`bv`, 9.2.20.2.2). User-defined views may go beyond that set (8.2.3.26).

## Drawing rules in force

- Draw one diagram for a `sysml` / `sysml-beta` fence. The standalone preview can show the standard views from 9.2.20, Table 34: General View (`gv`), Interconnection View (`iv`), Action Flow View (`afv`), State Transition View (`stv`), Sequence View (`sv`), Geometry View (`gev`), Grid View (`grv`), and Browser View (`bv`).
- Definition nodes are square and labeled `«… def»`. Usage nodes are rounded and labeled with the usage keyword, such as `«part»` or `«requirement»` (8.2.3.6, 8.2.3.11, 8.2.3.21).
- A nested part listed in a `parts` compartment stays in that compartment. A composition diamond is drawn from the owner to the part type only when that type is an unresolved placeholder (8.2.3.6, 8.2.3.11).
- The standalone `.sysml` preview has a view switcher. A fence still draws one combined diagram. Do not add a view switch to the Mermaid fence unless a later request asks for a fence view selector.
- A referenced name that is not in the model is a dashed placeholder.
- Keep the fixed light palette in `src/styles.ts`: white fills, dark slate text, dark slate borders (`#1e293b`), and standard neutral gray connectors (`#64748b`). Do not follow Mermaid's dark, forest, or neutral themes.
- Parse with the grammars in `src/grammars` and `src/parser`. Layout and symbols live in `src/sysmlRenderer.ts`, package packing in `src/packageLayout.ts`, and connector routing in `src/edgeRouter.ts`.
- Documentation is a `doc` compartment (8.2.3.4, 8.2.3.5). It stays off unless a fence has a top-level `docs` directive or the preview Docs checkbox is on.
- The standalone preview omits the frame of a top-level package that wraps other packages or is the only one in the file, along with its `doc` and any import drawn to or from it. The Top package checkbox draws it. A fence always draws every package (8.2.3.5).
- A part that performs actions of an action flow is a dashed swimlane. Lanes sit side by side and share the top and bottom edges. Steps descend in flow order across the lanes (8.2.3.17).
- An `action` usage is a rounded action flow labeled `«action»` (8.2.3.17).
- `exhibit state` owns its nested states and transitions and is labeled `«exhibit-state»` (8.2.3.18).
- An analysis, verification, or use-case usage keeps subject, actors, objective, and nested actions. `verify` and `include use case` are dashed arrows (8.2.3.23, 8.2.3.24, 8.2.3.25).
- A concern usage and a viewpoint usage keep subject, stakeholders, and frames compartments. `satisfy` from a view usage to a viewpoint is a dashed `«satisfy»` arrow (8.2.3.21, 8.2.3.26).
- `flow of Item from part.port to part.port` attaches to those nested ports (8.2.3.16).
- `bind a = b` is a solid edge labeled `=` between the two usages (8.2.3.13).
- `assert constraint` is a dashed `«assert»` arrow from the asserting usage or definition to the constraint. The asserted constraint is a rounded `«assert constraint»` usage (8.2.3.20).
- An import is a dashed arrow between packages labeled `«import»`, `«import»*`, or `«import»**`. A private import keeps that word inside the guillemets. A namespace that is imported and not declared is a dashed package (8.2.3.5).
- An alias is `«alias»` under the name. Subsetting between usages is an open arrow, and redefinition is that arrow with a bar. A variation lists `variant` members in a `variants` compartment (8.2.3.6).
- `#Name` before `part def` or `part` is drawn with that element, with metadata prefixes rendered as separate stereotype lines (e.g., `«anglerFacing»` above `«part def»`). A short name such as `<'id'>` is part of the identification (8.2.3.2, 8.2.3.6, 8.2.3.27).
- An interface end typed `~Port` keeps the conjugate mark, as `base : ~Port` (8.2.3.12, 8.2.3.14).
- Sequence View (`sv`) is the `sequence` compartment of an occurrence. Part heads sit across the top, lifelines run downward, and a message is a filled arrow between event occurrences (8.2.3.9, Table 34).
- Geometry View (`gev`) draws exposed spatial items as wireframe shapes on a coordinate frame. A quantity such as temperature is written on the item (9.2.20.2.4, Table 34).
- Grid View (`grv`) draws a view rendered `asElementTable` as a table of exposed elements and a relationship matrix. A `×` marks `satisfy` (9.2.20.2.5, Table 34).
- Browser View (`bv`) draws a view rendered `asTreeDiagram` as an indented list of the exposed root and its members. A branch row collapses and expands (9.2.20.2.2, Table 34).
- An unrestricted name is drawn in the single quotes that mark it. The editor grammar highlights the quoted name. The quotes are not part of the name.

## Diagram Layout & Routing Engineering Plan

To achieve professional-grade, publication-quality ELK layout placement and orthogonal connector routing across complex SysML v2 models (such as state machines, interconnection structure views, and nested compound blocks), the following engineering mandates are in force:

1. **Advanced ELK Layout Options & Port Constraints**
   - Use strict port side constraints (`'elk.portConstraints': 'FIXED_SIDE'`) and distributed port alignment (`'elk.portAlignment.default': 'DISTRIBUTED'`) so connection endpoints anchor cleanly on node boundaries without overlapping box headers or compartments.
   - Lay out the root graph with `'elk.hierarchyHandling': 'SEPARATE_CHILDREN'` so each package and compound is placed as one node. Container nodes use `'elk.hierarchyHandling': 'INCLUDE_CHILDREN'` and network simplex layering (`'elk.layered.layering.strategy': 'NETWORK_SIMPLEX'`) to prevent vertical stretching and wasted whitespace.

2. **Orthogonal Edge Routing & Bend Minimization**
   - Enforce pure orthogonal routing (`'elk.edgeRouting': 'ORTHOGONAL'`) with Brandes-Köpf node placement (`'elk.layered.nodePlacement.strategy': 'BRANDES_KOEPF'`) and layer sweep crossing minimization (`'elk.layered.crossingMinimization.strategy': 'LAYER_SWEEP'`).
   - Draw ELK's route and label position whenever ELK provides one. `EdgeRouter` (`src/edgeRouter.ts`) routes only the connectors ELK does not, such as those between packages, and goes around every unrelated frame. Do not add per-kind route shapes.
   - Do not move a node after its connectors are routed. A pass that moves nodes clears the affected ELK sections so `EdgeRouter` routes them again.
   - Apply smooth rounded corners (fillets) via quadratic curve smoothing in `pathOf` (`src/sysmlRenderer.ts`) for all orthogonal bends to ensure visual readability.
   - After ELK, `settlePackages` (`src/packageLayout.ts`) settles packages from the innermost outward. A connected group keeps ELK's placement and routes and moves as one block. Blocks and nested packages are packed in two dimensions when a member changed size or the content is wider than one row. A group is folded into rows only when it is wider than 3000. Nested action flows stay inside the owning action, and a connector whose ends share a compound is routed inside that compound.

3. **Compound Container Density & Bounding Control**
   - Minimize internal padding (`padding: [top=..., left=16, bottom=14, right=16]`) on compound parts, states, and action containers to eliminate dead space.
   - Ensure dynamic header height calculations accurately account for multi-line stereotypes (metadata tags + metamodel kinds) and compartments without triggering overflow or clipping.

4. **Rigorous Visual Verification**
   - Every complex model (including system interconnection and state models) must be tested against automated layout checks and visual rendering verification to guarantee zero overlapping nodes, zero edge-through-node intersections, and optimal packing density. `tests/layoutQuality.test.ts` checks the first two.
