package ToasterWiring {
  part def Plug;
  part def Coil;
  part def Fuse;

  connection def PowerLink {
    end source : Plug;
    end [1..*] ordered part load : Coil;
    attribute current : Real;
  }

  part plug : Plug;
  part coil : Coil;
  part fuse : Fuse;

  connection supply : PowerLink {
    end part source ::> plug;
    end part load ::> coil;
  }

  connection ground {
    end a ::> plug;
    end b ::> coil;
    end c ::> fuse;
  }

  connection spare : PowerLink {
    end part source : Plug;
    end part load : Coil;
  }

  part def Toaster {
    part inlet : Plug;
    part element : Coil;
    connection feed : PowerLink {
      end part source references inlet;
      end part load references element;
    }
  }
}
