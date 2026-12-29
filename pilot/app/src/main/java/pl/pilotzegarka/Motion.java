package pl.pilotzegarka;

import java.nio.ByteBuffer;
import java.util.Arrays;

/**
 * Wykrywa ruch w obrazie. Porównuje jasność w siatce pól z tłem, które samo się
 * powoli odświeża, więc odłożona rzecz po kilku sekundach przestaje być ruchem.
 * Zmiana jasności całego obrazu (chmura, automat aparatu) się nie liczy.
 */
final class Motion {
    static final int COLS = 32, ROWS = 24, ALL = COLS * ROWS;
    /** ile klatek poznaje obraz na początku */
    private static final int LEARN = 8;
    // mała, średnia, duża czułość
    private static final int[] DIFF = {24, 15, 9}, FIELDS = {24, 10, 4};

    private final float[] back = new float[ALL], now = new float[ALL], diff = new float[ALL], sorted = new float[ALL];
    private int seen, row;

    synchronized void reset() {
        seen = 0;
        row = 0;
    }

    /** Obraz RGBA. Zwraca true, gdy widać ruch. */
    boolean frame(ByteBuffer b, int line, int step, int w, int h, int sense) {
        float[] cells = new float[ALL];
        for (int r = 0; r < ROWS; r++) {
            for (int c = 0; c < COLS; c++) {
                int sum = 0, n = 0;
                for (int y = r * h / ROWS; y < (r + 1) * h / ROWS; y += 4) {
                    for (int x = c * w / COLS; x < (c + 1) * w / COLS; x += 4) {
                        int o = y * line + x * step;
                        sum += (b.get(o) & 255) * 77 + (b.get(o + 1) & 255) * 150 + (b.get(o + 2) & 255) * 29;
                        n++;
                    }
                }
                cells[r * COLS + c] = n == 0 ? 0 : sum / 256f / n;
            }
        }
        return cells(cells, sense);
    }

    synchronized boolean cells(float[] in, int sense) {
        System.arraycopy(in, 0, now, 0, ALL);
        if (seen < LEARN) {
            // na początku aparat ustawia jasność i ostrość
            for (int i = 0; i < ALL; i++) back[i] = seen == 0 ? now[i] : back[i] + (now[i] - back[i]) * 0.5f;
            seen++;
            return false;
        }
        for (int i = 0; i < ALL; i++) sorted[i] = diff[i] = now[i] - back[i];
        Arrays.sort(sorted);
        float whole = sorted[ALL / 2];
        // w ciemności obraz szumi, więc próg rośnie razem z typową różnicą
        for (int i = 0; i < ALL; i++) sorted[i] = Math.abs(diff[i] - whole);
        Arrays.sort(sorted);
        float least = Math.max(DIFF[sense], sorted[ALL / 2] * 6);
        int n = 0;
        for (int i = 0; i < ALL; i++) {
            if (Math.abs(diff[i] - whole) > least) n++;
            back[i] += diff[i] * 0.12f;
        }
        // skok jasności całego obrazu: zapalone światło, a nie ruch
        if (Math.abs(whole) > 30) {
            reset();
            return false;
        }
        row = n >= FIELDS[sense] ? row + 1 : 0;
        // duża zmiana wystarczy od razu, mała musi się powtórzyć
        return row >= 2 || n >= FIELDS[sense] * 3;
    }
}
