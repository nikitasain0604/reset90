package com.nikitasain.reset90;

import android.os.Bundle;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(Reset90WidgetPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
