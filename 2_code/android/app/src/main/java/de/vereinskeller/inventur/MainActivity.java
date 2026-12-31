package de.vereinskeller.inventur;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        // Muss vor super.onCreate stehen, sonst kennt die Web-App das Plugin nicht
        registerPlugin(AppUpdatePlugin.class);
        super.onCreate(savedInstanceState);
    }
}

