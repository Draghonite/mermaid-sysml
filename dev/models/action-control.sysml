package ToasterBehavior {
    action def ToastBread {
        action lower;
        fork split;
        decide hot;
        merge done;
        join paths;
        send crumb to basket;
        accept StartSignal;
        assign temp := 0;
        terminate;
        if temp <= 250.0 { action hold; } else { action pop; }
        while temp <= 250.0 { action hold; }
        for crumb in tray { action clear; }
        action watch loop { assign level := level + 1; } until level >= 3;
        first lower;
        then split;
        then watch;
    }
}
