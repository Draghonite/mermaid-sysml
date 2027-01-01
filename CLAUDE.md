# CLAUDE.md

Guidance for Claude Code in this repository. Keep context lean—never preload files you don't need for the current task.

## Workflow & Budget Guardrails (Keep Me Honest)

- **Lazy-load `AGENTS.md` (do NOT `@`-import it):** Only read the specific section you need for the current task (`grep -n '^## ' AGENTS.md` gives the line ranges):
  - *Symbol, compartment, edge, or keyword question:* Read `## Which clause to use` and check `dev/reference/sysml-v2-specification.pdf`.
  - *Rendering, palette, stereotypes, or view behavior:* Read `## Drawing rules in force`.
  - *ELK options, edge routing, compound packing, or layout bugs:* Read `## Diagram Layout & Routing Engineering Plan`.
- **Plan Mode first:** For any multi-file change, grammar edit, or layout refactor, stop and propose a brief plan before editing code. Remind me to press `Shift+Tab` (Plan Mode) if I jump straight into a complex request.
- **Model discipline:** If I ask for simple grep/explanations, boilerplate, doc edits, or single-file cleanup while running Sonnet, remind me to switch to Haiku (`/model`). Reserve Sonnet for grammar, AST, layout, and multi-file bugs.
- **Context hygiene:** When a task wraps up, or after ~15–20 tool calls / noisy output, tell me plainly: *"Good stopping point to update Known Gotchas below and run `/compact` or start a fresh session."*
- **Minimal output & reads:** Prefer targeted `grep`/line ranges over reading full files. Always run targeted Vitest files instead of the full suite during iteration. Keep responses terse; show only relevant diffs or summaries.
- **Coding standards:** Strict OOP encapsulation (no direct access to private fields) and minimal/zero inline comments.

## Always-True Invariants

- Fixed light palette in `src/styles.ts` (`#1e293b` borders, `#64748b` connectors)—never follow Mermaid dark/forest/neutral themes.
- Never reconstruct specification text from `dev/reference/sysml-v2-specification.pdf` into source, tests, or docs—cite clause and match the figure.
- Never add a view switch to the Mermaid fence (standalone `.sysml` preview only).
- Check both `AGENTS.md` and `dev/reference/constructs-mapping.md` before changing parsing, layout, or symbols.

## Commands

```bash
npm run dev              # Vite gallery of dev/examples.md at http://localhost:5173
npm test                 # all Vitest suites
npm run test:coverage    # CI gate: fails below 90% lines/funcs/stmts, 80% branches
npm run typecheck        # src/ only (tests and extensions are not type-checked)
npm run lint             # src/ and tests/
npm run build            # tsc to dist/, plus the script-tag file mermaid-sysml.min.js (fails above its size limit)
npm run package:vsix     # build VS Code extension into dist/mermaid-sysml-preview.vsix
npm run bundle:source    # textified source .zips of HEAD into dist/source (air-gapped transfer)
```

Single file / test (run `npm run generate:parser` first after a `.g4` change or fresh clone):

```bash
npx vitest run tests/layout.test.ts
npx vitest run tests/parser.test.ts -t "part of the test name"
```

`src/parser/generated/` is gitignored `antlr-ng` output—never edit by hand or keep other files there: a `.g4` change deletes the whole directory. Calling `vitest`/`tsc` directly does not regenerate it.

## Pipeline Architecture

`src/index.ts` exports two entry points, each lazy-loaded: `sysmlDiagram` (Mermaid `ExternalDiagramDefinition`, `src/diagram.ts`) and `renderSysml` (no Mermaid, `src/standalone.ts`, also used by both VS Code previews). `src/` may import only types from `mermaid`, and `dist/index.d.ts` none, because Mermaid is an optional peer. Both run the same pipeline:
1. **Header** (`parser/diagramHeader.ts`): Mermaid-side syntax (`sysml-beta`, `%%`, frontmatter, top-level `title`/`docs`/`constraints`/`metadata`) is blanked with spaces to preserve ANTLR error positions.
2. **Parse** (`parser/sysmlParser.ts`): SLL bail-out → error recovery → full LL (up to 256K chars). Throws only first error.
3. **Model** (`parser/modelBuilder.ts`): Walks parse tree into `SysmlDB`. Accepted grammar constructs aren't drawn until copied here.
4. **State** (`sysmlDb.ts`): `diagram.db` returns a fresh `SysmlDB` per render for concurrency; keep model state off module level.
5. **Render** (`sysmlRenderer.ts` → `renderer.draw`): `build*Boxes`/`*Graphics` → `applyPreviewScope` → top-level package omitted if the preview asks → ELK → post-ELK passes (`compactSparseUsages`, `stackSwimlanes`, `settlePackages` in `packageLayout.ts`) → ELK's routes, plus `EdgeRouter` (`edgeRouter.ts`) for the rest → D3 SVG. Check post-ELK passes when layout looks wrong; one that moves nodes must delete the affected edges' ELK `sections`.

Views (`layoutSequence`/`drawSequence`, `drawGeometry`, `drawGrid`, `drawBrowser`) compute their own layout carried as a single ELK box. Preview toggles (`previewView.ts`, `documentationOption.ts`, `detailOptions.ts`) are module-level setters—tests that touch them must reset them. Defaults are the Markdown-fence behavior; the standalone preview sets its own on every render. A new toggle needs a setter, a checkbox in `extension.js`, and state, listener, and fence reset in `preview-src.ts`.

## VS Code Extension & Duplicated Logic

`extensions/vscode-sysml` bundles from `../../src` (`preview-src.ts` → gitignored `media/`); run `npm run build:vscode` for renderer changes to take effect. The extension does not ship Mermaid: `preview-src.ts` draws Markdown fences with `drawModel`, so Mermaid-side syntax must be read in `diagramHeader.ts` (`title:` in frontmatter, `%%{…}%%`), and other Mermaid config is ignored there. `extension.js`, `fence.js`, and `completions.js` are plain JS.

Must be changed together:
- Fence detection: `src/index.ts` & `extensions/vscode-sysml/fence.js`
- Keywords: `src/grammars/SysMLv2Lexer.g4` & `syntaxes/sysml.tmLanguage.json` (checked by `tests/syntaxHighlight.test.ts`)
- `%% include: ./models/x.sysml`: `dev/main.ts`, `extension.js`, & `tests/examples.test.ts` (core parser treats it as a comment)
- Version: both `package.json` files (synced by `npm version`; see Releasing)

## Releasing

`main` accepts changes only through pull requests, which are squash-merged. Bump versions only in a `release/v<x.y.z>` branch cut from `origin/main`, never in a feature branch:

```bash
git fetch origin && git switch -c release/v<x.y.z> --no-track origin/main
npm version <x.y.z> --no-git-tag-version   # updates both package.json files and the lockfile
git commit -am "chore(release): v<x.y.z>"  # push, open a pull request, and merge it
git fetch origin && git tag v<x.y.z> origin/main
git push origin v<x.y.z>                   # the v*.*.* tag triggers the release workflow
```

## Adding a Construct & Testing

Grammar (if needed) → `modelBuilder.ts` → `sysmlDb.ts` → `sysmlRenderer.ts` → `styles.ts`. Add a model in `dev/models/`, a `mermaid` block in `dev/examples.md`, unit tests in `tests/`, and update `README.md` if syntax changed.

Render tests use `@vitest-environment happy-dom` with stubbed `getBBox`—passing tests don't prove visual correctness; verify layout changes in `npm run dev`. `tests/layoutQuality.test.ts` checks for overlaps and connectors through blocks in every `dev/models` file that parses.

## Current State & Known Gotchas (Update Before Compacting)

- **Active focus:** `feat/web-embedding`: drawing on a web page with or without Mermaid. `renderSysml`, the script-tag file (`vite.script.config.ts`), the source bundles, and the Mermaid-free extension are done, with room for more fixes on this branch. The Clause 8.2.3 gaps that remain are listed below.
- **Open:**
  - An `action def` keeps only the prefixes of its nested steps (`stepPrefixes`), so their inner flows are not drawn.
  - `bestPacking` weighs connector length against area (`LINK_WEIGHT`), which cut All view crossings on the primary layout model from 203 to 103 (top package hidden) and 214 to 176 (shown). It shortens connectors and does not count crossings, so a small size change can still raise them in one view; compare several views before blaming a change.
  - A `perform` inside a nested part draws no edge when another nested part has the same name, because the model records only the part's name, not its path.
  - A connector that ends on a frame can attach right at one of that frame's ports, because `EdgeRouter` does not reserve port positions on the frame.
  - `include` inside a use-case flow is not drawn as a step, so a `then` to or from it draws no arrow.
  - A `connect` that ends on the enclosing part's or definition's own port, or one from a part to its own content, draws no line. `withoutContainerEdges` does the same for every other edge kind, because ELK throws on them; only a port of the element to a direct child still draws. Parts of a `part def` are boxes only when a `connect` joins them to another of its parts (`getPartDefInteriors`).
  - A package-level `flow` or `message` whose ends resolve to the same outer part, such as `flow from a to a.b;` or one that names an undeclared port, draws a loop on that part.
  - The default branch of `dispatchUsage` skips every `*Body`, so a package-level `#Keyword x { … }` and the bodies of `ref r { … }` and `timeslice t { … }` draw nothing.
  - A requirement nested in a requirement usage is not drawn. One nested in a requirement definition is.
  - Two nameless parts without a redefinition in one owner (`part : T;`) share one box id.
  - `exhibit state e references V::operating;` draws `e` as its own box and does not show the reference.
  - `exhibit s;` draws no arrow to a state shown only as a row or nested in another state, and none for a path such as `exhibit a.s;`.
  - A transition to or from a nested state (`then a.c`) draws no arrow, and neither does one to an action declared in the state. A state nested in a state shows no type.
  - The parser rejects two examples of 7.18.3 (page 153): `;` after an effect and `if` before `accept`. The formal grammar (8.2.2.18.3) does not allow them either.
  - An `exhibit state` in a nested part, or in a part shown only as a row, draws its box but no `«exhibit»` arrow.
  - Two parts that exhibit states with bodies and the same name produce two boxes with mixed contents. So do a package-level `state` and an exhibited one with a body.
  - `exhibit state` uses the `«exhibit»` arrow in every form; the specification's example (page 148) joins it to its part with a hollow diamond.
  - In `dev/models/rover-system.sysml`, the `extPowerIn` and `extCmdIn` port labels on `Rover` run into the neighboring box. The overlap tests compare boxes only, so they do not catch it.
  - Several arrows from one part that has ports can start at its rounded corners, slightly off the outline (see `toaster` in `dev/models/missing-rows.sysml`).
  - `satisfy g.r1` draws no arrow, because a requirement nested in a requirement usage has no box. `satisfy r;` inside an action, item, port, requirement, or `view def` draws none either, and neither does one in a part shown only as a row.
  - The body of `satisfy requirement x : R { … }` is shown, but its `frame`, `assume`, and `require` references draw no arrows.
  - An `assume` or `require` constraint with neither a name nor an expression, such as one with only a `doc`, is not shown.
  - A value written with `default` or `:=` is shown with `=`.
  - An undirected `item` in an action body is still listed in `parameters`.
  - In `dev/models/rover-system.sysml`, `allocate` inside `part rover` draws no arrow (cause not investigated).
  - `assert constraint` inside an action, item, or requirement definition is dropped. Inside a part shown only as a row, its box has no `«assert»` arrow and its unnamed or negated forms do not appear.
  - An `«assert»` arrow from a nested part can run along its outer part's border, with its label on the package edge (see `lever` in `dev/models/assert-forms.sysml`).
  - Two asserted constraints with the same name in different owners share one box id, so both boxes show the contents of the last one.
  - A `calc` inside an `action def` is dropped, and action steps inside a `calc` are not drawn.
  - Role names, multiplicities, and `ordered` at connection ends are not drawn, and neither are attributes of a connection usage drawn as a line.
  - `interface i : I { end a ::> p.o; end b ::> q.i; }` draws no line; only `interface … connect` does.
  - Part compounds still use 18–20px padding, not the 16/14/16 in `AGENTS.md`.
- **Do not repeat:**
  - Moving nodes after routing (state reordering, lane alignment) left arrows cutting through blocks. Resize and move before `settlePackages`.
  - ELK silently ignores a misspelled option id: it is `elk.layered.crossingMinimization.strategy`, not `elk.crossingMinimization.strategy`.
  - ELK throws if a nested state sets a `MODEL_ORDER` option; set it on the outermost state only.
  - `elk.nodeSize.constraints` on a leaf node shrinks it and drops its port-label space; use it on compounds only.
