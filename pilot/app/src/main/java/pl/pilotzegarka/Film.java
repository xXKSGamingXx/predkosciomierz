package pl.pilotzegarka;

import android.annotation.SuppressLint;
import android.content.ContentValues;
import android.content.Context;
import android.media.AudioFormat;
import android.media.AudioRecord;
import android.media.Image;
import android.media.MediaCodec;
import android.media.MediaCodecInfo;
import android.media.MediaCodecList;
import android.media.MediaFormat;
import android.media.MediaMuxer;
import android.media.MediaRecorder;
import android.media.MediaScannerConnection;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.os.ParcelFileDescriptor;
import android.os.SystemClock;
import android.provider.MediaStore;
import android.util.Log;
import androidx.camera.core.ImageProxy;
import java.io.IOException;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.IntBuffer;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.ExecutorService;

/**
 * Własna nagrywarka: składa film z klatek podglądu i dźwięku z mikrofonu. Dla telefonów,
 * które nie otwierają kamery w układzie z nagrywaniem, a sam podgląd dają bez kłopotu.
 */
final class Film {
    interface End {
        /** problem: "", "miejsce", "film" albo "krotki". uri jest puste, gdy nic się nie zapisało. */
        void end(Uri uri, String problem, Throwable cause);
    }

    private static final int RATE = 44_100;
    private static final long WAIT_US = 10_000, DEAF_MS = 10_000, FLUSH_MS = 5000, LEAST_SPACE = 50L << 20;

    private static final class Sample {
        final boolean video;
        final ByteBuffer data;
        final long us;
        final int flags;

        Sample(boolean video, ByteBuffer b, long us, int flags) {
            this.video = video;
            data = ByteBuffer.allocate(b.remaining());
            data.put(b).flip();
            this.us = us;
            this.flags = flags;
        }
    }

    private final Context context;
    private final ExecutorService worker;
    private final End end;
    private final boolean sound;
    private volatile boolean stopping;
    private volatile long from, written;

    // tylko wątek worker
    private MediaCodec picture;
    private int width, height, bytes;
    private int[] pixels;
    private byte[] gray;
    private long start, spaceAt;
    private boolean finished;
    private Thread ear;
    private Uri uri = Uri.EMPTY;
    private String path;
    private ParcelFileDescriptor file;

    // pod blokadą this
    private MediaMuxer muxer;
    private MediaFormat pictureFormat, soundFormat;
    private boolean deaf, running;
    private int pictureTrack, soundTrack = -1;
    private long lastPicture = -1, lastSound = -1;
    private final List<Sample> early = new ArrayList<>();

    /** Zaczyna przy pierwszej klatce. worker to wątek, z którego przychodzą klatki. */
    Film(Context c, boolean sound, ExecutorService worker, End end) {
        context = c;
        this.sound = sound;
        this.worker = worker;
        this.end = end;
    }

    /** Od kiedy nagrywa (elapsedRealtime) albo 0. */
    long from() {
        return from;
    }

    /** Ile milisekund filmu jest już zapisane. */
    long written() {
        return written;
    }

    void stop() {
        if (stopping) return;
        stopping = true;
        worker.execute(() -> finish("", null));
    }

    /** Klatka RGBA, już obrócona. */
    void frame(ImageProxy i) {
        if (stopping || finished) return;
        try {
            if (picture == null) start(i.getWidth(), i.getHeight());
            feed(i);
            drain(false);
            long now = SystemClock.elapsedRealtime();
            if (now > spaceAt) {
                spaceAt = now + 2000;
                if (Environment.getExternalStorageDirectory().getUsableSpace() < LEAST_SPACE) finish("miejsce", null);
            }
        } catch (IOException | RuntimeException e) {
            finish("film", e);
        }
    }

    private void start(int w, int h) throws IOException {
        // kodery najpewniej działają z wielokrotnością 16
        width = w & ~15;
        height = h & ~15;
        picture = encoder();
        ContentValues v = Photos.values(true);
        path = v.getAsString(MediaStore.MediaColumns.DATA);
        if (Build.VERSION.SDK_INT >= 29) v.put(MediaStore.MediaColumns.IS_PENDING, 1);
        Uri u = context.getContentResolver().insert(MediaStore.Video.Media.EXTERNAL_CONTENT_URI, v);
        if (u == null) throw new IOException("galeria nie przyjęła filmu");
        uri = u;
        file = context.getContentResolver().openFileDescriptor(u, "rw");
        if (file == null) throw new IOException("nie ma pliku filmu");
        long base = System.nanoTime();
        synchronized (this) {
            muxer = new MediaMuxer(file.getFileDescriptor(), MediaMuxer.OutputFormat.MUXER_OUTPUT_MPEG_4);
            deaf = !sound;
        }
        start = base;
        from = SystemClock.elapsedRealtime();
        if (sound) {
            ear = new Thread(() -> listen(base), "dźwięk filmu");
            ear.start();
        }
    }

    /** Zwykle pierwszy koder jest sprzętowy. Gdy odmówi, próbujemy pozostałych. */
    private MediaCodec encoder() throws IOException {
        List<String> names = new ArrayList<>();
        for (MediaCodecInfo i : new MediaCodecList(MediaCodecList.REGULAR_CODECS).getCodecInfos()) {
            if (!i.isEncoder()) continue;
            for (String t : i.getSupportedTypes()) if (t.equalsIgnoreCase(MediaFormat.MIMETYPE_VIDEO_AVC)) names.add(i.getName());
        }
        Exception last = null;
        for (String name : names) {
            MediaCodec c = null;
            try {
                c = MediaCodec.createByCodecName(name);
                MediaFormat f = MediaFormat.createVideoFormat(MediaFormat.MIMETYPE_VIDEO_AVC, width, height);
                f.setInteger(MediaFormat.KEY_COLOR_FORMAT, MediaCodecInfo.CodecCapabilities.COLOR_FormatYUV420Flexible);
                MediaCodecInfo.VideoCapabilities can = c.getCodecInfo().getCapabilitiesForType(MediaFormat.MIMETYPE_VIDEO_AVC).getVideoCapabilities();
                f.setInteger(MediaFormat.KEY_BIT_RATE, can.getBitrateRange().clamp(Math.max(1_500_000, width * height * 6)));
                f.setInteger(MediaFormat.KEY_FRAME_RATE, 30);
                f.setInteger(MediaFormat.KEY_I_FRAME_INTERVAL, 2);
                c.configure(f, null, null, MediaCodec.CONFIGURE_FLAG_ENCODE);
                c.start();
                MediaFormat in = c.getInputFormat();
                int line = in.containsKey(MediaFormat.KEY_STRIDE) ? in.getInteger(MediaFormat.KEY_STRIDE) : width;
                int rows = in.containsKey(MediaFormat.KEY_SLICE_HEIGHT) ? in.getInteger(MediaFormat.KEY_SLICE_HEIGHT) : height;
                bytes = Math.max(line, width) * Math.max(rows, height) * 3 / 2;
                return c;
            } catch (IOException | RuntimeException e) {
                Log.w("Pilot", "koder " + name, e);
                last = e;
                if (c != null) c.release();
            }
        }
        throw new IOException("żaden koder nie działa", last);
    }

    /** Przelicza klatkę na YUV i daje ją koderowi. Gdy nie nadąża, klatka przepada. */
    private void feed(ImageProxy p) {
        long us = (System.nanoTime() - start) / 1000;
        int i = picture.dequeueInputBuffer(2 * WAIT_US);
        if (i < 0) return;
        ByteBuffer all = picture.getInputBuffer(i);
        int size = all == null ? bytes : Math.min(bytes, all.capacity());
        Image to = picture.getInputImage(i);
        if (to == null) throw new IllegalStateException("koder nie przyjmuje obrazu");
        ImageProxy.PlaneProxy from = p.getPlanes()[0];
        ByteBuffer rgba = from.getBuffer().duplicate();
        rgba.rewind();
        IntBuffer b = rgba.order(ByteOrder.LITTLE_ENDIAN).asIntBuffer();
        int line = from.getRowStride() / 4;
        // środek obrazu, a gdy po obrocie klatka jest mniejsza, reszta zostaje z poprzedniej
        int w = Math.min(width, p.getWidth() & ~1), h = Math.min(height, p.getHeight() & ~1);
        int x0 = (p.getWidth() - w) / 2, y0 = (p.getHeight() - h) / 2;
        if (pixels == null || pixels.length < w) {
            pixels = new int[w];
            gray = new byte[w];
        }
        Image.Plane[] out = to.getPlanes();
        ByteBuffer yy = out[0].getBuffer(), uu = out[1].getBuffer(), vv = out[2].getBuffer();
        int lineY = out[0].getRowStride(), lineU = out[1].getRowStride(), lineV = out[2].getRowStride();
        int stepU = out[1].getPixelStride(), stepV = out[2].getPixelStride();
        for (int y = 0; y < h; y++) {
            b.position((y0 + y) * line + x0);
            b.get(pixels, 0, w);
            for (int x = 0; x < w; x++) {
                int c = pixels[x];
                gray[x] = (byte) ((66 * (c & 255) + 129 * (c >> 8 & 255) + 25 * (c >> 16 & 255) + 128 >> 8) + 16);
            }
            yy.position(y * lineY);
            yy.put(gray, 0, w);
            if ((y & 1) != 0) continue;
            int u = y / 2 * lineU, v = y / 2 * lineV;
            for (int x = 0; x < w; x += 2, u += stepU, v += stepV) {
                int c = pixels[x], red = c & 255, green = c >> 8 & 255, blue = c >> 16 & 255;
                uu.put(u, (byte) ((-38 * red - 74 * green + 112 * blue + 128 >> 8) + 128));
                vv.put(v, (byte) ((112 * red - 94 * green - 18 * blue + 128 >> 8) + 128));
            }
        }
        picture.queueInputBuffer(i, 0, size, us, 0);
    }

    /** Odbiera gotowy obraz z kodera. last: czeka na ostatnią klatkę. */
    private void drain(boolean last) {
        MediaCodec.BufferInfo n = new MediaCodec.BufferInfo();
        long until = SystemClock.elapsedRealtime() + FLUSH_MS;
        while (true) {
            int i = picture.dequeueOutputBuffer(n, last ? WAIT_US : 0);
            if (i == MediaCodec.INFO_TRY_AGAIN_LATER) {
                if (!last || SystemClock.elapsedRealtime() > until) return;
                continue;
            }
            // wolny koder dostaje czas, dopóki coś oddaje
            until = SystemClock.elapsedRealtime() + FLUSH_MS;
            if (i == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED) format(true, picture.getOutputFormat());
            else if (i >= 0) {
                boolean over = (n.flags & MediaCodec.BUFFER_FLAG_END_OF_STREAM) != 0;
                if (n.size > 0 && (n.flags & MediaCodec.BUFFER_FLAG_CODEC_CONFIG) == 0) {
                    write(true, picture.getOutputBuffer(i), n, n.presentationTimeUs);
                }
                picture.releaseOutputBuffer(i, false);
                if (over) return;
            }
        }
    }

    private synchronized void format(boolean video, MediaFormat f) {
        if (video) pictureFormat = f;
        else soundFormat = f;
        begin();
    }

    /** Plik zaczyna się dopiero wtedy, gdy znane są obraz i dźwięk. */
    private void begin() {
        if (running || muxer == null || pictureFormat == null || soundFormat == null && !deaf) return;
        pictureTrack = muxer.addTrack(pictureFormat);
        if (soundFormat != null) soundTrack = muxer.addTrack(soundFormat);
        muxer.start();
        running = true;
        for (Sample s : early) {
            MediaCodec.BufferInfo n = new MediaCodec.BufferInfo();
            n.set(0, s.data.remaining(), s.us, s.flags);
            put(s.video, s.data, n);
        }
        early.clear();
    }

    private synchronized void write(boolean video, ByteBuffer b, MediaCodec.BufferInfo n, long us) {
        if (muxer == null) return;
        // mikrofon milczy: lepszy film bez dźwięku niż żaden
        if (!running && !deaf && SystemClock.elapsedRealtime() - from > DEAF_MS) {
            deaf = true;
            begin();
        }
        b.position(n.offset).limit(n.offset + n.size);
        if (!running) {
            early.add(new Sample(video, b, us, n.flags));
            return;
        }
        MediaCodec.BufferInfo o = new MediaCodec.BufferInfo();
        o.set(n.offset, n.size, us, n.flags);
        put(video, b, o);
    }

    private void put(boolean video, ByteBuffer b, MediaCodec.BufferInfo n) {
        if (!video && soundTrack < 0) return;
        n.flags &= ~MediaCodec.BUFFER_FLAG_END_OF_STREAM;
        long before = video ? lastPicture : lastSound;
        n.presentationTimeUs = Math.max(before + 1, n.presentationTimeUs);
        muxer.writeSampleData(video ? pictureTrack : soundTrack, b, n);
        if (video) {
            lastPicture = n.presentationTimeUs;
            written = lastPicture / 1000;
        } else lastSound = n.presentationTimeUs;
    }

    private synchronized void silent() {
        deaf = true;
        begin();
    }

    // ---------- dźwięk, własny wątek ----------
    @SuppressLint("MissingPermission") // sprawdzone w Camera
    private void listen(long base) {
        AudioRecord mic = null;
        MediaCodec c = null;
        try {
            int size = Math.max(AudioRecord.getMinBufferSize(RATE, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT), RATE);
            mic = new AudioRecord(MediaRecorder.AudioSource.CAMCORDER, RATE, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT, size);
            MediaFormat f = MediaFormat.createAudioFormat(MediaFormat.MIMETYPE_AUDIO_AAC, RATE, 1);
            f.setInteger(MediaFormat.KEY_AAC_PROFILE, MediaCodecInfo.CodecProfileLevel.AACObjectLC);
            f.setInteger(MediaFormat.KEY_BIT_RATE, 96_000);
            f.setInteger(MediaFormat.KEY_MAX_INPUT_SIZE, 8192);
            c = MediaCodec.createEncoderByType(MediaFormat.MIMETYPE_AUDIO_AAC);
            c.configure(f, null, null, MediaCodec.CONFIGURE_FLAG_ENCODE);
            c.start();
            mic.startRecording();
            byte[] part = new byte[2048];
            long next = -1;
            while (!stopping) {
                int n = mic.read(part, 0, part.length);
                if (n < 0) throw new IllegalStateException("mikrofon " + n);
                if (n == 0) continue;
                long took = n / 2 * 1_000_000L / RATE;
                long us = (System.nanoTime() - base) / 1000 - took;
                // liczenie próbek jest równe, zegar tylko poprawia duże rozjazdy
                if (next < 0 || Math.abs(us - next) > 200_000) next = Math.max(0, Math.max(next, us));
                int i = c.dequeueInputBuffer(WAIT_US * 5);
                if (i >= 0) {
                    c.getInputBuffer(i).put(part, 0, n);
                    c.queueInputBuffer(i, 0, n, next, 0);
                }
                next += took;
                sounds(c, false);
            }
            int i = c.dequeueInputBuffer(WAIT_US * 20);
            if (i >= 0) {
                c.queueInputBuffer(i, 0, 0, Math.max(0, next), MediaCodec.BUFFER_FLAG_END_OF_STREAM);
                sounds(c, true);
            }
        } catch (IOException | RuntimeException e) {
            Log.w("Pilot", "dźwięk filmu", e);
            silent();
        } finally {
            if (mic != null) mic.release();
            if (c != null) c.release();
        }
    }

    private void sounds(MediaCodec c, boolean last) {
        MediaCodec.BufferInfo n = new MediaCodec.BufferInfo();
        long until = SystemClock.elapsedRealtime() + 1000;
        while (true) {
            int i = c.dequeueOutputBuffer(n, last ? WAIT_US : 0);
            if (i == MediaCodec.INFO_TRY_AGAIN_LATER) {
                if (!last || SystemClock.elapsedRealtime() > until) return;
            } else if (i == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED) format(false, c.getOutputFormat());
            else if (i >= 0) {
                if (n.size > 0 && (n.flags & MediaCodec.BUFFER_FLAG_CODEC_CONFIG) == 0) write(false, c.getOutputBuffer(i), n, n.presentationTimeUs);
                c.releaseOutputBuffer(i, false);
                if ((n.flags & MediaCodec.BUFFER_FLAG_END_OF_STREAM) != 0) return;
            }
        }
    }

    // ---------- koniec, wątek worker ----------
    private void finish(String problem, Throwable cause) {
        if (finished) return;
        finished = true;
        stopping = true;
        if (picture != null) {
            try {
                if (cause == null) {
                    long until = SystemClock.elapsedRealtime() + FLUSH_MS;
                    int i = -1;
                    while (i < 0 && SystemClock.elapsedRealtime() < until) {
                        i = picture.dequeueInputBuffer(WAIT_US);
                        drain(false);
                    }
                    if (i >= 0) {
                        picture.queueInputBuffer(i, 0, 0, (System.nanoTime() - start) / 1000, MediaCodec.BUFFER_FLAG_END_OF_STREAM);
                        drain(true);
                    }
                }
            } catch (RuntimeException e) {
                Log.w("Pilot", "koniec filmu", e);
            }
        }
        if (ear != null) {
            try {
                ear.join(2000);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
            }
        }
        if (picture != null) picture.release();
        boolean any = false;
        synchronized (this) {
            try {
                if (!running && pictureFormat != null) {
                    deaf = true;
                    begin();
                }
                if (running) muxer.stop();
                any = running && lastPicture >= 0;
            } catch (RuntimeException e) {
                if (cause == null) cause = e;
                problem = "film";
            }
            if (muxer != null) muxer.release();
            muxer = null;
        }
        try {
            if (file != null) file.close();
        } catch (IOException e) {
            Log.w("Pilot", "plik filmu", e);
        }
        if (!any) {
            if (!Uri.EMPTY.equals(uri)) context.getContentResolver().delete(uri, null, null);
            uri = Uri.EMPTY;
            if (problem.isEmpty()) problem = "krotki";
        } else if (Build.VERSION.SDK_INT >= 29) {
            ContentValues v = new ContentValues();
            v.put(MediaStore.MediaColumns.IS_PENDING, 0);
            context.getContentResolver().update(uri, v, null, null);
        } else MediaScannerConnection.scanFile(context, new String[] {path}, null, null);
        end.end(uri, problem, cause);
    }
}
