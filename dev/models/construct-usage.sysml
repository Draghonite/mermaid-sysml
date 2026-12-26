package ToasterBehavior {
    item def Crumb;
    item crumb : Crumb;

    occurrence def HeatingCycle;
    occurrence cycle : HeatingCycle;

    individual def ThisToaster;
    individual unit : ThisToaster;

    flow def HeatFlow;
    flow elementHeat : HeatFlow;

    rendering def AsTree;
    rendering tree : AsTree;

    calc def ToastTime;
    calc bake : ToastTime;

    constraint def TempLimit;
    constraint limit : TempLimit;

    concern def Overheat;
    concern hot : Overheat;

    case def Browning;
    case brown : Browning;

    analysis def HeatStudy;
    analysis study : HeatStudy;

    verification def TempCheck;
    verification check : TempCheck;

    use case def MakeToast;
    use case make : MakeToast;

    viewpoint def SafetyViewpoint;
    viewpoint safety : SafetyViewpoint;
}
