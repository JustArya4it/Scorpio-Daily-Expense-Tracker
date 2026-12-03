package com.justarya4it.scorpiodailyexpensetracker;

import android.Manifest;
import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.util.Calendar;

/**
 * Native Android local reminder notification plugin for Lend Money due dates.
 */
@CapacitorPlugin(
    name = "ScorpioNotification",
    permissions = {
        @Permission(strings = { Manifest.permission.POST_NOTIFICATIONS }, alias = "notifications")
    }
)
public class ScorpioNotificationPlugin extends Plugin {

    @Override
    public void load() {
        super.load();
        LendReminderReceiver.ensureChannel(getContext());
    }

    @PluginMethod
    public void ensurePermission(PluginCall call) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
            JSObject res = new JSObject();
            res.put("granted", true);
            call.resolve(res);
            return;
        }
        if (getPermissionState("notifications") == PermissionState.GRANTED) {
            JSObject res = new JSObject();
            res.put("granted", true);
            call.resolve(res);
            return;
        }
        requestPermissionForAlias("notifications", call, "onNotificationPermissionResult");
    }

    @PermissionCallback
    private void onNotificationPermissionResult(PluginCall call) {
        if (call == null) return;
        boolean granted = Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU ||
            getPermissionState("notifications") == PermissionState.GRANTED;
        JSObject res = new JSObject();
        res.put("granted", granted);
        call.resolve(res);
    }

    @PluginMethod
    public void scheduleLendReminder(PluginCall call) {
        String idKey = call.getString("id", "");
        String title = call.getString("title", "Lend Money Return Due");
        String body = call.getString("body", "Someone owes you money today.");
        String returnDate = call.getString("returnDate", "");

        if (idKey == null || idKey.trim().isEmpty() || returnDate == null || returnDate.trim().isEmpty()) {
            JSObject res = new JSObject();
            res.put("scheduled", false);
            call.resolve(res);
            return;
        }

        if (
            Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
            getPermissionState("notifications") != PermissionState.GRANTED
        ) {
            // Ask permission now; JS will also retry or inform user
            requestPermissionForAlias("notifications", call, "onSchedulePermissionResult");
            return;
        }

        performSchedule(call, idKey, title, body, returnDate);
    }

    @PermissionCallback
    private void onSchedulePermissionResult(PluginCall call) {
        if (call == null) return;
        if (
            Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
            getPermissionState("notifications") != PermissionState.GRANTED
        ) {
            JSObject res = new JSObject();
            res.put("scheduled", false);
            res.put("permissionDenied", true);
            call.resolve(res);
            return;
        }
        String idKey = call.getString("id", "");
        String title = call.getString("title", "Lend Money Return Due");
        String body = call.getString("body", "Someone owes you money today.");
        String returnDate = call.getString("returnDate", "");
        performSchedule(call, idKey, title, body, returnDate);
    }

    private void performSchedule(PluginCall call, String idKey, String title, String body, String returnDate) {
        try {
            int notifId = Math.abs(idKey.hashCode());
            long triggerAtMillis = computeTriggerMillis(returnDate);

            Intent intent = new Intent(getContext(), LendReminderReceiver.class);
            intent.putExtra(LendReminderReceiver.EXTRA_NOTIF_ID, notifId);
            intent.putExtra(LendReminderReceiver.EXTRA_TITLE, title);
            intent.putExtra(LendReminderReceiver.EXTRA_BODY, body);

            PendingIntent pendingIntent = PendingIntent.getBroadcast(
                getContext(),
                notifId,
                intent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
            );

            AlarmManager alarmManager = (AlarmManager) getContext().getSystemService(Context.ALARM_SERVICE);
            if (alarmManager != null) {
                alarmManager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMillis, pendingIntent);
            }

            JSObject res = new JSObject();
            res.put("scheduled", true);
            res.put("triggerAtMillis", triggerAtMillis);
            call.resolve(res);
        } catch (Exception e) {
            JSObject res = new JSObject();
            res.put("scheduled", false);
            res.put("error", e.getMessage());
            call.resolve(res);
        }
    }

    @PluginMethod
    public void cancelLendReminder(PluginCall call) {
        String idKey = call.getString("id", "");
        if (idKey != null && !idKey.trim().isEmpty()) {
            int notifId = Math.abs(idKey.hashCode());
            Intent intent = new Intent(getContext(), LendReminderReceiver.class);
            PendingIntent pendingIntent = PendingIntent.getBroadcast(
                getContext(),
                notifId,
                intent,
                PendingIntent.FLAG_NO_CREATE | PendingIntent.FLAG_IMMUTABLE
            );
            if (pendingIntent != null) {
                AlarmManager alarmManager = (AlarmManager) getContext().getSystemService(Context.ALARM_SERVICE);
                if (alarmManager != null) {
                    alarmManager.cancel(pendingIntent);
                }
                pendingIntent.cancel();
            }
        }
        JSObject res = new JSObject();
        res.put("cancelled", true);
        call.resolve(res);
    }

    @PluginMethod
    public void showNotification(PluginCall call) {
        String idKey = call.getString("id", String.valueOf(System.currentTimeMillis()));
        String title = call.getString("title", "Scorpio Finance");
        String body = call.getString("body", "");
        int notifId = Math.abs((idKey != null ? idKey : "default").hashCode());
        LendReminderReceiver.showNotificationNow(getContext(), notifId, title, body);
        call.resolve();
    }

    private long computeTriggerMillis(String yyyyMmDd) {
        String[] parts = yyyyMmDd.trim().split("-");
        if (parts.length != 3) {
            return System.currentTimeMillis() + 10000L;
        }
        int year = Integer.parseInt(parts[0]);
        int month = Integer.parseInt(parts[1]) - 1;
        int day = Integer.parseInt(parts[2]);

        Calendar cal = Calendar.getInstance();
        cal.set(Calendar.YEAR, year);
        cal.set(Calendar.MONTH, month);
        cal.set(Calendar.DAY_OF_MONTH, day);
        cal.set(Calendar.HOUR_OF_DAY, 9);
        cal.set(Calendar.MINUTE, 0);
        cal.set(Calendar.SECOND, 0);
        cal.set(Calendar.MILLISECOND, 0);

        long target = cal.getTimeInMillis();
        long now = System.currentTimeMillis();
        // If return date is today (past 9 AM) or already overdue, schedule a prompt notification 10s from now
        if (target <= now) {
            return now + 10000L;
        }
        return target;
    }
}
