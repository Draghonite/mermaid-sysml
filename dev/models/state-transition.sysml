package ToasterBehavior {
    state def ToasterOperatingState {
        entry action powerOn;
        do action toast;
        exit action powerOff;

        state off;
        state lowering;
        state toasting;
        state raising;

        transition first off accept StartSignal if temp <= 250.0 then lowering;
        transition first lowering then toasting;
        transition first toasting accept StopSignal then raising;
        transition first raising then off;
    }
}
