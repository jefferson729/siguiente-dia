package ec.capecons.siguientedia;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.media.AudioAttributes;
import android.media.AudioManager;
import android.media.MediaPlayer;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.os.VibratorManager;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import androidx.core.app.NotificationCompat;
import java.util.Locale;

/**
 * Hace sonar la "llamada" (tono de llamada entrante del teléfono, fuerte y en bucle, con vibración)
 * hasta que se conteste o se cuelgue, y lee el recordatorio en voz alta.
 * Para los avisos normales muestra la notificación y la lee en voz alta.
 */
public class AlarmaService extends Service implements TextToSpeech.OnInitListener {
    static final String INICIAR = "ec.capecons.siguientedia.INICIAR";
    static final String CONTESTAR = "ec.capecons.siguientedia.CONTESTAR";
    static final String COLGAR = "ec.capecons.siguientedia.COLGAR";
    static final String CH_LLAMADA = "llamada_entrante";
    static final String CH_AVISO = "aviso_con_voz";
    static final int ID_LLAMADA = 7001;

    private MediaPlayer mp;
    private Vibrator vib;
    private TextToSpeech tts;
    private boolean ttsListo = false;
    private String pendiente = null;
    private final Handler h = new Handler(Looper.getMainLooper());
    private int volAntes = -1;
    private PowerManager.WakeLock wl;
    private String titulo = "", cuerpo = "", voz = "", voz2 = "", tipo = "";
    private int idAviso = 8000;
    private boolean contestada = false;

    private final Runnable perdida = () -> {
        detenerTimbre();
        NotificationManager nm = getSystemService(NotificationManager.class);
        NotificationCompat.Builder b = new NotificationCompat.Builder(this, CH_AVISO)
                .setSmallIcon(R.drawable.ic_stat_sd)
                .setContentTitle("Llamada perdida de Asistente Next Day")
                .setContentText(titulo)
                .setStyle(new NotificationCompat.BigTextStyle().bigText(titulo + "\n" + cuerpo))
                .setContentIntent(abrirApp())
                .setAutoCancel(true);
        nm.notify(idAviso, b.build());
        terminar();
    };

    @Override
    public IBinder onBind(Intent i) { return null; }

    @Override
    public int onStartCommand(Intent i, int flags, int startId) {
        String a = i == null ? null : i.getAction();
        crearCanales();
        if (INICIAR.equals(a)) {
            titulo = i.getStringExtra("title"); if (titulo == null) titulo = "Recordatorio";
            cuerpo = i.getStringExtra("body"); if (cuerpo == null) cuerpo = "";
            voz = i.getStringExtra("speak"); if (voz == null || voz.isEmpty()) voz = titulo + ". " + cuerpo;
            voz2 = i.getStringExtra("speak2"); if (voz2 == null) voz2 = "";
            tipo = i.getStringExtra("tipo"); if (tipo == null) tipo = "aviso";
            idAviso = 8000 + (i.getIntExtra("id", 0) & 0xfff);
            despertar();
            if ("llamada".equals(tipo)) {
                contestada = false;
                enPrimerPlano(ID_LLAMADA, notificacionLlamada(false));
                sonar();
                abrirPantallaLlamada();
                h.removeCallbacks(perdida);
                h.postDelayed(perdida, 60000);
            } else {
                enPrimerPlano(idAviso, notificacionAviso());
                hablar(voz);
            }
        } else if (CONTESTAR.equals(a)) {
            contestada = true;
            h.removeCallbacks(perdida);
            detenerTimbre();
            NotificationManager nm = getSystemService(NotificationManager.class);
            nm.notify(ID_LLAMADA, notificacionLlamada(true));
            hablar(voz + (voz2.isEmpty() ? "" : " " + voz2));
        } else if (COLGAR.equals(a)) {
            terminar();
        } else {
            stopSelf();
        }
        return START_NOT_STICKY;
    }

    private void enPrimerPlano(int id, Notification n) {
        if (Build.VERSION.SDK_INT >= 29) startForeground(id, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
        else startForeground(id, n);
    }

    private void despertar() {
        try {
            PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
            wl = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "siguientedia:alarma");
            wl.acquire(90 * 1000L);
        } catch (Exception ignored) { }
    }

    private void crearCanales() {
        if (Build.VERSION.SDK_INT < 26) return;
        NotificationManager nm = getSystemService(NotificationManager.class);
        if (nm.getNotificationChannel(CH_LLAMADA) == null) {
            NotificationChannel c = new NotificationChannel(CH_LLAMADA, "Llamadas de recordatorio", NotificationManager.IMPORTANCE_HIGH);
            c.setDescription("Suena como una llamada entrante hasta que contestes o cuelgues");
            c.setSound(null, null);
            c.enableVibration(false);
            c.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
            c.setBypassDnd(true);
            nm.createNotificationChannel(c);
        }
        if (nm.getNotificationChannel(CH_AVISO) == null) {
            NotificationChannel c = new NotificationChannel(CH_AVISO, "Recordatorios con voz", NotificationManager.IMPORTANCE_HIGH);
            c.setDescription("Notificación con sonido y lectura en voz alta");
            c.enableVibration(true);
            c.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
            nm.createNotificationChannel(c);
        }
    }

    private PendingIntent abrirApp() {
        Intent abrir = getPackageManager().getLaunchIntentForPackage(getPackageName());
        return PendingIntent.getActivity(this, 2, abrir, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private PendingIntent accion(String act, int code) {
        Intent i = new Intent(this, AlarmaService.class);
        i.setAction(act);
        return PendingIntent.getService(this, code, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private PendingIntent pantalla() {
        Intent i = new Intent(this, CallActivity.class);
        i.putExtra("title", titulo);
        i.putExtra("body", cuerpo);
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_NO_USER_ACTION);
        return PendingIntent.getActivity(this, 3, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private Notification notificacionLlamada(boolean enCurso) {
        NotificationCompat.Builder b = new NotificationCompat.Builder(this, CH_LLAMADA)
                .setSmallIcon(R.drawable.ic_stat_sd)
                .setContentTitle(enCurso ? "En llamada con Asistente Next Day" : "Asistente Next Day te está llamando")
                .setContentText(titulo)
                .setStyle(new NotificationCompat.BigTextStyle().bigText(titulo + "\n" + cuerpo))
                .setCategory(NotificationCompat.CATEGORY_CALL)
                .setPriority(NotificationCompat.PRIORITY_MAX)
                .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
                .setOngoing(true)
                .setColor(0xFF3B1D2E)
                .setContentIntent(pantalla());
        if (!enCurso) {
            b.setFullScreenIntent(pantalla(), true);
            b.addAction(0, "Contestar", accion(CONTESTAR, 11));
        }
        b.addAction(0, "Colgar", accion(COLGAR, 12));
        return b.build();
    }

    private Notification notificacionAviso() {
        return new NotificationCompat.Builder(this, CH_AVISO)
                .setSmallIcon(R.drawable.ic_stat_sd)
                .setContentTitle(titulo)
                .setContentText(cuerpo)
                .setStyle(new NotificationCompat.BigTextStyle().bigText(cuerpo))
                .setPriority(NotificationCompat.PRIORITY_HIGH)
                .setCategory(NotificationCompat.CATEGORY_REMINDER)
                .setDefaults(NotificationCompat.DEFAULT_ALL)
                .setContentIntent(abrirApp())
                .setAutoCancel(true)
                .build();
    }

    private void abrirPantallaLlamada() {
        try {
            Intent i = new Intent(this, CallActivity.class);
            i.putExtra("title", titulo);
            i.putExtra("body", cuerpo);
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_NO_USER_ACTION);
            startActivity(i);
        } catch (Exception ignored) {
            // En Android 10+ la pantalla aparece por la notificación de pantalla completa.
        }
    }

    private void sonar() {
        AudioAttributes attrs = new AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_ALARM)
                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                .build();
        try {
            AudioManager am = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
            volAntes = am.getStreamVolume(AudioManager.STREAM_ALARM);
            am.setStreamVolume(AudioManager.STREAM_ALARM, am.getStreamMaxVolume(AudioManager.STREAM_ALARM), 0);
        } catch (Exception ignored) { volAntes = -1; }
        Uri tono = RingtoneManager.getActualDefaultRingtoneUri(this, RingtoneManager.TYPE_RINGTONE);
        Uri propio = Uri.parse("android.resource://" + getPackageName() + "/" + R.raw.ring);
        mp = new MediaPlayer();
        boolean ok = false;
        try {
            mp.setAudioAttributes(attrs);
            mp.setDataSource(this, tono != null ? tono : propio);
            mp.setLooping(true);
            mp.prepare();
            ok = true;
        } catch (Exception e) {
            try {
                mp.reset();
                mp.setAudioAttributes(attrs);
                mp.setDataSource(this, propio);
                mp.setLooping(true);
                mp.prepare();
                ok = true;
            } catch (Exception ignored) { }
        }
        if (ok) mp.start();
        try {
            if (Build.VERSION.SDK_INT >= 31) {
                VibratorManager vm = (VibratorManager) getSystemService(Context.VIBRATOR_MANAGER_SERVICE);
                vib = vm.getDefaultVibrator();
            } else {
                vib = (Vibrator) getSystemService(Context.VIBRATOR_SERVICE);
            }
            long[] patron = {0, 1000, 700};
            if (Build.VERSION.SDK_INT >= 26) vib.vibrate(VibrationEffect.createWaveform(patron, 0));
            else vib.vibrate(patron, 0);
        } catch (Exception ignored) { }
    }

    private void detenerTimbre() {
        try { if (mp != null) { mp.stop(); mp.release(); } } catch (Exception ignored) { }
        mp = null;
        try { if (vib != null) vib.cancel(); } catch (Exception ignored) { }
        if (volAntes >= 0) {
            try {
                AudioManager am = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
                am.setStreamVolume(AudioManager.STREAM_ALARM, volAntes, 0);
            } catch (Exception ignored) { }
            volAntes = -1;
        }
    }

    private void hablar(String texto) {
        pendiente = texto;
        if (tts == null) tts = new TextToSpeech(this, this);
        else if (ttsListo) decir();
    }

    @Override
    public void onInit(int status) {
        ttsListo = status == TextToSpeech.SUCCESS;
        if (!ttsListo) { alTerminarDeHablar(); return; }
        int r = tts.setLanguage(new Locale("es", "EC"));
        if (r < 0) r = tts.setLanguage(new Locale("es", "US"));
        if (r < 0) tts.setLanguage(new Locale("es", "ES"));
        tts.setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build());
        tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
            @Override public void onStart(String id) { }
            @Override public void onDone(String id) { h.post(AlarmaService.this::alTerminarDeHablar); }
            @Override public void onError(String id) { h.post(AlarmaService.this::alTerminarDeHablar); }
        });
        decir();
    }

    private void decir() {
        if (pendiente == null || tts == null) return;
        tts.speak(pendiente, TextToSpeech.QUEUE_FLUSH, null, "sd-voz");
        pendiente = null;
    }

    private void alTerminarDeHablar() {
        if ("llamada".equals(tipo)) {
            if (contestada) h.postDelayed(this::terminar, 1500);
        } else {
            if (Build.VERSION.SDK_INT >= 24) stopForeground(STOP_FOREGROUND_DETACH); else stopForeground(false);
            stopSelf();
        }
    }

    private void terminar() {
        h.removeCallbacks(perdida);
        detenerTimbre();
        try { if (tts != null) tts.stop(); } catch (Exception ignored) { }
        sendBroadcast(new Intent(CallActivity.CERRAR).setPackage(getPackageName()));
        if (Build.VERSION.SDK_INT >= 24) stopForeground(STOP_FOREGROUND_REMOVE); else stopForeground(true);
        getSystemService(NotificationManager.class).cancel(ID_LLAMADA);
        stopSelf();
    }

    @Override
    public void onDestroy() {
        h.removeCallbacksAndMessages(null);
        detenerTimbre();
        try { if (tts != null) tts.shutdown(); } catch (Exception ignored) { }
        try { if (wl != null && wl.isHeld()) wl.release(); } catch (Exception ignored) { }
        super.onDestroy();
    }
}
