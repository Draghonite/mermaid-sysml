package Toaster {
  part def Appliance {
    part lever;
    port power;
  }
  part def Toaster :> Appliance {
    part :>> lever { attribute travel = 40; }
    port :>> power;
  }

  requirement quiet { doc /* Runs below 40 decibels. */ }
  requirement cool { doc /* Outer walls stay cool. */ }

  part kitchen {
    part toaster : Toaster;
    part shelf;
  }
  allocate kitchen to kitchen.shelf;
  satisfy cool by kitchen;
  not satisfy quiet by kitchen;

  action def MakeToast {
    first start;
    then action order accept request : Order via counter;
    then action count assign tray.slices := tray.slices + 1;
    then action serve send Toast(2) via counter to guest;
    then done;
  }

  state def ToasterStates {
    state idle;
    state heating;
    transition first idle accept press : Press via lever then heating;
    transition first heating accept after 90 [s] then idle;
  }
}
