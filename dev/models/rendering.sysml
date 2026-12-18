package ToasterViews {
    rendering def TreeRendering {
        doc /* Draw the toaster structure as a tree. */
        attribute style : String;
    }

    rendering def AsTree :> TreeRendering;
}
