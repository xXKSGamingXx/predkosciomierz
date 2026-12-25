package pl.pilotzegarka;

import android.content.Context;
import android.content.SharedPreferences;
import android.net.ConnectivityManager;
import android.net.Network;
import android.os.PowerManager;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.KeyStore;
import java.util.Arrays;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Klima na zegarku: pytania idą do serwera w domu, a poza domem tunelem, który Pilot sam otwiera i zamyka. */
final class Klima {
    static final class Setup {
        String host = "", login = "", password = "", profile = "", file = "";
    }

    private static final String KEY = "klima";
    private static final long WAKE_MS = 60_000;
    static volatile Klima me;

    private final Context context;
    private final Home home;
    private final PowerManager.WakeLock wake;
    private final ConnectivityManager net;
    private final ConnectivityManager.NetworkCallback watch;
    private final Runnable changed;
    private volatile String asker = "";
    private volatile long answeredAt;
    private volatile boolean lastVpn;
    private volatile String problem = "";

    Klima(Context c, Runnable changed) {
        context = c;
        this.changed = changed;
        wake = c.getSystemService(PowerManager.class).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "pilot:klima");
        wake.setReferenceCounted(false);
        home = new Home(new Home.Access() {
            @Override
            public OpenVpn vpn() throws OvpnProfile.Bad {
                return dial(setup(context));
            }

            @Override
            public void changed(boolean on) {
                if (!on) release();
                changed.run();
            }
        });
        net = c.getSystemService(ConnectivityManager.class);
        watch = new ConnectivityManager.NetworkCallback() {
            private Network last;

            @Override
            public void onAvailable(Network n) {
                if (last != null && !last.equals(n)) home.moved();
                last = n;
            }

            @Override
            public void onLost(Network n) {
                home.moved();
            }
        };
        net.registerDefaultNetworkCallback(watch);
        me = this;
    }

    void close() {
        me = null;
        net.unregisterNetworkCallback(watch);
        home.close();
        release();
    }

    private void release() {
        synchronized (wake) {
            if (wake.isHeld()) wake.release();
        }
    }

    private static OpenVpn dial(Setup s) throws OvpnProfile.Bad {
        return s == null ? null : new OpenVpn(OvpnProfile.parse(s.profile), s.login, s.password);
    }

    // ---------- zegarek ----------
    String answer(JSONObject q) throws JSONException {
        String who = q.optString("kto");
        String what = q.optString("do");
        if (what.equals("wyjscie")) {
            // spóźnione pożegnanie z poprzedniego ekranu nie rozłącza następnego
            if (who.equals(asker)) home.leave();
            return "{\"ok\":true}";
        }
        String host = q.optString("host");
        SharedPreferences p = prefs(context);
        if (Home.allowed(host) && !host.equals(p.getString("seen", ""))) p.edit().putString("seen", host).apply();
        if (!isSet(context)) return error("brak", "");
        // inne apki też mogą tu zapytać, więc Pilot łączy się tylko z adresem wpisanym w telefonie
        if (!host.equals(p.getString("host", ""))) return error("adres", "");
        asker = who;
        synchronized (wake) {
            wake.acquire(WAKE_MS);
        }
        try {
            Home.Answer a = what.equals("ustaw") ? home.set(host, q.getString("mac"), q.getJSONObject("values").toString()) : home.state(host);
            answeredAt = System.currentTimeMillis();
            lastVpn = a.vpn;
            problem = "";
            if (a.reply.status < 200 || a.reply.status > 299) return new JSONObject().put("e", "http").put("opis", a.reply.status).toString();
            JSONObject r = new JSONObject().put("ok", true).put("via", a.vpn ? "vpn" : "dom");
            if (!what.equals("ustaw")) {
                JSONArray devices = devices(a.reply.body);
                if (devices == null) return error("format", "");
                r.put("devices", devices);
            }
            return r.toString();
        } catch (IOException e) {
            problem = String.valueOf(e.getMessage());
            return error("net", problem);
        } finally {
            if (!home.vpnOn()) release();
        }
    }

    private static String error(String kind, String text) throws JSONException {
        return new JSONObject().put("e", kind).put("opis", text).toString();
    }

    private static JSONArray devices(String body) {
        try {
            return new JSONObject(body).optJSONArray("devices");
        } catch (JSONException e) {
            return null;
        }
    }

    boolean vpnOn() {
        return home.vpnOn();
    }

    /** Jedno zdanie na kartę w telefonie. */
    static String status() {
        Klima k = me;
        if (k == null) return "Włącz Pilota u góry, inaczej zegarek go nie znajdzie.";
        if (k.home.vpnOn()) return "Połączony z domem przez VPN.";
        if (!k.problem.isEmpty()) return "Ostatnim razem się nie udało. " + k.problem;
        if (!k.lastVpn && System.currentTimeMillis() - k.answeredAt < 30_000) return "Jesteś w domu, VPN jest niepotrzebny.";
        return "Rozłączony. Połączy się sam, gdy poza domem otworzysz Klimę na zegarku.";
    }

    /** Próba z karty. Zwraca zdanie dla właściciela, z „+” na początku, gdy wszystko działa. */
    static String check(Setup s) {
        Klima k = me;
        if (k != null) k.reset();
        boolean near = Home.isHome(s.host);
        try {
            Http.Reply r = Home.once(dial(s), s.host);
            JSONArray d = r.status == 200 ? devices(r.body) : null;
            if (d == null) return "VPN działa, ale pod adresem " + s.host + " nie ma serwera Klima.";
            return "+Działa. VPN się połączył, liczba klim: " + d.length() + ".";
        } catch (OpenVpn.Failure e) {
            if (k != null) k.home.refuse(e);
            if (near && e.kind == OpenVpn.Kind.NETWORK) return "W domu działa. VPN sprawdź jeszcze raz bez domowego Wi-Fi, bo stąd serwer nie odpowiada.";
            return e.getMessage();
        } catch (IOException e) {
            return "VPN się połączył, ale serwer Klima pod adresem " + s.host + " nie odpowiada.";
        } catch (OvpnProfile.Bad e) {
            return e.getMessage();
        }
    }

    private void reset() {
        problem = "";
        home.reset();
    }

    // ---------- ustawienia ----------
    private static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences(KEY, Context.MODE_PRIVATE);
    }

    static boolean isSet(Context c) {
        return prefs(c).contains("vpn");
    }

    /** Adres, o który ostatnio pytał zegarek. */
    static String seen(Context c) {
        return prefs(c).getString("seen", "");
    }

    static Setup setup(Context c) {
        String saved = prefs(c).getString("vpn", null);
        if (saved == null) return null;
        try {
            byte[] b = Base64.decode(saved, Base64.NO_WRAP);
            Cipher x = Cipher.getInstance("AES/GCM/NoPadding");
            x.init(Cipher.DECRYPT_MODE, key(), new GCMParameterSpec(128, b, 0, 12));
            JSONObject o = new JSONObject(new String(x.doFinal(b, 12, b.length - 12), StandardCharsets.UTF_8));
            Setup s = new Setup();
            s.host = prefs(c).getString("host", "");
            s.login = o.getString("login");
            s.password = o.getString("haslo");
            s.profile = o.getString("profil");
            s.file = o.getString("plik");
            return s;
        } catch (GeneralSecurityException | IOException | JSONException | IllegalArgumentException e) {
            // Android skasował klucz: trzeba ustawić od nowa
            clear(c);
            return null;
        }
    }

    static void save(Context c, Setup s) throws GeneralSecurityException, IOException, JSONException {
        String json = new JSONObject().put("login", s.login).put("haslo", s.password).put("profil", s.profile).put("plik", s.file).toString();
        Cipher x = Cipher.getInstance("AES/GCM/NoPadding");
        x.init(Cipher.ENCRYPT_MODE, key());
        byte[] sealed = x.doFinal(json.getBytes(StandardCharsets.UTF_8));
        byte[] all = Arrays.copyOf(x.getIV(), 12 + sealed.length);
        System.arraycopy(sealed, 0, all, 12, sealed.length);
        prefs(c).edit().putString("vpn", Base64.encodeToString(all, Base64.NO_WRAP)).putString("host", s.host).commit();
        Klima k = me;
        if (k != null) k.reset();
    }

    static void clear(Context c) {
        prefs(c).edit().remove("vpn").remove("host").commit();
        Klima k = me;
        if (k != null) k.reset();
    }

    private static SecretKey key() throws GeneralSecurityException, IOException {
        KeyStore store = KeyStore.getInstance("AndroidKeyStore");
        store.load(null);
        SecretKey k = (SecretKey) store.getKey(KEY, null);
        if (k != null) return k;
        KeyGenerator g = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
        g.init(new KeyGenParameterSpec.Builder(KEY, KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setKeySize(256)
                .build());
        return g.generateKey();
    }
}
