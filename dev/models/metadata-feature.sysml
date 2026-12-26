package ToasterViews {
    metadata def Safety {
        attribute severity : String;
    }
    part def CrumbTray;
    part def HeatingElement;
    metadata hazard : Safety about CrumbTray {
        severity = "high";
    }
    @Safety about HeatingElement;
}
