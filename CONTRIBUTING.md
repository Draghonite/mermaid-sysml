# Contributing to `mermaid-sysml`

Thank you for helping bring first-class SysML v2 diagram support to Mermaid!

## Architecture Overview

This plugin implements Mermaid's `ExternalDiagramDefinition` contract so it works both as a standalone npm package and as a candidate for upstream inclusion in `mermaid-js/mermaid` (see issue [#6317](https://github.com/mermaid-js/mermaid/issues/6317)):

```text
src/
├── index.ts                # ExternalDiagramDefinition (detector + lazy loader)
├── diagram.ts              # Wires parser, isolated SysmlDB factory, renderer, styles
├── parser/
│   └── sysmlParser.ts      # Chevrotain lexer & CST/AST parser
├── sysmlDb.ts              # Per-render isolated model state (definitions, usages, edges)
├── sysmlRenderer.ts        # ELK layout + D3/SVG renderer (Cameo frame, compartments, ports)
└── styles.ts               # Mermaid themeVariables-aware CSS
dev/
├── examples.md             # Multi-diagram Markdown gallery used by Vite & Vitest
├── index.html              # Dev sandbox host
└── main.ts                 # Markdown + Mermaid live preview harness
tests/                      # Vitest parser & SVG snapshot/regression suites
extensions/
├── vscode-sysml/           # Companion VS Code Markdown preview extension
```

## Adding a New SysML v2 Construct

Follow this 4-step pipeline when adding new grammar or diagram types (e.g., `state def`, `action def`, `requirement def`):

1. **Lexer & Parser (`src/parser/sysmlParser.ts`):**
   - Add keyword/operator tokens (watch token ordering so longer keywords match before generic `Identifier` tokens).
   - Add the Chevrotain grammar rule and populate `SysmlDB` via parser actions.
2. **State Model (`src/sysmlDb.ts`):**
   - Keep `SysmlDB` strictly per-instance—never store state in module-level variables, as Mermaid renders multiple diagrams concurrently.
   - Separate **definitions** (`* def`) from **usages** so both `bdd` and `ibd` views can query the same model.
3. **Layout & SVG Rendering (`src/sysmlRenderer.ts`, `src/styles.ts`):**
   - Map new nodes/ports/edges into the ELK graph structure.
   - Use Mermaid `themeVariables` tokens in `src/styles.ts` so `default`, `dark`, `forest`, and `neutral` themes remain legible.
4. **Examples & Tests (`dev/examples.md`, `tests/`):**
   - Add a working ` ```mermaid ` example block to `dev/examples.md`.
   - Add unit tests in `tests/` verifying AST population and clean SVG rendering.

## Pull Request Checklist

- [ ] `npm run typecheck` passes with zero errors
- [ ] `npm run build` compiles cleanly to `dist/`
- [ ] `npm test` passes all existing and new tests
- [ ] New SysML v2 syntax is documented with an example in `dev/examples.md`
