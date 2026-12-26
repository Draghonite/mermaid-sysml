package ToasterBrowser {
    part def HeatingElement;
    port def PowerPort;

    part def Toaster {
        port inlet : PowerPort;
        attribute mass : Real;
        part element : HeatingElement {
            port power : PowerPort;
            attribute temperature : Real;
        }
        part tray;
    }

    part spare : HeatingElement;

    view structure {
        expose Toaster;
        expose ToasterBrowser::spare;
        expose PowerPort;
        render asTreeDiagram;
    }
}
