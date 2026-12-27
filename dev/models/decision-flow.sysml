package ToasterDecisions {
    action def BrownSlice {
        first start;
        then merge again;
        then action checkSlice;
        then decide brown;
            if slice.brownness >= target then raiseToast;
            else heatSlice;
        action heatSlice;
        then again;
        action raiseToast;
        then done;
    }

    use case def ServeToast {
        subject toaster : Toaster;
        actor user : User;

        first start;
        then action insertBread;
        then action toastBread;
        then decide ready;
            if toastBread.finished then collectToast;
            else reportFault;
        action collectToast;
        then done;
        action reportFault;
        then done;

        succession flow of Slice from insertBread.slice to toastBread.slice;
        flow of Toast from toastBread.toast to collectToast.toast;
    }
}
