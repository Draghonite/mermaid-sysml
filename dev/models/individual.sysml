package ToasterBehavior {
    individual def ThisToaster {
        doc /* The toaster on the bench. */
        attribute serial : String;
    }

    individual def BenchUnit :> ThisToaster;
}
