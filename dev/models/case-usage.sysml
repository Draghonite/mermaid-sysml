package ToasterCases {
    requirement def SafetyRequirements;
    use case def InsertBread;
    calc def PowerConsumption;

    use case makeToast {
        doc /* The user browns a slice. */
        subject toaster : Toaster;
        actor user : User;
        objective browned;
        action lowerBread;
        action raiseToast;
        first lowerBread;
        then raiseToast;
        include use case InsertBread;
    }

    analysis heatStudy {
        subject toaster : Toaster;
        actor bench : User;
        objective heatDistribution;
        calc power : PowerConsumption;
        action measureTemp;
        action recordHeat;
        first measureTemp;
        then recordHeat;
    }

    verification heatTest {
        subject toaster : Toaster;
        actor technician : User;
        objective withinLimit {
            verify SafetyRequirements;
        }
        action probeElement;
        action compareLimit;
        first probeElement;
        then compareLimit;
    }
}
