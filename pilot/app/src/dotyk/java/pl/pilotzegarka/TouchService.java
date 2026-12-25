package pl.pilotzegarka;

import android.accessibilityservice.AccessibilityService;
import android.accessibilityservice.GestureDescription;
import android.content.Context;
import android.graphics.Path;
import android.util.DisplayMetrics;
import android.view.accessibility.AccessibilityEvent;

/** Dotyka ekranu za właściciela. Nie czyta treści ekranu ani zdarzeń innych apek. */
public final class TouchService extends AccessibilityService {
    private final Touch touch = new Touch() {
        @Override
        Context context() {
            return TouchService.this;
        }

        @Override
        void gesture(float[] a, float[] b, long ms) {
            Pocket.through(() -> send(a, b, ms), ms);
        }

        @Override
        boolean back() {
            return performGlobalAction(GLOBAL_ACTION_BACK);
        }
    };

    @Override
    protected void onServiceConnected() {
        Touch.me = touch;
    }

    @Override
    public void onAccessibilityEvent(AccessibilityEvent e) {}

    @Override
    public void onInterrupt() {}

    @Override
    public void onDestroy() {
        Touch.me = null;
        Pocket.off();
        super.onDestroy();
    }

    // punkty 0..1
    private void send(float[] a, float[] b, long ms) {
        DisplayMetrics m = ScreenService.screen(this);
        Path p = new Path();
        p.moveTo(Math.min(m.widthPixels - 1, a[0] * m.widthPixels), Math.min(m.heightPixels - 1, a[1] * m.heightPixels));
        if (a[0] != b[0] || a[1] != b[1]) p.lineTo(Math.min(m.widthPixels - 1, b[0] * m.widthPixels), Math.min(m.heightPixels - 1, b[1] * m.heightPixels));
        dispatchGesture(new GestureDescription.Builder().addStroke(new GestureDescription.StrokeDescription(p, 0, ms)).build(), null, null);
    }
}
