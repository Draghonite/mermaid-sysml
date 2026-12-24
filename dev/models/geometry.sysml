package ToasterGeometry {
    item def Cuboid;
    item def Rectangle;
    item def CrumbTray :> Cuboid;
    item def Slot :> Rectangle;

    item tray : CrumbTray {
        attribute temperature : Real = 40;
    }

    item slot : Slot {
        attribute temperature : Real = 180;
    }
}
