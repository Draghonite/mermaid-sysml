package ToasterViews {
    part def CrumbTray;
    part def Slot;
    package Heating {
        part def Coil;
    }
    view def ToasterStructure;
    view assembly : ToasterStructure {
        expose CrumbTray;
        expose Heating::*;
        expose Slot::**;
    }
}
