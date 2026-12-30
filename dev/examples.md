# SysML v2 diagram gallery

Live examples for the `sysml` Mermaid plugin. Each fenced `mermaid` block is rendered in the page and checked by `npm test`.

Diagrams use SysML v2 keywords (`«part def»`, `«port def»`, `«interface def»`) and are drawn without a diagram frame. An explicit `title` is a heading above the view. Specialization is written `:>` and interface flows use `to`.

## Basic block definition

Attributes, multiplicities, and specialization.

```mermaid
sysml-beta 
title Vehicle Specialization
part def Vehicle {
  attribute mass :> ISQ::mass;
  part wheels : Wheel[4];
  part spare[1..*] : Wheel;
}
part def Wheel;
part def SportsCar :> Vehicle;
```

## VehicleDefinitions package

The official package from Mermaid issue #6317: `part def`, `port def`, `interface def`, `doc`, and `import`.

```mermaid
sysml-beta
title Vehicle Definitions

%% include: ./models/vehicle-definitions.model.sysml
```

## Vehicle configuration

Nested parts, boundary ports taken from the part definitions, and `interface ... connect` wires, drawn with the part definitions in the same view. The multi-line `mountRight` connector is the same statement as `mountLeft`.

```mermaid
sysml-beta
title Vehicle Configuration
package VehicleConfiguration {
  doc /* Configured vehicle with nested axle assemblies. */
  part def Vehicle {
    attribute mass :> ISQ::mass;
  }
  part def Transmission;
  part def FuelTank {
    attribute mass :> ISQ::mass;
  }
  part def AxleAssembly;
  part def Axle {
    port leftMountingPoint : AxleMountIF;
    port rightMountingPoint : AxleMountIF;
  }
  part def Wheel {
    port hub : WheelHubIF;
  }
  port def AxleMountIF {
    out transferredTorque :> ISQ::torque;
  }
  port def WheelHubIF {
    in appliedTorque :> ISQ::torque;
  }
  interface def Mounting {
    end axleMount : AxleMountIF;
    end hub : WheelHubIF;
    flow axleMount.transferredTorque to hub.appliedTorque;
  }
  part vehicle_b : Vehicle {
    attribute mass redefines mass = 1750 [kg];
    part powerTrain : Transmission;
    part fuelTank : FuelTank {
      attribute mass redefines mass = 75 [kg];
    }
    part chassis : AxleAssembly {
      part frontAxleAssembly : AxleAssembly {
        part frontAxle : Axle;
        part frontWheels : Wheel[2];
        interface mountLeft : Mounting connect frontAxle.leftMountingPoint to frontWheels.hub;
        interface mountRight : Mounting
          connect frontAxle.rightMountingPoint to frontWheels.hub;
      }
      part rearAxleAssembly : AxleAssembly {
        part rearAxle : Axle;
        part rearWheels : Wheel[2];
        interface mountRear : Mounting connect rearAxle.leftMountingPoint to rearWheels.hub;
      }
      connect frontAxleAssembly.frontAxle.leftMountingPoint to rearAxleAssembly.rearAxle.leftMountingPoint;
    }
  }
}
```

## Connections and requirements

A `connection def`, a `requirement` with a subject, frame, and `require` constraint, a `:>>` redefinition, a subsetting part usage, and a `satisfy` dependency.

```mermaid
sysml-beta
part def Sensor :> WirelessNode, BatteryPowered {
  attribute heartbeatInterval : ISQ::DurationValue;
}
part def Monitor {
  attribute weakAfter : ISQ::DurationValue;
}
connection def StatusLink {
  doc /* The monitor showing the connection status of one sensor. */
  end part sensor : Sensor;
  end part monitor : Monitor;
}
requirement <'R01'> reportedStatus {
  doc /* A sensor that is reporting on schedule is never shown as weak. */
  subject link : StatusLink;
  frame trustTheStatus;
  require constraint {
    link.monitor.weakAfter > link.sensor.heartbeatInterval
  }
}
part def RevSensor :> Sensor {
  attribute :>> heartbeatInterval = 300 [s];
}
part assembly : SensorSystem {
  part sensor1 : RevSensor :> sensors;
  part monitor : MonitorApp :> monitors {
    attribute :>> weakAfter = 30 [s];
  }
  connection status1 : StatusLink connect sensor1 to monitor;
}
satisfy reportedStatus by assembly.status1;
```

## enum
```mermaid
sysml-beta
package TransmissionTypes {
  enum def GearPosition {
    doc /* Standard automatic transmission selector states. */
    park;
    reverse;
    neutral;
    drive;
  }
}
```

## Multi-specialization and packages

Package boundary containers, the `specializes` (`:>`) keyword, and comma-separated multiple inheritance across packages.

```mermaid
sysml-beta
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
  import PowertrainCore::*;

  part def HybridDrive :> CombustionEngine, ElectricMotor {
    attribute regenEfficiency : Real;
  }
}
```

## Camera

```mermaid
sysml-beta

%% include: ./models/camera.sysml
```

## Action flow

Reference model `dev/models/action-flow.sysml`. An `action def` is a square definition. Nested `action` steps are rounded usages inside it, and `first` / `then` draws the succession (8.2.3.17).

```mermaid
sysml-beta
title Toast Bread

%% include: ./models/action-flow.sysml
```

## State transition

Reference model `dev/models/state-transition.sysml`. A `state def` is a square definition. Nested `state` steps are rounded usages, `entry` / `do` / `exit` are compartments, and `transition` draws the arrow (8.2.3.18).

```mermaid
sysml-beta
title Toaster operating states

%% include: ./models/state-transition.sysml
```

## Items, calculations, and requirements

Reference model `dev/models/definition-constructs.sysml`. Square definition nodes for `item def` (8.2.3.10), `calc def` (8.2.3.19), `analysis def` (8.2.3.23), `requirement def` (8.2.3.21), `allocation def` (8.2.3.15), and `metadata def` (8.2.3.27). Nested requirements stay rounded `«requirement»` usages.

```mermaid
sysml-beta
title Toaster obligations

%% include: ./models/definition-constructs.sysml
```

## Constraints

Reference model `dev/models/constraint.sysml`. A `constraint def` is a square definition (8.2.3.20). Parameters sit in a compartment, and the Boolean result expression is the `result` compartment. Specialization uses the same hollow triangle as other definitions.

```mermaid
sysml-beta
title Toaster temperature limits

%% include: ./models/constraint.sysml
```

## Cases

Reference model `dev/models/case.sysml`. A `case def` is a square definition (8.2.3.22). The subject, actors, and objective are compartments.

```mermaid
sysml-beta
title Toast a slice

%% include: ./models/case.sysml
```

## Verification

Reference model `dev/models/verification.sysml`. A `verification def` is a square definition (8.2.3.24). The subject, actors, and objective are compartments, and `verify` draws a solid `«verify»` arrow to the requirement.

```mermaid
sysml-beta
title Toaster heat test

%% include: ./models/verification.sysml
```

## Use cases

Reference model `dev/models/use-case.sysml`. A `use case def` is a square definition (8.2.3.25). The subject, actors, and objective are compartments, and `include use case` draws a solid `«include»` arrow to the included use case.

```mermaid
sysml-beta
title Make toast

%% include: ./models/use-case.sysml
```

## Views

Reference model `dev/models/view.sysml`. A `view def` is a square definition (8.2.3.26). `filter` and `render` are compartments. The diagram stays one view.

```mermaid
sysml-beta
title Toaster structure

%% include: ./models/view.sysml
```

## Viewpoints

Reference model `dev/models/viewpoint.sysml`. A `viewpoint def` is a square definition (8.2.3.26). The subject, stakeholders, and require constraint are compartments. The diagram stays one view.

```mermaid
sysml-beta
title Toaster safety viewpoint

%% include: ./models/viewpoint.sysml
```

## Renderings

Reference model `dev/models/rendering.sysml`. A `rendering def` is a square definition (8.2.3.26). Attributes sit in a compartment, the same way as other part-like definitions.

```mermaid
sysml-beta
title Toaster tree rendering

%% include: ./models/rendering.sysml
```

## Concerns

Reference model `dev/models/concern.sysml`. A `concern def` is a square definition (8.2.3.21). The subject, stakeholders, and require constraint are compartments.

```mermaid
sysml-beta
title Toaster safety concern

%% include: ./models/concern.sysml
```

## Occurrences

Reference model `dev/models/occurrence.sysml`. An `occurrence def` is a square definition (8.2.3.9). Attributes sit in a compartment.

```mermaid
sysml-beta
title Heating cycle

%% include: ./models/occurrence.sysml
```

## Flows

Reference model `dev/models/flow.sysml`. A `flow def` is a square definition (8.2.3.16). Attributes sit in a compartment.

```mermaid
sysml-beta
title Heat flow

%% include: ./models/flow.sysml
```

## Individuals

Reference model `dev/models/individual.sysml`. An `individual def` is a square definition for one occurrence (8.2.3.9). Attributes sit in a compartment.

```mermaid
sysml-beta
title Bench toaster

%% include: ./models/individual.sysml
```

## Attributes

Reference model `dev/models/attribute.sysml`. An `attribute def` is a square definition (8.2.3.7). Nested attributes sit in a compartment.

```mermaid
sysml-beta
title Element temperature

%% include: ./models/attribute.sysml
```

## Extended definitions

Reference model `dev/models/extended.sysml`. A metadata prefix before `def` is a square definition (8.2.3.6). `#Safety def` is drawn as `«#Safety def»`.

```mermaid
sysml-beta
title Heating hazard

%% include: ./models/extended.sysml
```

## Dependencies

Reference model `dev/models/dependency.sysml`. A dependency is a dashed arrow from the client to the supplier (8.2.3.3). The name labels the line. Several clients or suppliers meet at a filled dot.

```mermaid
sysml-beta
title Heating dependency

%% include: ./models/dependency.sysml
```

## Comments

Reference model `dev/models/comment.sysml`. A comment is a note with a folded corner (8.2.3.4). `about` draws a dashed line to the annotated element. The line has no arrowhead.

```mermaid
sysml-beta
title Crumb tray note

%% include: ./models/comment.sysml
```

## Textual representations

Reference model `dev/models/representation.sysml`. A `rep` is a folded note labeled `«rep»` (8.2.3.4). The language is shown as `language = "..."`, and a dashed line with no arrowhead runs to the owning element.

```mermaid
sysml-beta
title Crumb tray representation

%% include: ./models/representation.sysml
```

## Occurrence portions

Reference model `dev/models/portion.sysml`. A timeslice or snapshot is a rounded usage (8.2.3.9). A filled portion mark sits on the occurrence it portions. An `event occurrence` is a rounded usage, and a solid `«event»` arrow points to it.

```mermaid
sysml-beta
title Heating cycle portions

%% include: ./models/portion.sysml
```

## Allocations

Reference model `dev/models/allocation.sysml`. An allocation usage is a rounded `«allocation»` node (8.2.3.15). `allocate Source to Target` is a solid arrow labeled `«allocate»`.

```mermaid
sysml-beta
title Power allocation

%% include: ./models/allocation.sysml
```

## Flows between parts

Reference model `dev/models/flow-edge.sysml`. A `flow` is a solid arrow with a filled head (8.2.3.16). A `succession flow` is the same arrow drawn dashed. A `message` is a solid arrow with a notched outline head. The keyword and the payload label the line.

```mermaid
sysml-beta
title Crumb flow

%% include: ./models/flow-edge.sysml
```

## Action control

Reference model `dev/models/action-control.sysml`. Control nodes sit inside the action (8.2.3.17). Decide and merge are hollow diamonds. Fork and join are filled bars. Terminate is a circled cross. Successions are dashed arrows. Send, accept, assign, if, and loops are rounded nodes.

```mermaid
sysml-beta
title Toast control

%% include: ./models/action-control.sysml
```

## Decisions and use-case flows

Reference model `dev/models/decision-flow.sysml`. A guarded branch is labeled `[guard]` and the other branch `else` (8.2.3.17). A use case draws the same action flow as an action, including control nodes, start, done, and item flows (8.2.3.25).

```mermaid
sysml-beta
title Toast decisions

%% include: ./models/decision-flow.sysml
```

## Nested states

Reference model `dev/models/state-nested.sysml`. A state usage can contain its own transition view (8.2.3.18). `parallel` adds `«parallel»`. A `ref state` is dashed. `exhibit state` is `«exhibit-state»`. A part `exhibit` draws `«exhibit»` to the state definition. A transition effect follows `/`.

```mermaid
sysml-beta
title Nested toaster states

%% include: ./models/state-nested.sysml
```

## Expose

Reference model `dev/models/expose.sysml`. `expose` is a dashed arrow from a view usage to the exposed element (8.2.3.26). A membership expose is `«expose»`, a namespace expose is `«expose»*`, and a recursive expose is `«expose»**`. The `view def` stays one square node.

```mermaid
sysml-beta
title Toaster assembly view

%% include: ./models/expose.sysml
```

## Metadata features

Reference model `dev/models/metadata-feature.sysml`. A metadata feature is a folded note labeled `«metadata»` (8.2.3.27). The declaration and `name = expression` lines sit in the note. A dashed line joins it to each `about` element. `metadata def` stays a square definition.

```mermaid
sysml-beta
title Heating safety metadata

%% include: ./models/metadata-feature.sysml
```

## Construct usages

Reference model `dev/models/construct-usage.sysml`. Where clause 8.2.3 gives a usage its own keyword, the usage is a rounded node and the definition stays square. The model pairs `item`, `occurrence`, `individual`, `flow`, `rendering`, `calc`, `constraint`, `concern`, `case`, `analysis`, `verification`, `use case`, and `viewpoint`.

```mermaid
sysml-beta
title Toaster construct usages

%% include: ./models/construct-usage.sysml
```

## Documentation compartments

Reference model `dev/models/documentation.sysml`. A `doc` is a compartment labeled `doc`, with the identification when the documentation is named and the text block under it (8.2.3.4, 8.2.3.5). Documentation compartments stay off unless the fence has a top-level `docs` directive. The standalone preview has a Docs checkbox, off by default.

```mermaid
sysml-beta
docs
title Toaster documentation

%% include: ./models/documentation.sysml
```

## Standard views

Reference model `dev/models/standard-views.sysml`. The standalone preview can show the General View (`gv`), Interconnection View (`iv`), Action Flow View (`afv`), State Transition View (`stv`), Sequence View (`sv`), Geometry View (`gev`), Grid View (`grv`), and Browser View (`bv`) from 9.2.20. A fence still draws the combined diagram.

```mermaid
sysml-beta
title Toaster standard views

%% include: ./models/standard-views.sysml
```

## Views and unresolved references

Reference model `dev/models/element-table.sysml`. A `view def` and a `view` usage stay in the graphical notation (8.2.3.26), including a `render asElementTable` compartment. `MissingTray` is drawn as a dotted placeholder.

```mermaid
sysml-beta
title Toaster views

%% include: ./models/element-table.sysml
```

## Perform-action swimlanes

Reference model `dev/models/swimlanes.sysml`. A swimlane is a dashed rectangle with the performer name at the top. Lanes sit side by side and share the top and bottom edges of the action flow (8.2.3.17).

```mermaid
sysml-beta
title Toaster swimlanes

%% include: ./models/swimlanes.sysml
```

## Unrestricted names

Reference model `dev/models/quoted-names.sysml`. An unrestricted name is written in single quotes. The quotes are not part of the name, and the diagram shows the quoted form so the name is marked as unrestricted.

```mermaid
sysml-beta
title Toaster unrestricted names

%% include: ./models/quoted-names.sysml
```

## Action usages

Reference model `dev/models/action-usage.sysml`. An `action` usage is a rounded node labeled `«action»`. Nested steps, `first` / `then`, and `succession flow` are the action flow inside it. A part that performs those steps is a swimlane (8.2.3.17).

```mermaid
sysml-beta
title Toaster action usage

%% include: ./models/action-usage.sysml
```

## Exhibit-state usages

Reference model `dev/models/exhibit-state.sysml`. `exhibit state` owns the nested states and transitions. The usage is labeled `«exhibit-state»`, and the `«exhibit»` arrow runs from the part to that machine (8.2.3.18).

```mermaid
sysml-beta
title Toaster exhibit state

%% include: ./models/exhibit-state.sysml
```

## Package members

Reference model `dev/models/package-members.sysml`. An `attribute` or `enum` usage declared in a package is a rounded node (8.2.3.7, 8.2.3.8). In a `part def` or `part`, an `enum` is a row in the `enums` compartment and a `state` is a row in the `states` compartment (8.2.3.8, 8.2.3.18). An `exhibit state` without a type or body is its own `«exhibit-state»` node.

```mermaid
sysml-beta
title Toaster settings

%% include: ./models/package-members.sysml
```

## Case usage bodies

Reference model `dev/models/case-usage.sysml`. An analysis, verification, or use-case usage is a rounded node with subject, actors, and objective compartments. Nested actions are the action flow inside it. `verify` and `include use case` are solid arrows labeled `«verify»` and `«include»` (8.2.3.23, 8.2.3.24, 8.2.3.25).

```mermaid
sysml-beta
title Toaster case usages

%% include: ./models/case-usage.sysml
```

## Concern and viewpoint usages

Reference model `dev/models/concern-usage.sysml`. A concern usage and a viewpoint usage are rounded nodes with subject, stakeholders, and frames compartments. `satisfy` from a view usage to a viewpoint is a solid `«satisfy»` arrow (8.2.3.21, 8.2.3.26).

```mermaid
sysml-beta
title Toaster concern

%% include: ./models/concern-usage.sysml
```

## Feature-chain flows

Reference model `dev/models/feature-flow.sysml`. `flow of Item from part.port to part.port` attaches to the nested ports on those part usages (8.2.3.16).

```mermaid
sysml-beta
title Crumb feature flow

%% include: ./models/feature-flow.sysml
```

## Connections

Reference model `dev/models/connection.sysml`. `connect a to b` is a plain line between two parts or ports, labeled with the connection's name and type. `connect (a, b, c)` meets at a filled dot (8.2.3.13). Connected parts of a `part def` are boxes inside its frame; the others stay in its `parts` compartment (8.2.3.11).

```mermaid
sysml-beta
title Bracket connections

%% include: ./models/connection.sysml
```

## Connection ends

Reference model `dev/models/connection-ends.sysml`. A connection whose `end` features reference parts with `::>` or `references` is drawn like `connect`: a line for two ends, a filled dot for more. One that references nothing is a rounded `«connection»` node with an `ends` compartment (8.2.3.13).

```mermaid
sysml-beta
title Toaster wiring

%% include: ./models/connection-ends.sysml
```

## Perform, frame, assume, and require

Reference model `dev/models/usage-references.sysml`. `perform`, `frame`, `assume`, and `require` of an element declared elsewhere are solid arrows to that element, labeled with the keyword (8.2.3.17, 8.2.3.20, 8.2.3.21).

```mermaid
sysml-beta
title Toasting requirements

%% include: ./models/usage-references.sysml
```

## Binding connections

Reference model `dev/models/binding.sysml`. `bind a = b` is a solid edge labeled `=` between the two usages (8.2.3.13).

```mermaid
sysml-beta
title Lever binding

%% include: ./models/binding.sysml
```

## Assert constraints

Reference model `dev/models/assert-constraint.sysml`. `assert constraint` is a solid `«assert»` arrow from the asserting definition to the constraint (8.2.3.20). The asserted constraint is a rounded `«assert constraint»` usage.

```mermaid
sysml-beta
title Heating element limit

%% include: ./models/assert-constraint.sysml
```

## Asserted constraint forms

Reference model `dev/models/assert-forms.sysml`. An asserted constraint shows its parameters and its expression. An unnamed or negated assertion is a row in the `assert constraints` compartment of its owner (8.2.3.20).

```mermaid
sysml-beta
title Toaster safety

%% include: ./models/assert-forms.sysml
```

## Calculations

Reference model `dev/models/calculation.sysml`. Parameters keep their direction and value, and `return` is an `out` parameter. The `result` compartment holds the final expression (8.2.3.19).

```mermaid
sysml-beta
title Toaster calculations

%% include: ./models/calculation.sysml
```

## Redefinitions, triggers, and negated satisfy

Reference model `dev/models/corrected-output.sysml`. A nameless `part :>> lever` takes the name of what it redefines (7.6.5). `send`, `accept`, `assign`, and transition triggers keep the author's spacing (8.2.3.17, 8.2.3.18). `not satisfy` is a `«not satisfy»` arrow (7.21.4). The `allocate` from `kitchen` to its own `shelf` draws no line.

```mermaid
sysml-beta
title Toaster corrections

%% include: ./models/corrected-output.sysml
```

## Package states and shorthand transitions

Reference model `dev/models/state-forms.sysml`. A `state` in a package is a rounded `«state»` node (8.2.3.18). A transition without `first` starts at the state just before it (7.18.3), and `then done` ends at the ringed dot. `entry`, `do`, `exit`, and effects show a reference, `send`, `accept`, or `assign` as written. `exhibit operating;` is an `«exhibit»` arrow to the declared state (7.18.4).

```mermaid
sysml-beta
title Toaster states

%% include: ./models/state-forms.sysml
```

## Parameters, requirement contents, and satisfy

Reference model `dev/models/missing-rows.sysml`. Every `in`, `out`, or `inout` feature is a row with its type, multiplicity, and value, under `parameters` for an action or a case (8.2.3.17) and under `directed features` for a port definition (8.2.3.12). The arrow on `feed` is reversed, because `~TrayPort` is conjugated (7.12.3). A requirement lists its attributes, subject, actors, stakeholders, frames, and constraints (8.2.3.21). `satisfy requirement quickToast : TouchSafety` declares a requirement of its own, and `satisfy` without `by` starts at the enclosing part (7.21.4).

```mermaid
sysml-beta
title Toaster requirements

%% include: ./models/missing-rows.sysml
```

## Package imports

Reference model `dev/models/package-import.sysml`. An import is a dashed arrow between packages labeled `«import»`, `«import»*`, or `«import»**` (8.2.3.5). A namespace that is imported and not declared here is a dashed package.

```mermaid
sysml-beta
title Toaster catalog imports

%% include: ./models/package-import.sysml
```

## Aliases, subsetting, and variants

Reference model `dev/models/alias-variant.sysml`. An alias is `«alias»` under the name. Subsetting is a line with a hollow triangle between usages, and redefinition adds a bar behind the triangle (8.2.3.6). A variation lists its `variant` members in a `variants` compartment.

```mermaid
sysml-beta
title Toaster options

%% include: ./models/alias-variant.sysml
```

## Declaration prefixes and references

Reference model `dev/models/prefixes.sysml`. `abstract`, `variation`, `ref`, and `#Name` share the guillemets with the kind (8.2.3.6). A `ref` usage is dashed (8.2.3.11). `MissingWheel` is not in the model, so it is a light dotted placeholder.

```mermaid
sysml-beta

%% include: ./models/prefixes.sysml
```

## Metadata prefixes and short names

Reference model `dev/models/metadata-prefix.sysml`. `#Safety` before `part def` or `part` is drawn with that element, as `«#Safety part def»` or `«#Safety part»` (8.2.3.6, 8.2.3.27). A short name such as `<'H1'>` is part of the identification (8.2.3.2).

```mermaid
sysml-beta
title Heating element safety

%% include: ./models/metadata-prefix.sysml
```

## Conjugated interface ends

Reference model `dev/models/conjugated-end.sysml`. `end base : ~Port` keeps the conjugate mark on the interface end (8.2.3.12, 8.2.3.14).

```mermaid
sysml-beta
title Toaster control link

%% include: ./models/conjugated-end.sysml
```

## Sequence view

Reference model `dev/models/sequence.sysml`. Sequence View (`sv`) is the default compartment of an occurrence (8.2.3.9, Table 34). Part heads sit across the top, lifelines run down the time axis, and a message is a filled arrow between event occurrences. The preview switcher offers `sv`.

```mermaid
sysml-beta
title Toaster timing

%% include: ./models/sequence.sysml
```

## Geometry view

Reference model `dev/models/geometry.sysml`. Geometry View (`gev`) draws exposed spatial items on a coordinate frame (9.2.20.2.4). Each item keeps its shape, and a quantity such as temperature is written on the item. The preview switcher offers `gev`.

```mermaid
sysml-beta
title Toaster geometry

%% include: ./models/geometry.sysml
```

## Grid view

Reference model `dev/models/grid.sysml`. Grid View (`grv`) arranges the elements exposed by a view rendered `asElementTable` in a rectangular grid (9.2.20.2.5). The table lists each element. The relationship matrix marks `satisfy` with `×`. The preview switcher offers `grv`.

```mermaid
sysml-beta
title Toaster grid

%% include: ./models/grid.sysml
```

## Browser view

Reference model `dev/models/browser.sysml`. Browser View (`bv`) lists the members of an exposed root as an indented tree (9.2.20.2.2). A branch mark collapses and expands that row. The preview switcher offers `bv` when a view renders `asTreeDiagram`.

```mermaid
sysml-beta
title Toaster browser

%% include: ./models/browser.sysml
```

## Toaster-System


```mermaid
sysml-beta

%% include: ./models/toaster-system.sysml
```

## Vehicle Model

```mermaid
sysml-beta

%% include: ./models/vehicle-model.sysml
```

