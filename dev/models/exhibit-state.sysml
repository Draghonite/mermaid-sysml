package ToasterBehavior {
    part def Toaster {
        exhibit state toastingCycle {
            entry action powerOn;

            state off;
            state toasting;

            transition first off accept StartSignal then toasting;
            transition first toasting then off;
        }
    }
}
