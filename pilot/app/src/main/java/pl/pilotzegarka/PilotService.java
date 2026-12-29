package pl.pilotzegarka;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.os.IBinder;
import java.io.IOException;

/** Czeka na pytania z zegarka, dopóki przełącznik w apce jest włączony. */
public final class PilotService extends Service {
    private static final String CHANNEL = "pilot";
    private static final String PREF = "pilot";
    static volatile String problem = "";
    static volatile boolean running;
    static volatile long asked;

    private Server server;
    private Players players;
    private Remote remote;
    private Klima klima;

    static boolean wanted(Context c) {
        return c.getSharedPreferences(PREF, MODE_PRIVATE).getBoolean("on", false);
    }

    static void set(Context c, boolean on) {
        c.getSharedPreferences(PREF, MODE_PRIVATE).edit().putBoolean("on", on).apply();
        Intent i = new Intent(c, PilotService.class);
        if (on) c.startForegroundService(i);
        else c.stopService(i);
    }

    @Override
    public void onCreate() {
        super.onCreate();
        NotificationManager nm = getSystemService(NotificationManager.class);
        NotificationChannel ch = new NotificationChannel(CHANNEL, "Połączenie z zegarkiem", NotificationManager.IMPORTANCE_MIN);
        ch.setShowBadge(false);
        nm.createNotificationChannel(ch);
        startForeground(1, notice("Pilot czeka na zegarek"));
        players = new Players(this);
        remote = new Remote(this);
        klima = new Klima(this, () -> {
            Klima k = Klima.me;
            if (k != null) nm.notify(1, notice(k.vpnOn() ? "Klima: połączony z domem przez VPN" : "Pilot czeka na zegarek"));
        });
        server = new Server(Server.PORT, json -> {
            asked = System.currentTimeMillis();
            org.json.JSONObject q = new org.json.JSONObject(json);
            switch (q.optString("app")) {
                case "ekran":
                    return remote.answer(q);
                case "klima":
                    return klima.answer(q);
                case "aparat":
                    return CameraService.answer(this, q);
                default:
                    return players.answer(json);
            }
        });
        try {
            server.start();
            problem = "";
            running = true;
        } catch (IOException e) {
            problem = "Port " + Server.PORT + " jest zajęty przez inną apkę.";
            server = null;
            stopSelf();
        }
    }

    private Notification notice(String title) {
        return new Notification.Builder(this, CHANNEL)
                .setSmallIcon(R.drawable.ic_stat)
                .setContentTitle(title)
                .setContentIntent(PendingIntent.getActivity(this, 0, new Intent(this, MainActivity.class), PendingIntent.FLAG_IMMUTABLE))
                .setOngoing(true)
                .build();
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int id) {
        return START_STICKY;
    }

    @Override
    public void onDestroy() {
        running = false;
        if (server != null) server.stop();
        if (players != null) players.close();
        if (klima != null) klima.close();
        // bez serwera zegarek i tak nic nie zobaczy
        ScreenService.stop(this);
        CameraService.stop(this);
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
