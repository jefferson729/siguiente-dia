package ec.capecons.siguientedia;

import android.app.Activity;
import android.app.KeyguardManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

/** Pantalla de llamada entrante: aparece aunque el teléfono esté bloqueado. */
public class CallActivity extends Activity {
    static final String CERRAR = "ec.capecons.siguientedia.CERRAR_LLAMADA";
    private TextView estado;
    private Button contestar;

    private final BroadcastReceiver cerrar = new BroadcastReceiver() {
        @Override public void onReceive(Context c, Intent i) { finish(); }
    };

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        if (Build.VERSION.SDK_INT >= 27) {
            setShowWhenLocked(true);
            setTurnScreenOn(true);
            KeyguardManager km = (KeyguardManager) getSystemService(Context.KEYGUARD_SERVICE);
            if (km != null) km.requestDismissKeyguard(this, null);
        } else {
            getWindow().addFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED | WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON | WindowManager.LayoutParams.FLAG_DISMISS_KEYGUARD);
        }
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        getWindow().setStatusBarColor(0xFF3B1D2E);
        float d = getResources().getDisplayMetrics().density;

        LinearLayout raiz = new LinearLayout(this);
        raiz.setOrientation(LinearLayout.VERTICAL);
        raiz.setGravity(Gravity.CENTER_HORIZONTAL);
        raiz.setBackgroundColor(0xFF3B1D2E);
        raiz.setPadding((int) (24 * d), (int) (80 * d), (int) (24 * d), (int) (48 * d));

        TextView app = texto("Asistente Next Day te está llamando", 16, 0xFFF3CDB8, false);
        estado = texto("Llamada entrante", 15, 0xFFF3CDB8, false);
        TextView tit = texto(getIntent().getStringExtra("title"), 32, Color.WHITE, true);
        TextView cue = texto(getIntent().getStringExtra("body"), 18, 0xFFFFE2D4, false);
        tit.setPadding(0, (int) (28 * d), 0, (int) (12 * d));

        LinearLayout botones = new LinearLayout(this);
        botones.setOrientation(LinearLayout.HORIZONTAL);
        botones.setGravity(Gravity.CENTER);
        contestar = boton("Contestar", 0xFF2E9E62, d);
        Button colgar = boton("Colgar", 0xFFC8453A, d);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams((int) (96 * d), (int) (96 * d));
        lp.setMargins((int) (24 * d), 0, (int) (24 * d), 0);
        botones.addView(contestar, lp);
        botones.addView(colgar, new LinearLayout.LayoutParams(lp));

        View espacio = new View(this);
        raiz.addView(app);
        raiz.addView(estado);
        raiz.addView(tit);
        raiz.addView(cue);
        raiz.addView(espacio, new LinearLayout.LayoutParams(1, 0, 1f));
        raiz.addView(botones);
        setContentView(raiz);

        contestar.setOnClickListener(v -> {
            enviar(AlarmaService.CONTESTAR);
            estado.setText("En llamada…");
            contestar.setVisibility(View.GONE);
        });
        colgar.setOnClickListener(v -> {
            enviar(AlarmaService.COLGAR);
            finish();
        });

        IntentFilter f = new IntentFilter(CERRAR);
        if (Build.VERSION.SDK_INT >= 33) registerReceiver(cerrar, f, Context.RECEIVER_NOT_EXPORTED);
        else registerReceiver(cerrar, f);
    }

    private TextView texto(String s, int sp, int color, boolean negrita) {
        TextView t = new TextView(this);
        t.setText(s == null ? "" : s);
        t.setTextSize(sp);
        t.setTextColor(color);
        t.setGravity(Gravity.CENTER);
        if (negrita) t.setTypeface(Typeface.DEFAULT_BOLD);
        return t;
    }

    private Button boton(String s, int color, float d) {
        Button b = new Button(this);
        b.setText(s);
        b.setAllCaps(false);
        b.setTextColor(Color.WHITE);
        b.setTextSize(15);
        GradientDrawable g = new GradientDrawable();
        g.setShape(GradientDrawable.OVAL);
        g.setColor(color);
        b.setBackground(g);
        return b;
    }

    private void enviar(String accion) {
        Intent i = new Intent(this, AlarmaService.class);
        i.setAction(accion);
        try { startService(i); } catch (Exception ignored) { }
    }

    @Override
    protected void onDestroy() {
        try { unregisterReceiver(cerrar); } catch (Exception ignored) { }
        super.onDestroy();
    }
}
