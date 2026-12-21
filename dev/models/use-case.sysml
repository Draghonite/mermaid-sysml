package ToasterUses {
    use case def MakeToast {
        doc /* The user browns a slice. */
        subject toaster : Toaster;
        actor user : User;
        objective browned;
        include use case InsertBread;
    }

    use case def InsertBread;
}
