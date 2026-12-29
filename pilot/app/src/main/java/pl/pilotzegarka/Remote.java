package pl.pilotzegarka;

import android.content.Context;
import android.content.Intent;
import android.media.AudioManager;
import android.view.KeyEvent;
import org.json.JSONException;
import org.json.JSONObject;

/** Polecenia apki Ekran z zegarka. Działają dopiero po sparowaniu. */
final class Remote {
    static volatile long seen;
    private final Context context;

    Remote(Context c) {
        context = c;
    }

    String answer(JSONObject q) throws JSONException, InterruptedException {
        String what = q.optString("do");
        if (what.equals("paruj")) return Pair.EKRAN.answer(context, q.optString("nr")).toString();
        if (!Pair.EKRAN.knows(context, q.optString("klucz"))) return "{\"e\":\"klucz\"}";
        seen = System.currentTimeMillis();
        ScreenService s = ScreenService.me;
        if (what.equals("klatki")) return s == null ? "{\"e\":\"zgoda\"}" : s.frames(q).toString();
        Touch t = Touch.me;
        if (what.equals("gest")) {
            if (s == null) return "{\"e\":\"zgoda\"}";
            if (t == null && !simple(q)) return "{\"e\":\"dotyk\"}";
            if (t != null) t.gesture(s.toScreen(q.getDouble("x"), q.getDouble("y")), s.toScreen(q.optDouble("x2", q.getDouble("x")), q.optDouble("y2", q.getDouble("y"))),
                    Math.max(40, Math.min(1500, q.optLong("ms", 60))));
        }
        if (what.equals("guzik") && !button(q.optString("co"), t)) return "{\"e\":\"dotyk\"}";
        return new JSONObject().put("ok", 1).put("dotyk", t != null ? 1 : 0).put("zgoda", s != null ? 1 : 0)
                .put("kieszen", Pocket.on() ? 1 : 0).put("fps", s == null ? 0 : Math.round(s.fps() * 10) / 10.0).toString();
    }

    /** Bez dotyku: stuknięcie to pauza, przesunięcie w górę i w dół zmienia film. */
    private boolean simple(JSONObject q) throws JSONException {
        double x = q.getDouble("x"), y = q.getDouble("y"), dx = q.optDouble("x2", x) - x, dy = q.optDouble("y2", y) - y;
        if (Math.abs(dx) > Math.abs(dy)) return false;
        media(dy == 0 ? KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE : dy < 0 ? KeyEvent.KEYCODE_MEDIA_NEXT : KeyEvent.KEYCODE_MEDIA_PREVIOUS);
        return true;
    }

    private void media(int key) {
        AudioManager audio = context.getSystemService(AudioManager.class);
        audio.dispatchMediaKeyEvent(new KeyEvent(KeyEvent.ACTION_DOWN, key));
        audio.dispatchMediaKeyEvent(new KeyEvent(KeyEvent.ACTION_UP, key));
    }

    private boolean open(Intent i) {
        if (!Pocket.allowed(context)) return false;
        Touch t = Touch.me;
        if (i != null) (t != null ? t.context() : context).startActivity(i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        return true;
    }

    private boolean button(String what, Touch t) {
        AudioManager audio = context.getSystemService(AudioManager.class);
        switch (what) {
            case "graj":
                media(KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE);
                return true;
            case "glosniej":
            case "ciszej":
                audio.adjustStreamVolume(AudioManager.STREAM_MUSIC, what.equals("ciszej") ? AudioManager.ADJUST_LOWER : AudioManager.ADJUST_RAISE, 0);
                return true;
            case "wstecz":
                return t != null && t.back();
            case "pulpit":
                return open(new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME));
            case "kieszen":
                if (!Pocket.toggle(context)) return false;
                // odpowiedź ma już pokazać nowy stan
                try {
                    Thread.sleep(150);
                } catch (InterruptedException e) {
                    Thread.currentThread().interrupt();
                }
                return true;
            case "youtube":
                return open(context.getPackageManager().getLaunchIntentForPackage("com.google.android.youtube"));
            default:
                return true;
        }
    }
}
