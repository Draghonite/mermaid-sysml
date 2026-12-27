package ToasterSettings {
    enum def Shade {
        enum light;
        enum dark;
    }

    attribute slotCount : Integer = 2;
    attribute maxPower : PowerValue = 900 [W];
    attribute timing {
        attribute warmUp : Real;
        attribute coolDown : Real;
    }
    enum defaultShade : Shade = Shade::light;

    state def HeatingState;

    part def Toaster {
        attribute shade : Shade;
        state idle;
        state heating : HeatingState;
        ref state mode : HeatingState;
        enum defaultLevel : Shade = Shade::dark;
        exhibit state toasting;
    }

    part kitchenToaster : Toaster {
        attribute serial : String;
        enum chosenShade : Shade = Shade::light;
        state standby;
        state cleaning : HeatingState;
        exhibit state warming;
    }
}
