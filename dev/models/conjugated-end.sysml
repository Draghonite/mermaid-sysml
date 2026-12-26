package ToasterLinks {
    port def SignalPort {
        out command : Real;
    }

    interface def ControlLink {
        end lever : SignalPort;
        end base : ~SignalPort;
    }
}
