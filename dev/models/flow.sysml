package ToasterBehavior {
    flow def HeatFlow {
        doc /* Heat moving into the bread. */
        attribute rate : Real;
    }

    flow def ElementHeat :> HeatFlow;
}
