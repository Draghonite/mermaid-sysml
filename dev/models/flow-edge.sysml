package ToasterBehavior {
    part def Slot {
        port outlet;
    }

    part def Basket {
        port inlet;
    }

    flow of Crumb from Slot.outlet to Basket.inlet;
    message crumbMsg of Crumb from Slot to Basket;
    succession flow of Heat from Slot to Basket;
}
