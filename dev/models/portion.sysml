package ToasterBehavior {
    occurrence def HeatingCycle {
        timeslice warming {
            snapshot start;
        }
        timeslice browning;
        snapshot peak;
        event occurrence started;
    }
}
