# Agent guide

This repository renders SysML v2 text as one Mermaid diagram (`sysml` / `sysml-beta`). The hard requirements are the OMG specification vendored for development at `dev/reference/sysml-v2-specification.pdf` (SysML 2.0 Part 1, `formal/2026-03-02`, March 2026). The canonical copy is https://www.omg.org/spec/SysML/2.0/.

Open that PDF when a symbol, compartment, edge, or keyword is in question. Do not reconstruct specification text into source files, tests, or docs. Cite the clause and match the figure.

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

Table 34 names eight standard views. The preview currently offers General View (`gv`, 8.2.3.5), Interconnection View (`iv`, 8.2.3.11), Action Flow View (`afv`, 8.2.3.17), and State Transition View (`stv`, 8.2.3.18). Sequence View (`sv`, 8.2.3.9), Geometry View (`gev`, 9.2.20.2.4), Grid View (`grv`, 9.2.20.2.5), and Browser View (`bv`, 9.2.20.2.2) are still open. User-defined views may go beyond that set (8.2.3.26).

## Drawing rules already in force

- Draw one diagram for a `sysml` / `sysml-beta` fence. The standalone preview can show the standard views from 9.2.20, Table 34: General View (`gv`), Interconnection View (`iv`), Action Flow View (`afv`), and State Transition View (`stv`).
- Definition nodes are square and labeled `«… def»`. Usage nodes are rounded and labeled with the usage keyword, such as `«part»` or `«requirement»` (8.2.3.6, 8.2.3.11, 8.2.3.21).
- The standalone `.sysml` preview has a view switcher. A fence still draws one combined diagram. Do not add a view switch to the Mermaid fence unless a later request asks for a fence view selector.
- A referenced name that is not in the model is a dashed placeholder.
- Keep the fixed light palette in `src/styles.ts`: white fills, black text, black borders, and black connector marks. Do not follow Mermaid's dark, forest, or neutral themes.
- Parse with the grammars in `src/grammars` and `src/parser`. Layout and symbols live in `src/sysmlRenderer.ts`.
- Documentation is a `doc` compartment (8.2.3.4, 8.2.3.5). It stays off unless a fence has a top-level `docs` directive or the preview Docs checkbox is on.
- A part that performs actions of an action flow is a dashed swimlane. Lanes sit side by side and share the top and bottom edges (8.2.3.17).
- An unrestricted name is drawn in the single quotes that mark it. The editor grammar highlights the quoted name. The quotes are not part of the name.

## Remaining concepts

These are open against clause 8.2.3 and Table 34. Clause 7 is not a source for new symbols. Take the next open item when the request is "Next". One item at a time. Match the figure in the clause, add a toaster model under `dev/models`, a gallery section, tests, and keep coverage above the thresholds in `vitest.config.ts`. Remove the item from this list when it is drawn.

1. Action usages (8.2.3.17). An `action` usage is drawn as an action flow, including nested steps, `first` / `then`, control nodes, and `succession flow`. A `perform` of one of those steps still produces a swimlane or a `«perform»` edge. Today only `action def` is collected, so a package-level action usage is missing and a reference to it becomes an unresolved placeholder.
2. Exhibit-state usages (8.2.3.18). `exhibit state name { ... }` owns the nested states and transitions. The exhibited machine is drawn. The name is not left as an unresolved placeholder, and the `«exhibit»` arrow still runs from the owning part.
3. Use-case, analysis, and verification usage bodies (8.2.3.23, 8.2.3.24, 8.2.3.25). These usages keep subject, actors, objective, nested actions, and `verify`. A use-case usage is currently a bare rounded node.
4. Concern and viewpoint usage compartments (8.2.3.21, 8.2.3.26). Subject, stakeholders, and frames are compartments. `satisfy` from a view usage to a viewpoint is the same dashed `«satisfy»` arrow already used for requirements.
5. Feature-chain flows (8.2.3.16). `flow of Item from part.port to part.port` attaches to those nested ports. The flow is stored today and then dropped when the ends are not port ids the layout can resolve.
6. Binding connections (8.2.3.13). `bind a = b` is the `=` edge between two usages. The grammar accepts it and the model builder does not collect it.
7. Assert constraints (8.2.3.20). `assert constraint` is a dashed `«assert»` edge from the asserting usage or definition to the constraint.
8. Package import edges (8.2.3.5). An import is an edge labeled `«import»`, `«import»*`, or `«import»**`. Imports are stored and not drawn.
9. Aliases, subsetting edges, and variant compartments (8.2.3.6). An alias is `«alias»` under the name. Subsetting and redefinition between usages are edges, not only text inside a compartment. A variation has a `variants` compartment.
10. Metadata prefixes and short names on elements that already have a keyword (8.2.3.2, 8.2.3.6, 8.2.3.27). `#Name` before `part def` is drawn with the part. A short name such as `<'id'>` is part of the identification. `#Name def` is already a square definition.
11. Conjugated interface ends (8.2.3.12, 8.2.3.14). `end base : ~Port` keeps the conjugate mark. The current interface end drops the `~`.
12. Sequence View (`sv`, 8.2.3.9, Table 34). Lifelines and messages. The preview switcher does not offer `sv`.
13. Geometry View (`gev`, 9.2.20.2.4, Table 34). Spatial items. Clause 8.2.3 does not give this view a node grammar; follow 9.2.20.2.4.
14. Grid View (`grv`, 9.2.20.2.5, Table 34). Exposed elements in a rectangular grid, including a table and a relationship matrix. Follow 9.2.20.2.5.
15. Browser View (`bv`, 9.2.20.2.2, Table 34). Hierarchical membership as a collapsible tree. Follow 9.2.20.2.2.
