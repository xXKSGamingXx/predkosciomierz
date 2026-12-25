package pl.pilotzegarka;

import android.annotation.SuppressLint;
import android.content.Context;
import android.graphics.Color;
import android.graphics.PixelFormat;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.WindowManager;
import android.widget.TextView;

/** Tryb kieszeni: przezroczysta szyba, która przyciemnia telefon i zbiera przypadkowe dotknięcia. */
final class Pocket {
    private static final long HOLD_MS = 1500;
    private static final float DARK = 0.01f;
    private static final long ALONE_MS = 120_000;
    private static final Handler main = new Handler(Looper.getMainLooper());
    private static volatile Pocket now;

    private final WindowManager windows;
    private final TextView cover;
    private final WindowManager.LayoutParams place;
    private final Runnable unlock = this::remove;
    private final Runnable watch = this::checkWatch;
    private final Runnable hideHint = () -> hint(false);

    static boolean on() {
        return now != null;
    }

    static boolean allowed(Context c) {
        return Touch.me != null || Settings.canDrawOverlays(c);
    }

    static boolean toggle(Context c) {
        if (on()) {
            off();
            return true;
        }
        if (!allowed(c)) return false;
        Touch t = Touch.me;
        main.post(() -> {
            if (now == null) now = new Pocket(t != null ? t.context() : c, t != null
                    ? WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY : WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY);
        });
        return true;
    }

    static void off() {
        main.post(() -> {
            if (now != null) now.remove();
        });
    }

    /** Szyba przepuszcza tylko ten jeden gest z zegarka. */
    static void through(Runnable gesture, long ms) {
        main.post(() -> {
            Pocket p = now;
            if (p == null) {
                gesture.run();
                return;
            }
            p.touchable(false);
            main.postDelayed(gesture, 70);
            main.postDelayed(() -> p.touchable(true), 70 + ms + 250);
        });
    }

    @SuppressLint("ClickableViewAccessibility")
    private Pocket(Context c, int type) {
        windows = c.getSystemService(WindowManager.class);
        cover = new TextView(c);
        cover.setGravity(Gravity.CENTER);
        cover.setTextColor(Color.WHITE);
        cover.setTextSize(18);
        cover.setOnTouchListener((x, e) -> {
            int a = e.getActionMasked();
            if (a == MotionEvent.ACTION_DOWN) {
                hint(true);
                main.removeCallbacks(hideHint);
                main.postDelayed(hideHint, 2500);
            }
            if (a == MotionEvent.ACTION_POINTER_DOWN && e.getPointerCount() == 2) main.postDelayed(unlock, HOLD_MS);
            else if (a != MotionEvent.ACTION_MOVE) main.removeCallbacks(unlock);
            return true;
        });
        place = new WindowManager.LayoutParams(WindowManager.LayoutParams.MATCH_PARENT, WindowManager.LayoutParams.MATCH_PARENT, type,
                WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN | WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS,
                PixelFormat.TRANSLUCENT);
        // przyciemnia samo podświetlenie, więc na zegarku obraz zostaje jasny
        place.screenBrightness = DARK;
        if (Build.VERSION.SDK_INT >= 28) place.layoutInDisplayCutoutMode = Build.VERSION.SDK_INT >= 30
                ? WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS : WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
        windows.addView(cover, place);
        main.postDelayed(watch, 5000);
    }

    private void remove() {
        if (now != this) return;
        now = null;
        main.removeCallbacks(unlock);
        main.removeCallbacks(watch);
        main.removeCallbacks(hideHint);
        windows.removeView(cover);
    }

    /** Na czas podpowiedzi ekran robi się jaśniejszy, inaczej nikt by jej nie przeczytał. */
    private void hint(boolean on) {
        if (now != this) return;
        cover.setText(on ? "Tryb kieszeni\n\nPrzytrzymaj dwoma palcami,\nżeby odblokować" : "");
        cover.setBackgroundColor(on ? 0xEB0F0E13 : Color.TRANSPARENT);
        place.screenBrightness = on ? 0.3f : DARK;
        windows.updateViewLayout(cover, place);
    }

    private void touchable(boolean on) {
        if (now != this) return;
        int f = WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE;
        place.flags = on ? place.flags & ~f : place.flags | f;
        windows.updateViewLayout(cover, place);
    }

    /** Zegarek zniknął: telefon nie może zostać zablokowany. */
    private void checkWatch() {
        if (System.currentTimeMillis() - Remote.seen > ALONE_MS) remove();
        else main.postDelayed(watch, 5000);
    }
}
