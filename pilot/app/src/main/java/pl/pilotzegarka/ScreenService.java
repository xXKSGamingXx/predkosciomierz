package pl.pilotzegarka;

import android.app.Activity;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.graphics.PixelFormat;
import android.hardware.display.DisplayManager;
import android.hardware.display.VirtualDisplay;
import android.media.Image;
import android.media.ImageReader;
import android.media.projection.MediaProjection;
import android.media.projection.MediaProjectionManager;
import android.os.Build;
import android.os.Handler;
import android.os.HandlerThread;
import android.os.IBinder;
import android.os.PowerManager;
import android.os.SystemClock;
import android.util.DisplayMetrics;
import android.view.Display;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Podgląd ekranu dla zegarka. Działa od zgody w systemowym oknie do wyłączenia.
 * Klatki powstają tylko wtedy, gdy zegarek o nie prosi i gdy coś się zmieniło.
 */
public final class ScreenService extends Service {
    private static final String CHANNEL = "ekran";
    private static final String STOP = "stop";
    private static final int SHORT_SIDE = 360;
    private static final int[] PIXELS = {14_000, 22_000, 36_000};
    static volatile ScreenService me;

    private final Picture picture = new Picture();
    private final Feed feed = new Feed(700);
    private HandlerThread thread;
    private Handler worker;
    private MediaProjection projection;
    private VirtualDisplay display;
    private ImageReader reader;
    private PowerManager.WakeLock awake;
    private Image held;
    private boolean fresh, ticking;

    // ustawienia od zegarka i ostatni kadr, chronione przez this
    private int mode, sharp = 1;
    private final float[] area = {0, 0, 1, 1};

    static void start(Context c, int code, Intent data) {
        c.startForegroundService(new Intent(c, ScreenService.class).putExtra("code", code).putExtra("data", data));
    }

    static void stop(Context c) {
        c.stopService(new Intent(c, ScreenService.class));
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int id) {
        if (intent == null || STOP.equals(intent.getAction())) {
            stopSelf();
            return START_NOT_STICKY;
        }
        NotificationManager nm = getSystemService(NotificationManager.class);
        nm.createNotificationChannel(new NotificationChannel(CHANNEL, "Podgląd ekranu", NotificationManager.IMPORTANCE_LOW));
        PendingIntent end = PendingIntent.getService(this, 1, new Intent(this, ScreenService.class).setAction(STOP), PendingIntent.FLAG_IMMUTABLE);
        Notification n = new Notification.Builder(this, CHANNEL)
                .setSmallIcon(R.drawable.ic_stat)
                .setContentTitle("Zegarek może pokazywać ekran")
                .setContentIntent(PendingIntent.getActivity(this, 0, new Intent(this, MainActivity.class), PendingIntent.FLAG_IMMUTABLE))
                .addAction(new Notification.Action.Builder(null, "Wyłącz", end).build())
                .setOngoing(true)
                .build();
        if (Build.VERSION.SDK_INT >= 29) startForeground(2, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION);
        else startForeground(2, n);
        if (projection != null) return START_NOT_STICKY;

        Intent data = Build.VERSION.SDK_INT >= 33 ? intent.getParcelableExtra("data", Intent.class) : intent.getParcelableExtra("data");
        projection = data == null ? null : getSystemService(MediaProjectionManager.class).getMediaProjection(intent.getIntExtra("code", Activity.RESULT_CANCELED), data);
        if (projection == null) {
            stopSelf();
            return START_NOT_STICKY;
        }
        thread = new HandlerThread("pilot-ekran");
        thread.start();
        worker = new Handler(thread.getLooper());
        projection.registerCallback(new MediaProjection.Callback() {
            @Override
            public void onStop() {
                stopSelf();
            }
        }, worker);
        // przyciemniony ekran wystarczy, ale zgaszony kończy podgląd
        awake = getSystemService(PowerManager.class).newWakeLock(PowerManager.SCREEN_DIM_WAKE_LOCK, "pilot:ekran");
        awake.setReferenceCounted(false);
        me = this;
        return START_NOT_STICKY;
    }

    @Override
    public void onDestroy() {
        me = null;
        Pocket.off();
        if (awake != null && awake.isHeld()) awake.release();
        if (worker != null) {
            worker.removeCallbacksAndMessages(null);
            worker.post(() -> {
                if (display != null) display.release();
                dropReader();
                if (projection != null) projection.stop();
                thread.quitSafely();
            });
        }
        feed.close();
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    // ---------- odpowiedź dla zegarka ----------
    /** Wszystkie klatki od poprzedniego pytania. Na pierwszą chwilę czeka. */
    JSONObject frames(JSONObject q) throws JSONException, InterruptedException {
        if (!getSystemService(PowerManager.class).isInteractive()) return new JSONObject().put("e", "zgaszony");
        awake.acquire(15_000);
        synchronized (this) {
            int m = Math.max(0, Math.min(2, q.optInt("tryb"))), s = Math.max(0, Math.min(2, q.optInt("ostr", 1)));
            boolean changed = m != mode || s != sharp || q.optInt("nowy") == 1;
            mode = m;
            sharp = s;
            changed = feed.open(changed);
            if (changed) fresh = true;
            if (!ticking || changed) {
                ticking = true;
                worker.removeCallbacks(tick);
                worker.post(tick);
            }
        }
        JSONObject r = feed.take(new JSONObject());
        return me == this ? r : new JSONObject().put("e", "zgoda");
    }

    double fps() {
        return feed.fps();
    }

    /** Punkt z obrazka na zegarku (0..1) na ekran telefonu (0..1). */
    synchronized float[] toScreen(double x, double y) {
        return new float[] {
            (float) (area[0] + Math.max(0, Math.min(1, x)) * area[2]), (float) (area[1] + Math.max(0, Math.min(1, y)) * area[3])
        };
    }

    // ---------- praca na wątku podglądu ----------
    private final Runnable tick = new Runnable() {
        @Override
        public void run() {
            long started = SystemClock.elapsedRealtime();
            boolean busy;
            synchronized (ScreenService.this) {
                busy = feed.busy();
                if (!busy) ticking = false;
            }
            if (!busy) {
                if (display != null) display.setSurface(null);
                dropReader();
                return;
            }
            try {
                fit();
                make();
            } catch (RuntimeException e) {
                android.util.Log.w("Pilot", "podgląd", e);
            }
            worker.postDelayed(this, Math.max(5, Math.round(1000 / feed.fps()) - (SystemClock.elapsedRealtime() - started)));
        }
    };

    private void dropReader() {
        if (held != null) held.close();
        held = null;
        if (reader != null) reader.close();
        reader = null;
    }

    static DisplayMetrics screen(Context c) {
        DisplayMetrics m = new DisplayMetrics();
        c.getSystemService(DisplayManager.class).getDisplay(Display.DEFAULT_DISPLAY).getRealMetrics(m);
        return m;
    }

    /** Wielkość podglądu nadąża za obrotem telefonu. */
    private void fit() {
        DisplayMetrics m = screen(this);
        double k = SHORT_SIDE / (double) Math.min(m.widthPixels, m.heightPixels);
        int w = (int) Math.round(m.widthPixels * k) & ~1, h = (int) Math.round(m.heightPixels * k) & ~1;
        if (reader != null && reader.getWidth() == w && reader.getHeight() == h) return;
        if (display != null) display.setSurface(null);
        dropReader();
        reader = ImageReader.newInstance(w, h, PixelFormat.RGBA_8888, 3);
        reader.setOnImageAvailableListener(r -> {
            Image i = r.acquireLatestImage();
            if (i == null) return;
            if (held != null) held.close();
            held = i;
            synchronized (this) {
                fresh = true;
            }
        }, worker);
        if (display == null) {
            display = projection.createVirtualDisplay("Pilot", w, h, 160, DisplayManager.VIRTUAL_DISPLAY_FLAG_AUTO_MIRROR, reader.getSurface(), null, worker);
        } else {
            display.resize(w, h, 160);
            display.setSurface(reader.getSurface());
        }
    }

    private void make() {
        int m, s;
        synchronized (this) {
            if (!fresh || held == null) return;
            fresh = false;
            m = mode;
            s = sharp;
        }
        int w = held.getWidth(), h = held.getHeight();
        int x = 0, y = 0, cw = w, ch = h;
        if (m == 1) {
            cw = ch = Math.min(w, h);
            x = (w - cw) / 2;
            y = (h - ch) / 2;
        } else if (m == 2) {
            // film 16:9: pionowo pod paskiem u góry, poziomo na środku
            if (h > w) {
                ch = w * 9 / 16;
                y = Math.min(h - ch, bar() * h / Math.max(1, screen(this).heightPixels));
            } else {
                cw = Math.min(w, h * 16 / 9);
                x = (w - cw) / 2;
            }
        }
        int[] out = Picture.size(PIXELS[s], cw, ch);
        Image.Plane p = held.getPlanes()[0];
        byte[] data = picture.encode(p.getBuffer(), p.getRowStride(), p.getPixelStride(), x, y, cw, ch, out[0], out[1]);
        synchronized (this) {
            if (m != mode || s != sharp) {
                fresh = true;
                return;
            }
            area[0] = x / (float) w;
            area[1] = y / (float) h;
            area[2] = cw / (float) w;
            area[3] = ch / (float) h;
            feed.put(out[0], out[1], data);
        }
    }

    private int bar() {
        int id = getResources().getIdentifier("status_bar_height", "dimen", "android");
        return id > 0 ? getResources().getDimensionPixelSize(id) : 0;
    }
}
