package ToasterCalculations {
  calc def ToastEnergy {
    in power : Real;
    in time : Real;
    return energy : Real;
    power * time
  }

  calc def MeanBrownness {
    in slices : Real[1..*];
    attribute total : Real;
    return : Real = total / 2;
  }

  calc def BatchEnergy {
    in batches : Integer;
    calc single : ToastEnergy;
    return : Real;
  }

  calc breakfast : ToastEnergy {
    in power = 900;
    in time = 120;
    return energy;
  }
}
