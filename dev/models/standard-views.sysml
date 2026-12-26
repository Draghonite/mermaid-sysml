package ToasterSystem {
    part def HeatingElement;

    part def Toaster {
        part heatingElement : HeatingElement;
        port power : PowerPort;
    }

    port def PowerPort {
        in power : Real;
    }

    item def Bread;

    action def ToastBread {
        in item bread : Bread;
        action lowerBread;
        action heatElements;

        first lowerBread;
        then heatElements;
    }

    state def ToasterOperatingState {
        entry action powerOn;
        state off;
        state toasting;

        transition first off then toasting;
    }
}
