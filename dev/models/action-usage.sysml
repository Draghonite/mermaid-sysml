package ToasterBehavior {
    item def Crumb;

    action toastCycle {
        action lowerBread {
            out item crumb : Crumb;
        }
        action heatElements {
            in item crumb : Crumb;
        }
        action raiseToast;

        first lowerBread then heatElements;
        first heatElements then raiseToast;

        succession flow of Crumb from lowerBread.crumb to heatElements.crumb;
    }

    part def Lever {
        perform toastCycle.lowerBread;
        perform toastCycle.raiseToast;
    }

    part def HeatingElement {
        perform toastCycle.heatElements;
    }
}
