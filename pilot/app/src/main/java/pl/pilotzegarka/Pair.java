package pl.pilotzegarka;

import android.content.Context;
import android.content.SharedPreferences;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Parowanie z apką na zegarku. Ekran i aparat to dużo władzy, a port widzą
 * wszystkie apki w telefonie, dlatego bez klucza nic tu nie działa.
 * Każda z tych apek ma własny klucz.
 */
final class Pair {
    static final Pair EKRAN = new Pair("klucz", "Zegarek chce widzieć ekran");
    static final Pair APARAT = new Pair("klucz_aparat", "Zegarek chce używać aparatu");
    private static final long WAIT_MS = 120_000;

    /** Prośba czekająca na decyzję właściciela. */
    static final class Ask {
        final Pair who;
        final String id = random(8);
        final String code = String.valueOf(1000 + new SecureRandom().nextInt(9000));
        final long at = System.currentTimeMillis();
        volatile String key;
        volatile boolean refused;

        Ask(Pair who) {
            this.who = who;
        }

        boolean open() {
            return key == null && !refused && System.currentTimeMillis() - at < WAIT_MS;
        }
    }

    static volatile Ask ask;
    private final String name;
    final String title;

    private Pair(String name, String title) {
        this.name = name;
        this.title = title;
    }

    private static SharedPreferences pref(Context c) {
        return c.getSharedPreferences("pilot", Context.MODE_PRIVATE);
    }

    static boolean any(Context c) {
        return pref(c).contains(EKRAN.name) || pref(c).contains(APARAT.name);
    }

    static void forget(Context c) {
        pref(c).edit().remove(EKRAN.name).remove(APARAT.name).apply();
    }

    static void decide(Context c, Ask a, boolean yes) {
        if (!a.open()) return;
        if (yes) {
            String key = random(24);
            pref(c).edit().putString(a.who.name, hash(key)).apply();
            a.key = key;
        } else a.refused = true;
    }

    boolean knows(Context c, String key) {
        String mine = pref(c).getString(name, null);
        return mine != null && MessageDigest.isEqual(mine.getBytes(StandardCharsets.US_ASCII), hash(key).getBytes(StandardCharsets.US_ASCII));
    }

    /** Pierwsze pytanie dostaje kod, następne sprawdzają, czy właściciel już zdecydował. */
    JSONObject answer(Context c, String id) throws JSONException {
        Ask a = ask;
        JSONObject r = new JSONObject();
        if (id.isEmpty()) {
            ask = a = new Ask(this);
            MainActivity.call(c, a);
            return r.put("nr", a.id).put("kod", a.code);
        }
        if (a == null || a.who != this || !a.id.equals(id) || a.refused) return r.put("e", "odmowa");
        if (a.key != null) {
            ask = null;
            return r.put("klucz", a.key);
        }
        return a.open() ? r.put("nr", a.id).put("kod", a.code) : r.put("e", "odmowa");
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
