package pl.pilotzegarka;

/**
 * Szuka dwóch klaśnięć pod rząd. Klaśnięcie to nagły, krótki trzask, dlatego mowa
 * i muzyka, które cichną wolniej, odpadają. Dźwięk nie jest nigdzie zapisywany.
 */
final class Claps {
    static final int RATE = 16_000;
    /** 10 ms */
    private static final int BLOCK = 160;
    private static final int GAP_MIN = 15, GAP_MAX = 75, FADE = 12;
    private static final int[] LEAST = {1400, 700, 300}, TIMES = {9, 6, 4};

    private double sum, floor = 200, before, peak;
    private int filled, last, block, hit = -1000, clap = -1000;

    /** true, gdy właśnie skończyło się drugie klaśnięcie */
    boolean feed(short[] s, int n, int sense) {
        boolean two = false;
        for (int i = 0; i < n; i++) {
            // różnica sąsiednich próbek wycina niskie tony
            double d = s[i] - last;
            last = s[i];
            sum += d * d;
            if (++filled < BLOCK) continue;
            two |= block(Math.sqrt(sum / BLOCK), sense);
            sum = 0;
            filled = 0;
        }
        return two;
    }

    private boolean block(double level, int sense) {
        block++;
        boolean two = false;
        if (peak > 0) {
            // trwa możliwe klaśnięcie: musi szybko ucichnąć
            peak = Math.max(peak, level);
            if (level < peak * 0.25) {
                int gap = hit - clap;
                two = gap >= GAP_MIN && gap <= GAP_MAX;
                clap = two ? -1000 : hit;
                peak = 0;
            } else if (block - hit > FADE) {
                peak = 0;
                clap = -1000;
            }
        } else if (level > LEAST[sense] && level > floor * TIMES[sense] && level > before * 2.5) {
            hit = block;
            peak = level;
        }
        before = level;
        // tło rośnie powoli, a opada szybko
        floor += (level - floor) * (level > floor ? 0.01 : 0.1);
        return two;
    }
}
