package pl.pilotzegarka;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.BitmapShader;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.ColorMatrix;
import android.graphics.ColorMatrixColorFilter;
import android.graphics.Paint;
import android.graphics.Rect;
import android.graphics.RectF;
import android.graphics.Shader;
import android.net.Uri;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.URL;

/** Okładka przygotowana na zegarek: mały kwadrat z zaokrąglonymi rogami. */
final class Covers {
    static final class Cover {
        final byte[] png;
        final int color;

        Cover(byte[] png, int color) {
            this.png = png;
            this.color = color;
        }
    }

    private static final int MAX_BYTES = 12 * 1024 * 1024;

    private Covers() {}

    static Cover make(Context context, Object source, int size, int radius) throws IOException {
        byte[] raw = source instanceof byte[] ? (byte[]) source : read(context, (Uri) source);
        BitmapFactory.Options o = new BitmapFactory.Options();
        o.inJustDecodeBounds = true;
        BitmapFactory.decodeByteArray(raw, 0, raw.length, o);
        if (o.outWidth <= 0 || o.outHeight <= 0) throw new IOException("to nie obrazek");
        o.inSampleSize = 1;
        while (Math.min(o.outWidth, o.outHeight) / (o.inSampleSize * 2) >= size * 2) o.inSampleSize *= 2;
        o.inJustDecodeBounds = false;
        Bitmap b = BitmapFactory.decodeByteArray(raw, 0, raw.length, o);
        if (b == null) throw new IOException("zepsuty obrazek");

        Bitmap flat = square(b, size);
        int color = tint(flat);
        Bitmap round = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888);
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        p.setShader(new BitmapShader(flat, Shader.TileMode.CLAMP, Shader.TileMode.CLAMP));
        new Canvas(round).drawRoundRect(new RectF(0, 0, size, size), radius, radius, p);
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        round.compress(Bitmap.CompressFormat.PNG, 100, out);
        return new Cover(out.toByteArray(), color);
    }

    // Wysoka okładka książki stoi w całości na swoim rozmytym tle, jak w AudioPółce.
    private static Bitmap square(Bitmap b, int size) {
        Bitmap out = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888);
        Canvas c = new Canvas(out);
        c.drawColor(Color.BLACK);
        Paint p = new Paint(Paint.FILTER_BITMAP_FLAG | Paint.ANTI_ALIAS_FLAG);
        int w = b.getWidth();
        int h = b.getHeight();
        int side = Math.min(w, h);
        Rect middle = new Rect((w - side) / 2, (h - side) / 2, (w + side) / 2, (h + side) / 2);
        Rect all = new Rect(0, 0, size, size);
        float ratio = (float) w / h;
        if (ratio > 0.8f && ratio < 1.25f) {
            c.drawBitmap(b, middle, all, p);
            return out;
        }
        Bitmap tiny = b;
        Rect from = middle;
        for (int s = 32; s >= 4; s /= 2) {
            Bitmap next = Bitmap.createBitmap(s, s, Bitmap.Config.ARGB_8888);
            new Canvas(next).drawBitmap(tiny, from, new Rect(0, 0, s, s), p);
            tiny = next;
            from = new Rect(0, 0, s, s);
        }
        Paint dark = new Paint(p);
        ColorMatrix m = new ColorMatrix();
        m.setScale(0.7f, 0.7f, 0.7f, 1);
        dark.setColorFilter(new ColorMatrixColorFilter(m));
        c.drawBitmap(tiny, from, all, dark);
        int nw = Math.round(size * Math.min(1, ratio));
        int nh = Math.round(size / Math.max(1, ratio));
        c.drawBitmap(b, new Rect(0, 0, w, h), new Rect((size - nw) / 2, (size - nh) / 2, (size + nw) / 2, (size + nh) / 2), p);
        return out;
    }

    /** Ciemny odcień okładki na tło odtwarzacza. */
    private static int tint(Bitmap b) {
        long[] s = new long[3];
        for (int y = 0; y < b.getHeight(); y += 4) {
            for (int x = 0; x < b.getWidth(); x += 4) {
                int c = b.getPixel(x, y);
                s[0] += Color.red(c);
                s[1] += Color.green(c);
                s[2] += Color.blue(c);
            }
        }
        long top = Math.max(1, Math.max(s[0], Math.max(s[1], s[2])));
        int r = 0;
        for (long x : s) r = r * 256 + Math.round(42f * x / top);
        return r;
    }

    private static byte[] read(Context context, Uri uri) throws IOException {
        InputStream in;
        if ("https".equals(uri.getScheme())) {
            java.net.URLConnection c = new URL(uri.toString()).openConnection();
            c.setConnectTimeout(5000);
            c.setReadTimeout(5000);
            in = c.getInputStream();
        } else if ("content".equals(uri.getScheme()) || "android.resource".equals(uri.getScheme())) {
            in = context.getContentResolver().openInputStream(uri);
        } else {
            throw new IOException("nieobsługiwany adres okładki");
        }
        if (in == null) throw new IOException("brak okładki");
        try (InputStream i = in) {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buf = new byte[16384];
            for (int n = i.read(buf); n >= 0; n = i.read(buf)) {
                out.write(buf, 0, n);
                if (out.size() > MAX_BYTES) throw new IOException("za duża okładka");
            }
            return out.toByteArray();
        }
    }
}
