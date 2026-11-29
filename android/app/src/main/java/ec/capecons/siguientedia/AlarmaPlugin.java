package ec.capecons.siguientedia;

import android.app.NotificationManager;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import org.json.JSONObject;

@CapacitorPlugin(name = "Alarma")
public class AlarmaPlugin extends Plugin {

    @PluginMethod
    public void programar(PluginCall call) {
        try {
            JSArray items = call.getArray("items");
            Alarmas.cancelarTodas(getContext());
            Alarmas.guardar(getContext(), items == null ? "[]" : items.toString());
            Alarmas.programarTodas(getContext());
            call.resolve();
        } catch (Exception e) {
            call.reject(e.getMessage());
        }
    }

    @PluginMethod
    public void prueba(PluginCall call) {
        try {
            JSONObject o = new JSONObject();
            o.put("id", 99999);
            o.put("at", System.currentTimeMillis() + call.getInt("segundos", 60) * 1000L);
            o.put("title", call.getString("title", "Prueba de llamada"));
            o.put("body", call.getString("body", "Si escuchas el timbre, las llamadas funcionan."));
            o.put("tipo", call.getString("tipo", "llamada"));
            o.put("speak", call.getString("speak", "Esta es una prueba de Asistente Next Day. Las llamadas funcionan."));
            o.put("speak2", call.getString("speak2", ""));
            Alarmas.programar(getContext(), o);
            call.resolve();
        } catch (Exception e) {
            call.reject(e.getMessage());
        }
    }

    @PluginMethod
    public void puedePantallaCompleta(PluginCall call) {
        boolean ok = true;
        if (Build.VERSION.SDK_INT >= 34) {
            NotificationManager nm = getContext().getSystemService(NotificationManager.class);
            ok = nm.canUseFullScreenIntent();
        }
        JSObject r = new JSObject();
        r.put("ok", ok);
        call.resolve(r);
    }

    @PluginMethod
    public void abrirPantallaCompleta(PluginCall call) {
        try {
            if (Build.VERSION.SDK_INT >= 34) {
                Intent i = new Intent(Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT, Uri.parse("package:" + getContext().getPackageName()));
                i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                getContext().startActivity(i);
            }
        } catch (Exception ignored) { }
        call.resolve();
    }
}
