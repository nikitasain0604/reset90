package com.nikitasain.reset90;

import android.content.Context;
import android.content.SharedPreferences;

import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Capacitor bridge plugin allowing the web app to push updated Reset 90 stats
 * to the Android home-screen widget.
 */
@CapacitorPlugin(name = "Reset90Widget")
public class Reset90WidgetPlugin extends Plugin {

    @PluginMethod
    public void updateWidget(PluginCall call) {
        int day = Math.max(1, Math.min(90, call.getInt("day", 1)));
        int total = Math.max(1, Math.min(30, call.getInt("total", 10)));
        int done = Math.max(0, Math.min(total, call.getInt("done", 0)));
        int streak = Math.max(0, Math.min(90, call.getInt("streak", 0)));
        String rawBlueprint = call.getString("blueprint", "");
        String blueprint = rawBlueprint != null ? rawBlueprint.substring(0, Math.min(32, rawBlueprint.length())) : "";

        Context context = getContext();
        SharedPreferences prefs = context.getSharedPreferences(
                Reset90WidgetProvider.PREFS_NAME,
                Context.MODE_PRIVATE
        );
        prefs.edit()
                .putInt(Reset90WidgetProvider.KEY_DAY, day)
                .putInt(Reset90WidgetProvider.KEY_DONE, done)
                .putInt(Reset90WidgetProvider.KEY_TOTAL, total)
                .putInt(Reset90WidgetProvider.KEY_STREAK, streak)
                .putString(Reset90WidgetProvider.KEY_BLUEPRINT, blueprint != null ? blueprint : "")
                .apply();

        Reset90WidgetProvider.updateAllWidgets(context);
        call.resolve();
    }
}
