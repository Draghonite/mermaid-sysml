package Mount {
  part def Bracket;
  part def Plate;
  connection def Bolted;

  part bracket : Bracket;
  part plate : Plate;
  connect bracket to plate;

  part def Shelf {
    part left : Bracket;
    part right : Bracket;
    part board : Plate;
    part cover : Plate;
    connect left to board;
    connection brace : Bolted connect (left, right, board);
  }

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
