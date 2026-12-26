package ToasterViews {
    viewpoint def GeneralViewpoint;

    viewpoint def SafetyViewpoint :> GeneralViewpoint {
        doc /* Who cares that the element stays cool. */
        subject toaster : Toaster;
        stakeholder engineer : User;
        require constraint { toaster::maxTemp <= 250.0 }
    }
}
