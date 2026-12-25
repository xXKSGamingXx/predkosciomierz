package pl.pilotzegarka;

import java.io.Closeable;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.security.SecureRandom;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.TreeMap;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Tyle TCP po IPv4, ile trzeba na krótkie zapytania HTTP przez {@link OpenVpn}.
 * Ponawia wątek, który czeka na odpowiedź, więc nie ma tu osobnych zegarów.
 */
final class TunTcp {
    interface Link {
        void send(byte[] ip) throws IOException;
    }

    interface Address {
        int get();
    }

    private static final int FIN = 1, SYN = 2, RST = 4, PSH = 8, ACK = 16;
    private static final int MSS = 1300, WINDOW = 65535;

    private final Link link;
    private final Address own;
    private final SecureRandom random = new SecureRandom();
    private final ConcurrentHashMap<Integer, Conn> open = new ConcurrentHashMap<>();
    private int ipId = random.nextInt();

    TunTcp(Link link, Address own) {
        this.link = link;
        this.own = own;
    }

    Conn open(byte[] ip, int port, long timeoutMs) throws IOException {
        Conn c;
        do {
            c = new Conn(OpenVpn.integer(ip, 0), port, 32768 + random.nextInt(28000), timeoutMs);
        } while (open.putIfAbsent(c.localPort, c) != null);
        try {
            c.connect();
        } catch (IOException e) {
            c.close();
            throw e;
        }
        return c;
    }

    void shutdown() {
        for (Conn c : open.values()) c.broke();
    }

    void receive(byte[] b, int at, int n) throws IOException {
        if (n < 40 || (b[at] & 0xf0) != 0x40 || b[at + 9] != 6) return;
        int head = (b[at] & 15) * 4;
        int total = (b[at + 2] & 0xff) << 8 | b[at + 3] & 0xff;
        boolean fragment = ((b[at + 6] & 0x3f) << 8 | b[at + 7] & 0xff) != 0;
        if (total > n || fragment || head < 20 || total < head + 20 || OpenVpn.integer(b, at + 16) != own.get()) return;
        int t = at + head;
        Conn c = open.get((b[t + 2] & 0xff) << 8 | b[t + 3] & 0xff);
        if (c == null || c.remote != OpenVpn.integer(b, at + 12) || c.port != ((b[t] & 0xff) << 8 | b[t + 1] & 0xff)) return;
        int data = (b[t + 12] >> 4 & 15) * 4;
        if (data < 20 || head + data > total) return;
        c.receive(OpenVpn.integer(b, t + 4), OpenVpn.integer(b, t + 8), b[t + 13], Arrays.copyOfRange(b, t + data, at + total));
    }

    final class Conn implements Closeable {
        private final int remote, port, localPort;
        private final long end;
        private final class Sent {
            int seq, flags;
            byte[] data;
            long at;
            int tries;

            int next() {
                return seq + data.length + ((flags & (SYN | FIN)) != 0 ? 1 : 0);
            }
        }

        private final List<Sent> flying = new ArrayList<>();
        private int sendNext = random.nextInt(), receiveNext;
        private boolean established, ended, broken, finKnown;
        private int fin;
        private final ArrayDeque<byte[]> ready = new ArrayDeque<>();
        private int readyAt, waiting;
        private final TreeMap<Integer, byte[]> early = new TreeMap<>(); // przesunięcie względem pierwszego bajtu
        private int first;

        Conn(int remote, int port, int localPort, long timeoutMs) {
            this.remote = remote;
            this.port = port;
            this.localPort = localPort;
            end = now() + timeoutMs;
        }

        private synchronized void connect() throws IOException {
            push(SYN, new byte[0]);
            while (!established) pause("Serwer w domu nie odpowiada.");
        }

        final InputStream in = new InputStream() {
            @Override
            public int read() throws IOException {
                byte[] one = new byte[1];
                return read(one, 0, 1) < 0 ? -1 : one[0] & 0xff;
            }

            @Override
            public int read(byte[] to, int at, int max) throws IOException {
                if (max == 0) return 0;
                synchronized (Conn.this) {
                    while (ready.isEmpty()) {
                        if (ended) return -1;
                        pause("Serwer w domu przestał odpowiadać.");
                    }
                    byte[] b = ready.peek();
                    int n = Math.min(max, b.length - readyAt);
                    System.arraycopy(b, readyAt, to, at, n);
                    readyAt += n;
                    boolean tight = waiting > WINDOW / 2;
                    waiting -= n;
                    // bez tego serwer nie wie, że znów jest miejsce
                    if (tight && waiting <= WINDOW / 2 && !ended && !broken) segment(sendNext, ACK, new byte[0]);
                    if (readyAt == b.length) {
                        ready.poll();
                        readyAt = 0;
                    }
                    return n;
                }
            }
        };

        final OutputStream out = new OutputStream() {
            @Override
            public void write(int b) throws IOException {
                write(new byte[] {(byte) b}, 0, 1);
            }

            @Override
            public void write(byte[] b, int at, int n) throws IOException {
                synchronized (Conn.this) {
                    if (broken) throw new IOException("Połączenie zerwane.");
                    for (int i = 0; i < n; i += MSS) {
                        while (flying.size() >= 8) pause("Serwer w domu przestał odpowiadać.");
                        push(ACK | PSH, Arrays.copyOfRange(b, at + i, at + Math.min(n, i + MSS)));
                    }
                }
            }
        };

        // czeka na zmianę i ponawia to, czego nikt nie potwierdził
        private void pause(String late) throws IOException {
            if (broken) throw new IOException("Połączenie zerwane.");
            long t = now();
            if (t >= end) throw new IOException(late);
            for (Sent s : flying) if (t - s.at >= Math.min(4000L, 700L << Math.min(3, s.tries - 1))) emit(s);
            try {
                wait(100);
            } catch (InterruptedException e) {
                throw new IOException("Przerwane");
            }
        }

        private void push(int flags, byte[] data) throws IOException {
            Sent s = new Sent();
            s.seq = sendNext;
            s.flags = flags;
            s.data = data;
            sendNext = s.next();
            flying.add(s);
            emit(s);
        }

        private void emit(Sent s) throws IOException {
            s.at = now();
            s.tries++;
            segment(s.seq, s.flags, s.data);
        }

        private synchronized void receive(int seq, int ack, int flags, byte[] data) throws IOException {
            if ((flags & RST) != 0) {
                if (established ? seq == receiveNext : ack == sendNext) broke();
                return;
            }
            if (!established) {
                if ((flags & (SYN | ACK)) != (SYN | ACK) || ack != sendNext) return;
                established = true;
                flying.clear();
                first = receiveNext = seq + 1;
                segment(sendNext, ACK, new byte[0]);
                notifyAll();
                return;
            }
            if ((flags & ACK) != 0 && ack - sendNext <= 0) flying.removeIf(s -> s.next() - ack <= 0);
            if ((flags & FIN) != 0) {
                finKnown = true;
                fin = seq + data.length;
            }
            if (data.length > 0 && seq - receiveNext < WINDOW && seq + data.length - receiveNext > 0) {
                byte[] had = early.get(seq - first);
                if (had == null || had.length < data.length) early.put(seq - first, data);
                while (!early.isEmpty() && early.firstKey() <= receiveNext - first) {
                    int from = early.firstKey();
                    byte[] d = early.remove(from);
                    int skip = receiveNext - first - from;
                    if (skip >= d.length) continue;
                    ready.add(skip == 0 ? d : Arrays.copyOfRange(d, skip, d.length));
                    waiting += d.length - skip;
                    receiveNext += d.length - skip;
                }
            }
            if (finKnown && !ended && receiveNext == fin) {
                receiveNext++;
                ended = true;
            }
            // seq sprzed końca to pytanie serwera, czy jeszcze słuchamy
            if (data.length > 0 || (flags & (FIN | SYN)) != 0 || seq - receiveNext < 0) segment(sendNext, ACK, new byte[0]);
            notifyAll();
        }

        private synchronized void broke() {
            broken = true;
            notifyAll();
        }

        /** Odpowiedź już jest, więc nie ma na co czekać: RST zamyka obie strony od razu. */
        @Override
        public void close() {
            open.remove(localPort, this);
            synchronized (this) {
                if (broken) return;
                broken = true;
                try {
                    if (established) segment(sendNext, RST | ACK, new byte[0]);
                } catch (IOException e) {
                    // tunelu już nie ma
                }
                notifyAll();
            }
        }

        private void segment(int seq, int flags, byte[] data) throws IOException {
            int options = (flags & SYN) != 0 ? 4 : 0;
            int size = 20 + options + data.length;
            byte[] p = new byte[20 + size];
            p[0] = 0x45;
            p[2] = (byte) (p.length >> 8);
            p[3] = (byte) p.length;
            int id;
            synchronized (random) {
                id = ipId++;
            }
            p[4] = (byte) (id >> 8);
            p[5] = (byte) id;
            p[6] = 0x40;
            p[8] = 64;
            p[9] = 6;
            OpenVpn.put(p, 12, own.get());
            OpenVpn.put(p, 16, remote);
            check(p, 10, sum(p, 0, 20, 0));
            p[20] = (byte) (localPort >> 8);
            p[21] = (byte) localPort;
            p[22] = (byte) (port >> 8);
            p[23] = (byte) port;
            OpenVpn.put(p, 24, seq);
            OpenVpn.put(p, 28, (flags & ACK) != 0 ? receiveNext : 0);
            p[32] = (byte) ((20 + options) / 4 << 4);
            p[33] = (byte) flags;
            int window = Math.max(0, WINDOW - waiting);
            p[34] = (byte) (window >> 8);
            p[35] = (byte) window;
            if (options > 0) {
                p[40] = 2;
                p[41] = 4;
                p[42] = (byte) (MSS >> 8);
                p[43] = (byte) MSS;
            }
            System.arraycopy(data, 0, p, 40 + options, data.length);
            check(p, 36, sum(p, 20, size, sum(p, 12, 8, 6 + size)));
            link.send(p);
        }
    }

    private static long sum(byte[] b, int at, int n, long start) {
        long s = start;
        for (int i = 0; i < n; i++) s += (b[at + i] & 0xffL) << ((i & 1) == 0 ? 8 : 0);
        return s;
    }

    private static void check(byte[] b, int at, long sum) {
        while (sum > 0xffff) sum = (sum & 0xffff) + (sum >> 16);
        b[at] = (byte) (~sum >> 8);
        b[at + 1] = (byte) ~sum;
    }

    private static long now() {
        return System.nanoTime() / 1_000_000;
    }
}
