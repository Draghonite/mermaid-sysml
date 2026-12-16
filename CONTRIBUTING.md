# Contributing to `mermaid-sysml`

Thank you for helping bring first-class SysML v2 diagram support to Mermaid!

## Specification

Graphical and textual notation follow OMG SysML 2.0 Part 1 (`formal/2026-03-02`). A development copy lives at `dev/reference/sysml-v2-specification.pdf` and is not published with the package or the VS Code extension. See `AGENTS.md` for the clause map. Clause 8.2.3 is the graphical notation. Clause 7 is the informative language description.

## Architecture Overview

This plugin implements Mermaid's `ExternalDiagramDefinition` contract so it works both as a standalone npm package and as a candidate for upstream inclusion in `mermaid-js/mermaid` (see issue [#6317](https://github.com/mermaid-js/mermaid/issues/6317)):

```text
src/
├── index.ts                # ExternalDiagramDefinition (detector + lazy loader)
├── diagram.ts              # Wires parser, isolated SysmlDB factory, renderer, styles
├── grammars/               # SysML v2 ANTLR grammars (lexer + parser)
├── parser/
│   ├── sysmlParser.ts      # Mermaid header + ANTLR parse entry
│   ├── diagramHeader.ts    # Strips sysml/title/%% and a leftover bdd or ibd word before the grammar sees the text
│   ├── modelBuilder.ts     # Maps the SysML parse tree onto SysmlDB
│   └── generated/          # antlr-ng output (gitignored; npm run generate:parser)
├── sysmlDb.ts              # Per-render isolated model state (definitions, usages, edges)
├── sysmlRenderer.ts        # ELK layout + D3/SVG renderer (SysML v2 symbols, compartments, ports)
└── styles.ts               # Fixed light-theme diagram CSS
dev/
├── examples.md             # Multi-diagram Markdown gallery used by Vite & Vitest
├── index.html              # Dev sandbox host
└── main.ts                 # Markdown + Mermaid live preview harness
tests/                      # Vitest parser & SVG snapshot/regression suites
extensions/
├── vscode-sysml/           # Companion VS Code Markdown preview extension
```

The language grammar is the ANTLR grammar in `src/grammars`. Mermaid-only lines (`sysml-beta`, `title`, and `%%` comments) are removed by `diagramHeader.ts` before ANTLR runs. A leftover `bdd` or `ibd` after the keyword is blanked and does not change the layout. `modelBuilder.ts` reads the resulting tree and fills `SysmlDB` with the constructs the renderer draws.

## Adding a New SysML v2 Construct

Follow this 4-step pipeline when adding new diagram types (e.g., `state def`, `action def`, `requirement def`):

1. **Grammar and model (`src/grammars`, `src/parser/modelBuilder.ts`):**
   - Prefer the existing SysML v2 rules. Run `npm run generate:parser` after a grammar change.
   - Teach `modelBuilder.ts` to copy the new construct into `SysmlDB`. Do not hand-write a second grammar for syntax the `.g4` files already accept.
2. **State Model (`src/sysmlDb.ts`):**
   - Keep `SysmlDB` strictly per-instance—never store state in module-level variables, as Mermaid renders multiple diagrams concurrently.
   - Separate **definitions** (`* def`) from **usages** so one diagram can draw definition boxes and nested part usages from the same model.
3. **Layout & SVG Rendering (`src/sysmlRenderer.ts`, `src/styles.ts`):**
   - Map new nodes/ports/edges into the ELK graph structure.
   - Keep `src/styles.ts` on the fixed light palette. Do not branch colors on Mermaid's active theme.
4. **Examples & Tests (`dev/examples.md`, `tests/`):**
   - Add a working ` ```mermaid ` example block to `dev/examples.md`.
   - Add unit tests in `tests/` verifying AST population and clean SVG rendering.

## Pull Request Checklist

- [ ] `npm run typecheck` passes with zero errors
- [ ] `npm run build` compiles cleanly to `dist/`
- [ ] `npm test` passes all existing and new tests
- [ ] New SysML v2 syntax is documented with an example in `dev/examples.md`
