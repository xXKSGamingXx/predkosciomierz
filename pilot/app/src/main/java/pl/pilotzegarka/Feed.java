package pl.pilotzegarka;

import android.os.SystemClock;
import android.util.Base64;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Kolejka klatek dla zegarka. Tempo dopasowuje się do łącza. */
final class Feed {
    private static final long IDLE_MS = 6000;
    private static final long WAIT_MS = 1200;

    private static final class Frame {
        long at;
        byte[] data;
    }

    private final ArrayDeque<Frame> ready = new ArrayDeque<>();
    /** tyle ma trwać jedna paczka: krócej to straty na łączeniu, dłużej to opóźnienie */
    private final double packMs;
    private int width, height;
    private double fps = 4, rate;
    private long asked, sentAt, sentBytes;
    private boolean closed;

    Feed(double packMs) {
        this.packMs = packMs;
    }

    /** Początek pytania. Zwraca true, gdy klatki trzeba robić od nowa. */
    synchronized boolean open(boolean changed) {
        long now = SystemClock.elapsedRealtime();
        boolean again = changed || now - asked > IDLE_MS;
        if (sentBytes > 0 && now > sentAt && !again) pace(now - sentAt);
        asked = now;
        sentBytes = 0;
        if (again) ready.clear();
        return again;
    }

    /** Dopisuje do odpowiedzi wszystkie klatki od poprzedniego pytania. Na pierwszą chwilę czeka. */
    JSONObject take(JSONObject r) throws JSONException, InterruptedException {
        List<Frame> send;
        synchronized (this) {
            for (long end = SystemClock.elapsedRealtime() + WAIT_MS; ready.isEmpty() && !closed; ) {
                long left = end - SystemClock.elapsedRealtime();
                if (left <= 0) break;
                wait(left);
            }
            int most = (int) Math.ceil(fps * packMs / 470) + 1;
            while (ready.size() > most) ready.pollFirst();
            send = new ArrayList<>(ready);
            ready.clear();
            r.put("w", width).put("h", height);
        }
        if (send.isEmpty()) return r.put("pusto", 1);
        List<byte[]> data = new ArrayList<>();
        JSONArray at = new JSONArray();
        for (Frame f : send) {
            at.put(f.at - send.get(0).at);
            data.add(f.data);
        }
        int size = pack(r.put("at", at), data);
        synchronized (this) {
            sentAt = SystemClock.elapsedRealtime();
            sentBytes = size;
        }
        return r;
    }

    /** Skleja obrazki w jedną paczkę i zapisuje ich wielkości. */
    static int pack(JSONObject r, List<byte[]> parts) throws JSONException {
        int size = 0;
        JSONArray sizes = new JSONArray();
        for (byte[] p : parts) {
            sizes.put(p.length);
            size += p.length;
        }
        byte[] all = new byte[size];
        int o = 0;
        for (byte[] p : parts) {
            System.arraycopy(p, 0, all, o, p.length);
            o += p.length;
        }
        r.put("sz", sizes).put("p", Base64.encodeToString(all, Base64.NO_WRAP));
        return size;
    }

    synchronized void put(int w, int h, byte[] data) {
        if (w != width || h != height) ready.clear();
        width = w;
        height = h;
        Frame f = new Frame();
        f.at = SystemClock.elapsedRealtime();
        f.data = data;
        ready.addLast(f);
        while (ready.size() > 24) ready.pollFirst();
        notifyAll();
    }

    /** took to czas wysyłania poprzedniej paczki */
    private void pace(long took) {
        double one = sentBytes / Math.max(1.0, Math.round(sentBytes / (double) frameSize()));
        double seen = sentBytes * 1000.0 / took;
        rate = rate == 0 ? seen : rate * 0.7 + seen * 0.3;
        fps *= Math.max(0.75, Math.min(1.15, packMs / took));
        // nie więcej, niż łącze uniesie przy zmierzonej prędkości
        fps = Math.max(1, Math.min(12, Math.min(fps, Math.max(1, rate * 1.15 / one))));
    }

    private int frameSize() {
        return Picture.HEAD + Picture.stride(Math.max(16, width)) * Math.max(16, height);
    }

    synchronized double fps() {
        return fps;
    }

    /** Czy zegarek jeszcze pyta o klatki. */
    synchronized boolean busy() {
        return SystemClock.elapsedRealtime() - asked < IDLE_MS;
    }

    synchronized void close() {
        closed = true;
        notifyAll();
    }
}
