package ToasterBehavior {
    part def Lever;
    part def Control;

    part toaster {
        part lever : Lever;
        part control : Control;
        bind lever = control;
    }
}
