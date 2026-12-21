package ToasterBehavior {
    part def Toaster {
        exhibit state operating : ToasterOperatingState;
    }

    state def ToasterOperatingState {
        state off;
        state heating parallel {
            entry action heatOn;
            do action toast;
            exit action heatOff;
            state warming;
            state hot : HeatingPhase;
            exhibit state browning;
            transition first warming accept Done if crumb <= 1 do action finish then hot;
        }
        transition first off then heating;
    }
}
