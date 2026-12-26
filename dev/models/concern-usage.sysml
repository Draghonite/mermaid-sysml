package ToasterViews {
    concern def Overheat;

    concern hot {
        doc /* The element must stay cool to the touch. */
        subject toaster : Toaster;
        stakeholder engineer : User;
        frame Overheat;
        require constraint { toaster::maxTemp <= 250.0 }
    }

    viewpoint safety {
        subject toaster : Toaster;
        stakeholder engineer : User;
        frame Overheat;
        require constraint { toaster::maxTemp <= 250.0 }
    }

    view structure {
        satisfy safety;
    }
}
