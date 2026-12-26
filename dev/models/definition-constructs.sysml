package ToasterObligations {
    item def Bread {
        attribute slices : Integer;
    }

    part def Toaster;

    calc def PowerConsumption {
        in elementPower : Real[2];
        return totalPower : Real;
    }

    analysis def ThermalAnalysis {
        subject toaster : Toaster;
        objective heatDistribution;
        calc powerCalc : PowerConsumption;
    }

    requirement def SafetyRequirements {
        subject toaster : Toaster;
        requirement autoShutoff {
            require constraint { toaster::maxTemp <= 250.0 }
        }
    }

    allocation def FunctionAllocation;

    metadata def Manufacturer {
        attribute company : String;
        attribute model : String;
    }
}
