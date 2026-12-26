package DeepSpaceMissionStressTest {

    // =========================================================================
    // 1. TYPES PACKAGE (Enumerations, Attributes, Items)
    // =========================================================================
    package Types {
        enum def PowerLevel { Off; Booting; Nominal; LowPower; SafeMode; Fault; }
        enum def LinkStatus { Disconnected; Acquiring; Locked; Degraded; Lost; }
        enum def NavMode { Manual; Waypoint; AutonomousHazardAvoid; ReturnToBase; }
        enum def ThermalZone { Cryogenic; Cold; Nominal; Warm; Overheat; }

        attribute def ScalarValue;
        attribute def MassKg :> ScalarValue;
        attribute def PowerW :> ScalarValue;
        attribute def TempK :> ScalarValue;
        attribute def DataRateMbps :> ScalarValue;
        attribute def DistanceKm :> ScalarValue;
        attribute def VelocityMs :> ScalarValue;

        item def CommandPacket {
            attribute seqId : ScalarValue;
            attribute priority : ScalarValue;
            attribute checksum : ScalarValue;
        }

        item def TelemetryFrame {
            attribute timestamp : ScalarValue;
            attribute thermalReading : ThermalZone;
            attribute powerReading : PowerLevel;
        }

        item def SciencePayloadData {
            attribute spectralBand : ScalarValue;
            attribute compressionRatio : ScalarValue;
            attribute rawSizeMb : ScalarValue;
        }

        item def RawPowerBus;
        item def RegulatedPower5V;
        item def RegulatedPower28V;
        item def CoolantFluid;
        item def OpticalLaserBeam;
        item def RFCarrierWave;
        item def TorqueForce;
    }

    // =========================================================================
    // 2. INTERFACES PACKAGE (Port & Interface Definitions)
    // =========================================================================
    package Interfaces {
        private import Types::*;

        port def PowerPort {
            in item powerIn : RawPowerBus;
            out item powerOut : RawPowerBus;
            attribute voltage : ScalarValue;
        }

        port def RegulatedPowerPort {
            out item v28 : RegulatedPower28V;
            out item v5 : RegulatedPower5V;
        }

        port def CommandTelemetryPort {
            in item cmd : CommandPacket;
            out item tlm : TelemetryFrame;
            attribute linkHealth : LinkStatus;
        }

        port def ScienceDataPort {
            out item scienceData : SciencePayloadData;
            attribute rate : DataRateMbps;
        }

        port def OpticalLinkPort {
            inout item laser : OpticalLaserBeam;
            attribute wavelengthNm : ScalarValue;
        }

        port def RFLinkPort {
            inout item rf : RFCarrierWave;
            attribute frequencyGhz : ScalarValue;
        }

        port def ThermalLoopPort {
            in item coolantIn : CoolantFluid;
            out item coolantOut : CoolantFluid;
            attribute flowTemp : TempK;
        }

        port def MechanicalMountPort {
            inout item torque : TorqueForce;
            attribute loadKg : MassKg;
        }

        interface def PowerBusInterface {
            end supplier : RegulatedPowerPort;
            end consumer : ~RegulatedPowerPort;
        }

        interface def DataBusInterface {
            end src : CommandTelemetryPort;
            end dst : ~CommandTelemetryPort;
        }

        interface def OpticalRelayInterface {
            end tx : OpticalLinkPort;
            end rx : ~OpticalLinkPort;
        }
    }

    // =========================================================================
    // 3. REQUIREMENTS PACKAGE
    // =========================================================================
    package Requirements {
        private import Types::*;

        requirement def MissionMassReq {
            attribute actualMass : MassKg;
            attribute maxMass : MassKg;
            doc /* Total flight segment mass shall not exceed allocated launch mass budget. */
        }

        requirement def PowerMarginReq {
            attribute generatedPower : PowerW;
            attribute consumedPower : PowerW;
            doc /* System shall maintain a positive power margin under worst-case eclipse. */
        }

        requirement def OpticalThroughputReq {
            attribute achievedRate : DataRateMbps;
            attribute minRate : DataRateMbps;
            doc /* Deep space optical link shall sustain minimum downlink throughput. */
        }

        requirement def AutonomyLatencyReq {
            attribute responseMs : ScalarValue;
            doc /* Hazard avoidance loop shall react within bounded real-time latency. */
        }

        requirement def ThermalSurvivalReq {
            attribute internalTemp : TempK;
            doc /* Avionics bay shall remain within operational thermal envelope. */
        }

        requirement missionRequirements {
            requirement massBudget : MissionMassReq;
            requirement powerMargin : PowerMarginReq;
            requirement opticalRate : OpticalThroughputReq;
            requirement navLatency : AutonomyLatencyReq;
            requirement thermalEnv : ThermalSurvivalReq;
        }
    }

    // =========================================================================
    // 4. ANALYSIS PACKAGE (Calculations & Constraints)
    // =========================================================================
    package Analysis {
        private import Types::*;

        calc def TotalMassCalc {
            in m1 : MassKg;
            in m2 : MassKg;
            in m3 : MassKg;
            return total : MassKg;
        }

        calc def PowerBalanceCalc {
            in supply : PowerW;
            in load : PowerW;
            return margin : PowerW;
        }

        constraint def MassLimitConstraint {
            in currentMass : MassKg;
            in limitMass : MassKg;
        }

        constraint def ThermalRangeConstraint {
            in currentTemp : TempK;
            in minTemp : TempK;
            in maxTemp : TempK;
        }
    }

    // =========================================================================
    // 5. ARCHITECTURE PACKAGE (Hardware Definitions & System Assembly)
    // =========================================================================
    package Architecture {
        private import Types::*;
        private import Interfaces::*;

        package Definitions {
            private import Types::*;
            private import Interfaces::*;

        // --- Base & Component Definitions ---
        part def PhysicalComponent {
            attribute mass : MassKg;
            attribute partNumber : ScalarValue;
            port mount : MechanicalMountPort;
        }

        part def ElectronicUnit :> PhysicalComponent {
            attribute powerDraw : PowerW;
            attribute temp : TempK;
            attribute operatingMode : PowerLevel;
            port pwrIn : ~RegulatedPowerPort;
            port dataBus : CommandTelemetryPort;
            port thermal : ThermalLoopPort;
        }

        part def FlightComputerUnit :> ElectronicUnit {
            attribute cpuLoadPct : ScalarValue;
            attribute ramUsageMb : ScalarValue;
            part cpuCore0 : ProcessorCore;
            part cpuCore1 : ProcessorCore;
            part eccMemory : MemoryBank;
            part nvStorage : SolidStateDrive;
        }

        part def ProcessorCore :> ElectronicUnit {
            attribute clockMhz : ScalarValue;
        }

        part def MemoryBank :> ElectronicUnit {
            attribute capacityGb : ScalarValue;
        }

        part def SolidStateDrive :> ElectronicUnit {
            attribute storageTb : ScalarValue;
        }

        part def PowerDistributionUnit :> ElectronicUnit {
            port rawIn : PowerPort;
            port railA : RegulatedPowerPort;
            port railB : RegulatedPowerPort;
            port railC : RegulatedPowerPort;
            port railD : RegulatedPowerPort;
        }

        part def SolarArray :> PhysicalComponent {
            attribute efficiencyPct : ScalarValue;
            port powerOut : PowerPort;
        }

        part def BatteryPack :> PhysicalComponent {
            attribute chargePct : ScalarValue;
            port bus : PowerPort;
            port thermal : ThermalLoopPort;
        }

        part def OpticalTransceiver :> ElectronicUnit {
            port optical : OpticalLinkPort;
            port scienceIn : ~ScienceDataPort;
            part laserDiode : PhysicalComponent;
            part gimbalActuator : ActuatorUnit;
            part detectorArray : SensorUnit;
        }

        part def RFTransponder :> ElectronicUnit {
            port rf : RFLinkPort;
            part amplifier : PhysicalComponent;
            part antennaFeed : PhysicalComponent;
        }

        part def SensorUnit :> ElectronicUnit {
            port scienceOut : ScienceDataPort;
            attribute sampleRateHz : ScalarValue;
        }

        part def LidarSensor :> SensorUnit;
        part def StereoCamera :> SensorUnit;
        part def Spectrometer :> SensorUnit;
        part def IMUSensor :> SensorUnit;

        part def ActuatorUnit :> ElectronicUnit {
            attribute maxTorqueNm : ScalarValue;
            port driveOut : MechanicalMountPort;
        }

        part def DriveMotor :> ActuatorUnit;
        part def SteerServo :> ActuatorUnit;
        part def ArmJoint :> ActuatorUnit;

        part def ThermalPump :> ElectronicUnit {
            port loopPrimary : ThermalLoopPort;
            port loopSecondary : ThermalLoopPort;
        }

        part def RadiatorPanel :> PhysicalComponent {
            port thermalIn : ~ThermalLoopPort;
        }

        // --- Composite Segment Definitions ---
        part def GroundControlStation {
            port rfLink : RFLinkPort;
            port opticalReceiver : OpticalLinkPort;
            part missionOps : FlightComputerUnit;
            part scienceArchive : SolidStateDrive;
            part antennaDish : RFTransponder;
            part opticalDome : OpticalTransceiver;

            connect antennaDish.rf to rfLink;
            connect opticalDome.optical to opticalReceiver;
            connect missionOps.dataBus to antennaDish.dataBus;
            connect missionOps.dataBus to opticalDome.dataBus;
            connect opticalDome.scienceIn to scienceArchive.dataBus;
        }

        part def RelayOrbiter {
            port groundOptical : OpticalLinkPort;
            port groundRF : RFLinkPort;
            port roverOptical : OpticalLinkPort;
            port roverRF : RFLinkPort;

            part obcPrimary : FlightComputerUnit;
            part obcRedundant : FlightComputerUnit;
            part pdu : PowerDistributionUnit;
            part solarWingPort : SolarArray;
            part solarWingStbd : SolarArray;
            part batteryA : BatteryPack;
            part batteryB : BatteryPack;
            part commsGroundOpt : OpticalTransceiver;
            part commsRoverOpt : OpticalTransceiver;
            part commsGroundRF : RFTransponder;
            part commsRoverRF : RFTransponder;
            part thermalPump : ThermalPump;
            part radiator : RadiatorPanel;

            connect solarWingPort.powerOut to pdu.rawIn;
            connect solarWingStbd.powerOut to pdu.rawIn;
            connect batteryA.bus to pdu.rawIn;
            connect batteryB.bus to pdu.rawIn;
            connect pdu.railA to obcPrimary.pwrIn;
            connect pdu.railA to obcRedundant.pwrIn;
            connect pdu.railB to commsGroundOpt.pwrIn;
            connect pdu.railB to commsRoverOpt.pwrIn;
            connect pdu.railC to commsGroundRF.pwrIn;
            connect pdu.railC to commsRoverRF.pwrIn;
            connect pdu.railD to thermalPump.pwrIn;

            connect obcPrimary.dataBus to obcRedundant.dataBus;
            connect obcPrimary.dataBus to commsGroundOpt.dataBus;
            connect obcPrimary.dataBus to commsRoverOpt.dataBus;
            connect obcPrimary.dataBus to commsGroundRF.dataBus;
            connect obcPrimary.dataBus to commsRoverRF.dataBus;
            connect commsRoverOpt.scienceIn to commsGroundOpt.scienceIn;

            connect thermalPump.loopPrimary to obcPrimary.thermal;
            connect thermalPump.loopPrimary to obcRedundant.thermal;
            connect thermalPump.loopPrimary to commsGroundOpt.thermal;
            connect thermalPump.loopPrimary to commsRoverOpt.thermal;
            connect thermalPump.loopSecondary to batteryA.thermal;
            connect thermalPump.loopSecondary to batteryB.thermal;
            connect thermalPump.loopSecondary to radiator.thermalIn;

            connect commsGroundOpt.optical to groundOptical;
            connect commsGroundRF.rf to groundRF;
            connect commsRoverOpt.optical to roverOptical;
            connect commsRoverRF.rf to roverRF;
        }

        part def MobilityChassis {
            part wheelFL : DriveMotor;
            part wheelFR : DriveMotor;
            part wheelRL : DriveMotor;
            part wheelRR : DriveMotor;
            part steerFL : SteerServo;
            part steerFR : SteerServo;
            part steerRL : SteerServo;
            part steerRR : SteerServo;
            port suspensionMount : MechanicalMountPort;

            connect wheelFL.driveOut to suspensionMount;
            connect wheelFR.driveOut to suspensionMount;
            connect wheelRL.driveOut to suspensionMount;
            connect wheelRR.driveOut to suspensionMount;
            connect steerFL.driveOut to wheelFL.mount;
            connect steerFR.driveOut to wheelFR.mount;
            connect steerRL.driveOut to wheelRL.mount;
            connect steerRR.driveOut to wheelRR.mount;
        }

        part def ScienceArmAssembly {
            part shoulderPitch : ArmJoint;
            part shoulderYaw : ArmJoint;
            part elbowPitch : ArmJoint;
            part wristRoll : ArmJoint;
            part spectrometer : Spectrometer;
            part macroCam : StereoCamera;

            connect shoulderPitch.driveOut to shoulderYaw.mount;
            connect shoulderYaw.driveOut to elbowPitch.mount;
            connect elbowPitch.driveOut to wristRoll.mount;
            connect wristRoll.driveOut to spectrometer.mount;
            connect wristRoll.driveOut to macroCam.mount;
        }

        part def AutonomousRover {
            port orbiterOptical : OpticalLinkPort;
            port orbiterRF : RFLinkPort;

            part navComputer : FlightComputerUnit;
            part scienceComputer : FlightComputerUnit;
            part pdu : PowerDistributionUnit;
            part rtgPowerSource : SolarArray;
            part mainBattery : BatteryPack;
            part opticalTx : OpticalTransceiver;
            part rfBackup : RFTransponder;
            part lidarFront : LidarSensor;
            part navCamLeft : StereoCamera;
            part navCamRight : StereoCamera;
            part imu : IMUSensor;
            part chassis : MobilityChassis;
            part arm : ScienceArmAssembly;
            part thermalPump : ThermalPump;
            part radiator : RadiatorPanel;

            connect rtgPowerSource.powerOut to pdu.rawIn;
            connect mainBattery.bus to pdu.rawIn;
            connect pdu.railA to navComputer.pwrIn;
            connect pdu.railA to scienceComputer.pwrIn;
            connect pdu.railB to opticalTx.pwrIn;
            connect pdu.railB to rfBackup.pwrIn;
            connect pdu.railC to lidarFront.pwrIn;
            connect pdu.railC to navCamLeft.pwrIn;
            connect pdu.railC to navCamRight.pwrIn;
            connect pdu.railC to imu.pwrIn;
            connect pdu.railD to thermalPump.pwrIn;

            connect navComputer.dataBus to scienceComputer.dataBus;
            connect navComputer.dataBus to opticalTx.dataBus;
            connect navComputer.dataBus to rfBackup.dataBus;
            connect navComputer.dataBus to lidarFront.dataBus;
            connect navComputer.dataBus to navCamLeft.dataBus;
            connect navComputer.dataBus to navCamRight.dataBus;
            connect navComputer.dataBus to imu.dataBus;

            flow of SciencePayloadData from lidarFront.scienceOut to navComputer.dataBus;
            flow of SciencePayloadData from navCamLeft.scienceOut to navComputer.dataBus;
            flow of SciencePayloadData from navCamRight.scienceOut to navComputer.dataBus;
            flow of SciencePayloadData from arm.spectrometer.scienceOut to scienceComputer.dataBus;
            flow of SciencePayloadData from arm.macroCam.scienceOut to scienceComputer.dataBus;
            flow of SciencePayloadData from scienceComputer.dataBus to opticalTx.scienceIn;

            connect thermalPump.loopPrimary to navComputer.thermal;
            connect thermalPump.loopPrimary to scienceComputer.thermal;
            connect thermalPump.loopPrimary to opticalTx.thermal;
            connect thermalPump.loopSecondary to mainBattery.thermal;
            connect thermalPump.loopSecondary to radiator.thermalIn;

            connect opticalTx.optical to orbiterOptical;
            connect rfBackup.rf to orbiterRF;
        }
        }

        package Assembly {
            private import Definitions::*;

            // --- Top-Level System Assembly ---
            part deepSpaceMission {
            part ground : GroundControlStation;
            part orbiter : RelayOrbiter;
            part rover : AutonomousRover;

            interface groundToOrbiterOpt : OpticalRelayInterface
                connect ground.opticalReceiver to orbiter.groundOptical;

            interface orbiterToRoverOpt : OpticalRelayInterface
                connect orbiter.roverOptical to rover.orbiterOptical;

            connect ground.rfLink to orbiter.groundRF;
            connect orbiter.roverRF to rover.orbiterRF;

            flow of CommandPacket from ground.missionOps.dataBus to orbiter.obcPrimary.dataBus;
            flow of CommandPacket from orbiter.obcPrimary.dataBus to rover.navComputer.dataBus;
            flow of TelemetryFrame from rover.navComputer.dataBus to orbiter.obcPrimary.dataBus;
            flow of TelemetryFrame from orbiter.obcPrimary.dataBus to ground.missionOps.dataBus;
        }
        }
    }

    // =========================================================================
    // 6. BEHAVIOR PACKAGE (Actions & State Machines)
    // =========================================================================
    package Behavior {
        private import Types::*;

        action def InitializeHardware {
            out item healthData : TelemetryFrame;
        }

        action def ScanTerrain {
            out item mapData : SciencePayloadData;
        }

        action def ComputePath {
            in item mapData : SciencePayloadData;
            out item driveCmd : CommandPacket;
        }

        action def ActuateWheels {
            in item driveCmd : CommandPacket;
        }

        action def DeployScienceArm {
            in item targetCmd : CommandPacket;
            out item sampleData : SciencePayloadData;
        }

        action def CompressAndBuffer {
            in item rawData : SciencePayloadData;
            out item compressed : SciencePayloadData;
        }

        action def DownlinkStream {
            in item packet : SciencePayloadData;
            out item ack : CommandPacket;
        }

        action def HandleAnomaly {
            in item faultInfo : TelemetryFrame;
            out item recoveryCmd : CommandPacket;
        }

        action executeMission {
            action init : InitializeHardware;
            fork missionFork;
            join missionJoin;

            action planRoute {
                action scan : ScanTerrain;
                action compute : ComputePath;
                action drive : ActuateWheels;
                decide pathCheck;

                first start then scan;
                first scan then compute;
                first compute then drive;
                first drive then pathCheck;
                first pathCheck if true then scan;
                first pathCheck if false then done;

                flow from scan.mapData to compute.mapData;
                flow from compute.driveCmd to drive.driveCmd;
            }

            action acquireScience {
                action deploy : DeployScienceArm;
                action compress : CompressAndBuffer;

                first start then deploy;
                first deploy then compress;
                first compress then done;

                flow from deploy.sampleData to compress.rawData;
            }

            action relayData {
                action tx : DownlinkStream;
                action retry : HandleAnomaly;
                decide ackCheck;

                first start then tx;
                first tx then ackCheck;
                first ackCheck if true then done;
                first ackCheck if false then retry;
                first retry then done;
            }

            action archiveData {
                action store : CompressAndBuffer;

                first start then store;
                first store then done;
            }

            first start then init;
            first init then missionFork;

            first missionFork then planRoute;
            first missionFork then acquireScience;
            first missionFork then relayData;
            first missionFork then archiveData;

            first planRoute then missionJoin;
            first acquireScience then missionJoin;
            first relayData then missionJoin;
            first archiveData then missionJoin;

            first missionJoin then done;
        }

        state def RoverLifecycle {
            entry; then Off;

            state Off;
            state Booting;
            state Operational parallel {
                state MobilityRegion {
                    entry; then Idle;
                    state Idle;
                    state Navigating;
                    state HazardRecovery;

                    transition t1 first Idle then Navigating;
                    transition t2 first Navigating then HazardRecovery;
                    transition t3 first HazardRecovery then Navigating;
                    transition t4 first Navigating then Idle;
                }
                state CommsRegion {
                    entry; then Searching;
                    state Searching;
                    state OpticalLocked;
                    state RFFallback;

                    transition c1 first Searching then OpticalLocked;
                    transition c2 first OpticalLocked then RFFallback;
                    transition c3 first RFFallback then OpticalLocked;
                    transition c4 first RFFallback then Searching;
                }
                state ScienceRegion {
                    entry; then Stowed;
                    state Stowed;
                    state Deploying;
                    state Sampling;
                    state Compressing;

                    transition s1 first Stowed then Deploying;
                    transition s2 first Deploying then Sampling;
                    transition s3 first Sampling then Compressing;
                    transition s4 first Compressing then Stowed;
                }
            }
            state SafeMode;

            transition powerOn first Off then Booting;
            transition bootOk first Booting then Operational;
            transition faultTrip first Operational then SafeMode;
            transition recover first SafeMode then Booting;
        }
    }

    // =========================================================================
    // 7. VERIFICATION & ALLOCATION PACKAGE (Cross-Cutting Relationships)
    // =========================================================================
    package Verification {
        private import Architecture::Definitions::*;
        private import Architecture::Assembly::*;
        private import Behavior::*;
        private import Requirements::*;

        // Functional-to-physical allocations
        allocate executeMission to Architecture::Assembly::deepSpaceMission;
        allocate executeMission.planRoute to Architecture::Assembly::deepSpaceMission.rover.navComputer;
        allocate executeMission.acquireScience to Architecture::Assembly::deepSpaceMission.rover.arm;
        allocate executeMission.relayData to Architecture::Assembly::deepSpaceMission.orbiter;
        allocate executeMission.archiveData to Architecture::Assembly::deepSpaceMission.ground.scienceArchive;

        // Requirement satisfaction bindings
        satisfy missionRequirements.massBudget by Architecture::Assembly::deepSpaceMission;
        satisfy missionRequirements.powerMargin by Architecture::Assembly::deepSpaceMission.orbiter.pdu;
        satisfy missionRequirements.opticalRate by Architecture::Assembly::deepSpaceMission.orbiter.commsGroundOpt;
        satisfy missionRequirements.navLatency by Architecture::Assembly::deepSpaceMission.rover.navComputer;
        satisfy missionRequirements.thermalEnv by Architecture::Assembly::deepSpaceMission.rover.thermalPump;

        // Verification definitions
        verification def MassRollupTest {
            subject testVehicle;
            objective { verify missionRequirements.massBudget; }
        }

        verification def ThermalVacuumTest {
            subject testVehicle;
            objective { verify missionRequirements.thermalEnv; }
        }

        verification def OpticalLinkBenchTest {
            subject testTransceiver;
            objective { verify missionRequirements.opticalRate; }
        }
    }

    // =========================================================================
    // 8. VIEWS PACKAGE (View Definitions & Filtered Views)
    // =========================================================================
    package Views {
        view def StructuralBDDViewDef;
        view def InterconnectionIBDViewDef;
        view def ActionFlowViewDef;
        view def StateMachineViewDef;
        view def RequirementsTraceViewDef;
        view def AllocationMatrixViewDef;

        view systemTaxonomyView : StructuralBDDViewDef {
            doc /* Part definitions and specialization hierarchy across the flight and ground segments. */
            expose Architecture::Definitions::*;
        }

        view interfaceCatalogView : StructuralBDDViewDef {
            doc /* Port definitions, item flows, and interface definitions. */
            expose Interfaces::*;
            expose Types::*;
        }

        view missionContextIBDView : InterconnectionIBDViewDef {
            doc /* Top-level cross-segment interfaces and command/telemetry flows. */
            expose Architecture::Assembly::deepSpaceMission::*;
        }

        view orbiterInternalIBDView : InterconnectionIBDViewDef {
            doc /* RelayOrbiter high fan-out power, data, and thermal wiring. */
            expose Architecture::Definitions::RelayOrbiter::*;
        }

        view roverInternalIBDView : InterconnectionIBDViewDef {
            doc /* AutonomousRover power, command, science flow, and thermal wiring. */
            expose Architecture::Definitions::AutonomousRover::*;
        }

        view roverChassisIBDView : InterconnectionIBDViewDef {
            doc /* Mechanical and actuator wiring inside MobilityChassis and ScienceArmAssembly. */
            expose Architecture::Definitions::MobilityChassis::*;
            expose Architecture::Definitions::ScienceArmAssembly::*;
        }

        view missionActionFlowView : ActionFlowViewDef {
            doc /* Concurrent mission execution action graph with fork, join, and decide nodes. */
            expose Behavior::executeMission::*;
        }

        view roverLifecycleStateView : StateMachineViewDef {
            doc /* RoverLifecycle parallel composite state machine. */
            expose Behavior::RoverLifecycle::*;
        }

        view requirementsAndVerificationView : RequirementsTraceViewDef {
            doc /* Requirements hierarchy, satisfy bindings, and verification objectives. */
            expose Requirements::*;
            expose Verification::*;
        }

        view allocationView : AllocationMatrixViewDef {
            doc /* Functional allocations from Behavior actions to Architecture parts. */
            expose Verification::*;
        }
    }
}
