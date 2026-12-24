package pl.pilotzegarka;

import android.accessibilityservice.AccessibilityService;
import android.accessibilityservice.GestureDescription;
import android.annotation.SuppressLint;
import android.graphics.Color;
import android.graphics.Path;
import android.graphics.PixelFormat;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.util.DisplayMetrics;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.view.WindowManager;
import android.view.accessibility.AccessibilityEvent;
import android.widget.TextView;

/**
 * Dotyka ekranu za właściciela i pilnuje telefonu w kieszeni.
 * Nie czyta treści ekranu ani zdarzeń innych apek.
 */
public final class TouchService extends AccessibilityService {
    private static final long HOLD_MS = 1500;
    private static final float DARK = 0.01f;
    private static final long ALONE_MS = 120_000;
    static volatile TouchService me;

    private final Handler main = new Handler(Looper.getMainLooper());
    private TextView cover;
    private WindowManager.LayoutParams place;
    private final Runnable unlock = this::removeCover;
    private final Runnable watch = this::checkWatch;
    private final Runnable hideHint = () -> hint(false);

    @Override
    protected void onServiceConnected() {
        me = this;
    }

    @Override
    public void onAccessibilityEvent(AccessibilityEvent e) {}

    @Override
    public void onInterrupt() {}

    @Override
    public void onDestroy() {
        me = null;
        removeCover();
        super.onDestroy();
    }

    // ---------- gesty, punkty 0..1 ----------
    void gesture(float[] a, float[] b, long ms) {
        main.post(() -> {
            if (cover == null) {
                send(a, b, ms);
                return;
            }
            // blokada kieszeni przepuszcza tylko ten jeden gest
            touchable(false);
            main.postDelayed(() -> send(a, b, ms), 70);
            main.postDelayed(() -> touchable(true), 70 + ms + 250);
        });
    }

    private void send(float[] a, float[] b, long ms) {
        DisplayMetrics m = ScreenService.screen(this);
        Path p = new Path();
        p.moveTo(Math.min(m.widthPixels - 1, a[0] * m.widthPixels), Math.min(m.heightPixels - 1, a[1] * m.heightPixels));
        if (a[0] != b[0] || a[1] != b[1]) p.lineTo(Math.min(m.widthPixels - 1, b[0] * m.widthPixels), Math.min(m.heightPixels - 1, b[1] * m.heightPixels));
        dispatchGesture(new GestureDescription.Builder().addStroke(new GestureDescription.StrokeDescription(p, 0, ms)).build(), null, null);
    }

    // ---------- kieszeń ----------
    static boolean pocket() {
        TouchService t = me;
        return t != null && t.cover != null;
    }

    void setPocket(boolean on) {
        main.post(on ? this::addCover : this::removeCover);
    }

    static void pocketOff() {
        TouchService t = me;
        if (t != null) t.setPocket(false);
    }

    @SuppressLint("ClickableViewAccessibility")
    private void addCover() {
        if (cover != null) return;
        TextView v = new TextView(this);
        v.setGravity(Gravity.CENTER);
        v.setTextColor(Color.WHITE);
        v.setTextSize(18);
        v.setOnTouchListener((x, e) -> {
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
        place = new WindowManager.LayoutParams(WindowManager.LayoutParams.MATCH_PARENT, WindowManager.LayoutParams.MATCH_PARENT,
                WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY,
                WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN | WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS,
                PixelFormat.TRANSLUCENT);
        // przyciemnia samo podświetlenie, więc na zegarku obraz zostaje jasny
        place.screenBrightness = DARK;
        if (Build.VERSION.SDK_INT >= 28) place.layoutInDisplayCutoutMode = Build.VERSION.SDK_INT >= 30
                ? WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS : WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
        getSystemService(WindowManager.class).addView(v, place);
        cover = v;
        main.postDelayed(watch, 5000);
    }

    private void removeCover() {
        main.removeCallbacks(unlock);
        main.removeCallbacks(watch);
        main.removeCallbacks(hideHint);
        if (cover == null) return;
        getSystemService(WindowManager.class).removeView(cover);
        cover = null;
    }

    /** Na czas podpowiedzi ekran robi się jaśniejszy, inaczej nikt by jej nie przeczytał. */
    private void hint(boolean on) {
        if (cover == null) return;
        cover.setText(on ? "Tryb kieszeni\n\nPrzytrzymaj dwoma palcami,\nżeby odblokować" : "");
        cover.setBackgroundColor(on ? 0xEB0F0E13 : Color.TRANSPARENT);
        place.screenBrightness = on ? 0.3f : DARK;
        getSystemService(WindowManager.class).updateViewLayout(cover, place);
    }

    private void touchable(boolean on) {
        if (cover == null) return;
        int f = WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE;
        place.flags = on ? place.flags & ~f : place.flags | f;
        getSystemService(WindowManager.class).updateViewLayout(cover, place);
    }

    /** Zegarek zniknął: telefon nie może zostać zablokowany. */
    private void checkWatch() {
        if (System.currentTimeMillis() - Remote.seen > ALONE_MS) removeCover();
        else main.postDelayed(watch, 5000);
    }
}
