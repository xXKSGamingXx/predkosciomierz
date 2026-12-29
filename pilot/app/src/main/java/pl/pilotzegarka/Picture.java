package pl.pilotzegarka;

import java.nio.ByteBuffer;
import java.util.Arrays;

/**
 * Obrazek w formacie, który zegarek rysuje bez przeróbek: paleta 256 kolorów
 * i jeden bajt na piksel. Czysta Java, żeby dało się ją sprawdzić bez telefonu.
 */
final class Picture {
    static final int HEAD = 64 + 256 * 4;
    private static final int CELLS = 1 << 15;

    private final int[] count = new int[CELLS];
    private final long[] red = new long[CELLS], green = new long[CELLS], blue = new long[CELLS];
    private final int[] used = new int[CELLS];
    private final short[] index = new short[CELLS];
    private final int[] palette = new int[256];
    private int colors;
    private int[] rgb = new int[0], sums = new int[0];

    /**
     * Zmniejsza wycinek obrazu RGBA, uśredniając piksele, i zapisuje w formacie zegarka.
     * line: bajtów w wierszu, step: bajtów na piksel.
     */
    byte[] encode(ByteBuffer b, int line, int step, int x, int y, int w, int h, int ow, int oh) {
        if (rgb.length != ow * oh) rgb = new int[ow * oh];
        if (sums.length != ow * 4) sums = new int[ow * 4];
        byte[] row = new byte[w * step];
        for (int oy = 0; oy < oh; oy++) {
            int y0 = y + oy * h / oh, y1 = Math.max(y0 + 1, y + (oy + 1) * h / oh);
            Arrays.fill(sums, 0);
            for (int sy = y0; sy < y1; sy++) {
                b.position(sy * line + x * step);
                b.get(row, 0, Math.min(row.length, b.remaining()));
                for (int ox = 0; ox < ow; ox++) {
                    int x0 = ox * w / ow, x1 = Math.max(x0 + 1, (ox + 1) * w / ow), t = ox * 4;
                    for (int sx = x0; sx < x1; sx++) {
                        int o = sx * step;
                        sums[t] += row[o] & 255;
                        sums[t + 1] += row[o + 1] & 255;
                        sums[t + 2] += row[o + 2] & 255;
                        sums[t + 3]++;
                    }
                }
            }
            for (int ox = 0; ox < ow; ox++) {
                int t = ox * 4, n = sums[t + 3];
                rgb[oy * ow + ox] = sums[t] / n << 16 | sums[t + 1] / n << 8 | sums[t + 2] / n;
            }
        }
        return encode(rgb, ow, oh);
    }

    /** Wielkość obrazka o podanej liczbie pikseli. Szerokość dzieli się przez 16, bo tak układa wiersze zegarek. */
    static int[] size(int pixels, double w, double h) {
        int ow = Math.max(48, (int) Math.round(Math.sqrt(pixels * w / h) / 16) * 16);
        return new int[] {ow, Math.max(32, (int) Math.round(ow * h / w))};
    }

    static int stride(int w) {
        return (w + 15) & ~15;
    }

    private static int cell(int c) {
        return (c >> 9 & 0x7C00) | (c >> 6 & 0x3E0) | (c >> 3 & 0x1F);
    }

    /** rgb: 0xRRGGBB, w * h pikseli */
    byte[] encode(int[] rgb, int w, int h) {
        choose(rgb, w * h);
        int line = stride(w);
        byte[] out = new byte[HEAD + line * h];
        byte[] head = {0x2e, 1, 1, 0, 0, 0, 1, 0x20, 0, 0, 0, 0, (byte) line, (byte) (line >> 8), (byte) h, (byte) (h >> 8), 8, 0x20,
                'S', 'O', 'M', 'H', (byte) w, (byte) (w >> 8), 0, 0, 1};
        System.arraycopy(head, 0, out, 0, head.length);
        for (int i = 0; i < 256; i++) {
            int c = palette[i < colors ? i : 0];
            out[64 + i * 4] = (byte) (c >> 16);
            out[65 + i * 4] = (byte) (c >> 8);
            out[66 + i * 4] = (byte) c;
            out[67 + i * 4] = (byte) 255;
        }
        // połowa błędu koloru przechodzi na sąsiadów, dzięki temu niebo nie ma pasów
        int[] now = new int[(w + 2) * 3], next = new int[(w + 2) * 3];
        for (int y = 0; y < h; y++) {
            int o = HEAD + y * line;
            Arrays.fill(next, 0);
            for (int x = 0; x < w; x++) {
                int c = rgb[y * w + x], e = (x + 1) * 3;
                int r = limit((c >> 16 & 255) + now[e] / 32), g = limit((c >> 8 & 255) + now[e + 1] / 32), b = limit((c & 255) + now[e + 2] / 32);
                int i = nearest(r << 16 | g << 8 | b);
                int p = palette[i];
                out[o + x] = (byte) i;
                spread(now, next, e, r - (p >> 16 & 255), g - (p >> 8 & 255), b - (p & 255));
            }
            int[] t = now;
            now = next;
            next = t;
        }
        return out;
    }

    private static void spread(int[] now, int[] next, int e, int r, int g, int b) {
        for (int k = 0; k < 3; k++) {
            int d = k == 0 ? r : k == 1 ? g : b;
            if (d == 0) continue;
            now[e + 3 + k] += d * 7;
            next[e - 3 + k] += d * 3;
            next[e + k] += d * 5;
            next[e + 3 + k] += d;
        }
    }

    private static int limit(int v) {
        return v < 0 ? 0 : Math.min(v, 255);
    }

    private int nearest(int c) {
        int at = cell(c);
        if (index[at] >= 0) return index[at];
        int best = 0, dist = Integer.MAX_VALUE;
        int r = c >> 16 & 255, g = c >> 8 & 255, b = c & 255;
        for (int i = 0; i < colors; i++) {
            int p = palette[i];
            int dr = r - (p >> 16 & 255), dg = g - (p >> 8 & 255), db = b - (p & 255);
            int d = 3 * dr * dr + 5 * dg * dg + 2 * db * db;
            if (d < dist) {
                dist = d;
                best = i;
            }
        }
        index[at] = (short) best;
        return best;
    }

    /** Dobór palety: najszersze pudełko kolorów dzielimy w połowie, aż jest ich 256. */
    private void choose(int[] rgb, int size) {
        Arrays.fill(count, 0);
        Arrays.fill(red, 0);
        Arrays.fill(green, 0);
        Arrays.fill(blue, 0);
        Arrays.fill(index, (short) -1);
        int n = 0;
        for (int i = 0; i < size; i++) {
            int c = rgb[i], k = cell(c);
            if (count[k]++ == 0) used[n++] = k;
            red[k] += c >> 16 & 255;
            green[k] += c >> 8 & 255;
            blue[k] += c & 255;
        }
        int[] from = new int[256], to = new int[256], axis = new int[256];
        long[] score = new long[256];
        to[0] = n;
        measure(0, from, to, axis, score);
        colors = 1;
        while (colors < 256) {
            int b = 0;
            for (int i = 1; i < colors; i++) if (score[i] > score[b]) b = i;
            if (score[b] == 0) break;
            int cut = split(from[b], to[b], axis[b]);
            from[colors] = cut;
            to[colors] = to[b];
            to[b] = cut;
            measure(b, from, to, axis, score);
            measure(colors, from, to, axis, score);
            colors++;
        }
        for (int i = 0; i < colors; i++) {
            long r = 0, g = 0, b = 0, all = 0;
            for (int j = from[i]; j < to[i]; j++) {
                int k = used[j];
                r += red[k];
                g += green[k];
                b += blue[k];
                all += count[k];
            }
            palette[i] = (int) (r / all) << 16 | (int) (g / all) << 8 | (int) (b / all);
        }
    }

    private static int part(int cell, int axis) {
        return cell >> (10 - axis * 5) & 31;
    }

    private void measure(int i, int[] from, int[] to, int[] axis, long[] score) {
        long all = 0;
        int wide = 0;
        int[] lo = {31, 31, 31}, hi = {0, 0, 0};
        for (int j = from[i]; j < to[i]; j++) {
            all += count[used[j]];
            for (int a = 0; a < 3; a++) {
                int v = part(used[j], a);
                if (v < lo[a]) lo[a] = v;
                if (v > hi[a]) hi[a] = v;
            }
        }
        for (int a = 1; a < 3; a++) if (hi[a] - lo[a] > hi[wide] - lo[wide]) wide = a;
        int range = hi[wide] - lo[wide];
        axis[i] = wide;
        score[i] = range == 0 ? 0 : (long) (Math.sqrt(all) * range * range * 16) + 1;
    }

    /** Układa pudełko według osi i zwraca miejsce cięcia w połowie pikseli. */
    private int split(int from, int to, int axis) {
        int[] start = new int[33];
        long[] weight = new long[32];
        long all = 0;
        for (int j = from; j < to; j++) {
            int v = part(used[j], axis);
            start[v + 1]++;
            weight[v] += count[used[j]];
            all += count[used[j]];
        }
        for (int v = 0; v < 32; v++) start[v + 1] += start[v];
        int[] place = start.clone();
        int[] sorted = new int[to - from];
        for (int j = from; j < to; j++) sorted[place[part(used[j], axis)]++] = used[j];
        System.arraycopy(sorted, 0, used, from, sorted.length);
        long sum = 0;
        for (int v = 0; v < 31; v++) {
            sum += weight[v];
            if (sum * 2 >= all && start[v + 1] > 0) return from + Math.min(start[v + 1], start[lastStep(start)]);
        }
        return from + start[lastStep(start)];
    }

    /** Ostatnia granica, za którą coś jeszcze zostaje. */
    private static int lastStep(int[] start) {
        int v = 31;
        while (start[v] == start[32]) v--;
        return v;
    }
}
