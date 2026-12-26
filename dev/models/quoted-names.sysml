package ToasterNames {
    part def 'Heating-Element' {
        attribute 'max-temp' : Real;
    }

    part def Toaster {
        part heater : 'Heating-Element';
    }
}
