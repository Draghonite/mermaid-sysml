package ToasterChecks {
    requirement def SafetyRequirements;

    verification def HeatTest {
        doc /* Confirm the element stays within the limit. */
        subject toaster : Toaster;
        actor technician : User;
        objective withinLimit {
            verify SafetyRequirements;
        }
    }
}
