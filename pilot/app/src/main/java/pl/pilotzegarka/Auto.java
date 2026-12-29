package pl.pilotzegarka;

import android.Manifest;
import android.annotation.SuppressLint;
import android.content.Context;
import android.media.AudioFormat;
import android.media.AudioRecord;
import android.media.MediaRecorder;
import android.os.BatteryManager;
import android.os.Handler;
import android.os.SystemClock;
import android.util.Log;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Czuwanie: aparat sam robi zdjęcie albo nagrywa film, gdy zobaczy ruch, usłyszy dwa
 * klaśnięcia albo co ustalony czas. Działa dalej, gdy zegarek odejdzie,
 * aż ktoś je wyłączy.
 * Wszystko poza słuchaniem i liczeniem ruchu dzieje się na głównym wątku.
 */
final class Auto {
    static final int FILM = 1, PHOTO = 2, CLAPS = 3, EVERY = 4;
    private static final int STEP_MS = 200;
    /** dłuższy film jest dzielony, żeby awaria nie zabrała całego */
    private static final long LONGEST_MS = 10 * 60_000;
    private static final int LOW_BATTERY = 5;

    final Motion motion = new Motion();
    private final Context context;
    private final Handler main;
    private final Camera camera;
    volatile int mode, sense = 1;
    /** kiedy ostatnio widać było ruch */
    volatile long moved;
    private volatile long from;
    private volatile boolean clapped;
    private int wait, delay, series, caught;
    private long rest, batteryAt;
    private Thread ear;

    Auto(Context c, Handler main, Camera camera) {
        context = c;
        this.main = main;
        this.camera = camera;
    }

    /** Włącza czuwanie albo zmienia ustawienia trwającego. Zwraca powód odmowy. */
    String start(JSONObject q) {
        int m = Math.max(FILM, Math.min(EVERY, q.optInt("co")));
        if (mode != 0 && m != mode) return "robi";
        if (m == CLAPS && !CameraService.allowed(context, Manifest.permission.RECORD_AUDIO)) return "mikrofon";
        sense = Math.max(0, Math.min(2, q.optInt("czul", 1)));
        wait = Math.max(3, Math.min(600, q.optInt("po", 10)));
        delay = Math.max(0, Math.min(10, q.optInt("czas")));
        series = Math.max(1, Math.min(10, q.optInt("seria", 1)));
        if (mode != 0) return "";
        long now = SystemClock.elapsedRealtime();
        from = now + Math.max(0, Math.min(60, q.optInt("start"))) * 1000L;
        moved = rest = batteryAt = 0;
        caught = 0;
        clapped = false;
        motion.reset();
        mode = m;
        if (m == CLAPS) listen();
        camera.signal();
        camera.autoChanged();
        main.postDelayed(step, STEP_MS);
        return "";
    }

    void stop() {
        if (mode == 0) return;
        boolean film = mode == FILM;
        mode = 0;
        main.removeCallbacks(step);
        if (ear != null) ear.interrupt();
        ear = null;
        if (film) camera.endFilm();
        camera.autoChanged();
    }

    /** Z wątku podglądu. Od pierwszego ruchu do nagrywania ma minąć jak najmniej czasu. */
    void saw(long now) {
        boolean first = now - moved > 1000;
        moved = now;
        if (first) main.post(hurry);
    }

    private final Runnable hurry = this::hurry;

    private void hurry() {
        main.removeCallbacks(step);
        step();
    }

    /** Czy liczyć ruch na tej klatce. Zaczyna chwilę wcześniej, żeby poznać tło. */
    boolean looks(long now) {
        return (mode == FILM || mode == PHOTO) && now > from - 2000;
    }

    void state(JSONObject s, long now) throws JSONException {
        s.put("auto", mode);
        if (mode == 0) return;
        s.put("zlap", caught);
        if (now < from) s.put("start", from - now);
        else if (mode <= PHOTO && moved > 0 && now - moved < 1000) s.put("ruch", 1);
    }

    /** Koniec filmu. Po nieudanym daje chwilę przerwy. */
    void filmed(boolean bad) {
        if (mode == FILM) rest = SystemClock.elapsedRealtime() + (bad ? 5000 : 500);
    }

    private final Runnable step = this::step;

    private void step() {
        if (mode == 0) return;
        main.postDelayed(step, STEP_MS);
        long now = SystemClock.elapsedRealtime();
        if (now > batteryAt) {
            batteryAt = now + 60_000;
            int left = context.getSystemService(BatteryManager.class).getIntProperty(BatteryManager.BATTERY_PROPERTY_CAPACITY);
            // rozładowany telefon nie dokończyłby filmu
            if (left > 0 && left <= LOW_BATTERY && !context.getSystemService(BatteryManager.class).isCharging()) {
                stop();
                camera.ended("Słaba bateria.");
                return;
            }
        }
        if (now < from) {
            moved = 0;
            clapped = false;
            return;
        }
        long film = camera.filming();
        if (mode == FILM && film >= 0) {
            // wolny telefon zaczyna zapisywać z opóźnieniem, a film bez klatek przepada
            boolean any = camera.written() > 1000 || film > 60_000;
            if (any && now - moved > wait * 1000L || film > LONGEST_MS) camera.endFilm();
            return;
        }
        boolean moves = moved > 0 && now - moved < 600;
        if (now < rest || !camera.free()) {
            clapped = false;
            return;
        }
        if (mode == FILM && moves) {
            caught++;
            camera.begin(true, 0, 1);
            camera.caught(true);
        } else if (mode == PHOTO && moves) {
            rest = now + wait * 1000L;
            caught++;
            camera.begin(false, 0, series);
            camera.caught(false);
        } else if (mode == CLAPS && clapped) {
            // pikanie i migawka nie mogą udawać klaśnięcia
            clapped = false;
            rest = now + delay * 1000L + 2500;
            caught++;
            camera.begin(false, delay, series);
        } else if (mode == EVERY) {
            rest = now + wait * 1000L;
            caught++;
            camera.begin(false, 0, series);
        }
    }

    @SuppressLint("MissingPermission") // sprawdzone w start
    private void listen() {
        ear = new Thread(() -> {
            int size = Math.max(AudioRecord.getMinBufferSize(Claps.RATE, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT), Claps.RATE / 2);
            AudioRecord mic = null;
            try {
                mic = new AudioRecord(MediaRecorder.AudioSource.VOICE_RECOGNITION, Claps.RATE, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT, size);
                mic.startRecording();
                Claps claps = new Claps();
                short[] part = new short[Claps.RATE / 25];
                while (mode == CLAPS && !Thread.currentThread().isInterrupted()) {
                    int n = mic.read(part, 0, part.length);
                    if (n < 0) throw new IllegalStateException("mikrofon " + n);
                    if (claps.feed(part, n, sense)) clapped = true;
                }
            } catch (RuntimeException e) {
                Log.w("Pilot", "klaśnięcia", e);
                main.post(this::deaf);
            } finally {
                if (mic != null) mic.release();
            }
        }, "klaśnięcia");
        ear.start();
    }

    /** Mikrofon zajęty albo zepsuty. */
    private void deaf() {
        if (mode != CLAPS) return;
        stop();
        camera.fail("mikrofon", null);
        camera.ended("Mikrofon jest zajęty.");
    }
}
