# SysML v2 diagram gallery

Live examples for the `sysml` Mermaid plugin. Each fenced `mermaid` block is rendered in the page and checked by `npm test`.

A diagram comment `%% notation: cameo` selects Cameo keywords (`«block»`, `«flowSpecification»`, `«interface»`). Every other diagram uses SysML v2 keywords (`«part def»`, `«port def»`, `«interface def»`). Specialization is written `:>` and interface flows use `to`.

## Basic block definition

A small `bdd` with attributes, multiplicities, and specialization.

```mermaid
sysml-beta bdd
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
sysml-beta bdd
package VehicleDefinitions {
	doc
	/*
	 * Example vehicle definitions model.
	 */

	private import ScalarValues::*;
	private import Quantities::*;
	private import MeasurementReferences::*;
	private import ISQ::*;
	private import SI::*;

	part def Vehicle {
		attribute mass :> ISQ::mass;
	}
	part def Transmission;
	part def AxleAssembly;
	part def Axle {
		port leftMountingPoint: AxleMountIF;
		port rightMountingPoint: AxleMountIF;
	}
	part def Wheel {
		port hub: WheelHubIF;
	}
	part def Lugbolt {
		attribute tighteningTorque :> ISQ::torque;
	}

	port def DriveIF {
		in driveTorque :> ISQ::torque;
	}

	port def AxleMountIF {
		out transferredTorque :> ISQ::torque;
	}

	port def WheelHubIF {
		in appliedTorque :> ISQ::torque;
	}

	interface def Mounting {
		doc /* The definition of the interface for mounting a Wheel to an Axle. */
		end axleMount: AxleMountIF;
		end hub: WheelHubIF;

		flow axleMount.transferredTorque to hub.appliedTorque;
	}
}
```

## Vehicle configuration

An `ibd` with nested parts, boundary ports taken from the part definitions, and `interface ... connect` wires. The multi-line `mountRight` connector is the same statement as `mountLeft`.

```mermaid
sysml-beta ibd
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

## SysML v2 notation

```mermaid
%% notation: sysmlv2
sysml-beta bdd
part def Axle {
  port leftMountingPoint : AxleMountIF;
}
port def AxleMountIF {
  out transferredTorque :> ISQ::torque;
}
```

## Cameo notation

```mermaid
%% notation: cameo
sysml-beta bdd
part def Axle {
  port leftMountingPoint : AxleMountIF;
}
port def AxleMountIF {
  out transferredTorque :> ISQ::torque;
}
```

## enum
```mermaid
sysml-beta bdd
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
