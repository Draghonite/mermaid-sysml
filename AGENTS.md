# Agent guide

This repository renders SysML v2 text as one Mermaid diagram (`sysml` / `sysml-beta`). The hard requirements are the OMG specification vendored for development at `dev/reference/sysml-v2-specification.pdf` (SysML 2.0 Part 1, `formal/2026-03-02`, March 2026). The canonical copy is https://www.omg.org/spec/SysML/2.0/.

Open that PDF when a symbol, compartment, edge, or keyword is in question. Do not reconstruct specification text into source files, tests, or docs. Cite the clause and match the figure.

For a complete construct-by-construct mapping from the specification PDF to the application code, see `dev/reference/constructs-mapping.md`.

## Which clause to use

Clause 7 (page 47) is the informative language description. It explains how the constructs are used. Its Tables 1 to 26 (pages 51 to 189) show example notation for each construct. When an example and a figure in 8.2.3 differ, 8.2.3 is normative.

Clause 8 (page 195) is the normative metamodel. A model conforms when it meets the syntactic requirements in this clause. Concrete syntax, including both notations, is 8.2.

| Need | Clause | PDF page |
| :--- | :--- | ---: |
| Textual notation | 8.2.2 | 195 |
| Graphical notation | 8.2.3 | 225 |
| Graphical BNF overview | 8.2.3.1 | 225 |
| Elements and relationships | 8.2.3.2 | 226 |
| Dependencies | 8.2.3.3 | 227 |
| Annotations (comment, doc, rep) | 8.2.3.4 | 227 |
| Packages | 8.2.3.5 | 229 |
| Definition and usage | 8.2.3.6 | 231 |
| Attributes | 8.2.3.7 | 233 |
| Enumerations | 8.2.3.8 | 234 |
| Occurrences | 8.2.3.9 | 235 |
| Items | 8.2.3.10 | 239 |
| Parts | 8.2.3.11 | 240 |
| Ports | 8.2.3.12 | 242 |
| Connections | 8.2.3.13 | 246 |
| Interfaces | 8.2.3.14 | 249 |
| Allocations | 8.2.3.15 | 250 |
| Flows | 8.2.3.16 | 251 |
| Actions | 8.2.3.17 | 254 |
| States | 8.2.3.18 | 264 |
| Calculations | 8.2.3.19 | 268 |
| Constraints | 8.2.3.20 | 270 |
| Requirements | 8.2.3.21 | 272 |
| Cases | 8.2.3.22 | 278 |
| Analysis cases | 8.2.3.23 | 278 |
| Verification cases | 8.2.3.24 | 280 |
| Use cases | 8.2.3.25 | 281 |
| Views and viewpoints | 8.2.3.26 | 283 |
| Metadata | 8.2.3.27 | 287 |
| Standard views a graphical tool must support | 9.2.20, Table 34 | 545 |

Pages are PDF pages, which are the printed page plus 32. 8.2.3.27 is the last graphical notation subclause.

Table 34 names eight standard views. The preview offers General View (`gv`, 8.2.3.5), Interconnection View (`iv`, 8.2.3.11), Action Flow View (`afv`, 8.2.3.17), State Transition View (`stv`, 8.2.3.18), Sequence View (`sv`, 8.2.3.9), Geometry View (`gev`, 9.2.20.2.4), Grid View (`grv`, 9.2.20.2.5), and Browser View (`bv`, 9.2.20.2.2). User-defined views may go beyond that set (8.2.3.26).

## Drawing rules in force

A rule marked **Project choice** is a decision of this repository, not a requirement of the specification.

- Relationship lines follow the figures in 8.2.3. `tests/notation.test.ts` checks them.

| Relationship | Line | Head | Clause | PDF page |
| :--- | :--- | :--- | :--- | ---: |
| `satisfy`, `verify`, `include`, `assert` | solid | open arrow | 8.2.3.21, .24, .25, .20 | 277, 281, 283, 272 |
| `allocate`, `exhibit`, `event` | solid | open arrow | 8.2.3.15, .18, .9 | 251, 268, 237 |
| Dependency, import | dashed | open arrow | 8.2.3.3, 8.2.3.5 | 227, 230 |
| `expose`, from the view to the element | dashed | open arrow | 8.2.3.26 | 286 |
| Action succession, and succession in a sequence | dashed | open arrow | 8.2.3.17, 8.2.3.9 | 263, 239 |
| State transition | solid | open arrow | 8.2.3.18 | 268 |
| `flow` | solid | filled triangle | 8.2.3.16 | 253 |
| `succession flow` | dashed | filled triangle | 8.2.3.16 | 253 |
| `message` | solid | notched outline | 8.2.3.16 | 253 |
| Subclassification, subsetting | solid | hollow triangle | 8.2.3.6 | 232 |
| Redefinition | solid | hollow triangle with a bar behind it | 8.2.3.6 | 232 |

- Draw one diagram for a `sysml` / `sysml-beta` fence. The standalone preview can show the standard views from 9.2.20, Table 34: General View (`gv`), Interconnection View (`iv`), Action Flow View (`afv`), State Transition View (`stv`), Sequence View (`sv`), Geometry View (`gev`), Grid View (`grv`), and Browser View (`bv`).
- Definition nodes are square and labeled `«… def»`. Usage nodes are rounded and labeled with the usage keyword, such as `«part»` or `«requirement»` (8.2.3.6, 8.2.3.11, 8.2.3.21).
- A `part def` draws its interconnection view inside its frame (8.2.3.11). **Project choice:** only parts that a `connect` in the same definition joins to another of its parts are boxes there. The other parts are rows in the `parts` compartment, and a boxed part has no row.
- **Project choice:** a composition diamond is drawn from the owner to the part type only when that type is an unresolved placeholder. The specification allows it for any composite feature (8.2.3.6).
- The standalone `.sysml` preview has a view switcher. A fence still draws one combined diagram. Do not add a view switch to the Mermaid fence unless a later request asks for a fence view selector.
- A usage declared with `ref`, such as `ref part` or `ref state`, has a dashed outline (8.2.3.11, 8.2.3.18). A type alone does not make a usage a reference.
- **Project choice:** a referenced name that is not in the model is an `«unresolved»` placeholder with a light dotted outline (`#64748b`), so it never looks like a reference.
- Keep the fixed light palette in `src/styles.ts`: white fills, dark slate text, dark slate borders (`#1e293b`), and standard neutral gray connectors (`#64748b`). Do not follow Mermaid's dark, forest, or neutral themes.
- Parse with the grammars in `src/grammars` and `src/parser`. Layout and symbols live in `src/sysmlRenderer.ts`, package packing in `src/packageLayout.ts`, and connector routing in `src/edgeRouter.ts`.
- Documentation is a `doc` compartment (8.2.3.4, 8.2.3.5). It stays off unless a fence has a top-level `docs` directive or the preview Docs checkbox is on.
- **Project choice:** the standalone preview omits the frame of a top-level package that wraps other packages or is the only one in the file, along with its `doc` and any import drawn to or from it. The Top package checkbox draws it. A fence always draws every package.
- A part that performs actions of an action flow is a dashed swimlane. Lanes sit side by side and share the top and bottom edges. Steps descend in flow order across the lanes (8.2.3.17).
- `start` is a filled dot. `done` is a filled dot inside a ring. `terminate` is a circle with a cross (8.2.3.17, page 259).
- An `if` is an `«if»` node with `if condition`, `then body`, and `else body` compartments. A loop is a `«loop»` node with `while condition` or `for iterator`, `loop body`, and `until condition` (8.2.3.17, pages 260 to 262). **Project choice:** bodies are rows of text, one per statement, with nested blocks shortened to `…`.
- An `action` usage is a rounded action flow labeled `«action»` (8.2.3.17).
- A `state` in a `part def` or `part` is a row in its `states` compartment (8.2.3.18, page 267). **Project choice:** its own nested states and transitions are not drawn.
- An `attribute` or `enum` usage declared in a package is a rounded `«attribute»` or `«enum»` node (8.2.3.7, page 234; 8.2.3.8, page 235). A type that is not in the model gets no `«unresolved»` placeholder there. An `enum` usage in a `part def` or `part` is a row in its `enums` compartment, apart from `attributes` (page 235).
- A `state` usage declared in a package is a rounded `«state»` node with its entry, do, and exit actions, nested states, and transitions (8.2.3.18, pages 264 and 265).
- A transition without `first` starts at the nearest earlier state in the body, so consecutive ones share one source; after `entry` it starts at the entry dot. A transition from the named entry action starts at that dot too (7.18.3, pages 152 and 153).
- A succession between states is drawn like a transition. **Project choice:** the solid line, where the figure also allows a dashed one (8.2.3.18, page 268).
- In a state, `start` and `done` are the dots of an action flow, unless a state is declared with that name (7.18.3, page 154; 8.2.3.18, page 268).
- `entry`, `do`, `exit`, and transition effects show the declaration as written, without the keyword `action` and without the body: `p : P`, `V::run`, `send Sig() to p` (8.2.3.18, pages 265 and 268). **Project choice:** an action with only a body is `…`.
- `exhibit s;` is an `«exhibit»` arrow to the state it names (7.18.4, page 154; 8.2.3.18, page 268).
- `exhibit state` owns its nested states and transitions and is labeled `«exhibit-state»` (8.2.3.18). Without a type or a body it exhibits itself, so it is still that node (7.18.4, page 154), unless another element already has its name; then the arrow points to that element.
- `then`, `if … then`, and `else` start at the nearest earlier occurrence in the body, so consecutive ones share one source: `first a; then b; then c;` is a→b and a→c (7.17.4, 7.17.5). A guarded branch is labeled `[guard]`, the other branch `else` (8.2.3.17, page 264).
- A case, analysis, verification, or use case, both definition and usage, draws its action flow like an action does. Included use cases are not steps of that flow yet, so a `then` to or from one draws no arrow (8.2.3.22 to 8.2.3.25).
- An analysis, verification, or use-case usage keeps subject, actors, and objective. `verify` is labeled `«verify»` and `include use case` is labeled `«include»` (8.2.3.23, 8.2.3.24, 8.2.3.25).
- A requirement, concern, or viewpoint, both definition and usage, has `attributes`, `subject`, `actors`, `stakeholders`, `frames`, `assume constraints`, and `require constraints` compartments, and a usage shows its type (8.2.3.21, pages 273 to 275). A constraint row is its expression, or its declaration such as `cool : HeatLimit` when it has none. `satisfy` from a view usage to a viewpoint is a `«satisfy»` arrow (8.2.3.21, 8.2.3.26).
- `perform`, `frame`, `assume`, and `require` of an element declared elsewhere are solid open arrows from the owner to that element, labeled with the keyword. A performed step of an action flow shows only its swimlane. A concern is not a framer, and only a requirement or its definition assumes (8.2.3.17, page 264; 8.2.3.20, page 271; 8.2.3.21, pages 277 and 278).
- `flow of Item from part.port to part.port` attaches to those nested ports (8.2.3.16).
- `bind a = b` is a solid edge labeled `=` between the two usages (8.2.3.13).
- `assert constraint` is an `«assert»` arrow from the asserting usage or definition to the constraint. The asserted constraint is a rounded `«assert constraint»` usage (8.2.3.20).
- Every feature of an action or case body marked `in`, `out`, or `inout` is a row in `parameters` with its type, multiplicity, and value, and never a step (7.17.2, page 131; 8.2.3.17, page 256). In a `port def` it is a row in `directed features` (8.2.3.12, page 242).
- A port symbol has an arrow when its definition has directed features. A conjugated port reverses it (7.12.3, page 95).
- `satisfy r;` without `by` starts at the enclosing part or part definition (7.21.4, page 168). `satisfy requirement x : R` declares a requirement, drawn as a rounded `«satisfy requirement»` node even when another element is named `x` (8.2.3.21, page 273). **Project choice:** a `«satisfy»` arrow joins the satisfying element to it, where Table 20 (page 165) shows a hollow diamond. With `references r`, the arrow goes to `r` and no node is drawn.
- `not satisfy` and `assert not satisfy` state that the requirement is not satisfied (7.21.4, page 168). **Project choice:** the arrow is labeled `«not satisfy»`, because the figure has no mark for negation (8.2.3.21, page 277), and Grid View gives it no `×`.
- A nameless nested part or port takes the name of the feature it redefines (7.6.5, page 74), so `part :>> x;` is drawn as `x`. It draws no redefinition arrow to itself. A nameless one in a package stays blank.
- `send`, `accept`, `assign`, and transition triggers are drawn as written, with each gap as one space (8.2.3.17, pages 260 and 263; 8.2.3.18, page 268).
- **Project choice:** an edge between an element and a box nested in it draws no line, except from a port of the element to a direct child or that child's port.
- An unnamed or negated assertion in a `part def` or `part` is a row in its `assert constraints` compartment, as `{t < 1}` or `not c : C` (8.2.3.20, page 272). The node and arrow have no mark for negation, so they never show a negated assertion of an owner. **Project choice:** a named one in a package has no owner, so it is an `«assert not constraint»` node.
- The `result` compartment of a calculation or constraint is its final expression (8.2.3.19, page 270). A `return` feature is an `out` row in `parameters`, even when unnamed (7.19.2, page 156; 8.2.3.17, page 256).
- A connection usage whose `end` features reference at least two elements is drawn like `connect` (7.13.2, page 103). **Project choice:** Table 11 (page 98) shows that form as a node; the line is used because it shows what is joined. One that references fewer is a rounded `«connection»` node with an `ends` compartment (8.2.3.13, page 247).
- An import is a dashed arrow between packages labeled `«import»`, `«import»*`, or `«import»**`. A private import keeps that word inside the guillemets. A namespace that is imported and not declared is a dashed package (8.2.3.5).
- An alias is `«alias»` under the name. A variation lists `variant` members in a `variants` compartment (8.2.3.6).
- Prefixes share one pair of guillemets with the kind, in this order: `abstract` or `variation`, `ref`, `#Name`, kind, `def`. Examples are `«abstract part def»`, `«ref part»`, and `«#Safety part def»`. `#Name def` is `«#Name def»`. Part and attribute rows start with the same prefixes, as `ref driver : Person`. `variant` is not repeated in a `variants` compartment. A short name such as `<'id'>` is part of the identification (8.2.3.2, 8.2.3.6, 8.2.3.27).
- An interface end typed `~Port` keeps the conjugate mark, as `base : ~Port` (8.2.3.12, 8.2.3.14).
- A port label sits beside its port, above the connector. It moves below only when fewer connectors cross it there (8.2.3.12, pages 243 and 244).
- Sequence View (`sv`) is the `sequence` compartment of an occurrence. Part heads sit across the top, lifelines run downward, and a message is an arrow with a notched outline head between event occurrences (8.2.3.9, Table 34).
- Geometry View (`gev`) draws exposed spatial items as wireframe shapes on a coordinate frame. A quantity such as temperature is written on the item (9.2.20.2.4, Table 34).
- Grid View (`grv`) draws a view rendered `asElementTable` as a table of exposed elements and a relationship matrix. **Project choice:** a `×` marks `satisfy` (9.2.20.2.5, Table 34).
- Browser View (`bv`) draws an indented list of the exposed root and its members. A branch row collapses and expands (9.2.20.2.2, Table 34). **Project choice:** a view rendered `asTreeDiagram` selects it. The specification defines that rendering as a graphical tree diagram (9.2.19.2.4).
- An unrestricted name is drawn in the single quotes that mark it. The editor grammar highlights the quoted name. The quotes are not part of the name.

## Diagram Layout & Routing Engineering Plan

To achieve professional-grade, publication-quality ELK layout placement and orthogonal connector routing across complex SysML v2 models (such as state machines, interconnection structure views, and nested compound blocks), the following engineering mandates are in force:

1. **Advanced ELK Layout Options & Port Constraints**
   - Use strict port side constraints (`'elk.portConstraints': 'FIXED_SIDE'`) and distributed port alignment (`'elk.portAlignment.default': 'DISTRIBUTED'`) so connection endpoints anchor cleanly on node boundaries without overlapping box headers or compartments.
   - Lay out the root graph with `'elk.hierarchyHandling': 'SEPARATE_CHILDREN'` so each package and compound is placed as one node. Container nodes use `'elk.hierarchyHandling': 'INCLUDE_CHILDREN'` and network simplex layering (`'elk.layered.layering.strategy': 'NETWORK_SIMPLEX'`) to prevent vertical stretching and wasted whitespace.

2. **Orthogonal Edge Routing & Bend Minimization**
   - Enforce pure orthogonal routing (`'elk.edgeRouting': 'ORTHOGONAL'`) with Brandes-Köpf node placement (`'elk.layered.nodePlacement.strategy': 'BRANDES_KOEPF'`) and layer sweep crossing minimization (`'elk.layered.crossingMinimization.strategy': 'LAYER_SWEEP'`).
   - Draw ELK's route and label position whenever ELK provides one. `EdgeRouter` (`src/edgeRouter.ts`) routes only the connectors ELK does not, such as those between packages, and goes around every unrelated frame and every port label except those of the ports it joins. The space between a label and its frame counts as part of the label, so no connector runs beside a port it does not join. `EdgeRouter` also replaces an ELK route that crosses another port's label both above and below; when only the upper place is crossed, the label moves instead. Do not add per-kind route shapes.
   - Do not move a node after its connectors are routed. A pass that moves nodes clears the affected ELK sections so `EdgeRouter` routes them again.
   - Apply smooth rounded corners (fillets) via quadratic curve smoothing in `pathOf` (`src/sysmlRenderer.ts`) for all orthogonal bends to ensure visual readability.
   - After ELK, `settlePackages` (`src/packageLayout.ts`) settles packages from the innermost outward. A connected group keeps ELK's placement and routes and moves as one block. Blocks and nested packages are packed in two dimensions when a member changed size or the content is wider than one row. `bestPacking` scores each packing by area, proportions, and the average length of the connectors between blocks. Besides the height order, it tries orders that place connected blocks one after another, then moves single blocks while the score improves, up to `SEARCH_BUDGET` placements. A level with no connectors between blocks keeps the height order. A group is folded into rows only when it is wider than 3000. Nested action flows stay inside the owning action, and a connector whose ends share a compound is routed inside that compound.

3. **Compound Container Density & Bounding Control**
   - Minimize internal padding (`padding: [top=..., left=16, bottom=14, right=16]`) on compound parts, states, and action containers to eliminate dead space.
   - Ensure dynamic header height calculations accurately account for the keyword line (prefixes + kind), aliases, and compartments without triggering overflow or clipping.

4. **Rigorous Visual Verification**
   - Every complex model (including system interconnection and state models) must be tested against automated layout checks and visual rendering verification to guarantee zero overlapping nodes, zero edge-through-node intersections, and optimal packing density. `tests/layoutQuality.test.ts` checks the first two.
