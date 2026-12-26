package ToasterLimits {
    constraint def WithinLimit {
        in actual : Real;
        in limit : Real;
        actual <= limit
    }

    constraint def TemperatureLimit :> WithinLimit {
        doc /* Keep the heating element below the limit. */
        in temp : Real;
        temp <= 250.0
    }
}
