package BreakfastRequirements {
  item def Bread;
  item def Toast;
  attribute def Duration;
  port def TrayPort {
    in item bread : Bread;
  }
  port def ServicePort {
    in item bread : Bread;
    out item toast : Toast;
    out port status : ~StatusPort;
  }
  port def StatusPort {
    in ready : Boolean;
  }

  action def Toasting {
    in bread : Bread;
    in attribute time : Duration = 90 [s];
    out toast : Toast [1..2];
  }
  analysis def HeatAnalysis {
    subject unit : Toaster;
    in attribute ambient : Real = 21.0;
    return peak : Real;
  }

  constraint def HeatLimit;
  concern def Safety;
  requirement def TouchSafety {
    subject unit : Toaster;
    attribute limit : Real = 60.0;
    actor cook : Person;
    stakeholder owner : Person;
    frame concern burns : Safety;
    require constraint cool : HeatLimit;
  }
  requirement coolSurface : TouchSafety {
    attribute :>> limit = 55.0;
  }
  requirement evenToast;

  part def Toaster;
  part def Person;
  part toaster : Toaster {
    port tray : TrayPort;
    port feed : ~TrayPort;
    satisfy coolSurface;
    satisfy requirement quickToast : TouchSafety;
  }
  not satisfy BreakfastRequirements::evenToast by toaster;
}
