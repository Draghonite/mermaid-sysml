package ToasterViews {
    view def GeneralView;

    view def ToasterStructure :> GeneralView {
        doc /* Structure of the toaster. */
        filter @SysML::PartUsage;
        render asTree;
    }
}
