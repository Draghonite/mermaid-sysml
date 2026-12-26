package ToasterViews {
    part def CrumbTray;

    #Safety def Hazard {
        doc /* A hazard of the heating element. */
        attribute severity : String;
    }

    dependency Heating from CrumbTray to Hazard;
}
