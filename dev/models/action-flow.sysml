package ToasterBehavior {
    item def Bread {
        attribute slices : Integer;
        attribute thickness : Real;
    }

    item def Toast {
        attribute brownness : BrownLevel;
    }

    enum def BrownLevel {
        light;
        medium;
        dark;
    }

    action def ToastBread {
        in item bread : Bread;
        out item toast : Toast;

        action lowerBread;
        action heatElements;
        action monitorTime;
        action raiseToast;

        first lowerBread then heatElements;
        first heatElements then monitorTime;
        first monitorTime then raiseToast;
    }

    action def CleanToaster {
        action removeTray;
        action emptyTray;
        action replaceTray;

        first removeTray then emptyTray;
        first emptyTray then replaceTray;
    }
}
