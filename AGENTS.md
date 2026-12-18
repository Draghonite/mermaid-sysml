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
| Parts | 8.2.3.11 | 240 |
| Ports | 8.2.3.12 | 242 |
| Connections | 8.2.3.13 | 246 |
| Interfaces | 8.2.3.14 | 249 |
| Requirements | 8.2.3.21 | 272 |
| Views and viewpoints | 8.2.3.26 | 283 |
| Standard views a graphical tool must support | 9.2.20, Table 34 | 545 |

Table 34 names the standard views and the subclause that renders each one: General View (`gv`, 8.2.3.5), Interconnection View (`iv`, 8.2.3.11), Action Flow View (`afv`, 8.2.3.17), and State Transition View (`stv`, 8.2.3.18). User-defined views may go beyond that set (8.2.3.26).

## Drawing rules already in force

- Draw one diagram for `sysml` / `sysml-beta`. Standard views are specified in 9.2.20 and are not implemented yet.
- Definition nodes are square and labeled `«… def»`. Usage nodes are rounded and labeled with the usage keyword, such as `«part»` or `«requirement»` (8.2.3.6, 8.2.3.11, 8.2.3.21).
- Do not add a view switch unless the task is specifically to implement views from 8.2.3.26 and 9.2.20.
- Keep the fixed light palette in `src/styles.ts`: white fills, black text, black borders, and black connector marks. Do not follow Mermaid's dark, forest, or neutral themes.
- Parse with the grammars in `src/grammars` and `src/parser`. Layout and symbols live in `src/sysmlRenderer.ts`.
- Documentation text is stored on the element and omitted from the drawing. Perform-action swimlanes (8.2.3.17) stay deferred until a later request.

## Notation still to draw

Take the next open item when the request is "Next". One construct at a time. Match the figure in the clause, add a toaster model under `dev/models`, a gallery section, tests, and keep coverage above the thresholds in `vitest.config.ts`.

1. Highlighting of single-quoted names.
