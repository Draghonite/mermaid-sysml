package ToasterBehavior {
    occurrence def HeatingCycle {
        doc /* One heating of the elements. */
        attribute duration : Real;
    }

    occurrence def QuickCycle :> HeatingCycle;
}
