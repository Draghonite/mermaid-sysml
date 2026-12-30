package ToasterSafety {
  constraint def BelowLimit {
    in actual : Real;
    in limit : Real;
    actual < limit
  }

  constraint overheated : BelowLimit;

  part def HeatingElement {
    attribute temp : Real;
    assert constraint safeTemp : BelowLimit {
      in actual = temp;
      in limit = 250;
    }
    assert constraint { temp > 0 }
    assert not overheated;
  }

  part toaster {
    part lever {
      assert constraint travel { depth <= 40 }
    }
    assert not constraint stuck : BelowLimit;
  }
}
