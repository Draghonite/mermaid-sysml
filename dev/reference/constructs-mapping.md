# SysML v2 Specification to Application Mapping

This document provides a comprehensive mapping from every major SysML v2 construct specified in the OMG normative specification (`dev/reference/sysml-v2-specification.pdf`, March 2026) to its implementation and rendering within this repository (`mermaid-sysml`).

Page numbers are PDF pages, which are the printed page plus 32. Each reference lists the language description (clause 7), textual notation (8.2.2), graphical notation (8.2.3), abstract syntax (8.3), and the tables of example notation. When a table and a figure in 8.2.3 differ, 8.2.3 is normative.

---

## 1. Elements, Namespaces & Packages
- **Summary:** Containers for organizing model elements, supporting visibility, names, short names, aliases, and imports (`public`, `private`, `protected`, `::*`, `::**`, filters).
- **PDF Reference:** Clause 7.5 (p. 55), Clause 8.2.2.5 (p. 199), Clause 8.2.3.2 (p. 226), Clause 8.2.3.5 (p. 229), Clause 8.3.5 (p. 291), Table 3 (p. 56).
- **Application Handling:**
  - Parser Grammar: `src/grammars/SysMLv2Parser.g4` (`packageDeclaration`, `importRule`, `elementFilterMember`).
  - Model Builder: `src/parser/modelBuilder.ts` (`collectPackage`, `collectImport`, `collectAlias`).
  - Database: `src/sysmlDb.ts` (`getPackages`, `getImports`, `getAliases`).
  - Renderer: `src/sysmlRenderer.ts` (Package boxes and namespaces).
  - Tests: `tests/parser.test.ts`, `tests/models.test.ts`.

## 2. Definitions & Usages (General Pattern)
- **Summary:** The core metamodel pattern of reuse where a Definition classifies things and a Usage represents a usage in context, supporting specialization (`specializes`, `:>`), subsettings (`subsets`), redefinitions (`redefines`, `:>>`), and multiplicities `[lower..upper]`.
- **PDF Reference:** Clause 7.6 (p. 63), Clause 8.2.2.6 (p. 200), Clause 8.2.3.6 (p. 231), Clause 8.3.6 (p. 293), Table 4 (p. 66).
- **Application Handling:**
  - Parser Grammar: `src/grammars/SysMLv2Parser.g4` (`definitionDeclaration`, `usageDeclaration`, `ownedMultiplicity`).
  - Model Builder: `src/parser/modelBuilder.ts` (`collectDefinition`, `dispatchUsage`, `featureOf`, `specializesOf`).
  - Database: `src/sysmlDb.ts` (`getDefinitions`, `getUsages`).
  - Renderer: `src/sysmlRenderer.ts` (Definition nodes with `«… def»` and usage nodes with `«…»`).
  - Tests: `tests/constructs.test.ts`, `tests/models.test.ts`.

## 3. Attributes & Enumerations
- **Summary:** Scalar, vector, or tensor data values and enumerated value collections restricting instances to discrete choices.
- **PDF Reference:** Clause 7.7 (p. 77), Clause 7.8 (p. 79), Clause 8.2.2.7 (p. 205), Clause 8.2.2.8 (p. 205), Clause 8.2.3.7 (p. 233), Clause 8.2.3.8 (p. 234), Clause 8.3.7 (p. 310), Clause 8.3.8 (p. 312), Table 5 (p. 78), Table 6 (p. 80).
- **Application Handling:**
  - Parser Grammar: `src/grammars/SysMLv2Parser.g4` (`attributeDefinition`, `attributeUsage`, `enumerationDefinition`).
  - Model Builder: `src/parser/modelBuilder.ts` (`collectEnumerationDefinition`, `collectSimpleDefinition`, `buildAttribute`, `buildRootAttribute`).
  - Database: `src/sysmlDb.ts` (`getEnumDefs`; `getConstructDefs` for `attribute def`; `getUsages` for attribute and enum usages).
  - Renderer: `src/sysmlRenderer.ts` (Attribute and enums compartments; `«attribute»` and `«enum»` nodes for package-level usages).
  - Tests: `tests/enum.test.ts`, `tests/constructs.test.ts`, `tests/specGaps.test.ts`.

## 4. Occurrences, Items & Parts
- **Summary:** Occurrences have temporal/spatial extent (time slices, snapshots, individuals, events); Items represent objects acted upon or flowing; Parts represent modular units of structure.
- **PDF Reference:** Clause 7.9 (p. 81), Clause 7.10 (p. 88), Clause 7.11 (p. 90), Clause 8.2.2.9 (p. 206), Clause 8.2.2.10 (p. 207), Clause 8.2.2.11 (p. 207), Clause 8.2.3.9 (p. 235), Clause 8.2.3.10 (p. 239), Clause 8.2.3.11 (p. 240), Clause 8.3.9 (p. 313), Clause 8.3.10 (p. 319), Clause 8.3.11 (p. 321), Table 7 (p. 83), Table 8 (p. 89), Table 9 (p. 90).
- **Application Handling:**
  - Parser Grammar: `src/grammars/SysMLv2Parser.g4` (`occurrenceDefinition`, `itemDefinition`, `partDefinition`).
  - Model Builder: `src/parser/modelBuilder.ts` (`collectPartDefinition`, `buildPartUsage`, `collectSimpleDefinition`, `collectOccurrenceMembers`).
  - Database: `src/sysmlDb.ts` (`getPartDefs`, `getRootPartUsages`; `getConstructDefs` for `item def`, `occurrence def`, and `individual def`).
  - Renderer: `src/sysmlRenderer.ts` (Part boxes, `parts` compartments, connected parts of a `part def` as boxes inside its frame, composition diamonds for unresolved types, occurrence compartments).
  - Tests: `tests/models.test.ts`, `tests/constructs.test.ts`.

## 5. Ports, Connections & Interfaces
- **Summary:** Connection points on parts (`port`), links between parts (`connection`), and port-restricted connections (`interface`), supporting conjugation (`~Port`) and cross features.
- **PDF Reference:** Clause 7.12 (p. 93), Clause 7.13 (p. 95), Clause 7.14 (p. 106), Clause 8.2.2.12 (p. 207), Clause 8.2.2.13 (p. 208), Clause 8.2.2.14 (p. 209), Clause 8.2.3.12 (p. 242), Clause 8.2.3.13 (p. 246), Clause 8.2.3.14 (p. 249), Clause 8.3.12 (p. 323), Clause 8.3.13 (p. 328), Clause 8.3.14 (p. 332), Table 10 (p. 94), Table 11 (p. 97), Table 12 (p. 107).
- **Application Handling:**
  - Parser Grammar: `src/grammars/SysMLv2Parser.g4` (`portDefinition`, `connectionDefinition`, `connectionUsage`, `interfaceDefinition`, `interfaceUsage`, `bindingConnectorAsUsage`).
  - Model Builder: `src/parser/modelBuilder.ts` (`collectPortDefinition`, `collectPortBody`, `collectConnectionDefinition`, `collectInterfaceDefinition`, `readConnectionBody`, `connectionFrom`, `collectConnectionNode`, `interfaceConnectionFrom`, `bindingFrom`).
  - Database: `src/sysmlDb.ts` (`getPortDefs`, `getConnectionDefs`, `getInterfaceDefs`, `getConnections`, `getPartDefInteriors`, `getBindings`).
  - Renderer: `src/sysmlRenderer.ts` (Port boxes on boundaries, solid connection edges, a filled dot for n-ary connections, interface nodes).
  - Tests: `tests/connections.test.ts`, `tests/parser.test.ts`, `tests/models.test.ts`, `tests/missingRows.test.ts`.

## 6. Allocations & Flows
- **Summary:** Mappings across system structures (`allocation`) and transfers of payloads between interacting occurrences (`flow`, `message`, `succession flow`).
- **PDF Reference:** Clause 7.15 (p. 110), Clause 7.16 (p. 112), Clause 8.2.2.15 (p. 210), Clause 8.2.2.16 (p. 210), Clause 8.2.3.15 (p. 250), Clause 8.2.3.16 (p. 251), Clause 8.3.15 (p. 334), Clause 8.3.16 (p. 336), Table 13 (p. 111), Table 14 (p. 113).
- **Application Handling:**
  - Parser Grammar: `src/grammars/SysMLv2Parser.g4` (`allocationDefinition`, `allocationUsage`, `flowDefinition`, `flowUsage`, `message`, `successionFlowUsage`).
  - Model Builder: `src/parser/modelBuilder.ts` (`collectSimpleDefinition`, `collectAllocation`, `collectFlowEdge`).
  - Database: `src/sysmlDb.ts` (`getAllocations`, `getFlowEdges`).
  - Renderer: `src/sysmlRenderer.ts` (solid `«allocate»`, `«flow»`, and `«message»` arrows, dashed `«succession flow»` arrows).
  - Tests: `tests/flows.test.ts`, `tests/models.test.ts`.

## 7. Actions, Control Nodes & Successions
- **Summary:** Behavior performances (`action`), control nodes (`fork`, `join`, `decide`, `merge`), and temporal ordering (`first`, `then`, successions with guards).
- **PDF Reference:** Clause 7.17 (p. 117), Clause 8.2.2.17 (p. 211), Clause 8.2.3.17 (p. 254), Clause 8.3.17 (p. 338), Table 15 (p. 119), Table 16 (p. 133).
- **Application Handling:**
  - Parser Grammar: `src/grammars/SysMLv2Parser.g4` (`actionDefinition`, `actionUsage`, `controlNode`, `successionAsUsage`, `actionTargetSuccession`, `guardedSuccession`).
  - Model Builder: `src/parser/modelBuilder.ts` (`collectActionDefinition`, `collectActionUsage`, `readActionBodyItem`, `collectActionFlows`, `controlFrom`, `collectPerform`).
  - Database: `src/sysmlDb.ts` (`getActionDefs`, `getActionUsages`, `getPerforms`, `getUsageReferences`).
  - Renderer: `src/sysmlRenderer.ts` (Action flow view, swimlanes, control node symbols, `«if»` and `«loop»` compartments, `«perform»` edges).
  - Tests: `tests/actions.test.ts`, `tests/specGaps.test.ts`, `tests/usageReferences.test.ts`, `tests/models.test.ts`, `tests/missingRows.test.ts`.

## 8. States & Transitions
- **Summary:** State-based behavior (`state`), entry/do/exit actions, parallel states, and transition usages with triggers, guards, and effects, with or without `first`.
- **PDF Reference:** Clause 7.18 (p. 145), Clause 8.2.2.18 (p. 216), Clause 8.2.3.18 (p. 264), Clause 8.3.18 (p. 363), Table 17 (p. 146).
- **Application Handling:**
  - Parser Grammar: `src/grammars/SysMLv2Parser.g4` (`stateDefinition`, `transitionUsage`, `targetTransitionUsage`, `stateActionUsage`, `exhibitStateUsage`).
  - Model Builder: `src/parser/modelBuilder.ts` (`collectStateDefinition`, `collectStateContents`, `collectStateUsage`, `transitionFrom`, `subactionText`, `collectExhibit`, `stateLines`).
  - Database: `src/sysmlDb.ts` (`getStateDefs`, `getStateUsages`, `getExhibits`).
  - Renderer: `src/sysmlRenderer.ts` (State transition view, state compartments, `states` rows of a `part def` or `part`, transition arrows).
  - Tests: `tests/models.test.ts`, `tests/specGaps.test.ts`.

## 9. Calculations & Constraints
- **Summary:** Parameterized computations returning results (`calc`) and logical predicates evaluating to boolean truth (`constraint`).
- **PDF Reference:** Clause 7.19 (p. 154), Clause 7.20 (p. 157), Clause 8.2.2.19 (p. 219), Clause 8.2.2.20 (p. 219), Clause 8.2.3.19 (p. 268), Clause 8.2.3.20 (p. 270), Clause 8.3.19 (p. 377), Clause 8.3.20 (p. 379), Table 18 (p. 155), Table 19 (p. 158).
- **Application Handling:**
  - Parser Grammar: `src/grammars/SysMLv2Parser.g4` (`calculationDefinition`, `calculationUsage`, `constraintDefinition`, `constraintUsage`, `assertConstraintUsage`).
  - Model Builder: `src/parser/modelBuilder.ts` (`collectCalculationDefinition`, `collectConstraintDefinition`, `readCalculationBody`, `collectAssert`, `assertLines`).
  - Database: `src/sysmlDb.ts` (`getConstructDefs`, `getConstructUsages`, `getAssertions`).
  - Renderer: `src/sysmlRenderer.ts` (Calculation and constraint compartments/nodes, `assert constraints` rows, `«assert»` arrows).
  - Tests: `tests/constructs.test.ts`, `tests/modelDetails.test.ts`, `tests/models.test.ts`.

## 10. Requirements, Concerns & Cases
- **Summary:** Stakeholder requirements (`requirement`), concerns (`concern`), analysis cases (`analysis`), verification cases (`verification`), and use cases (`use case`).
- **PDF Reference:** Clause 7.21 (p. 161), Clause 7.22 (p. 169), Clause 7.23 (p. 170), Clause 7.24 (p. 173), Clause 7.25 (p. 177), Clause 8.2.2.21 (p. 220), Clause 8.2.2.22 (p. 221), Clause 8.2.2.23 (p. 222), Clause 8.2.2.24 (p. 222), Clause 8.2.2.25 (p. 222), Clause 8.2.3.21 (p. 272), Clause 8.2.3.22 (p. 278), Clause 8.2.3.23 (p. 278), Clause 8.2.3.24 (p. 280), Clause 8.2.3.25 (p. 281), Clause 8.3.21 (p. 383), Clause 8.3.22 (p. 398), Clause 8.3.23 (p. 403), Clause 8.3.24 (p. 406), Clause 8.3.25 (p. 410), Table 20 (p. 163), Table 21 (p. 171), Table 22 (p. 174), Table 23 (p. 178).
- **Application Handling:**
  - Parser Grammar: `src/grammars/SysMLv2Parser.g4` (`requirementDefinition`, `concernDefinition`, `caseDefinition`, `useCaseDefinition`, `verificationCaseDefinition`, `analysisCaseDefinition`).
  - Model Builder: `src/parser/modelBuilder.ts` (`collectRequirement`, `collectRequirementLike`, `readRequirementBody`, `collectRequirementReferences`, `collectCaseLike`, `collectSatisfaction`).
  - Database: `src/sysmlDb.ts` (`getRequirements`, `getConstructDefs`, `getConstructUsages`, `getSatisfactions`, `getUsageReferences`).
  - Renderer: `src/sysmlRenderer.ts` (`«requirement»`, `«satisfy requirement»`, `«concern»`, and case nodes; `«satisfy»`, `«not satisfy»`, `«verify»`, `«include»`, `«frame»`, `«assume»`, and `«require»` edges).
  - Tests: `tests/requirements.test.ts`, `tests/usageReferences.test.ts`, `tests/models.test.ts`, `tests/missingRows.test.ts`.

## 11. Views, Viewpoints & Renderings
- **Summary:** Specification of view artifacts (`view`), stakeholder perspectives (`viewpoint`), and formatting/rendering (`rendering`), supporting the 8 standard views (Table 34).
- **PDF Reference:** Clause 7.26 (p. 181), Clause 8.2.2.26 (p. 222), Clause 8.2.3.26 (p. 283), Clause 8.3.26 (p. 413), Clause 9.2.20 (p. 545), Table 24 (p. 182), Table 25 (p. 187), Table 34 (p. 545).
- **Application Handling:**
  - Parser Grammar: `src/grammars/SysMLv2Parser.g4` (`viewDefinition`, `viewpointDefinition`, `renderingDefinition`).
  - Model Builder: `src/parser/modelBuilder.ts` (`collectViewDefinition`, `collectViewUsage`; `collectRequirementLike` for `viewpoint def`; `collectSimpleDefinition` for `rendering def`).
  - Database: `src/sysmlDb.ts` (`getViewUsages`, `getExposes`; `getConstructDefs` for the definitions).
  - Renderer: `src/sysmlRenderer.ts` & `src/previewView.ts` (General View `gv`, Interconnection View `iv`, Action Flow View `afv`, State Transition View `stv`, Sequence View `sv`, Geometry View `gev`, Grid View `grv`, Browser View `bv`).
  - Tests: `tests/previewView.test.ts`, `tests/renderer.test.ts`.

## 12. Metadata & User-Defined Keywords
- **Summary:** Tagging and structured metadata definitions (`metadata def`), usages (`metadata`, `@`), and user-defined keywords (`#Keyword`).
- **PDF Reference:** Clause 7.27 (p. 189), Clause 8.2.2.27 (p. 224), Clause 8.2.3.27 (p. 287), Clause 8.3.27 (p. 425), Table 26 (p. 189).
- **Application Handling:**
  - Parser Grammar: `src/grammars/SysMLv2Parser.g4` (`metadataDefinition`, `metadataFeature`, `prefixMetadataAnnotation`, `prefixMetadataUsage`).
  - Model Builder: `src/parser/modelBuilder.ts` (`collectSimpleDefinition` for `metadata def`, `collectMetadataFeature`, `prefixesOf`).
  - Database: `src/sysmlDb.ts` (`getMetadataFeatures`; `getConstructDefs` for `metadata def`).
  - Renderer: `src/sysmlRenderer.ts` (`«metadata def»` nodes, metadata notes when enabled, and `#Keyword` in the guillemets).
  - Tests: `tests/constructs.test.ts`, `tests/models.test.ts`.

## 13. Dependencies & Annotations
- **Summary:** Client-to-supplier relationships (`dependency`), and comments (`comment`), documentation (`doc`), and textual representations (`rep`) attached to elements.
- **PDF Reference:** Clause 7.3 (p. 50), Clause 7.4 (p. 51), Clause 8.2.2.3 (p. 198), Clause 8.2.2.4 (p. 198), Clause 8.2.3.3 (p. 227), Clause 8.2.3.4 (p. 227), Clause 8.3.3 (p. 290), Clause 8.3.4 (p. 290), Table 1 (p. 51), Table 2 (p. 52).
- **Application Handling:**
  - Parser Grammar: `src/grammars/SysMLv2Parser.g4` (`dependency`, `comment`, `documentation`, `textualRepresentation`).
  - Model Builder: `src/parser/modelBuilder.ts` (`collectDependency`, `collectComment`, `documentationText`, `collectTextualRepresentation`).
  - Database: `src/sysmlDb.ts` (`getDependencies`, `getComments`, `getRepresentations`).
  - Renderer: `src/sysmlRenderer.ts` (dashed dependency arrows, a filled dot for n-ary dependencies, folded notes, `doc` compartments when enabled).
  - Tests: `tests/models.test.ts`, `tests/notation.test.ts`.
