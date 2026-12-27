package RoverSystem {
    private import ScalarValues::*;
    private import ISQ::*;
    private import SI::*;
    private import Quantities::*;

    doc /* Comprehensive SysML v2 reference model for an autonomous rover
           exercising structural, behavioral, requirement, verification,
           and view/viewpoint constructs. */

    // =========================================================================
    // 1. Metadata & Custom Annotations
    // =========================================================================
    metadata def SafetyCritical {
        attribute level : String;
    }

    // =========================================================================
    // 2. Enumerations, Attributes & Items (Taxonomy)
    // =========================================================================
    enum def OperatingMode {
        enum idle;
        enum navigating;
        enum science;
        enum safe;
    }

    attribute def Voltage :> ElectricPotentialValue;
    attribute def Mass :> MassValue;
    attribute def Speed :> SpeedValue;

    item def PowerFlux {
        attribute voltage : Voltage;
    }

    item def TelemetryData {
        attribute timestamp : Real;
        attribute payload : String;
    }

    item def TerrainMap;
    item def ScienceSample {
        attribute mass : Mass;
        attribute mineralType : String;
    }

    item def StartCommand;
    item def LowBatteryAlert;

    // =========================================================================
    // 3. Ports & Interfaces
    // =========================================================================
    port def PowerPort {
        out item power : PowerFlux;
    }

    port def DataPort {
        in item cmd : TelemetryData;
        out item status : TelemetryData;
    }

    port def CommandPort {
        in item startCmd : StartCommand;
    }

    interface def PowerBusInterface {
        end source : PowerPort;
        end target : ~PowerPort;
        flow source.power to target.power;
    }

    interface def CANBusInterface {
        end master : DataPort;
        end slave : ~DataPort;
        flow master.status to slave.status;
    }

    // =========================================================================
    // 4. Part Definitions (Structural Hierarchy & Specialization)
    // =========================================================================
    abstract part def MobileVehicle {
        attribute totalMass : Mass;
        attribute maxSpeed : Speed;
    }

    part def Chassis {
        attribute mass : Mass = 180.0 [kg];
    }

    part def DriveWheel {
        attribute diameter : LengthValue = 0.5 [m];
        attribute mass : Mass = 15.0 [kg];
    }

    part def PowerSubsystem {
        attribute batteryLevel : Real default 100.0;
        attribute powerGen : PowerValue = 450.0 [W];
        attribute powerCons : PowerValue = 320.0 [W];
        attribute mass : Mass = 85.0 [kg];
        port powerOut : PowerPort;
    }

    part def NavSystem {
        attribute currentSpeed : Speed = 0.12 [m/s];
        attribute mass : Mass = 45.0 [kg];
        port powerIn : ~PowerPort;
        port dataOut : DataPort;
        port cmdIn : CommandPort;
    }

    part def RoboticArm {
        attribute mass : Mass = 30.0 [kg];
        action collectSample : CollectSample;
    }

    part def SciencePayload {
        attribute mass : Mass = 50.0 [kg];
        port dataIn : ~DataPort;
        part arm : RoboticArm;
        item scienceBay : ScienceSample [0..10];
    }

    part def Rover :> MobileVehicle {
        #SafetyCritical { level = "HIGH"; }

        redefines totalMass = chassis.mass + powerSubsystem.mass + navSystem.mass +
                              sciencePayload.mass + sum(wheels.mass);
        redefines maxSpeed = 0.15 [m/s];

        port extPowerIn : ~PowerPort;
        port extDataOut : DataPort;
        port extCmdIn : CommandPort;

        part chassis : Chassis;
        part wheels : DriveWheel [4];
        part powerSubsystem : PowerSubsystem;
        part navSystem : NavSystem;
        part sciencePayload : SciencePayload;

        // Connections & Interfaces
        interface powerBus : PowerBusInterface
            connect powerSubsystem.powerOut to navSystem.powerIn;

        interface canBus : CANBusInterface
            connect navSystem.dataOut to sciencePayload.dataIn;

        // State Machine Execution
        exhibit state operatingState : RoverOperatingState;

        // Performed Action
        perform action traverse : TraverseTerrain;
    }

    // =========================================================================
    // 5. Calculations & Constraints
    // =========================================================================
    calc def TotalMassCalc {
        in mChassis : Mass;
        in mPower : Mass;
        in mNav : Mass;
        in mScience : Mass;
        in mWheels : Mass;
        return total : Mass = mChassis + mPower + mNav + mScience + mWheels;
    }

    constraint def RoverMassConstraint {
        in actualMass : Mass;
        in maxAllowed : Mass = 450.0 [kg];
        actualMass <= maxAllowed
    }

    constraint def PowerBalanceConstraint {
        in powerGen : PowerValue;
        in powerCons : PowerValue;
        powerGen >= powerCons
    }

    // =========================================================================
    // 6. Actions, Successions & Item Flows
    // =========================================================================
    action def InitializeRover;
    action def PlanRoute {
        in terrain : TerrainMap;
        out routeReady : Boolean;
    }
    action def ExecuteDrive {
        in routeReady : Boolean;
    }
    action def CollectSample {
        out sample : ScienceSample;
    }
    action def TransmitTelemetry {
        in sample : ScienceSample;
        out telemetry : TelemetryData;
    }

    action def TraverseTerrain {
        in item terrainData : TerrainMap;
        out item outSample : ScienceSample;

        action init : InitializeRover;
        action plan : PlanRoute;
        action drive : ExecuteDrive;
        action collect : CollectSample;
        action transmit : TransmitTelemetry;

        first start then init;
        succession init_to_plan first init then plan;
        succession plan_to_drive first plan then drive;

        first drive then terrainCheck;
        decide terrainCheck;
            if plan.routeReady then collect;
            else plan;

        succession collect_to_transmit first collect then transmit;
        first transmit then done;

        bind plan.terrain = terrainData;
        flow of ScienceSample from collect.sample to transmit.sample;
        bind outSample = collect.sample;
    }

    // =========================================================================
    // 7. State Machine
    // =========================================================================
    state def RoverOperatingState {
        entry; then idle;

        state idle {
            entry action initialize;
        }

        state navigating {
            do action executeRoute;
        }

        state scienceMode {
            entry; then drilling;
            state drilling;
            state analyzing;
            transition drill_to_analyze first drilling then analyzing;
        }

        state safeMode;

        transition start_nav
            first idle
            accept cmd : StartCommand
            then navigating;

        transition nav_to_science
            first navigating
            then scienceMode;

        transition low_battery_safe
            first navigating
            accept alert : LowBatteryAlert
            if (powerSubsystem.batteryLevel < 15.0)
            then safeMode;
    }

    // =========================================================================
    // 8. Use Cases & Actors
    // =========================================================================
    part def GroundOperator;
    part def MarsEnvironment;

    use case def ExploreTerrain {
        subject rover : Rover;
        actor operator : GroundOperator;
        actor environment : MarsEnvironment;
        objective {
            doc /* Navigate Martian terrain and collect geological samples safely. */
        }
    }

    // =========================================================================
    // 9. Requirements & Verification Cases
    // =========================================================================
    requirement def ReqMass {
        doc /* Total mass shall not exceed 450 kg. */
        attribute id : String = "REQ-01";
        subject r : Rover;
        require constraint massCheck : RoverMassConstraint {
            in actualMass = r.totalMass;
            in maxAllowed = 450.0 [kg];
        }
    }

    requirement def ReqSpeed {
        doc /* Max travel speed shall be at least 0.15 m/s. */
        attribute id : String = "REQ-02";
        subject r : Rover;
        require constraint speedCheck { r.maxSpeed >= 0.15 [m/s] }
    }

    requirement def RoverRequirements {
        requirement reqMass : ReqMass;
        requirement reqSpeed : ReqSpeed;
    }

    verification def MassTest {
        subject testRover : Rover;
        objective {
            verify reqMass : ReqMass;
        }
        action weighRover;
        return verdict : VerdictKind = pass;
    }

    // =========================================================================
    // 10. Analysis Cases
    // =========================================================================
    analysis def ThermalAnalysis {
        subject targetRover : Rover;
        objective {
            doc /* Evaluate internal electronics thermal dissipation under Martian ambient conditions. */
        }
        in attribute ambientTemp : ThermodynamicTemperatureValue = 210.0 [K];
        return maxComponentTemp : ThermodynamicTemperatureValue;
    }

    // =========================================================================
    // 11. Allocations
    // =========================================================================
    allocation def FunctionalAllocation;
    allocation def PhysicalAllocation;

    // =========================================================================
    // 12. System Context / Top-Level Assembly
    // =========================================================================
    part rover : Rover {
        constraint powerBalance : PowerBalanceConstraint {
            in powerGen = powerSubsystem.powerGen;
            in powerCons = powerSubsystem.powerCons;
        }

        satisfy requirement reqMass : ReqMass by rover;
        satisfy requirement reqSpeed : ReqSpeed by rover;

        allocate traverse.drive to wheels;
        allocate sciencePayload to chassis;
    }

    // =========================================================================
    // 13. Viewpoints & Views
    // =========================================================================
    viewpoint def EngineeringViewpoint {
        frame concern : String = "Structural integrity, mass budget, and interface consistency.";
    }

    view def RoverSystemView {
        satisfy EngineeringViewpoint;
        render asTreeDiagram;
    }

    view roverSystemView : RoverSystemView {
        expose rover::*;
    }
}
