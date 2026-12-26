package ToasterBehavior {
    action def ToastBread {
        action lowerBread;
        action heatElements;
        action raiseToast;

        first lowerBread;
        then heatElements;
        then raiseToast;
    }

    part def Lever {
        perform ToastBread.lowerBread;
        perform ToastBread.raiseToast;
    }

    part def HeatingElement {
        perform ToastBread.heatElements;
    }
}
