package ToasterViews {
    #Safety def Hazard {
        doc /* A hazard of the heating element. */
        attribute severity : String;
    }

    #Safety def Overheat :> Hazard;
}
