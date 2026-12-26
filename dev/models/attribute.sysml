package ToasterBehavior {
    attribute def Temperature {
        doc /* A temperature of the heating element. */
        attribute value : Real;
    }

    attribute def ElementTemperature :> Temperature;
}
