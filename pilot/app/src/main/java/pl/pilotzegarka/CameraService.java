package pl.pilotzegarka;

import android.Manifest;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.IBinder;
import org.json.JSONObject;

/**
 * Gotowość aparatu. Android pozwala używać aparatu przy zgaszonym ekranie tylko
 * usłudze włączonej ręcznie w otwartej apce, więc włącza ją właściciel w Pilocie.
 * Sam aparat otwiera się dopiero, gdy apka na zegarku jest otwarta.
 */
public final class CameraService extends Service {
    private static final String CHANNEL = "aparat";
    private static final String STOP = "stop", END_FILM = "koniec";
    private static final int NOTICE = 4, CALL = 5;
    private static final long CALL_EVERY_MS = 60_000;
    static volatile CameraService me;
    private static long called;

    private Camera camera;

    static boolean allowed(Context c, String what) {
        return c.checkSelfPermission(what) == PackageManager.PERMISSION_GRANTED;
    }

    /** Czego brakuje do zdjęć. Bez mikrofonu filmy są nieme. */
    static boolean ready(Context c) {
        return allowed(c, Manifest.permission.CAMERA) && (Build.VERSION.SDK_INT > 28 || allowed(c, Manifest.permission.WRITE_EXTERNAL_STORAGE));
    }

    static void start(Context c) {
        c.startForegroundService(new Intent(c, CameraService.class));
    }

    static void stop(Context c) {
        c.stopService(new Intent(c, CameraService.class));
    }

    /** Pytania apki Aparat z zegarka. */
    static String answer(Context c, JSONObject q) throws Exception {
        String what = q.optString("do");
        if (what.equals("paruj")) return Pair.APARAT.answer(c, q.optString("nr")).toString();
        if (!Pair.APARAT.knows(c, q.optString("klucz"))) return "{\"e\":\"klucz\"}";
        CameraService s = me;
        if (s != null) return s.camera.answer(what, q).toString();
        if (what.equals("klatki")) call(c);
        return "{\"e\":\"aparat\"}";
    }

    /** Zegarek czeka, a aparat jest wyłączony: przypomina powiadomieniem, nie częściej niż co minutę. */
    private static synchronized void call(Context c) {
        long now = System.currentTimeMillis();
        if (now - called < CALL_EVERY_MS) return;
        called = now;
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        nm.createNotificationChannel(new NotificationChannel("parowanie", "Łączenie z zegarkiem", NotificationManager.IMPORTANCE_HIGH));
        nm.notify(CALL, new Notification.Builder(c, "parowanie")
                .setSmallIcon(R.drawable.ic_aparat)
                .setContentTitle("Zegarek czeka na aparat")
                .setContentText("Dotknij i naciśnij „Włącz aparat”.")
                .setContentIntent(open(c))
                .setAutoCancel(true)
                .setTimeoutAfter(120_000)
                .build());
    }

    private static PendingIntent open(Context c) {
        return PendingIntent.getActivity(c, 0, new Intent(c, MainActivity.class), PendingIntent.FLAG_IMMUTABLE);
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int id) {
        String action = intent == null ? STOP : intent.getAction();
        if (END_FILM.equals(action) && camera != null) {
            camera.endFilm();
            return START_NOT_STICKY;
        }
        if (action != null || !ready(this)) {
            stopSelf();
            return START_NOT_STICKY;
        }
        NotificationManager nm = getSystemService(NotificationManager.class);
        nm.createNotificationChannel(new NotificationChannel(CHANNEL, "Aparat dla zegarka", NotificationManager.IMPORTANCE_LOW));
        nm.cancel(CALL);
        try {
            if (Build.VERSION.SDK_INT >= 30) {
                int type = ServiceInfo.FOREGROUND_SERVICE_TYPE_CAMERA;
                if (allowed(this, Manifest.permission.RECORD_AUDIO)) type |= ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE;
                startForeground(NOTICE, notice(false, false), type);
            } else startForeground(NOTICE, notice(false, false));
        } catch (RuntimeException e) {
            // Android nie zgadza się na start z tła
            android.util.Log.w("Pilot", "aparat", e);
            stopSelf();
            return START_NOT_STICKY;
        }
        if (camera == null) camera = new Camera(this, this::show);
        me = this;
        return START_NOT_STICKY;
    }

    private void show(boolean open, boolean film) {
        if (me == this) getSystemService(NotificationManager.class).notify(NOTICE, notice(open, film));
    }

    private Notification notice(boolean open, boolean film) {
        PendingIntent end = PendingIntent.getService(this, film ? 3 : 2, new Intent(this, CameraService.class).setAction(film ? END_FILM : STOP), PendingIntent.FLAG_IMMUTABLE);
        return new Notification.Builder(this, CHANNEL)
                .setSmallIcon(R.drawable.ic_aparat)
                .setContentTitle(film ? "Nagrywa film" : open ? "Zegarek używa aparatu" : "Aparat gotowy dla zegarka")
                .setContentText(film ? "Możesz zgasić ekran, nagrywanie trwa." : open ? null : "Kamera włączy się, gdy otworzysz Aparat na zegarku.")
                .setContentIntent(open(this))
                .addAction(new Notification.Action.Builder(null, film ? "Zakończ film" : "Wyłącz", end).build())
                .setOngoing(true)
                .setOnlyAlertOnce(true)
                .build();
    }

    @Override
    public void onDestroy() {
        me = null;
        if (camera != null) camera.close();
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
