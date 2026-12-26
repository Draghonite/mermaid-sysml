package ToasterViews {
    part def CrumbTray;
    part def Slot;
    part def Toaster {
        part tray : MissingTray;
    }

    view def TableView {
        render asElementTable;
    }

    view parts : TableView {
        expose CrumbTray;
        expose Slot;
        render asElementTable;
    }
}
