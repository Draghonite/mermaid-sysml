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

Package boundary containers, the `specializes` keyword, and comma-separated multiple inheritance across packages.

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
  part def HybridDrive specializes PowertrainCore::CombustionEngine, PowertrainCore::ElectricMotor {
    attribute regenEfficiency : Real;
  }
}
```

## Camera

```mermaid
sysml-beta

%% include: ./models/camera.sysml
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

