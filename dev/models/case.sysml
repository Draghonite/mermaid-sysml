package ToasterCases {
    case def ToastSlice {
        doc /* Brown one slice for the user. */
        subject toaster : Toaster;
        actor user : User;
        objective evenBrownness;
    }
}
