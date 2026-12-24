package ToasterGrid {
    part def HeatingElement;
    part def CrumbTray;

    requirement <'R1'> limitHeat;
    requirement <'R2'> catchCrumbs;

    part heater : HeatingElement;
    part tray : CrumbTray;

    satisfy limitHeat by heater;
    satisfy catchCrumbs by tray;

    view def ElementTable {
        render asElementTable;
    }

    view parts : ElementTable {
        expose HeatingElement;
        expose CrumbTray;
        expose heater;
        expose tray;
        expose limitHeat;
        expose catchCrumbs;
        render asElementTable;
    }
}
