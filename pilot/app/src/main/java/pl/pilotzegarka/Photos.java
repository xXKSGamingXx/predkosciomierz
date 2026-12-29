package pl.pilotzegarka;

import android.content.ContentUris;
import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.BitmapRegionDecoder;
import android.graphics.Matrix;
import android.graphics.Rect;
import android.media.ExifInterface;
import android.media.MediaMetadataRetriever;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Date;
import java.util.List;
import java.util.Locale;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Zdjęcia i filmy zrobione z zegarka, w folderze DCIM/Pilot. Android pokazuje
 * tu tylko pliki tej apki, innych zdjęć z telefonu Pilot nie widzi.
 */
final class Photos {
    private static final String DIR = "DCIM/Pilot";
    private static final int MAX = 300;
    /** około sekundy wysyłania na zegarek */
    private static final int PIXELS = 120_000;
    private static final int MINI = 64;

    private final Context context;
    private final Picture picture = new Picture();

    Photos(Context c) {
        context = c;
    }

    static ContentValues values(boolean film) {
        ContentValues v = new ContentValues();
        String name = (film ? "VID_" : "IMG_") + new SimpleDateFormat("yyyyMMdd_HHmmss_SSS", Locale.ROOT).format(new Date());
        v.put(MediaStore.MediaColumns.DISPLAY_NAME, name);
        v.put(MediaStore.MediaColumns.MIME_TYPE, film ? "video/mp4" : "image/jpeg");
        if (Build.VERSION.SDK_INT >= 29) v.put(MediaStore.MediaColumns.RELATIVE_PATH, DIR);
        else {
            File dir = new File(Environment.getExternalStorageDirectory(), DIR);
            dir.mkdirs();
            v.put(MediaStore.MediaColumns.DATA, new File(dir, name + (film ? ".mp4" : ".jpg")).getPath());
        }
        return v;
    }

    private static Uri table(boolean film) {
        return film ? MediaStore.Video.Media.EXTERNAL_CONTENT_URI : MediaStore.Images.Media.EXTERNAL_CONTENT_URI;
    }

    static String id(boolean film, Uri u) {
        return (film ? "f" : "z") + ContentUris.parseId(u);
    }

    private static Uri uri(String id) {
        if (!id.matches("[zf]\\d{1,18}")) throw new IllegalArgumentException("zły numer zdjęcia");
        return ContentUris.withAppendedId(table(id.charAt(0) == 'f'), Long.parseLong(id.substring(1)));
    }

    /** Od najnowszych. */
    private List<String> list() {
        List<long[]> all = new ArrayList<>();
        for (boolean film : new boolean[] {false, true}) {
            String where = Build.VERSION.SDK_INT >= 29 ? MediaStore.MediaColumns.RELATIVE_PATH + " LIKE ?" : MediaStore.MediaColumns.DATA + " LIKE ?";
            String path = Build.VERSION.SDK_INT >= 29 ? DIR + "/%" : "%/" + DIR + "/%";
            try (Cursor c = context.getContentResolver().query(table(film), new String[] {MediaStore.MediaColumns._ID, MediaStore.MediaColumns.DATE_ADDED},
                    where, new String[] {path}, MediaStore.MediaColumns.DATE_ADDED + " DESC")) {
                for (int n = 0; c != null && n < MAX && c.moveToNext(); n++) all.add(new long[] {c.getLong(1), c.getLong(0), film ? 1 : 0});
            }
        }
        all.sort((a, b) -> a[0] != b[0] ? Long.compare(b[0], a[0]) : Long.compare(b[1], a[1]));
        List<String> ids = new ArrayList<>();
        for (long[] a : all) ids.add((a[2] == 1 ? "f" : "z") + a[1]);
        return ids;
    }

    int count() {
        return list().size();
    }

    String newest() {
        List<String> ids = list();
        return ids.isEmpty() ? "" : ids.get(0);
    }

    void delete(String id) {
        // tylko z własnej listy
        if (list().contains(id)) context.getContentResolver().delete(uri(id), null, null);
    }

    void drop(Uri u) {
        if (!Uri.EMPTY.equals(u)) context.getContentResolver().delete(u, null, null);
    }

    /**
     * Zdjęcie w formacie zegarka: numer na liście (nr) albo id. mini: tylko miniatura.
     * k, x, y: zbliżenie i jego środek.
     */
    synchronized JSONObject show(JSONObject q) throws JSONException, IOException {
        List<String> ids = list();
        String id = q.optString("id");
        int nr = id.isEmpty() ? Math.max(0, Math.min(ids.size() - 1, q.optInt("nr"))) : ids.indexOf(id);
        JSONObject r = new JSONObject().put("ile", ids.size());
        if (ids.isEmpty() || nr < 0) return r.put("e", "pusto");
        id = ids.get(nr);
        r.put("id", id).put("nr", nr).put("at", new JSONArray(Arrays.asList(0, 0)));
        List<byte[]> parts = new ArrayList<>();
        Bitmap b;
        if (id.charAt(0) == 'f') b = film(uri(id), r);
        else b = photo(uri(id), Math.max(1, Math.min(8, q.optDouble("k", 1))), q.optDouble("x", 0.5), q.optDouble("y", 0.5));
        if (b == null) return r.put("e", "zepsute");
        if (q.optInt("mini") != 1) {
            int[] s = Picture.size(PIXELS, b.getWidth(), b.getHeight());
            r.put("w", s[0]).put("h", s[1]);
            parts.add(picture.encode(pixels(b, s[0], s[1]), s[0], s[1]));
        }
        parts.add(picture.encode(mini(b), MINI, MINI));
        Feed.pack(r, parts);
        return r;
    }

    private Bitmap film(Uri u, JSONObject r) throws JSONException, IOException {
        MediaMetadataRetriever m = new MediaMetadataRetriever();
        try {
            m.setDataSource(context, u);
            String ms = m.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION);
            r.put("ms", ms == null ? 0 : Long.parseLong(ms));
            return m.getFrameAtTime(0, MediaMetadataRetriever.OPTION_CLOSEST_SYNC);
        } catch (RuntimeException e) {
            return null;
        } finally {
            m.release();
        }
    }

    private Bitmap photo(Uri u, double zoom, double x, double y) throws IOException {
        int turn;
        try (InputStream in = context.getContentResolver().openInputStream(u)) {
            if (in == null) return null;
            int o = new ExifInterface(in).getAttributeInt(ExifInterface.TAG_ORIENTATION, 1);
            turn = o == ExifInterface.ORIENTATION_ROTATE_90 ? 90 : o == ExifInterface.ORIENTATION_ROTATE_180 ? 180 : o == ExifInterface.ORIENTATION_ROTATE_270 ? 270 : 0;
        }
        try (InputStream in = context.getContentResolver().openInputStream(u)) {
            BitmapRegionDecoder d = in == null ? null : BitmapRegionDecoder.newInstance(in, false);
            if (d == null) return null;
            int w = d.getWidth(), h = d.getHeight();
            // miejsce na obróconym zdjęciu na miejsce w pliku
            double px = turn == 90 ? y : turn == 180 ? 1 - x : turn == 270 ? 1 - y : x;
            double py = turn == 90 ? 1 - x : turn == 180 ? 1 - y : turn == 270 ? x : y;
            int cw = (int) (w / zoom), ch = (int) (h / zoom);
            int left = (int) Math.max(0, Math.min(w - cw, px * w - cw / 2.0)), top = (int) Math.max(0, Math.min(h - ch, py * h - ch / 2.0));
            BitmapFactory.Options o = new BitmapFactory.Options();
            o.inSampleSize = 1;
            while ((long) (cw / (o.inSampleSize * 2)) * (ch / (o.inSampleSize * 2)) >= PIXELS * 2L) o.inSampleSize *= 2;
            Bitmap b = d.decodeRegion(new Rect(left, top, left + cw, top + ch), o);
            d.recycle();
            if (b == null || turn == 0) return b;
            Matrix m = new Matrix();
            m.postRotate(turn);
            return Bitmap.createBitmap(b, 0, 0, b.getWidth(), b.getHeight(), m, true);
        }
    }

    private static int[] pixels(Bitmap from, int w, int h) {
        // po połowie, żeby drobne szczegóły nie zamieniły się w szum
        while (from.getWidth() >= w * 4 && from.getHeight() >= h * 4) from = Bitmap.createScaledBitmap(from, from.getWidth() / 2, from.getHeight() / 2, true);
        Bitmap b = Bitmap.createScaledBitmap(from, w, h, true);
        int[] p = new int[w * h];
        b.getPixels(p, 0, w, 0, 0, w, h);
        for (int i = 0; i < p.length; i++) p[i] &= 0xFFFFFF;
        return p;
    }

    /** Okrągła miniatura na czarnym tle, na przycisk. */
    private static int[] mini(Bitmap b) {
        int s = Math.min(b.getWidth(), b.getHeight());
        int[] p = pixels(Bitmap.createBitmap(b, (b.getWidth() - s) / 2, (b.getHeight() - s) / 2, s, s), MINI, MINI);
        double c = (MINI - 1) / 2.0, r = MINI / 2.0;
        for (int i = 0; i < p.length; i++) {
            double cover = Math.max(0, Math.min(1, r - Math.hypot(i % MINI - c, i / MINI - c)));
            int v = p[i];
            p[i] = (int) ((v >> 16 & 255) * cover) << 16 | (int) ((v >> 8 & 255) * cover) << 8 | (int) ((v & 255) * cover);
        }
        return p;
    }
}
