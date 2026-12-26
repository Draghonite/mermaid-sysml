package ToasterTiming {
    part def Lever;
    part def HeatingElement;

    occurrence toasting {
        part lever : Lever {
            event occurrence pressed;
            event occurrence released;
        }
        part element : HeatingElement {
            event occurrence heated;
        }
        message start from lever.pressed to element.heated;
        succession first lever.pressed then lever.released;
    }
}
