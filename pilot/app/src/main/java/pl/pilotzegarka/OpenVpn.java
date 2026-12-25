package pl.pilotzegarka;

import java.io.ByteArrayOutputStream;
import java.io.Closeable;
import java.io.IOException;
import java.net.DatagramPacket;
import java.net.DatagramSocket;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.PortUnreachableException;
import java.net.SocketTimeoutException;
import java.net.UnknownHostException;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.KeyStore;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.security.cert.Certificate;
import java.security.cert.CertificateException;
import java.security.cert.X509Certificate;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Locale;
import java.util.TreeMap;
import javax.crypto.Cipher;
import javax.crypto.Mac;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;
import javax.net.ssl.SSLContext;
import javax.net.ssl.SSLEngine;
import javax.net.ssl.SSLEngineResult;
import javax.net.ssl.SSLException;
import javax.net.ssl.TrustManager;
import javax.net.ssl.TrustManagerFactory;
import javax.net.ssl.X509TrustManager;

/**
 * Klient OpenVPN w samej apce: UDP, tls-auth, login i hasło, AES-GCM. Nie tworzy
 * systemowego VPN-a, więc nie pyta o zgodę i nie dotyka ruchu innych apek. Tunelem
 * idą tylko połączenia otwarte przez {@link #tcp}.
 */
final class OpenVpn implements Closeable {
    enum Kind { LOGIN, NETWORK, SERVER }

    static final class Failure extends IOException {
        final Kind kind;

        Failure(Kind kind, String message) {
            super(message);
            this.kind = kind;
        }
    }

    private static final int CONTROL = 4, ACK = 5, DATA_V1 = 6, RESET_CLIENT = 7, RESET_SERVER = 8, DATA_V2 = 9, SOFT_RESET = 3;
    private static final int CHUNK = 1150, WINDOW = 4;
    private static final long DEAD_MS = 25_000;
    private static final byte[] PING = bytes(0x2a, 0x18, 0x7b, 0xf3, 0x64, 0x1e, 0xb4, 0xcb, 0x07, 0xed, 0x2d, 0x0a, 0x98, 0x1f, 0xc7, 0x48);
    private static final byte[] EXIT = bytes(0x28, 0x7f, 0x34, 0x6b, 0xd4, 0xef, 0x7a, 0x81, 0x2d, 0x56, 0xb8, 0xd3, 0xaf, 0xc5, 0x45, 0x9c, 6);

    private final OvpnProfile profile;
    private final String login, password;
    private final SecureRandom random = new SecureRandom();
    private final byte[] sid = new byte[8];
    private byte[] remoteSid;

    private DatagramSocket socket;
    private Mac macOut, macIn;
    private int packetOut;
    // stały czas: z zegara serwer odrzucałby pakiety, które się wyprzedziły
    private final int started = (int) (System.currentTimeMillis() / 1000);

    // kanał sterujący: potwierdzenia i kolejność
    private static final class Waiting {
        int id;
        byte[] body;
        int op;
        long sentAt;
        int tries;
    }

    private final ArrayDeque<Waiting> queue = new ArrayDeque<>();
    private final List<Waiting> flying = new ArrayList<>();
    private int nextOut, nextIn;
    // ostatnie potwierdzenia idą z każdym pakietem: gdy jedno zginie, serwer 2.6 nie ruszy dalej
    private final ArrayDeque<Integer> heard = new ArrayDeque<>();
    private final TreeMap<Integer, byte[]> early = new TreeMap<>();

    // TLS
    private SSLEngine tls;
    private ByteBuffer netIn = ByteBuffer.allocate(32 * 1024);
    private ByteBuffer appIn;
    private final ByteArrayOutputStream plain = new ByteArrayOutputStream();
    private final byte[] secret = new byte[48], random1 = new byte[32], random2 = new byte[32];
    private boolean keysSent, keysReceived;
    private byte[] block; // klucze danych
    private long askedAt;
    private final StringBuilder pushed = new StringBuilder();

    // kanał danych
    private final Object sending = new Object();
    private Cipher seal, open;
    private SecretKeySpec sealKey, openKey;
    private final byte[] sealIv = new byte[12], openIv = new byte[12];
    private int dataOut, peer = -1;
    private long seenHigh, seenMask;
    private int address;
    private boolean framed;

    private long pingMs = 10_000;
    private volatile long heardAt, saidAt;
    private volatile boolean up, closed;
    private volatile Failure failure;
    private final TunTcp tcp = new TunTcp(this::sendIp, () -> address);

    OpenVpn(OvpnProfile profile, String login, String password) {
        this.profile = profile;
        this.login = login;
        this.password = password;
        this.framed = profile.framed;
    }

    /** Czeka, aż tunel będzie gotowy. */
    void connect(long timeoutMs) throws Failure {
        long end = now() + timeoutMs;
        try {
            prepare();
        } catch (GeneralSecurityException e) {
            throw new Failure(Kind.SERVER, "Telefon nie obsługuje szyfrowania z tego profilu.");
        }
        OvpnProfile.Remote r = profile.remotes.get(random.nextInt(profile.remotes.size()));
        try {
            InetAddress ip = InetAddress.getByName(r.host);
            synchronized (this) {
                if (closed) throw new Failure(Kind.NETWORK, "Przerwane");
                socket = new DatagramSocket();
            }
            socket.connect(new InetSocketAddress(ip, r.port));
        } catch (UnknownHostException e) {
            close();
            throw new Failure(Kind.NETWORK, "Telefon nie ma internetu albo adres serwera VPN jest zły.");
        } catch (Failure e) {
            throw e;
        } catch (IOException | RuntimeException e) {
            close();
            throw new Failure(Kind.NETWORK, "Telefon nie ma teraz internetu.");
        }
        heardAt = saidAt = now();
        Thread t = new Thread(this::run, "pilot-vpn");
        t.setDaemon(true);
        t.start();
        synchronized (this) {
            while (!up && !closed && failure == null) {
                long left = end - now();
                if (left <= 0) {
                    failure = new Failure(Kind.NETWORK, remoteSid == null
                            ? "Serwer VPN nie odpowiada. Sprawdź internet w telefonie."
                            : "Serwer VPN nie dokończył łączenia.");
                    break;
                }
                try {
                    wait(left);
                } catch (InterruptedException e) {
                    failure = new Failure(Kind.NETWORK, "Przerwane");
                }
            }
        }
        if (up && !closed) return;
        Failure f = failure;
        close();
        throw f != null ? f : new Failure(Kind.NETWORK, "Przerwane");
    }

    boolean alive() {
        return up && !closed;
    }

    TunTcp.Conn tcp(byte[] ip, int port, long timeoutMs) throws IOException {
        return tcp.open(ip, port, timeoutMs);
    }

    @Override
    public void close() {
        boolean say;
        synchronized (this) {
            if (closed) return;
            say = up;
            closed = true;
            notifyAll();
        }
        // serwer od razu zwalnia miejsce, zamiast czekać na ciszę
        if (say) {
            try {
                sendData(EXIT, EXIT.length);
            } catch (IOException e) {
                // sieci już nie ma
            }
        }
        if (socket != null) socket.close();
        tcp.shutdown();
    }

    private void fail(Failure f) {
        synchronized (this) {
            if (failure == null) failure = f;
        }
        close();
    }

    // ---------- przygotowanie ----------
    private void prepare() throws GeneralSecurityException, Failure {
        random.nextBytes(sid);
        random.nextBytes(secret);
        random.nextBytes(random1);
        random.nextBytes(random2);
        if (profile.staticKey != null) {
            String name;
            int size;
            switch (profile.auth) {
                case "SHA1": name = "HmacSHA1"; size = 20; break;
                case "SHA224": name = "HmacSHA224"; size = 28; break;
                case "SHA256": name = "HmacSHA256"; size = 32; break;
                case "SHA384": name = "HmacSHA384"; size = 48; break;
                case "SHA512": name = "HmacSHA512"; size = 64; break;
                default: throw new Failure(Kind.SERVER, "Pilot nie zna podpisu " + profile.auth + " z profilu.");
            }
            int out = profile.direction == 1 ? 1 : 0;
            int in = profile.direction == 0 ? 1 : 0;
            macOut = Mac.getInstance(name);
            macOut.init(new SecretKeySpec(profile.staticKey, out * 128 + 64, size, name));
            macIn = Mac.getInstance(name);
            macIn.init(new SecretKeySpec(profile.staticKey, in * 128 + 64, size, name));
        }
        try {
            KeyStore store = KeyStore.getInstance(KeyStore.getDefaultType());
            store.load(null, null);
            int i = 0;
            for (Certificate c : profile.ca) store.setCertificateEntry("ca" + i++, c);
            TrustManagerFactory f = TrustManagerFactory.getInstance(TrustManagerFactory.getDefaultAlgorithm());
            f.init(store);
            X509TrustManager base = null;
            for (TrustManager m : f.getTrustManagers()) if (m instanceof X509TrustManager) base = (X509TrustManager) m;
            SSLContext context = SSLContext.getInstance("TLS");
            context.init(null, new TrustManager[] {new OnlyThisServer(base, profile.serverOnly)}, random);
            tls = context.createSSLEngine();
            tls.setUseClientMode(true);
            List<String> versions = new ArrayList<>();
            for (String v : tls.getSupportedProtocols()) if (v.equals("TLSv1.2") || v.equals("TLSv1.3")) versions.add(v);
            tls.setEnabledProtocols(versions.toArray(new String[0]));
            appIn = ByteBuffer.allocate(Math.max(32 * 1024, tls.getSession().getApplicationBufferSize()));
        } catch (IOException e) {
            throw new GeneralSecurityException(e);
        }
    }

    /** Ufa tylko urzędowi z profilu, nie tym z telefonu. */
    private static final class OnlyThisServer implements X509TrustManager {
        private final X509TrustManager base;
        private final boolean serverOnly;

        OnlyThisServer(X509TrustManager base, boolean serverOnly) {
            this.base = base;
            this.serverOnly = serverOnly;
        }

        @Override
        public void checkClientTrusted(X509Certificate[] chain, String type) throws CertificateException {
            throw new CertificateException("tylko serwer");
        }

        @Override
        public void checkServerTrusted(X509Certificate[] chain, String type) throws CertificateException {
            base.checkServerTrusted(chain, type);
            if (serverOnly) {
                List<String> use = chain[0].getExtendedKeyUsage();
                if (use == null || !use.contains("1.3.6.1.5.5.7.3.1")) throw new CertificateException("to nie jest certyfikat serwera");
            }
        }

        @Override
        public X509Certificate[] getAcceptedIssuers() {
            return base.getAcceptedIssuers();
        }
    }

    // ---------- pętla ----------
    private void run() {
        byte[] buffer = new byte[4096];
        try {
            enqueue(RESET_CLIENT, new byte[0]);
            while (!closed) {
                tick();
                DatagramPacket p = new DatagramPacket(buffer, buffer.length);
                try {
                    socket.setSoTimeout(100);
                    socket.receive(p);
                } catch (SocketTimeoutException e) {
                    continue;
                } catch (PortUnreachableException e) {
                    // serwer może właśnie wstawać, o reszcie decyduje limit czasu
                    Thread.sleep(100);
                    continue;
                }
                if (p.getLength() > 0) receive(buffer, p.getLength());
            }
        } catch (Failure f) {
            fail(f);
        } catch (SSLException e) {
            fail(new Failure(Kind.SERVER, certificate(e) ? "Certyfikat serwera nie pasuje do tego profilu." : "Serwer VPN odrzucił szyfrowanie."));
        } catch (IOException e) {
            fail(new Failure(Kind.NETWORK, "Sieć w telefonie się zmieniła."));
        } catch (GeneralSecurityException e) {
            fail(new Failure(Kind.SERVER, "Serwer VPN odrzucił szyfrowanie."));
        } catch (InterruptedException | RuntimeException e) {
            fail(new Failure(Kind.SERVER, "Serwer VPN odpowiedział w niezrozumiały sposób."));
        }
    }

    private static boolean certificate(Throwable e) {
        for (Throwable t = e; t != null; t = t.getCause()) if (t instanceof CertificateException) return true;
        return false;
    }

    private void tick() throws IOException, GeneralSecurityException {
        long t = now();
        for (Waiting w : flying) {
            if (t - w.sentAt >= Math.min(8000L, 1000L << Math.min(3, w.tries - 1))) transmit(w, t);
        }
        while (flying.size() < WINDOW && !queue.isEmpty()) {
            Waiting w = queue.poll();
            flying.add(w);
            transmit(w, t);
        }
        if (keysReceived && !up && t - askedAt > 1500) {
            askedAt = t;
            write("PUSH_REQUEST\0".getBytes(StandardCharsets.US_ASCII));
        }
        if (up) {
            if (t - saidAt >= pingMs) sendData(PING, PING.length);
            if (t - heardAt >= DEAD_MS) throw new Failure(Kind.NETWORK, "Serwer VPN przestał odpowiadać.");
        }
    }

    private void receive(byte[] b, int n) throws IOException, GeneralSecurityException {
        int op = (b[0] & 0xff) >> 3;
        if (op == DATA_V1 || op == DATA_V2) {
            if (up && (b[0] & 7) == 0) data(b, n, op == DATA_V2 ? 4 : 1);
            return;
        }
        int at = 9;
        if (n < at) return;
        if (macIn != null) {
            int m = macIn.getMacLength();
            if (n < at + m + 8) return;
            macIn.update(b, at + m, 8);
            macIn.update(b, 0, at);
            macIn.update(b, at + m + 8, n - at - m - 8);
            if (!MessageDigest.isEqual(macIn.doFinal(), Arrays.copyOfRange(b, at, at + m))) return;
            at += m + 8;
        }
        byte[] from = Arrays.copyOfRange(b, 1, 9);
        if (remoteSid == null) {
            if (op != RESET_SERVER) return;
            remoteSid = from;
        } else if (!Arrays.equals(remoteSid, from)) return;
        if (at >= n) return;
        int acks = b[at++] & 0xff;
        if (n < at + 4 * acks + (acks > 0 ? 8 : 0)) return;
        if (acks > 0 && !Arrays.equals(sid, Arrays.copyOfRange(b, at + 4 * acks, at + 4 * acks + 8))) return;
        for (int i = 0; i < acks; i++) {
            int id = integer(b, at + 4 * i);
            flying.removeIf(w -> w.id == id);
        }
        at += 4 * acks + (acks > 0 ? 8 : 0);
        heardAt = now();
        if (op == ACK || n < at + 4) return;
        // nowe klucze po godzinie: prościej połączyć się od nowa
        if (op == SOFT_RESET) throw new Failure(Kind.NETWORK, "Serwer VPN odnawia połączenie.");
        if ((b[0] & 7) != 0) return;
        int id = integer(b, at);
        at += 4;
        if (id >= nextIn + 64 || id < 0) return;
        ack(id);
        if (id < nextIn) return;
        early.put(id, op == CONTROL ? Arrays.copyOfRange(b, at, n) : new byte[0]);
        for (byte[] part = early.remove(nextIn); part != null; part = early.remove(nextIn)) {
            nextIn++;
            if (part.length > 0) {
                if (netIn.remaining() < part.length) netIn = grow(netIn, part.length);
                netIn.put(part);
            }
        }
        pump();
    }

    // ---------- kanał sterujący ----------
    private void enqueue(int op, byte[] body) {
        Waiting w = new Waiting();
        w.op = op;
        w.id = nextOut++;
        w.body = body;
        queue.add(w);
    }

    private void transmit(Waiting w, long t) throws IOException {
        w.sentAt = t;
        w.tries++;
        control(w.op, ByteBuffer.allocate(4 + w.body.length).putInt(w.id).put(w.body).array());
    }

    private void ack(int id) throws IOException {
        heard.remove((Integer) id);
        heard.addFirst(id);
        if (heard.size() > 4) heard.removeLast();
        control(ACK, new byte[0]);
    }

    private void control(int op, byte[] tail) throws IOException {
        ByteBuffer body = ByteBuffer.allocate(1 + 4 * heard.size() + 8 + tail.length);
        body.put((byte) heard.size());
        for (int id : heard) body.putInt(id);
        if (!heard.isEmpty()) body.put(remoteSid);
        body.put(tail);
        byte[] rest = Arrays.copyOf(body.array(), body.position());
        ByteBuffer head = ByteBuffer.allocate(9);
        head.put((byte) (op << 3)).put(sid);
        ByteBuffer out = ByteBuffer.allocate(9 + 72 + rest.length);
        out.put(head.array());
        if (macOut != null) {
            ByteBuffer number = ByteBuffer.allocate(8);
            number.putInt(++packetOut).putInt(started);
            macOut.update(number.array());
            macOut.update(head.array());
            out.put(macOut.doFinal(rest)).put(number.array());
        }
        out.put(rest);
        emit(out.array(), out.position());
    }

    private void emit(byte[] b, int n) throws IOException {
        try {
            socket.send(new DatagramPacket(b, n));
        } catch (PortUnreachableException e) {
            // jak przy odbiorze
        }
    }

    // ---------- TLS ----------
    private void pump() throws IOException, GeneralSecurityException {
        if (nextIn == 0) return; // serwer jeszcze się nie odezwał
        while (!closed) {
            switch (tls.getHandshakeStatus()) {
                case NEED_TASK:
                    for (Runnable r = tls.getDelegatedTask(); r != null; r = tls.getDelegatedTask()) r.run();
                    break;
                case NEED_WRAP:
                    wrap(ByteBuffer.allocate(0));
                    break;
                case NOT_HANDSHAKING:
                case FINISHED:
                    if (!keysSent) {
                        if (tls.getSession().getProtocol().equals("NONE")) {
                            tls.beginHandshake();
                            break;
                        }
                        keysSent = true;
                        write(keyMaterial());
                    }
                    if (!unwrap()) return;
                    break;
                default:
                    if (!unwrap()) return;
            }
        }
    }

    private void wrap(ByteBuffer from) throws SSLException {
        ByteBuffer out = ByteBuffer.allocate(tls.getSession().getPacketBufferSize());
        SSLEngineResult r = tls.wrap(from, out);
        if (r.getStatus() == SSLEngineResult.Status.CLOSED) throw new SSLException("koniec TLS");
        byte[] b = out.array();
        for (int i = 0; i < out.position(); i += CHUNK) enqueue(CONTROL, Arrays.copyOfRange(b, i, Math.min(out.position(), i + CHUNK)));
    }

    private void write(byte[] text) throws SSLException {
        ByteBuffer b = ByteBuffer.wrap(text);
        while (b.hasRemaining()) wrap(b);
    }

    private boolean unwrap() throws IOException, GeneralSecurityException {
        netIn.flip();
        SSLEngineResult r;
        try {
            r = tls.unwrap(netIn, appIn);
        } finally {
            netIn.compact();
        }
        if (r.getStatus() == SSLEngineResult.Status.CLOSED) throw new Failure(Kind.SERVER, "Serwer VPN zakończył połączenie.");
        if (r.getStatus() == SSLEngineResult.Status.BUFFER_OVERFLOW) throw new SSLException("za długi rekord");
        if (r.bytesProduced() > 0) {
            plain.write(appIn.array(), 0, appIn.position());
            appIn.clear();
            read();
        }
        return r.getStatus() == SSLEngineResult.Status.OK && (r.bytesConsumed() > 0 || r.bytesProduced() > 0);
    }

    private byte[] keyMaterial() throws IOException {
        ByteArrayOutputStream b = new ByteArrayOutputStream();
        b.write(new byte[] {0, 0, 0, 0, 2});
        b.write(secret);
        b.write(random1);
        b.write(random2);
        boolean gcm = profile.cipher.endsWith("-GCM");
        String bits = profile.cipher.replaceAll("^AES-(\\d+)-.*$", "$1");
        string(b, "V4,dev-type tun,link-mtu 1549,tun-mtu 1500,proto UDPv4,"
                + (profile.framed ? "comp-lzo," : "") + (profile.staticKey != null && profile.direction >= 0 ? "keydir " + profile.direction + "," : "")
                + "cipher " + profile.cipher + ",auth " + (gcm ? "[null-digest]" : profile.auth) + ",keysize " + bits
                + (profile.staticKey != null ? ",tls-auth" : "") + ",key-method 2,tls-client");
        string(b, login);
        string(b, password);
        string(b, "IV_VER=2.6.0\nIV_PLAT=android\nIV_PROTO=2\nIV_NCP=2\nIV_CIPHERS=AES-256-GCM:AES-128-GCM\nIV_COMP_STUB=1\n");
        return b.toByteArray();
    }

    private static void string(ByteArrayOutputStream b, String s) throws IOException {
        byte[] t = s.getBytes(StandardCharsets.UTF_8);
        b.write((t.length + 1) >> 8);
        b.write(t.length + 1);
        b.write(t);
        b.write(0);
    }

    private void read() throws IOException, GeneralSecurityException {
        byte[] b = plain.toByteArray();
        if (!keysReceived) {
            // zera, metoda 2, dwie losowe liczby serwera i jego opcje
            if (b.length < 71 || b.length < 71 + ((b[69] & 0xff) << 8 | b[70] & 0xff)) return;
            if (b[4] != 2) throw new Failure(Kind.SERVER, "Serwer VPN jest za stary.");
            byte[] s1 = Arrays.copyOfRange(b, 5, 37), s2 = Arrays.copyOfRange(b, 37, 69);
            byte[] master = prf(secret, "OpenVPN master secret", 48, random1, s1);
            block = prf(master, "OpenVPN key expansion", 256, random2, s2, sid, remoteSid);
            Arrays.fill(secret, (byte) 0);
            Arrays.fill(master, (byte) 0);
            keysReceived = true;
            plain.reset();
            return;
        }
        int from = 0;
        for (int i = 0; i < b.length; i++) {
            if (b[i] != 0) continue;
            if (i > from) message(new String(b, from, i - from, StandardCharsets.UTF_8));
            from = i + 1;
        }
        plain.reset();
        plain.write(b, from, b.length - from);
    }

    private void message(String m) throws IOException, GeneralSecurityException {
        if (m.startsWith("AUTH_FAILED")) {
            if (m.startsWith("AUTH_FAILED,TEMP")) throw new Failure(Kind.NETWORK, "Serwer VPN prosi, żeby spróbować później.");
            throw new Failure(Kind.LOGIN, "Serwer VPN odrzucił login albo hasło.");
        }
        if (m.startsWith("RESTART") || m.startsWith("HALT")) throw new Failure(Kind.NETWORK, "Serwer VPN rozłączył telefon.");
        if (!m.startsWith("PUSH_REPLY") || up) return;
        pushed.append(m.substring(10));
        if (m.contains(",push-continuation 2")) return;
        String cipher = profile.cipher;
        for (String o : pushed.toString().split(",")) {
            String[] w = o.trim().split("\\s+");
            String arg = w.length > 1 ? w[1] : "";
            switch (w[0]) {
                case "ifconfig":
                    address = integer(InetAddress.getByName(arg).getAddress(), 0);
                    break;
                case "peer-id":
                    peer = Integer.parseInt(arg);
                    break;
                case "cipher":
                    cipher = arg.toUpperCase(Locale.ROOT);
                    break;
                case "ping":
                    pingMs = Math.max(2, Math.min(10, Integer.parseInt(arg))) * 1000L;
                    break;
                case "comp-lzo":
                    framed = true;
                    break;
                case "compress":
                    if (!arg.isEmpty() && !arg.equals("stub-v2")) framed = true;
                    break;
                default:
            }
        }
        if (address == 0) throw new Failure(Kind.SERVER, "Serwer VPN nie przydzielił adresu.");
        if (!cipher.equals("AES-256-GCM") && !cipher.equals("AES-128-GCM") && !cipher.equals("AES-192-GCM"))
            throw new Failure(Kind.SERVER, "Serwer VPN chce szyfru " + cipher + ", Pilot obsługuje AES-GCM.");
        int size = Integer.parseInt(cipher.substring(4, 7)) / 8;
        sealKey = new SecretKeySpec(block, 0, size, "AES");
        System.arraycopy(block, 64, sealIv, 4, 8);
        openKey = new SecretKeySpec(block, 128, size, "AES");
        System.arraycopy(block, 192, openIv, 4, 8);
        Arrays.fill(block, (byte) 0);
        seal = Cipher.getInstance("AES/GCM/NoPadding");
        open = Cipher.getInstance("AES/GCM/NoPadding");
        heardAt = now();
        synchronized (this) {
            if (!closed) up = true;
            notifyAll();
        }
    }

    // ---------- dane ----------
    private void sendIp(byte[] packet) throws IOException {
        if (!alive()) throw new Failure(Kind.NETWORK, "VPN jest rozłączony.");
        sendData(packet, packet.length);
    }

    private void sendData(byte[] b, int n) throws IOException {
        synchronized (sending) {
            try {
                int head = peer >= 0 ? 4 : 1;
                byte[] out = new byte[head + 4 + 16 + n + 1 + 16];
                if (peer >= 0) put(out, 0, DATA_V2 << 27 | peer & 0xffffff);
                else out[0] = (byte) (DATA_V1 << 3);
                put(out, head, ++dataOut);
                System.arraycopy(out, head, sealIv, 0, 4);
                seal.init(Cipher.ENCRYPT_MODE, sealKey, new GCMParameterSpec(128, sealIv));
                // starszy format nie podpisuje pierwszego bajtu
                if (peer >= 0) seal.updateAAD(out, 0, 8);
                else seal.updateAAD(out, 1, 4);
                byte[] text = b;
                if (framed) {
                    text = new byte[n + 1];
                    text[0] = (byte) 0xfa;
                    System.arraycopy(b, 0, text, 1, n++);
                }
                byte[] sealed = seal.doFinal(text, 0, n);
                // w OpenVPN znacznik stoi przed treścią
                System.arraycopy(sealed, n, out, head + 4, 16);
                System.arraycopy(sealed, 0, out, head + 20, n);
                emit(out, head + 20 + n);
                saidAt = now();
            } catch (GeneralSecurityException e) {
                throw new IOException(e);
            }
        }
    }

    private void data(byte[] b, int n, int head) throws IOException {
        int size = n - head - 20;
        if (size <= 0) return;
        long id = integer(b, head) & 0xffffffffL;
        if (!fresh(id, false)) return;
        byte[] text;
        try {
            System.arraycopy(b, head, openIv, 0, 4);
            open.init(Cipher.DECRYPT_MODE, openKey, new GCMParameterSpec(128, openIv));
            if (head == 4) open.updateAAD(b, 0, 8);
            else open.updateAAD(b, 1, 4);
            byte[] sealed = new byte[size + 16];
            System.arraycopy(b, head + 20, sealed, 0, size);
            System.arraycopy(b, head + 4, sealed, size, 16);
            text = open.doFinal(sealed);
        } catch (GeneralSecurityException e) {
            return; // uszkodzony albo podrobiony pakiet
        }
        fresh(id, true);
        heardAt = now();
        int at = 0;
        if (framed) {
            if (text[0] == (byte) 0xfb) text[0] = text[text.length - 1];
            else if (text[0] != (byte) 0xfa) return;
            else at = 1;
        }
        int len = text.length - at;
        if (len == PING.length && Arrays.equals(PING, Arrays.copyOfRange(text, at, text.length))) return;
        tcp.receive(text, at, len);
    }

    /** Ten sam pakiet nie przejdzie drugi raz. */
    private boolean fresh(long id, boolean mark) {
        if (id == 0) return false;
        if (id > seenHigh) {
            if (mark) {
                long step = id - seenHigh;
                seenMask = step >= 64 ? 1 : seenMask << step | 1;
                seenHigh = id;
            }
            return true;
        }
        long back = seenHigh - id;
        if (back >= 64 || (seenMask >> back & 1) != 0) return false;
        if (mark) seenMask |= 1L << back;
        return true;
    }

    // ---------- drobiazgi ----------
    private static byte[] prf(byte[] key, String label, int size, byte[]... seeds) throws GeneralSecurityException {
        ByteArrayOutputStream s = new ByteArrayOutputStream();
        byte[] l = label.getBytes(StandardCharsets.US_ASCII);
        s.write(l, 0, l.length);
        for (byte[] x : seeds) s.write(x, 0, x.length);
        byte[] seed = s.toByteArray(), out = new byte[size];
        int half = (key.length + 1) / 2;
        expand("HmacMD5", Arrays.copyOf(key, half), seed, out);
        expand("HmacSHA1", Arrays.copyOfRange(key, key.length - half, key.length), seed, out);
        return out;
    }

    private static void expand(String name, byte[] key, byte[] seed, byte[] out) throws GeneralSecurityException {
        Mac m = Mac.getInstance(name);
        m.init(new SecretKeySpec(key, name));
        byte[] a = seed;
        for (int at = 0; at < out.length; ) {
            a = m.doFinal(a);
            m.update(a);
            for (byte x : m.doFinal(seed)) if (at < out.length) out[at++] ^= x;
        }
    }

    private static ByteBuffer grow(ByteBuffer b, int more) throws IOException {
        if (b.position() + more > 256 * 1024) throw new IOException("za dużo danych");
        ByteBuffer n = ByteBuffer.allocate(b.capacity() * 2 + more);
        b.flip();
        return n.put(b);
    }

    private static long now() {
        return System.nanoTime() / 1_000_000;
    }

    static int integer(byte[] b, int at) {
        return b[at] << 24 | (b[at + 1] & 0xff) << 16 | (b[at + 2] & 0xff) << 8 | b[at + 3] & 0xff;
    }

    static void put(byte[] b, int at, int v) {
        b[at] = (byte) (v >> 24);
        b[at + 1] = (byte) (v >> 16);
        b[at + 2] = (byte) (v >> 8);
        b[at + 3] = (byte) v;
    }

    private static byte[] bytes(int... v) {
        byte[] b = new byte[v.length];
        for (int i = 0; i < v.length; i++) b[i] = (byte) v[i];
        return b;
    }
}
