package ec.capecons.siguientedia;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import org.json.JSONArray;
import org.json.JSONObject;

/** Guarda y programa las alarmas en el sistema (suenan aunque la app esté cerrada). */
public class Alarmas {
    static final String PREF = "alarmas_sd";

    static void guardar(Context c, String json) {
        c.getSharedPreferences(PREF, Context.MODE_PRIVATE).edit().putString("items", json).apply();
    }

    static JSONArray cargar(Context c) {
        try {
            return new JSONArray(c.getSharedPreferences(PREF, Context.MODE_PRIVATE).getString("items", "[]"));
        } catch (Exception e) {
            return new JSONArray();
        }
    }

    static PendingIntent pendiente(Context c, JSONObject o) {
        int id = o.optInt("id");
        Intent i = new Intent(c, AlarmReceiver.class);
        i.setAction("ec.capecons.siguientedia.ALARMA." + id);
        i.putExtra("id", id);
        i.putExtra("title", o.optString("title"));
        i.putExtra("body", o.optString("body"));
        i.putExtra("tipo", o.optString("tipo"));
        i.putExtra("speak", o.optString("speak"));
        i.putExtra("speak2", o.optString("speak2"));
        return PendingIntent.getBroadcast(c, id, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    static void programar(Context c, JSONObject o) {
        long at = o.optLong("at");
        if (at <= System.currentTimeMillis()) return;
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        PendingIntent p = pendiente(c, o);
        boolean exacta = Build.VERSION.SDK_INT < 31 || am.canScheduleExactAlarms();
        try {
            if (exacta && "llamada".equals(o.optString("tipo"))) {
                Intent abrir = c.getPackageManager().getLaunchIntentForPackage(c.getPackageName());
                PendingIntent mostrar = PendingIntent.getActivity(c, 1, abrir, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
                am.setAlarmClock(new AlarmManager.AlarmClockInfo(at, mostrar), p);
            } else if (exacta) {
                am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, p);
            } else {
                am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, p);
            }
        } catch (SecurityException e) {
            am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, p);
        }
    }

    static void programarTodas(Context c) {
        JSONArray a = cargar(c);
        for (int i = 0; i < a.length(); i++) {
            JSONObject o = a.optJSONObject(i);
            if (o != null) programar(c, o);
        }
    }

    static void cancelarTodas(Context c) {
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        JSONArray a = cargar(c);
        for (int i = 0; i < a.length(); i++) {
            JSONObject o = a.optJSONObject(i);
            if (o != null) am.cancel(pendiente(c, o));
        }
    }
}
