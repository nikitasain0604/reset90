package com.nikitasain.reset90;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.widget.RemoteViews;

import java.util.Locale;

/**
 * Home-screen AppWidgetProvider for Reset 90.
 * Reads habit progress from SharedPreferences and updates all active widget instances.
 */
public class Reset90WidgetProvider extends AppWidgetProvider {

    public static final String PREFS_NAME = "Reset90WidgetPrefs";
    public static final String KEY_DAY = "day";
    public static final String KEY_DONE = "done";
    public static final String KEY_TOTAL = "total";
    public static final String KEY_STREAK = "streak";
    public static final String KEY_BLUEPRINT = "blueprint";

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        for (int appWidgetId : appWidgetIds) {
            updateAppWidget(context, appWidgetManager, appWidgetId);
        }
    }

    /**
     * Triggers an immediate refresh of every placed Reset 90 widget instance.
     */
    public static void updateAllWidgets(Context context) {
        AppWidgetManager appWidgetManager = AppWidgetManager.getInstance(context);
        ComponentName componentName = new ComponentName(context, Reset90WidgetProvider.class);
        int[] appWidgetIds = appWidgetManager.getAppWidgetIds(componentName);
        if (appWidgetIds != null && appWidgetIds.length > 0) {
            for (int appWidgetId : appWidgetIds) {
                updateAppWidget(context, appWidgetManager, appWidgetId);
            }
        }
    }

    private static void updateAppWidget(Context context, AppWidgetManager appWidgetManager, int appWidgetId) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        int day = Math.max(1, prefs.getInt(KEY_DAY, 1));
        int done = Math.max(0, prefs.getInt(KEY_DONE, 0));
        int total = Math.max(0, prefs.getInt(KEY_TOTAL, 10));
        int streak = Math.max(0, prefs.getInt(KEY_STREAK, 0));
        String blueprint = prefs.getString(KEY_BLUEPRINT, "");

        String brandText = "RESET 90";
        if (blueprint != null && !blueprint.trim().isEmpty()) {
            brandText = "RESET 90 \u00B7 " + blueprint.trim().toUpperCase(Locale.US);
        }

        String dayText = String.format(Locale.US, "DAY %02d / 90", day);
        String subtitleText = String.format(Locale.US, "%d/%d habits logged today", done, total);
        String streakText = String.format(Locale.US, "\uD83D\uDD25 %dd STREAK", streak);

        int progress = total > 0 ? Math.min(100, Math.round((done * 100f) / total)) : 0;

        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_reset90);
        views.setTextViewText(R.id.widget_brand, brandText);
        views.setTextViewText(R.id.widget_day, dayText);
        views.setTextViewText(R.id.widget_subtitle, subtitleText);
        views.setTextViewText(R.id.widget_streak, streakText);
        views.setProgressBar(R.id.widget_progress, 100, progress, false);

        Intent launchIntent = new Intent(context, MainActivity.class);
        launchIntent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent pendingIntent = PendingIntent.getActivity(
                context,
                0,
                launchIntent,
                PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT
        );
        views.setOnClickPendingIntent(R.id.widget_root, pendingIntent);

        appWidgetManager.updateAppWidget(appWidgetId, views);
    }
}
