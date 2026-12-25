package pl.pilotzegarka;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.Locale;

/** Jedno zapytanie HTTP po gotowym połączeniu, zwykłym albo z tunelu. */
final class Http {
    private static final int MAX = 1 << 20;

    static final class Reply {
        final int status;
        final String body;

        Reply(int status, String body) {
            this.status = status;
            this.body = body;
        }
    }

    static Reply call(InputStream in, OutputStream out, String host, String method, String path, String json) throws IOException {
        byte[] body = json == null ? new byte[0] : json.getBytes(StandardCharsets.UTF_8);
        String head = method + " " + path + " HTTP/1.1\r\nHost: " + host + "\r\nAccept: application/json\r\nConnection: close\r\n"
                + (json == null ? "" : "Content-Type: application/json\r\nContent-Length: " + body.length + "\r\n") + "\r\n";
        byte[] h = head.getBytes(StandardCharsets.US_ASCII);
        byte[] all = new byte[h.length + body.length];
        System.arraycopy(h, 0, all, 0, h.length);
        System.arraycopy(body, 0, all, h.length, body.length);
        out.write(all, 0, all.length);
        out.flush();

        int status;
        int length;
        boolean chunked;
        do {
            String[] first = line(in).split(" ");
            if (first.length < 2 || !first[0].startsWith("HTTP/")) throw new IOException("To nie jest serwer Klima.");
            try {
                status = Integer.parseInt(first[1]);
            } catch (NumberFormatException e) {
                throw new IOException("To nie jest serwer Klima.");
            }
            length = -1;
            chunked = false;
            for (String l = line(in); !l.isEmpty(); l = line(in)) {
                String low = l.toLowerCase(Locale.ROOT);
                if (low.startsWith("content-length:")) length = size(low.substring(15).trim(), 10);
                if (low.startsWith("transfer-encoding:")) chunked = low.contains("chunked");
            }
        } while (status == 100);
        ByteArrayOutputStream b = new ByteArrayOutputStream();
        if (status == 204 || status == 304) length = 0;
        if (chunked) {
            for (int n = size(line(in).split(";")[0].trim(), 16); n > 0; n = size(line(in).split(";")[0].trim(), 16)) {
                copy(in, b, n);
                line(in);
            }
        } else copy(in, b, length);
        return new Reply(status, b.toString("UTF-8"));
    }

    private static int size(String s, int radix) throws IOException {
        try {
            int n = Integer.parseInt(s, radix);
            if (n >= 0 && n <= MAX) return n;
        } catch (NumberFormatException e) {
            // niżej
        }
        throw new IOException("Zła odpowiedź serwera.");
    }

    // n < 0: do końca połączenia
    private static void copy(InputStream in, ByteArrayOutputStream to, int n) throws IOException {
        byte[] b = new byte[8192];
        for (int left = n; left != 0; ) {
            int k = in.read(b, 0, n < 0 ? b.length : Math.min(left, b.length));
            if (k < 0) {
                if (n < 0) return;
                throw new IOException("Ucięta odpowiedź serwera.");
            }
            to.write(b, 0, k);
            if (to.size() > MAX) throw new IOException("Za długa odpowiedź serwera.");
            if (n > 0) left -= k;
        }
    }

    private static String line(InputStream in) throws IOException {
        ByteArrayOutputStream b = new ByteArrayOutputStream();
        for (int c = in.read(); c != '\n'; c = in.read()) {
            if (c < 0 || b.size() > 8192) throw new IOException("Ucięta odpowiedź serwera.");
            if (c != '\r') b.write(c);
        }
        return b.toString("UTF-8");
    }
}
