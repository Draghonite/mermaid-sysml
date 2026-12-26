package ToasterLimits {
    constraint def WithinLimit {
        in actual : Real;
        in limit : Real;
        actual <= limit
    }

    part def HeatingElement {
        attribute temp : Real;
        assert constraint withinLimit : WithinLimit;
    }
}
