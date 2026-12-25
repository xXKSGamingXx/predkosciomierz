package pl.pilotzegarka;

import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.media.AudioManager;
import android.view.KeyEvent;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Polecenia apki Ekran z zegarka. Podgląd i dotyk to dużo władzy, a port widzą
 * wszystkie apki w telefonie, dlatego bez klucza z parowania nic tu nie działa.
 */
final class Remote {
    private static final long PAIR_MS = 120_000;
    static volatile long seen;

    /** Prośba czekająca na decyzję właściciela. */
    static final class Ask {
        final String id = random(8);
        final String code = String.valueOf(1000 + new SecureRandom().nextInt(9000));
        final long at = System.currentTimeMillis();
        volatile String key;
        volatile boolean refused;

        boolean open() {
            return key == null && !refused && System.currentTimeMillis() - at < PAIR_MS;
        }
    }

    static volatile Ask ask;
    private final Context context;
    private final SharedPreferences pref;

    Remote(Context c) {
        context = c;
        pref = c.getSharedPreferences("pilot", Context.MODE_PRIVATE);
    }

    static boolean paired(Context c) {
        return c.getSharedPreferences("pilot", Context.MODE_PRIVATE).contains("klucz");
    }

    static void forget(Context c) {
        c.getSharedPreferences("pilot", Context.MODE_PRIVATE).edit().remove("klucz").apply();
    }

    static void decide(Context c, Ask a, boolean yes) {
        if (!a.open()) return;
        if (yes) {
            String key = random(24);
            c.getSharedPreferences("pilot", Context.MODE_PRIVATE).edit().putString("klucz", hash(key)).apply();
            a.key = key;
        } else a.refused = true;
    }

    String answer(JSONObject q) throws JSONException, InterruptedException {
        String what = q.optString("do");
        if (what.equals("paruj")) return pair(q.optString("nr")).toString();
        String mine = pref.getString("klucz", null), given = q.optString("klucz");
        if (mine == null || !MessageDigest.isEqual(mine.getBytes(StandardCharsets.US_ASCII), hash(given).getBytes(StandardCharsets.US_ASCII)))
            return "{\"e\":\"klucz\"}";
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

    private JSONObject pair(String id) throws JSONException {
        Ask a = ask;
        JSONObject r = new JSONObject();
        if (id.isEmpty()) {
            ask = a = new Ask();
            MainActivity.call(context, a);
            return r.put("nr", a.id).put("kod", a.code);
        }
        if (a == null || !a.id.equals(id) || a.refused) return r.put("e", "odmowa");
        if (a.key != null) {
            ask = null;
            return r.put("klucz", a.key);
        }
        return a.open() ? r.put("nr", a.id).put("kod", a.code) : r.put("e", "odmowa");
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

    private static String random(int bytes) {
        byte[] b = new byte[bytes];
        new SecureRandom().nextBytes(b);
        return hex(b);
    }

    private static String hash(String s) {
        try {
            return hex(MessageDigest.getInstance("SHA-256").digest(s.getBytes(StandardCharsets.UTF_8)));
        } catch (java.security.NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }

    private static String hex(byte[] b) {
        StringBuilder s = new StringBuilder();
        for (byte x : b) s.append(Character.forDigit(x >> 4 & 15, 16)).append(Character.forDigit(x & 15, 16));
        return s.toString();
    }
}
