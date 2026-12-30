package ToasterStates {
  state def Lighting;

  state operating {
    entry action powerOn;
    if selfTestPassed then off;
    if not selfTestPassed then fault;
    do send Heartbeat() to panel;
    exit assign powered := false;

    state off;
      accept StartSignal do action latch : Latch then heating;
      accept Unplug then done;

    state heating {
      entry; then warming;
      state warming;
      then state browning;
    }
      accept after 90 [s] then off;
      if tooHot do send Alarm() to panel then fault;

    state fault;
    first fault then done;
  }

  state lamp : Lighting;

  part toaster {
    exhibit operating;
  }
}
