package pl.pilotzegarka;

import java.io.IOException;
import java.net.InetSocketAddress;
import java.net.Socket;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Droga do serwera Klima. W domu wprost, poza domem przez OpenVPN, który żyje tylko
 * tak długo, jak ktoś pyta. Bez klas Androida, żeby dało się to sprawdzić na komputerze.
 */
final class Home {
    interface Access {
        /** null, gdy właściciel nie ustawił jeszcze VPN. */
        OpenVpn vpn() throws OvpnProfile.Bad;

        void changed(boolean vpnOn);
    }

    static final class Answer {
        final Http.Reply reply;
        final boolean vpn;

        Answer(Http.Reply reply, boolean vpn) {
            this.reply = reply;
            this.vpn = vpn;
        }
    }

    /** Nie ma drogi, a VPN nie jest ustawiony. */
    static final class NoVpn extends IOException {
        NoVpn() {
            super("OpenVPN nie jest ustawiony w Pilocie.");
        }
    }

    private static final Pattern PRIVATE = Pattern.compile(
            "(10|192\\.168|172\\.(1[6-9]|2\\d|3[01])|100\\.(6[4-9]|[7-9]\\d|1[01]\\d|12[0-7]))(\\.\\d{1,3}){1,3}:(\\d{1,5})");
    static final long IDLE_MS = 30_000, LEAVE_MS = 3_000;
    private static final long TRUST_MS = 60_000, HEAD_START_MS = 700;
    private static final int DIRECT_MS = 1_500, READ_MS = 6_000, VPN_MS = 12_000;

    private final Access access;
    private final ScheduledExecutorService clock = Executors.newSingleThreadScheduledExecutor(r -> daemon(r, "pilot-dom"));
    private final Object finding = new Object();
    private volatile OpenVpn tunnel;
    private volatile long homeAt, usedAt;
    private volatile boolean left; // ostatnia wiadomość z zegarka to wyjście
    private volatile String homeHost = "";
    private volatile OpenVpn.Failure refused; // złe hasło: bez kolejnych prób, bo serwer może zablokować adres

    Home(Access access) {
        this.access = access;
        homeAt = usedAt = now() - 10 * TRUST_MS;
        clock.scheduleWithFixedDelay(this::idle, 1, 1, TimeUnit.SECONDS);
    }

    static boolean allowed(String host) {
        Matcher m = PRIVATE.matcher(host);
        if (!m.matches()) return false;
        String[] n = host.substring(0, host.indexOf(':')).split("\\.");
        if (n.length != 4) return false;
        for (String x : n) if (Integer.parseInt(x) > 255) return false;
        int port = Integer.parseInt(host.substring(host.indexOf(':') + 1));
        return port > 0 && port < 65536;
    }

    Answer state(String host) throws IOException {
        return ask(host, "GET", "/api/state", null);
    }

    Answer set(String host, String mac, String values) throws IOException {
        return ask(host, "POST", "/api/devices/" + java.net.URLEncoder.encode(mac, "UTF-8"), values);
    }

    boolean vpnOn() {
        OpenVpn t = tunnel;
        return t != null && t.alive();
    }

    /** Zegarek wyszedł z Klimy. Chwila zapasu, bo przejście między ekranami wygląda tak samo. */
    void leave() {
        left = true;
        usedAt = Math.min(usedAt, now() - IDLE_MS + LEAVE_MS);
    }

    /** Telefon zmienił sieć: stary tunel i wiedza o domu są nieaktualne. */
    void moved() {
        homeAt = now() - 10 * TRUST_MS;
        drop(tunnel);
    }

    /** Nowe ustawienia VPN. */
    void reset() {
        refused = null;
        moved();
    }

    void refuse(OpenVpn.Failure e) {
        if (e.kind == OpenVpn.Kind.LOGIN) refused = e;
    }

    /** Jedno pytanie nowym tunelem, do sprawdzenia ustawień. */
    static Http.Reply once(OpenVpn t, String host) throws IOException {
        try (OpenVpn v = t) {
            v.connect(VPN_MS);
            return through(v, host, "GET", "/api/state", null);
        }
    }

    void close() {
        clock.shutdownNow();
        drop(tunnel);
    }

    private Answer ask(String host, String method, String path, String json) throws IOException {
        if (!allowed(host)) throw new IOException("Adres serwera musi być z sieci domowej.");
        left = false;
        usedAt = now();
        try {
            for (int round = 0; ; round++) {
                OpenVpn t = tunnel;
                try {
                    if (t != null && t.alive()) return new Answer(through(t, host, method, path, json), true);
                    if (homeHost.equals(host) && now() - homeAt < TRUST_MS) {
                        Http.Reply r = direct(host, method, path, json);
                        homeAt = now();
                        return new Answer(r, false);
                    }
                } catch (IOException e) {
                    // droga się urwała, na przykład telefon wyszedł z domu
                    drop(t);
                    homeAt = now() - 10 * TRUST_MS;
                    if (round > 0) throw e;
                }
                if (round > 1) throw new IOException("Serwer w domu nie odpowiada.");
                find(host);
            }
        } finally {
            if (!left) usedAt = now();
        }
    }

    /** Sprawdza dom, a gdy ten nie odezwie się od razu, równolegle zestawia VPN. Wygrywa szybszy. */
    private void find(String host) throws IOException {
        synchronized (finding) {
            if (vpnOn() || homeHost.equals(host) && now() - homeAt < TRUST_MS) return;
            Object bell = new Object();
            boolean[] probe = new boolean[2]; // skończone, jesteśmy w domu
            daemon(() -> {
                boolean ok = isHome(host);
                synchronized (bell) {
                    probe[0] = true;
                    probe[1] = ok;
                    bell.notifyAll();
                }
            }, "pilot-w-domu").start();
            long start = now();
            synchronized (bell) {
                while (!probe[0] && now() - start < HEAD_START_MS) pause(bell, HEAD_START_MS);
                if (probe[1]) {
                    atHome(host);
                    return;
                }
            }
            OpenVpn t = null;
            IOException problem = refused;
            try {
                if (problem == null) {
                    t = access.vpn();
                    if (t == null) problem = new NoVpn();
                }
            } catch (OvpnProfile.Bad e) {
                problem = new IOException(e.getMessage());
            }
            IOException[] result = new IOException[1];
            boolean[] connected = new boolean[2]; // skończone, połączony
            if (t != null) {
                OpenVpn dial = t;
                daemon(() -> {
                    IOException bad = null;
                    try {
                        dial.connect(VPN_MS);
                    } catch (OpenVpn.Failure e) {
                        refuse(e);
                        bad = e;
                    }
                    synchronized (bell) {
                        connected[0] = true;
                        connected[1] = bad == null;
                        result[0] = bad;
                        bell.notifyAll();
                    }
                }, "pilot-laczy").start();
            }
            synchronized (bell) {
                while (true) {
                    if (probe[1]) {
                        if (t != null) t.close();
                        atHome(host);
                        return;
                    }
                    if (connected[1]) {
                        tunnel = t;
                        access.changed(true);
                        return;
                    }
                    boolean dead = t == null || connected[0];
                    if (dead && probe[0]) throw problem != null ? problem : result[0];
                    pause(bell, 500);
                }
            }
        }
    }

    private void atHome(String host) {
        homeHost = host;
        homeAt = now();
    }

    // sam otwarty port nie wystarcza: w cudzej sieci pod tym adresem może być coś innego
    static boolean isHome(String host) {
        try {
            Http.Reply r = direct(host, "GET", "/api/state", null);
            return r.status == 200 && r.body.contains("\"devices\"");
        } catch (IOException e) {
            return false;
        }
    }

    private static Http.Reply direct(String host, String method, String path, String json) throws IOException {
        int colon = host.indexOf(':');
        try (Socket s = new Socket()) {
            s.connect(new InetSocketAddress(host.substring(0, colon), Integer.parseInt(host.substring(colon + 1))), DIRECT_MS);
            s.setSoTimeout(READ_MS);
            return Http.call(new java.io.BufferedInputStream(s.getInputStream()), s.getOutputStream(), host, method, path, json);
        }
    }

    private static Http.Reply through(OpenVpn t, String host, String method, String path, String json) throws IOException {
        int colon = host.indexOf(':');
        byte[] ip = new byte[4];
        String[] n = host.substring(0, colon).split("\\.");
        for (int i = 0; i < 4; i++) ip[i] = (byte) Integer.parseInt(n[i]);
        try (TunTcp.Conn c = t.tcp(ip, Integer.parseInt(host.substring(colon + 1)), READ_MS)) {
            return Http.call(new java.io.BufferedInputStream(c.in), c.out, host, method, path, json);
        }
    }

    private void idle() {
        OpenVpn t = tunnel;
        if (t != null && (!t.alive() || now() - usedAt > IDLE_MS)) drop(t);
    }

    private void drop(OpenVpn t) {
        if (t == null) return;
        t.close();
        synchronized (this) {
            if (tunnel != t) return;
            tunnel = null;
        }
        access.changed(false);
    }

    private static void pause(Object bell, long ms) throws IOException {
        try {
            bell.wait(ms);
        } catch (InterruptedException e) {
            throw new IOException("Przerwane");
        }
    }

    private static Thread daemon(Runnable r, String name) {
        Thread t = new Thread(r, name);
        t.setDaemon(true);
        return t;
    }

    private static long now() {
        return System.nanoTime() / 1_000_000;
    }
}
