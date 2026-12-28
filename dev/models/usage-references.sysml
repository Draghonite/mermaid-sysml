package Toasting {
  action toastBread;
  action clearCrumbs;

  part cook { perform toastBread; }
  part def Cleaner { perform clearCrumbs; }

  concern evenBrowning;
  concern safeTouch;
  constraint mainsPower { voltage >= 220.0 }
  constraint surfaceLimit { surfaceTemp <= 60.0 }
  requirement crumbTray;

  requirement coolSurface {
    frame safeTouch;
    assume mainsPower;
    require surfaceLimit;
    require crumbTray;
  }
  viewpoint breakfast {
    frame evenBrowning;
    frame safeTouch;
  }
}
