package pl.pilotzegarka;

import java.nio.ByteBuffer;
import java.util.Random;

/** Próby wykrywania ruchu i klaśnięć, bez telefonu. Uruchamia je proby/uruchom.sh */
public final class Proby {
    private static int bad;
    private static final Random R = new Random(7);

    private static void ok(String what, boolean yes) {
        System.out.println((yes ? "OK  " : "ZLE ") + what);
        if (!yes) bad++;
    }

    private static final int W = 640, H = 480;

    /** Scena z szumem: light to jasność całości, x położenie człowieka (poniżej zera: nikogo). */
    private static ByteBuffer scene(double light, int noise, int x, int size) {
        ByteBuffer b = ByteBuffer.allocateDirect(W * H * 4);
        for (int y = 0; y < H; y++) for (int i = 0; i < W; i++) {
            double v = 60 + 90.0 * y / H + ((i / 80 + y / 80) % 2) * 30;
            if (x >= 0 && i >= x && i < x + size && y >= 200 && y < 200 + size * 2) v = 35;
            int p = (int) Math.max(0, Math.min(255, v * light + R.nextGaussian() * noise));
            int o = (y * W + i) * 4;
            b.put(o, (byte) p).put(o + 1, (byte) p).put(o + 2, (byte) p).put(o + 3, (byte) 255);
        }
        return b;
    }

    private interface Shot {
        ByteBuffer at(int i);
    }

    private static int hits(int sense, int frames, Shot s) {
        Motion m = new Motion();
        for (int i = 0; i < 12; i++) m.frame(scene(1, 6, -1, 0), W * 4, 4, W, H, sense);
        int n = 0;
        for (int i = 0; i < frames; i++) if (m.frame(s.at(i), W * 4, 4, W, H, sense)) n++;
        return n;
    }

    private static void motion() {
        for (int k = 0; k < 3; k++) {
            int sense = k;
            ok("spokój, czułość " + k, hits(sense, 60, i -> scene(1, 6, -1, 0)) == 0);
            ok("idący człowiek, czułość " + k, hits(sense, 25, i -> scene(1, 6, i * 25, 70)) >= 15);
            ok("chmura ściemnia obraz, czułość " + k, hits(sense, 50, i -> scene(1 - i * 0.008, 6, -1, 0)) == 0);
            ok("zapalone światło, czułość " + k, hits(sense, 30, i -> scene(i < 5 ? 1 : 1.5, 6, -1, 0)) == 0);
        }
        ok("szybkie przejście widać od razu", hits(1, 2, i -> scene(1, 6, 100 + i * 150, 70)) >= 1);
        ok("ciemno i dużo szumu", hits(1, 60, i -> scene(0.9, 30, -1, 0)) == 0);
        ok("mały ruch daleko: duża czułość widzi", hits(2, 20, i -> scene(1, 6, 100 + i * 12, 26)) >= 8);
        ok("mały ruch daleko: mała czułość pomija", hits(0, 20, i -> scene(1, 6, 100 + i * 12, 26)) == 0);
        Motion m = new Motion();
        int last = -1;
        for (int i = 0; i < 80; i++) if (m.frame(scene(1, 6, i < 15 ? -1 : 300, 80), W * 4, 4, W, H, 1)) last = i;
        ok("postawiona rzecz przestaje być ruchem po " + (last - 15) / 5.0 + " s", last > 15 && last < 45);
    }

    private static short[] quiet(int ms, int noise) {
        short[] s = new short[ms * 16];
        for (int i = 0; i < s.length; i++) s[i] = (short) (R.nextGaussian() * noise);
        return s;
    }

    private static void clap(short[] s, int ms, int loud) {
        for (int i = 0; i < 1600 && ms * 16 + i < s.length; i++) add(s, ms * 16 + i, R.nextGaussian() * loud * Math.exp(-i / 130.0));
    }

    private static void add(short[] s, int i, double v) {
        s[i] = (short) Math.max(-32768, Math.min(32767, s[i] + v));
    }

    private static int count(short[] s, int sense) {
        Claps c = new Claps();
        int n = 0;
        short[] part = new short[512];
        for (int i = 0; i + 512 <= s.length; i += 512) {
            System.arraycopy(s, i, part, 0, 512);
            if (c.feed(part, 512, sense)) n++;
        }
        return n;
    }

    private static void claps() {
        short[] s = quiet(3000, 40);
        clap(s, 1000, 9000);
        clap(s, 1350, 8000);
        ok("dwa klaśnięcia", count(s, 1) == 1);
        s = quiet(3000, 40);
        clap(s, 1000, 9000);
        ok("jedno klaśnięcie to za mało", count(s, 1) == 0);
        s = quiet(4000, 40);
        clap(s, 1000, 9000);
        clap(s, 2300, 9000);
        ok("dwa z długą przerwą to za mało", count(s, 1) == 0);
        s = quiet(3000, 40);
        clap(s, 1000, 1500);
        clap(s, 1400, 1500);
        ok("ciche z daleka: duża czułość słyszy, mała nie", count(s, 2) == 1 && count(s, 0) == 0);
        s = quiet(10_000, 40);
        for (int k = 0; k < 24; k++) for (int i = 0; i < 4000; i++)
            add(s, k * 6400 + i, 9000 * Math.sin(i * 0.09) * Math.sin(Math.PI * i / 4000) + R.nextGaussian() * 900 * Math.sin(Math.PI * i / 4000));
        ok("mowa", count(s, 1) == 0);
        s = quiet(10_000, 2500);
        ok("szum wody", count(s, 1) == 0);
        s = quiet(8000, 40);
        for (int i = 0; i < s.length; i++) add(s, i, 7000 * Math.sin(i * 0.2) + 5000 * Math.sin(i * 0.31) * (1 + Math.sin(i * 0.0008)));
        ok("muzyka", count(s, 1) == 0);
        s = quiet(9000, 300);
        clap(s, 6000, 12000);
        clap(s, 6400, 12000);
        ok("klaśnięcia w hałasie", count(s, 1) == 1);
    }

    public static void main(String[] a) {
        motion();
        claps();
        if (bad > 0) System.exit(1);
    }
}
