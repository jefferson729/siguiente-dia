package ec.capecons.siguientedia;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Vuelve a programar las alarmas después de reiniciar el teléfono. */
public class BootReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context c, Intent in) {
        Alarmas.programarTodas(c);
    }
}
