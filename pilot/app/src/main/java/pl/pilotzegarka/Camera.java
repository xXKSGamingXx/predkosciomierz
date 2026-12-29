package pl.pilotzegarka;

import android.Manifest;
import android.annotation.SuppressLint;
import android.content.ContentValues;
import android.content.Context;
import android.content.SharedPreferences;
import android.media.AudioManager;
import android.media.MediaActionSound;
import android.media.ToneGenerator;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;
import android.os.SystemClock;
import android.provider.MediaStore;
import android.util.Log;
import android.util.Size;
import android.view.OrientationEventListener;
import android.view.Surface;
import androidx.annotation.NonNull;
import androidx.camera.core.AspectRatio;
import androidx.camera.core.CameraInfoUnavailableException;
import androidx.camera.core.CameraSelector;
import androidx.camera.core.CameraState;
import androidx.camera.core.ExposureState;
import androidx.camera.core.FocusMeteringAction;
import androidx.camera.core.ImageAnalysis;
import androidx.camera.core.ImageCapture;
import androidx.camera.core.ImageCaptureException;
import androidx.camera.core.ImageProxy;
import androidx.camera.core.SurfaceOrientedMeteringPointFactory;
import androidx.camera.core.UseCase;
import androidx.camera.core.ZoomState;
import androidx.camera.core.resolutionselector.AspectRatioStrategy;
import androidx.camera.core.resolutionselector.ResolutionSelector;
import androidx.camera.core.resolutionselector.ResolutionStrategy;
import androidx.camera.lifecycle.ProcessCameraProvider;
import androidx.camera.video.FallbackStrategy;
import androidx.camera.video.MediaStoreOutputOptions;
import androidx.camera.video.PendingRecording;
import androidx.camera.video.Quality;
import androidx.camera.video.QualitySelector;
import androidx.camera.video.Recorder;
import androidx.camera.video.Recording;
import androidx.camera.video.VideoCapture;
import androidx.camera.video.VideoRecordEvent;
import androidx.lifecycle.Lifecycle;
import androidx.lifecycle.LifecycleOwner;
import androidx.lifecycle.LifecycleRegistry;
import com.google.common.util.concurrent.ListenableFuture;
import java.util.Arrays;
import java.util.List;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.FutureTask;
import java.util.concurrent.TimeUnit;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Aparat sterowany z zegarka: podgląd, zdjęcia, filmy, samowyzwalacz. Kamera jest
 * otwarta tylko wtedy, gdy zegarek pyta o obraz, trwa film albo czuwanie.
 * Wszystko poza zmniejszaniem podglądu dzieje się na głównym wątku.
 */
final class Camera implements LifecycleOwner {
    interface Watcher {
        void changed(boolean open, boolean film);

        /** Czuwanie coś złapało. alone: zegarek teraz nie patrzy. */
        void caught(boolean film, boolean alone);

        /** Czuwanie skończyło się samo. */
        void ended(String why);
    }

    private static final long GONE_MS = 8000, STUCK_MS = 15_000, DARK_MS = 6000;
    /** Zestawy ustawień. FULL: wszystko naraz, SPLIT: sam podgląd, a pełne zdjęcie osobno, SMALL: oba naraz, ale mniejsze. */
    private static final int FULL = 0, SPLIT = 1, SMALL = 2, LEVELS = 3;
    private static final int DARK = -1;
    private static final long KEEP_MS = 24 * 3600_000L;
    private static final int[] PIXELS = {14_000, 22_000, 36_000};

    /** Ustawienia od zegarka. */
    private static final class Look {
        boolean film, front;
        int flash, light, sharp = 1;
        double zoom = 1;
    }

    private final Context context;
    private final Watcher watcher;
    private final Handler main = new Handler(Looper.getMainLooper());
    private final LifecycleRegistry life = new LifecycleRegistry(this);
    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    private final Feed feed = new Feed(350);
    private final SharedPreferences levels;
    private final Picture picture = new Picture();
    private final Photos photos;
    private final MediaActionSound sound = new MediaActionSound();
    private final PowerManager.WakeLock awake;
    private final OrientationEventListener turn;

    private ProcessCameraProvider provider;
    private androidx.camera.core.Camera camera;
    private volatile ImageAnalysis preview;
    private ImageCapture photo;
    private VideoCapture<Recorder> video;
    private Recording recording;
    private Look look = new Look();
    private boolean opening, taking, closed;
    /** telefon ma tylko jeden aparat, z tyłu albo z przodu */
    private boolean single;
    private int rotation = Surface.ROTATION_0;
    private long seen, filmFrom, shotAt, nextFrame;
    private ToneGenerator tone;
    final Auto auto;
    private int left;
    private long nextLook;
    private volatile long frameAt;
    /** który zestaw ustawień jest w użyciu i czy dał już obraz */
    private int level;
    private volatile boolean works;
    /** zdjęcie robi się osobno, bo telefon nie umie naraz z podglądem */
    private boolean alone;
    /** co powiedział telefon, gdy aparat się nie otworzył */
    private volatile String why = "";
    private long bindAt;
    private String levelFor = "";
    private boolean waits;
    /** ile filmu jest już naprawdę zapisane */
    private long written;
    // czytane też z wątków odpowiedzi
    private volatile int sharp = 1, done;
    private volatile String last = "", problem = "";

    Camera(Context c, Watcher w) {
        context = c;
        // nowa wersja Pilota sprawdza od najlepszego zestawu
        levels = c.getSharedPreferences("aparat", Context.MODE_PRIVATE);
        if (levels.getInt("wersja", 0) != BuildConfig.VERSION_CODE) levels.edit().clear().putInt("wersja", BuildConfig.VERSION_CODE).apply();
        watcher = w;
        photos = new Photos(c);
        last = photos.newest();
        auto = new Auto(c, main, this);
        awake = c.getSystemService(PowerManager.class).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "pilot:aparat");
        awake.setReferenceCounted(false);
        sound.load(MediaActionSound.SHUTTER_CLICK);
        sound.load(MediaActionSound.START_VIDEO_RECORDING);
        sound.load(MediaActionSound.STOP_VIDEO_RECORDING);
        turn = new OrientationEventListener(c) {
            @Override
            public void onOrientationChanged(int degrees) {
                turned(degrees);
            }
        };
        life.setCurrentState(Lifecycle.State.RESUMED);
    }

    @NonNull
    @Override
    public Lifecycle getLifecycle() {
        return life;
    }

    // ---------- pytania zegarka, wątek serwera ----------
    JSONObject answer(String what, JSONObject q) throws Exception {
        switch (what) {
            case "klatki":
                return frames(q);
            case "strzal":
                return onMain(() -> shoot(Math.max(0, Math.min(10, q.optInt("czas"))), q.optInt("seria", 1)));
            case "film":
                return onMain(() -> film(q.optInt("on") == 1));
            case "czuwaj":
                return onMain(() -> {
                    if (q.optInt("on") != 1) {
                        auto.stop();
                        return new JSONObject().put("ok", 1).put("s", state());
                    }
                    if (camera == null || (q.optInt("co") == Auto.FILM ? video == null : photo == null)) return no("czeka");
                    if (auto.mode == 0 && (recording != null || taking || shotAt > 0)) return no("robi");
                    String e = auto.start(q);
                    return e.isEmpty() ? new JSONObject().put("ok", 1).put("s", state()) : no(e);
                });
            case "ostrosc":
                return onMain(() -> focus(q.getDouble("x"), q.getDouble("y")));
            case "foto":
                return photos.show(q);
            case "usun":
                photos.delete(q.optString("id"));
                last = photos.newest();
                return new JSONObject().put("ok", 1).put("ile", photos.count());
            case "koniec":
                return onMain(() -> {
                    seen = 0;
                    guard();
                    return new JSONObject().put("ok", 1);
                });
            default:
                return onMain(() -> {
                    seen = SystemClock.elapsedRealtime();
                    return new JSONObject().put("s", state());
                });
        }
    }

    private JSONObject onMain(Callable<JSONObject> work) throws Exception {
        FutureTask<JSONObject> t = new FutureTask<>(work);
        main.post(t);
        return t.get(4, TimeUnit.SECONDS);
    }

    private JSONObject frames(JSONObject q) throws Exception {
        Look l = new Look();
        l.film = q.optInt("film") == 1;
        l.front = q.optInt("przod") == 1;
        l.flash = Math.max(0, Math.min(2, q.optInt("lampa")));
        l.light = Math.max(-2, Math.min(2, q.optInt("jasnosc")));
        l.sharp = Math.max(0, Math.min(2, q.optInt("ostr", 1)));
        l.zoom = q.optDouble("zoom", 1);
        feed.open(sharp != l.sharp || q.optInt("nowy") == 1);
        sharp = l.sharp;
        onMain(() -> {
            seen = SystemClock.elapsedRealtime();
            want(l);
            return null;
        });
        JSONObject r = feed.take(new JSONObject());
        // zegarek pokazuje to małym napisem pod komunikatem
        if (!problem.isEmpty() && !why.isEmpty()) r.put("co", why);
        return r.put("s", onMain(this::state));
    }

    private JSONObject state() throws JSONException {
        long now = SystemClock.elapsedRealtime();
        JSONObject s = new JSONObject().put("film", look.film ? 1 : 0).put("przod", look.front ? 1 : 0).put("foto", last).put("zrobione", done).put("t", now);
        if (recording != null) s.put("nagr", filmFrom == 0 ? 0 : now - filmFrom);
        if (shotAt > 0) s.put("licz", Math.max(0, shotAt - now));
        if (taking) s.put("robi", 1);
        if (single) s.put("jeden", 1);
        auto.state(s, now);
        if (!problem.isEmpty()) s.put("blad", problem);
        if (camera != null) {
            ZoomState z = camera.getCameraInfo().getZoomState().getValue();
            if (z != null) s.put("zmin", Math.round(z.getMinZoomRatio() * 10) / 10.0).put("zmax", Math.floor(z.getMaxZoomRatio() * 10) / 10);
            s.put("ma_lampe", camera.getCameraInfo().hasFlashUnit() ? 1 : 0);
        }
        return s;
    }

    // ---------- otwieranie i ustawienia ----------
    private void want(Look l) {
        boolean open = camera != null;
        // w trakcie filmu i zdjęcia nie przełączamy kamery
        if (recording != null || taking || shotAt > 0 || auto.mode != 0) {
            l.film = look.film;
            l.front = look.front;
        }
        // zegarek może jeszcze prosić o aparat, którego nie ma
        if (single) l.front = look.front;
        boolean other = !open || l.film != look.film || l.front != look.front;
        Look was = look;
        look = l;
        if (other) open();
        else if (l.flash != was.flash || l.light != was.light || l.zoom != was.zoom) apply(false);
    }

    private void open() {
        if (closed || opening) return;
        main.removeCallbacks(again);
        waits = false;
        if (provider == null) {
            opening = true;
            ListenableFuture<ProcessCameraProvider> f = ProcessCameraProvider.getInstance(context);
            f.addListener(() -> {
                opening = false;
                try {
                    provider = f.get();
                } catch (Exception e) {
                    broken(0, e);
                    return;
                }
                if (!closed && seen > 0) open();
            }, main::post);
            return;
        }
        boolean first = camera == null;
        if (!levelFor.equals(key())) level = saved(levelFor = key());
        try {
            bind();
        } catch (IllegalArgumentException | IllegalStateException | UnsupportedOperationException | CameraInfoUnavailableException e) {
            if (camera != null) camera.getCameraInfo().getCameraState().removeObservers(this);
            provider.unbindAll();
            camera = null;
            broken(0, e);
            return;
        }
        if (first) {
            if (turn.canDetectOrientation()) turn.enable();
            watcher.changed(true, false);
            main.removeCallbacks(guard);
            main.postDelayed(guard, 1000);
            awake.acquire(15_000);
        }
    }

    private void bind() throws CameraInfoUnavailableException {
        provider.unbindAll();
        frameAt = bindAt = SystemClock.elapsedRealtime();
        works = false;
        boolean back = provider.hasCamera(CameraSelector.DEFAULT_BACK_CAMERA);
        single = back != provider.hasCamera(CameraSelector.DEFAULT_FRONT_CAMERA);
        if (single) look.front = !back;
        boolean front = look.front;
        int ratio = look.film ? AspectRatio.RATIO_16_9 : AspectRatio.RATIO_4_3;
        AspectRatioStrategy shape = new AspectRatioStrategy(ratio, AspectRatioStrategy.FALLBACK_RULE_AUTO);
        preview = new ImageAnalysis.Builder()
                .setResolutionSelector(new ResolutionSelector.Builder()
                        .setAspectRatioStrategy(shape)
                        .setResolutionStrategy(new ResolutionStrategy(look.film ? new Size(640, 360) : new Size(640, 480), ResolutionStrategy.FALLBACK_RULE_CLOSEST_HIGHER_THEN_LOWER))
                        .build())
                .setOutputImageFormat(ImageAnalysis.OUTPUT_IMAGE_FORMAT_RGBA_8888)
                .setOutputImageRotationEnabled(true)
                .setTargetRotation(rotation)
                .build();
        ImageAnalysis mine = preview;
        preview.setAnalyzer(worker, i -> frame(i, mine));
        UseCase work;
        photo = null;
        video = null;
        if (look.film) {
            Recorder r = new Recorder.Builder()
                    .setQualitySelector(QualitySelector.fromOrderedList(level == FULL ? Arrays.asList(Quality.FHD, Quality.HD, Quality.SD) : level == SPLIT ? Arrays.asList(Quality.HD, Quality.SD) : List.of(Quality.SD),
                            FallbackStrategy.lowerQualityOrHigherThan(Quality.SD)))
                    .build();
            video = VideoCapture.withOutput(r);
            video.setTargetRotation(rotation);
            work = video;
        } else {
            photo = new ImageCapture.Builder()
                    .setCaptureMode(level != SMALL ? ImageCapture.CAPTURE_MODE_MAXIMIZE_QUALITY : ImageCapture.CAPTURE_MODE_MINIMIZE_LATENCY)
                    .setResolutionSelector(new ResolutionSelector.Builder().setAspectRatioStrategy(shape)
                            .setResolutionStrategy(level != SMALL ? ResolutionStrategy.HIGHEST_AVAILABLE_STRATEGY
                                    : new ResolutionStrategy(new Size(1280, 960), ResolutionStrategy.FALLBACK_RULE_CLOSEST_LOWER_THEN_HIGHER))
                            .build())
                    .setTargetRotation(rotation)
                    .build();
            work = photo;
        }
        List<UseCase> uses = alone ? List.of(work) : level == SPLIT && !look.film ? List.of(preview) : List.of(preview, work);
        if (camera != null) camera.getCameraInfo().getCameraState().removeObservers(this);
        camera = provider.bindToLifecycle(this, front ? CameraSelector.DEFAULT_FRONT_CAMERA : CameraSelector.DEFAULT_BACK_CAMERA, uses.toArray(new UseCase[0]));
        camera.getCameraInfo().getCameraState().observe(this, s -> {
            CameraState.StateError e = s.getError();
            if (e == null) {
                // przy zapasowym zestawie dopiero obraz znaczy, że działa
                if (s.getType() == CameraState.Type.OPEN && (problem.equals("zajety") || works)) problem = "";
            } else if (e.getCode() == CameraState.ERROR_CAMERA_IN_USE || e.getCode() == CameraState.ERROR_MAX_CAMERAS_IN_USE) fail("zajety", e.getCause());
            else if (e.getType() == CameraState.ErrorType.CRITICAL) broken(e.getCode(), e.getCause());
        });
        apply(true);
    }

    private final Runnable again = () -> {
        if (seen > 0) open();
    };

    private String key() {
        return (look.front ? "przod" : "tyl") + (look.film ? "_film" : "_foto");
    }

    /** Aparat się nie otworzył albo nie daje obrazu: próbuje prostszego zestawu ustawień. */
    private void broken(int code, Throwable e) {
        if (closed) return;
        boolean blocked = code == CameraState.ERROR_CAMERA_DISABLED || code == CameraState.ERROR_DO_NOT_DISTURB_MODE_ENABLED;
        String more = e == null || e.getMessage() == null ? "" : ": " + e.getMessage().replaceAll("\\s+", " ");
        String what = blocked ? "Android blokuje aparat (" + code + ")" : "kamera " + (code == DARK ? "bez obrazu" : "błąd " + code) + ", zestaw " + (level + 1) + more;
        why = what.length() > 90 ? what.substring(0, 90) : what;
        fail("aparat", e);
        // blokada nie zależy od ustawień
        if (!blocked) level = (level + 1) % LEVELS;
        main.removeCallbacks(again);
        waits = true;
        main.postDelayed(again, blocked ? 4000 : level == FULL ? 3000 : 400);
    }

    /** Pierwszy obraz: ten zestaw działa, więc następnym razem zaczynamy od niego. */
    private void lit() {
        if (camera == null || alone) return;
        if (problem.equals("aparat") || problem.equals("zajety")) problem = "";
        why = "";
        if (saved(key()) != level) levels.edit().putInt(key(), level).putLong(key() + "_od", System.currentTimeMillis()).apply();
    }

    /** Zestaw, który ostatnio zadziałał. Po dobie próbujemy znowu najlepszego, bo kłopot mógł być chwilowy. */
    private int saved(String key) {
        long age = System.currentTimeMillis() - levels.getLong(key + "_od", 0);
        return age >= 0 && age < KEEP_MS ? levels.getInt(key, FULL) : FULL;
    }

    /** Dla ekranu Pilota: co jest nie tak z aparatem albo pusto. */
    String trouble() {
        return problem.equals("aparat") ? why.isEmpty() ? "nieznany błąd" : why : problem.equals("zajety") ? "aparatu używa inna apka" : "";
    }

    void fail(String what, Throwable e) {
        problem = what;
        if (what.equals("miejsce") && auto.mode != 0) {
            auto.stop();
            ended("Brak miejsca w telefonie.");
        }
        // aparat zajęty albo zepsuty zostaje na zegarku, reszta to krótka wiadomość
        if (!what.equals("zajety") && !what.equals("aparat")) main.postDelayed(() -> {
            if (problem.equals(what)) problem = "";
        }, 6000);
        Log.w("Pilot", "aparat: " + what, e);
    }

    private void apply(boolean fresh) {
        if (camera == null) return;
        auto.motion.reset();
        ZoomState z = camera.getCameraInfo().getZoomState().getValue();
        if (z != null) camera.getCameraControl().setZoomRatio(Math.max(z.getMinZoomRatio(), Math.min(z.getMaxZoomRatio(), (float) look.zoom)));
        ExposureState e = camera.getCameraInfo().getExposureState();
        if (e.isExposureCompensationSupported() && (!fresh || look.light != 0)) {
            double step = e.getExposureCompensationStep().doubleValue();
            int i = step > 0 ? (int) Math.round(look.light / step) : 0;
            camera.getCameraControl().setExposureCompensationIndex(e.getExposureCompensationRange().clamp(i));
        }
        boolean flash = camera.getCameraInfo().hasFlashUnit();
        if (photo != null) photo.setFlashMode(!flash || look.flash == 2 ? ImageCapture.FLASH_MODE_OFF : look.flash == 1 ? ImageCapture.FLASH_MODE_ON : ImageCapture.FLASH_MODE_AUTO);
        // w filmie lampa świeci cały czas albo wcale
        if (flash && video != null) camera.getCameraControl().enableTorch(look.flash == 1);
    }

    /** Co sekundę: zamyka kamerę, gdy zegarek zniknął, i pilnuje, żeby telefon nie zasnął. */
    private final Runnable guard = this::guard;

    private void guard() {
        main.removeCallbacks(guard);
        if (camera == null) return;
        if (recording == null && !taking && shotAt == 0 && auto.mode == 0 && SystemClock.elapsedRealtime() - seen > GONE_MS) {
            shut();
            return;
        }
        awake.acquire(15_000);
        main.postDelayed(guard, 1000);
        // inna apka mogła zabrać aparat albo obraz stanął: otwieramy od nowa
        long now = SystemClock.elapsedRealtime();
        if (!works && !alone && recording == null && !taking && shotAt == 0 && !problem.equals("zajety") && now - bindAt > DARK_MS) {
            if (!waits) broken(DARK, null);
        } else if (now - frameAt > STUCK_MS) {
            frameAt = now;
            if (recording != null) {
                if (auto.mode != 0) recording.stop();
            } else if (!taking && shotAt == 0) open();
        }
    }

    private void shut() {
        turn.disable();
        if (camera != null) camera.getCameraInfo().getCameraState().removeObservers(this);
        if (provider != null) provider.unbindAll();
        main.removeCallbacks(again);
        waits = false;
        levelFor = "";
        alone = false;
        why = "";
        camera = null;
        preview = null;
        photo = null;
        video = null;
        problem = "";
        if (awake.isHeld()) awake.release();
        watcher.changed(false, false);
    }

    void close() {
        closed = true;
        auto.stop();
        main.removeCallbacksAndMessages(null);
        shotAt = 0;
        if (recording != null) recording.stop();
        shut();
        life.setCurrentState(Lifecycle.State.DESTROYED);
        feed.close();
        worker.shutdown();
        if (tone != null) tone.release();
        // dźwięk końca filmu ma jeszcze wybrzmieć
        main.postDelayed(sound::release, 1500);
    }

    /** Zdjęcie ma być prosto niezależnie od tego, jak stoi telefon. Film trzyma ustawienie z początku. */
    private void turned(int degrees) {
        if (degrees == OrientationEventListener.ORIENTATION_UNKNOWN || recording != null) return;
        int near = (degrees + 45) / 90 % 4 * 90;
        // dopiero wyraźny obrót, żeby obraz nie skakał na granicy
        int away = Math.abs(degrees - near);
        if (Math.min(away, 360 - away) > 30) return;
        int now = near == 90 ? Surface.ROTATION_270 : near == 180 ? Surface.ROTATION_180 : near == 270 ? Surface.ROTATION_90 : Surface.ROTATION_0;
        if (now == rotation) return;
        rotation = now;
        auto.motion.reset();
        if (preview != null) preview.setTargetRotation(now);
        if (photo != null) photo.setTargetRotation(now);
        if (video != null) video.setTargetRotation(now);
    }

    // ---------- podgląd, wątek worker ----------
    private void frame(ImageProxy i, ImageAnalysis from) {
        try (i) {
            // spóźniona klatka sprzed zmiany ustawień
            if (from != preview) return;
            long now = SystemClock.elapsedRealtime();
            frameAt = now;
            if (!works) {
                works = true;
                main.post(this::lit);
            }
            if (auto.looks(now) && now >= nextLook) {
                nextLook = now + 150;
                ImageProxy.PlaneProxy p = i.getPlanes()[0];
                if (auto.motion.frame(p.getBuffer(), p.getRowStride(), p.getPixelStride(), i.getWidth(), i.getHeight(), auto.sense)) auto.saw(now);
            }
            if (now < nextFrame || !feed.busy()) return;
            nextFrame = now + Math.round(1000 / feed.fps());
            int w = i.getWidth(), h = i.getHeight();
            int[] out = Picture.size(PIXELS[sharp], w, h);
            ImageProxy.PlaneProxy p = i.getPlanes()[0];
            feed.put(out[0], out[1], picture.encode(p.getBuffer(), p.getRowStride(), p.getPixelStride(), 0, 0, w, h, out[0], out[1]));
        } catch (RuntimeException e) {
            Log.w("Pilot", "podgląd aparatu", e);
        }
    }

    // ---------- zdjęcia ----------
    private static JSONObject no(String why) throws JSONException {
        return new JSONObject().put("e", why);
    }

    /** series: ile zdjęć pod rząd */
    private JSONObject shoot(int seconds, int series) throws JSONException {
        if (shotAt > 0) {
            shotAt = 0;
            main.removeCallbacks(count);
            return new JSONObject().put("ok", 1).put("s", state());
        }
        if (camera == null || photo == null || !works) return no("czeka");
        if (taking) return no("robi");
        left = Math.max(1, Math.min(10, series));
        if (seconds == 0) take();
        else {
            shotAt = SystemClock.elapsedRealtime() + seconds * 1000L;
            count();
        }
        return new JSONObject().put("ok", 1).put("s", state());
    }

    private final Runnable count = this::count;

    /** Odlicza dźwiękiem i mrugnięciem lampy, żeby było wiadomo, kiedy patrzeć w obiektyw. */
    private void count() {
        long left = shotAt - SystemClock.elapsedRealtime();
        if (left < 60) {
            shotAt = 0;
            take();
            return;
        }
        beep();
        if (left > 1500 && camera != null && camera.getCameraInfo().hasFlashUnit()) {
            camera.getCameraControl().enableTorch(true);
            main.postDelayed(() -> {
                if (camera != null) camera.getCameraControl().enableTorch(false);
            }, 120);
        }
        main.postDelayed(count, (left - 1) % 1000 + 1);
    }

    private void beep() {
        try {
            if (tone == null) tone = new ToneGenerator(AudioManager.STREAM_NOTIFICATION, 90);
            tone.startTone(ToneGenerator.TONE_PROP_BEEP, 120);
        } catch (RuntimeException e) {
            // bez dźwięku też odliczy
        }
    }

    private void take() {
        if (photo == null) return;
        taking = true;
        problem = "";
        if (level == SPLIT && !look.film && !alone) {
            alone = true;
            if (!rebind()) {
                taking = false;
                left = 0;
                back();
                fail("zdjecie", null);
                return;
            }
        }
        ContentValues v = Photos.values(false);
        photo.takePicture(new ImageCapture.OutputFileOptions.Builder(context.getContentResolver(), MediaStore.Images.Media.EXTERNAL_CONTENT_URI, v).build(),
                main::post, new ImageCapture.OnImageSavedCallback() {
                    @Override
                    public void onCaptureStarted() {
                        sound.play(MediaActionSound.SHUTTER_CLICK);
                    }

                    @Override
                    public void onImageSaved(@NonNull ImageCapture.OutputFileResults r) {
                        taking = false;
                        Uri u = r.getSavedUri();
                        last = u == null ? photos.newest() : Photos.id(false, u);
                        done++;
                        // błysk lampy to nie ruch
                        auto.motion.reset();
                        if (--left > 0 && !closed) take();
                        else back();
                    }

                    @Override
                    public void onError(@NonNull ImageCaptureException e) {
                        taking = false;
                        left = 0;
                        back();
                        fail(e.getImageCaptureError() == ImageCapture.ERROR_FILE_IO ? "miejsce" : "zdjecie", e);
                    }
                });
    }

    private boolean rebind() {
        try {
            bind();
            return true;
        } catch (IllegalArgumentException | IllegalStateException | UnsupportedOperationException | CameraInfoUnavailableException e) {
            Log.w("Pilot", "aparat osobno", e);
            return false;
        }
    }

    /** Po zdjęciu zrobionym osobno wraca podgląd. */
    private void back() {
        if (!alone) return;
        alone = false;
        if (!closed && camera != null) open();
    }

    /** x, y: miejsce na obrazku z zegarka (0..1) */
    private JSONObject focus(double x, double y) throws JSONException {
        if (camera == null || preview == null) return no("czeka");
        // obrazek jest już obrócony, a kamera liczy po swojemu
        int turned = camera.getCameraInfo().getSensorRotationDegrees(preview.getTargetRotation());
        double px = turned == 90 ? y : turned == 180 ? 1 - x : turned == 270 ? 1 - y : x;
        double py = turned == 90 ? 1 - x : turned == 180 ? 1 - y : turned == 270 ? x : y;
        FocusMeteringAction a = new FocusMeteringAction.Builder(new SurfaceOrientedMeteringPointFactory(1, 1, preview).createPoint((float) px, (float) py))
                .setAutoCancelDuration(8, TimeUnit.SECONDS)
                .build();
        if (!camera.getCameraInfo().isFocusMeteringSupported(a)) return no("ostrosc");
        camera.getCameraControl().startFocusAndMetering(a);
        return new JSONObject().put("ok", 1);
    }

    // ---------- film ----------
    @SuppressLint("MissingPermission") // mikrofon sprawdzony niżej
    private JSONObject film(boolean on) throws JSONException {
        if (!on) {
            endFilm();
            return new JSONObject().put("ok", 1).put("s", state());
        }
        if (recording != null) return new JSONObject().put("ok", 1).put("s", state());
        if (camera == null || video == null) return no("czeka");
        problem = "";
        PendingRecording p = video.getOutput().prepareRecording(context,
                new MediaStoreOutputOptions.Builder(context.getContentResolver(), MediaStore.Video.Media.EXTERNAL_CONTENT_URI).setContentValues(Photos.values(true)).build());
        if (CameraService.allowed(context, Manifest.permission.RECORD_AUDIO)) p = p.withAudioEnabled();
        sound.play(MediaActionSound.START_VIDEO_RECORDING);
        filmFrom = 0;
        recording = p.start(main::post, this::filmed);
        watcher.changed(true, true);
        return new JSONObject().put("ok", 1).put("s", state());
    }

    void endFilm() {
        if (recording != null) recording.stop();
    }

    private void filmed(VideoRecordEvent e) {
        if (e instanceof VideoRecordEvent.Start) filmFrom = SystemClock.elapsedRealtime();
        written = e.getRecordingStats().getRecordedDurationNanos() / 1_000_000;
        if (!(e instanceof VideoRecordEvent.Finalize)) return;
        VideoRecordEvent.Finalize f = (VideoRecordEvent.Finalize) e;
        recording = null;
        filmFrom = 0;
        written = 0;
        sound.play(MediaActionSound.STOP_VIDEO_RECORDING);
        Uri u = f.getOutputResults().getOutputUri();
        int why = f.getError();
        if (why == VideoRecordEvent.Finalize.ERROR_NO_VALID_DATA) {
            // film krótszy niż jedna klatka albo koder w telefonie padł
            photos.drop(u);
            fail(f.getCause() == null ? "krotki" : "film", f.getCause());
        } else {
            if (why != VideoRecordEvent.Finalize.ERROR_NONE) fail(why == VideoRecordEvent.Finalize.ERROR_INSUFFICIENT_STORAGE ? "miejsce" : "film", f.getCause());
            last = Uri.EMPTY.equals(u) ? photos.newest() : Photos.id(true, u);
            done++;
        }
        if (!closed) watcher.changed(camera != null, false);
        auto.filmed(why != VideoRecordEvent.Finalize.ERROR_NONE);
    }

    // ---------- dla czuwania ----------
    /** Czas trwającego filmu albo -1. */
    long filming() {
        return recording == null ? -1 : filmFrom == 0 ? 0 : SystemClock.elapsedRealtime() - filmFrom;
    }

    long written() {
        return written;
    }

    boolean free() {
        return camera != null && !taking && shotAt == 0 && recording == null;
    }

    void begin(boolean film, int seconds, int series) {
        try {
            if (film) film(true);
            else shoot(seconds, series);
        } catch (JSONException e) {
            throw new IllegalStateException(e);
        }
    }

    void caught(boolean film) {
        watcher.caught(film, SystemClock.elapsedRealtime() - seen > 4000);
    }

    void ended(String why) {
        watcher.ended(why);
    }

    void autoChanged() {
        if (auto.mode == 0) left = 0;
        if (!closed) watcher.changed(camera != null, recording != null);
    }

    void signal() {
        beep();
    }

    /** Z powiadomienia: kończy czuwanie i film. */
    void finish() {
        auto.stop();
        endFilm();
    }
}
