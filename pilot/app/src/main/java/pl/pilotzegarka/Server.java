package pl.pilotzegarka;

import java.io.BufferedInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.nio.charset.StandardCharsets;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Mały serwer HTTP tylko dla tego telefonu. Pyta go Zepp, w którym działa
 * połowa apki z zegarka. Przyjmuje wyłącznie POST z application/json: strona
 * w przeglądarce nie wyśle takiego zapytania bez zgody serwera, a tej nie dajemy.
 */
final class Server {
    interface Handler {
        String answer(String json) throws Exception;
    }

    static final int PORT = 38222;
    private static final int MAX_BODY = 16 * 1024;
    private static final int MAX_HEAD = 8 * 1024;

    private final ExecutorService pool = Executors.newFixedThreadPool(6);
    private final Handler handler;
    private final int port;
    private volatile ServerSocket socket;

    Server(int port, Handler handler) {
        this.port = port;
        this.handler = handler;
    }

    void start() throws IOException {
        ServerSocket s = new ServerSocket();
        s.setReuseAddress(true);
        s.bind(new java.net.InetSocketAddress(InetAddress.getByAddress(new byte[] {127, 0, 0, 1}), port), 8);
        socket = s;
        Thread t = new Thread(() -> {
            while (!s.isClosed()) {
                try {
                    Socket c = s.accept();
                    pool.execute(() -> serve(c));
                } catch (IOException | java.util.concurrent.RejectedExecutionException e) {
                    // zamknięty albo zerwane połączenie
                }
            }
        }, "pilot-http");
        t.setDaemon(true);
        t.start();
    }

    void stop() {
        try {
            if (socket != null) socket.close();
        } catch (IOException e) {
            // i tak kończymy
        }
        pool.shutdownNow();
    }

    private void serve(Socket c) {
        try (Socket s = c) {
            s.setSoTimeout(5000);
            InputStream in = new BufferedInputStream(s.getInputStream());
            OutputStream out = s.getOutputStream();
            String first = line(in);
            int length = -1;
            boolean json = false;
            boolean local = false;
            int head = first.length();
            for (String l = line(in); !l.isEmpty(); l = line(in)) {
                head += l.length();
                if (head > MAX_HEAD) throw new IOException("za długi nagłówek");
                String low = l.toLowerCase(Locale.ROOT);
                if (low.startsWith("content-length:")) length = Integer.parseInt(low.substring(15).trim());
                if (low.startsWith("content-type:")) json = low.contains("application/json");
                if (low.startsWith("host:")) {
                    String host = low.substring(5).trim();
                    local = host.equals("127.0.0.1:" + port) || host.equals("localhost:" + port);
                }
            }
            if (!first.startsWith("POST /zegarek ")) {
                reply(out, "404 Not Found", "{}");
                return;
            }
            if (!json || !local) {
                reply(out, "403 Forbidden", "{}");
                return;
            }
            if (length < 0 || length > MAX_BODY) {
                reply(out, "400 Bad Request", "{}");
                return;
            }
            byte[] body = new byte[length];
            for (int n = 0; n < length; ) {
                int k = in.read(body, n, length - n);
                if (k < 0) throw new IOException("ucięte zapytanie");
                n += k;
            }
            String answer;
            try {
                answer = handler.answer(new String(body, StandardCharsets.UTF_8));
            } catch (Exception e) {
                android.util.Log.w("Pilot", "zapytanie", e);
                answer = "{\"e\":\"blad\"}";
            }
            reply(out, "200 OK", answer);
        } catch (Exception e) {
            // klient się rozłączył
        }
    }

    private static String line(InputStream in) throws IOException {
        ByteArrayOutputStream b = new ByteArrayOutputStream();
        for (int c = in.read(); c != '\n'; c = in.read()) {
            if (c < 0 || b.size() > MAX_HEAD) throw new IOException("zły nagłówek");
            if (c != '\r') b.write(c);
        }
        return b.toString("UTF-8");
    }

    private static void reply(OutputStream out, String status, String body) throws IOException {
        byte[] b = body.getBytes(StandardCharsets.UTF_8);
        out.write(("HTTP/1.1 " + status + "\r\nContent-Type: application/json; charset=utf-8\r\nContent-Length: " + b.length
                + "\r\nConnection: close\r\n\r\n").getBytes(StandardCharsets.US_ASCII));
        out.write(b);
        out.flush();
    }
}
