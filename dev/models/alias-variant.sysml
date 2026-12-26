package ToasterOptions {
    part def Slot;
    part def HeatingElement;
    alias Heat for HeatingElement;

    part heater : HeatingElement;
    alias coil for heater;

    part slot : Slot;
    part breadSlot : Slot :> slot;

    part element : HeatingElement;
    part hotElement : HeatingElement :>> element;

    variation part toasterChoice {
        variant part cheap : HeatingElement;
        variant part deluxe : HeatingElement;
    }
}
