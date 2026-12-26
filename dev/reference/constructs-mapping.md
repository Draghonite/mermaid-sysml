# SysML v2 Specification to Application Mapping

This document provides a comprehensive mapping from every major SysML v2 construct specified in the OMG normative specification (`dev/reference/sysml-v2-specification.pdf`, March 2026) to its implementation and rendering within this repository (`mermaid-sysml`).

---

## 1. Elements, Namespaces & Packages
- **Summary:** Containers for organizing model elements, supporting visibility, names, short names, aliases, and imports (`public`, `private`, `protected`, `::*`, `::**`, filters).
- **PDF Reference:** Clause 7.5 (p. 23), Clause 8.2.2.5 (p. 167), Clause 8.3.5 (p. 259), Table 3 (p. 24).
- **Application Handling:**
  - Parser Grammar: `src/grammars/SysMLv2Parser.g4` (`packageDeclaration`, `importRule`, `elementFilter`).
  - Model Builder: `src/parser/modelBuilder.ts` (`collectPackage`, `collectImport`, lines 65–140).
  - Database: `src/sysmlDb.ts` (`SysmlDB` package storage and name resolution).
  - Renderer: `src/sysmlRenderer.ts` (Package boxes and namespaces).
  - Tests: `tests/parser.test.ts`, `tests/models.test.ts`.

## 2. Definitions & Usages (General Pattern)
- **Summary:** The core metamodel pattern of reuse where a Definition classifies things and a Usage represents a usage in context, supporting specialization (`specializes`, `:>`), subsettings (`subsets`), redefinitions (`redefinitions`, `:>>`), and multiplicities `[lower..upper]`.
- **PDF Reference:** Clause 7.6 (p. 31), Clause 8.2.2.6 (p. 168), Clause 8.3.6 (p. 261), Table 4 (p. 34).
- **Application Handling:**
  - Parser Grammar: `src/grammars/SysMLv2Parser.g4` (`definitionDeclaration`, `usageDeclaration`, `multiplicity`).
  - Model Builder: `src/parser/modelBuilder.ts` (`collectDefinition`, `collectUsage`, multiplicity and inheritance helpers).
  - Database: `src/sysmlDb.ts` (`getDefinitions`, `getUsages`).
  - Renderer: `src/sysmlRenderer.ts` (Definition nodes with `«… def»` and usage nodes with `«…»`).
  - Tests: `tests/constructs.test.ts`, `tests/models.test.ts`.

## 3. Attributes & Enumerations
- **Summary:** Scalar, vector, or tensor data values and enumerated value collections restricting instances to discrete choices.
- **PDF Reference:** Clause 7.7 & 7.8 (p. 45, 47), Clause 8.2.2.7-8 (p. 173), Clause 8.3.7-8 (p. 278, 280), Tables 5-6 (p. 78, 80).
- **Application Handling:**
  - Parser Grammar: `src/grammars/SysMLv2Parser.g4` (`attributeDefinition`, `enumerationDefinition`).
  - Model Builder: `src/parser/modelBuilder.ts` (`collectEnumerationDefinition`, `collectSimpleDefinition`).
  - Database: `src/sysmlDb.ts` (`getAttributeDefs`, `getEnumerationDefs`).
  - Renderer: `src/sysmlRenderer.ts` (Attribute and enums compartments).
  - Tests: `tests/enum.test.ts`, `tests/constructs.test.ts`.

## 4. Occurrences, Items & Parts
- **Summary:** Occurrences have temporal/spatial extent (time slices, snapshots, individuals, events); Items represent objects acted upon or flowing; Parts represent modular units of structure.
- **PDF Reference:** Clause 7.9, 7.10, 7.11 (p. 49, 56, 58), Clause 8.2.2.9-11 (p. 174-175), Clause 8.3.9-11 (p. 281-289), Tables 7-9 (p. 51, 56, 58).
- **Application Handling:**
  - Parser Grammar: `src/grammars/SysMLv2Parser.g4` (`occurrenceDefinition`, `itemDefinition`, `partDefinition`).
  - Model Builder: `src/parser/modelBuilder.ts` (`collectPartDefinition`, `collectSimpleDefinition`).
  - Database: `src/sysmlDb.ts` (`getPartDefs`, `getItemDefs`, `getRootPartUsages`).
  - Renderer: `src/sysmlRenderer.ts` (Part boxes, `parts` compartments, composition diamonds for unresolved types, occurrence compartments).
  - Tests: `tests/models.test.ts`, `tests/constructs.test.ts`.

## 5. Ports, Connections & Interfaces
- **Summary:** Connection points on parts (`port`), links between parts (`connection`), and port-restricted connections (`interface`), supporting conjugation (`~Port`) and cross features.
- **PDF Reference:** Clause 7.12, 7.13, 7.14 (p. 61, 63, 74), Clause 8.2.2.12-14 (p. 175-177), Clause 8.3.12-14 (p. 291-300), Tables 10-12 (p. 61, 65, 74).
- **Application Handling:**
  - Parser Grammar: `src/grammars/SysMLv2Parser.g4` (`portDefinition`, `connectionDefinition`, `interfaceDefinition`).
  - Model Builder: `src/parser/modelBuilder.ts` (`collectPortDefinition`, `collectConnectionDefinition`, `collectInterfaceDefinition`).
  - Database: `src/sysmlDb.ts` (`getPortDefs`, `getConnectionDefs`, `getInterfaceDefs`).
  - Renderer: `src/sysmlRenderer.ts` (Port boxes on boundaries, solid connection edges, interface nodes).
  - Tests: `tests/parser.test.ts`, `tests/models.test.ts`.

## 6. Allocations & Flows
- **Summary:** Mappings across system structures (`allocation`) and transfers of payloads between interacting occurrences (`flow`, `message`, `succession flow`).
- **PDF Reference:** Clause 7.15, 7.16 (p. 78, 80), Clause 8.2.2.15-16 (p. 178), Clause 8.3.15-16 (p. 302, 304), Tables 13-14 (p. 79, 81).
- **Application Handling:**
  - Parser Grammar: `src/grammars/SysMLv2Parser.g4` (`allocationDefinition`, `flowDefinition`, `message`, `successionFlow`).
  - Model Builder: `src/parser/modelBuilder.ts` (`collectSimpleDefinition`, `collectFlowUsages`).
  - Database: `src/sysmlDb.ts` (`getAllocations`, `getFlows`).
  - Renderer: `src/sysmlRenderer.ts` (`«allocate»` and `«flow»` dashed/solid directed arrows).
  - Tests: `tests/actions.test.ts`, `tests/models.test.ts`.

## 7. Actions, Control Nodes & Successions
- **Summary:** Behavior performances (`action`), control nodes (`fork`, `join`, `decide`, `merge`), and temporal ordering (`first`, `then`, successions with guards).
- **PDF Reference:** Clause 7.17 (p. 85), Clause 8.2.2.17 (p. 179), Clause 8.3.17 (p. 306), Tables 15-16 (p. 87, 101).
- **Application Handling:**
  - Parser Grammar: `src/grammars/SysMLv2Parser.g4` (`actionDefinition`, `controlNode`, `succession`).
  - Model Builder: `src/parser/modelBuilder.ts` (`collectActionDefinition`, `collectActionUsages`, successions and control nodes).
  - Database: `src/sysmlDb.ts` (`getActionDefs`, `getActionUsages`).
  - Renderer: `src/sysmlRenderer.ts` (Action flow view, swimlanes, control node symbols).
  - Tests: `tests/actions.test.ts`, `tests/models.test.ts`.

## 8. States & Transitions
- **Summary:** State-based behavior (`state`), entry/do/exit actions, parallel states, and transition usages with triggers, guards, and effects.
- **PDF Reference:** Clause 7.18 (p. 113), Clause 8.2.2.18 (p. 184), Clause 8.3.18 (p. 331), Table 17 (p. 114).
- **Application Handling:**
  - Parser Grammar: `src/grammars/SysMLv2Parser.g4` (`stateDefinition`, `transitionUsage`, `exhibitStateUsage`).
  - Model Builder: `src/parser/modelBuilder.ts` (`collectStateDefinition`, `collectStateUsages`).
  - Database: `src/sysmlDb.ts` (`getStateDefs`, `getStateUsages`).
  - Renderer: `src/sysmlRenderer.ts` (State transition view, state compartments, transition arrows).
  - Tests: `tests/models.test.ts`.

## 9. Calculations & Constraints
- **Summary:** Parameterized computations returning results (`calc`) and logical predicates evaluating to boolean truth (`constraint`).
- **PDF Reference:** Clause 7.19, 7.20 (p. 122, 125), Clause 8.2.2.19-20 (p. 187), Clause 8.3.19-20 (p. 345, 347), Tables 18-19 (p. 123, 126).
- **Application Handling:**
  - Parser Grammar: `src/grammars/SysMLv2Parser.g4` (`calculationDefinition`, `constraintDefinition`, `assertConstraintUsage`).
  - Model Builder: `src/parser/modelBuilder.ts` (`collectCalculationDefinition`, `collectConstraintDefinition`).
  - Database: `src/sysmlDb.ts` (`getCalculationDefs`, `getConstraintDefs`).
  - Renderer: `src/sysmlRenderer.ts` (Calculation and constraint compartments/nodes).
  - Tests: `tests/constructs.test.ts`, `tests/models.test.ts`.

## 10. Requirements, Concerns & Cases
- **Summary:** Stakeholder requirements (`requirement`), concerns (`concern`), analysis cases (`analysis`), verification cases (`verification`), and use cases (`use case`).
- **PDF Reference:** Clause 7.21-7.25 (p. 129–148), Clause 8.2.2.21-25 (p. 188–190), Clause 8.3.21-25 (p. 351–380), Tables 20-23 (p. 130, 138, 142, 145).
- **Application Handling:**
  - Parser Grammar: `src/grammars/SysMLv2Parser.g4` (`requirementDefinition`, `useCaseDefinition`, `verificationCaseDefinition`, `analysisCaseDefinition`).
  - Model Builder: `src/parser/modelBuilder.ts` (`collectRequirementDefinition`, `collectCaseLike`, `collectUseCaseDefinition`).
  - Database: `src/sysmlDb.ts` (`getRequirementDefs`, `getUseCaseDefs`, `getVerificationCaseDefs`).
  - Renderer: `src/sysmlRenderer.ts` (`«requirement»`, `«use case»`, `«verify»`, `«satisfy»` edges).
  - Tests: `tests/requirements.test.ts`, `tests/models.test.ts`.

## 11. Views, Viewpoints & Renderings
- **Summary:** Specification of view artifacts (`view`), stakeholder perspectives (`viewpoint`), and formatting/rendering (`rendering`), supporting the 8 standard views (Table 34, p. 545).
- **PDF Reference:** Clause 7.26 (p. 149), Clause 8.2.2.26 (p. 190), Clause 8.3.26 (p. 381), Clause 9.2.20 Table 34 (p. 545), Tables 24-25 (p. 149, 155).
- **Application Handling:**
  - Parser Grammar: `src/grammars/SysMLv2Parser.g4` (`viewDefinition`, `viewpointDefinition`, `renderingDefinition`).
  - Model Builder: `src/parser/modelBuilder.ts` (`collectViewDefinition`, `collectViewpointDefinition`).
  - Database: `src/sysmlDb.ts` (`getViewUsages`, `getViewpointDefs`).
  - Renderer: `src/sysmlRenderer.ts` & `src/previewView.ts` (General View `gv`, Interconnection View `iv`, Action Flow View `afv`, State Transition View `stv`, Sequence View `sv`, Geometry View `gev`, Grid View `grv`, Browser View `bv`).
  - Tests: `tests/previewView.test.ts`, `tests/renderer.test.ts`.

## 12. Metadata & User-Defined Keywords
- **Summary:** Tagging and structured metadata definitions (`metadata def`), usages (`metadata`, `@`), and user-defined keywords (`#Keyword`).
- **PDF Reference:** Clause 7.27 (p. 157), Clause 8.2.2.27 (p. 192), Clause 8.3.27 (p. 393), Table 26 (p. 157).
- **Application Handling:**
  - Parser Grammar: `src/grammars/SysMLv2Parser.g4` (`metadataDefinition`, `metadataUsage`, `prefixMetadataAnnotation`).
  - Model Builder: `src/parser/modelBuilder.ts` (`collectSimpleDefinition` for metadata, metadata feature collection).
  - Database: `src/sysmlDb.ts` (`getMetadataDefs`).
  - Renderer: `src/sysmlRenderer.ts` (Metadata compartments and tag rendering).
  - Tests: `tests/constructs.test.ts`, `tests/models.test.ts`.
