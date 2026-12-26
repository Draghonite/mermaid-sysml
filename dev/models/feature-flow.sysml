package ToasterBehavior {
    item def Crumb;

    part def Slot {
        port crumbOut;
    }

    part def Basket {
        port crumbIn;
    }

    part toaster {
        part slot : Slot;
        part basket : Basket;
        flow of Crumb from slot.crumbOut to basket.crumbIn;
    }
}
