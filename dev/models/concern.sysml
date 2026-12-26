package ToasterViews {
    concern def GeneralConcern;

    concern def SafetyConcern :> GeneralConcern {
        doc /* The element must stay cool to the touch. */
        subject toaster : Toaster;
        stakeholder engineer : User;
        require constraint { toaster::maxTemp <= 250.0 }
    }
}
