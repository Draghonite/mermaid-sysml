package Mount {
  part def Bracket;
  part def Plate;
  connection def Bolted;

  part bracket : Bracket;
  part plate : Plate;
  connect bracket to plate;

  part mount {
    part left : Bracket;
    part right : Bracket;
    part base : Plate {
      part pad;
    }
    connection seat : Bolted connect right to base.pad;
    connection clamp : Bolted connect (left, right, base);
  }
}
