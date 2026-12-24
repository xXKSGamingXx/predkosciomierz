package pl.pilotzegarka;

import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.media.AudioManager;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.util.Base64;
import androidx.media3.common.C;
import androidx.media3.common.MediaItem;
import androidx.media3.common.MediaMetadata;
import androidx.media3.common.Player;
import androidx.media3.common.Timeline;
import androidx.media3.session.LibraryResult;
import androidx.media3.session.MediaBrowser;
import androidx.media3.session.SessionToken;
import com.google.common.collect.ImmutableList;
import com.google.common.util.concurrent.ListenableFuture;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Random;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.FutureTask;
import java.util.concurrent.TimeUnit;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Połączenie z Muzą i AudioPółką, takie samo, jakiego używa Android Auto:
 * bieżący utwór, sterowanie i przeglądanie biblioteki.
 */
@androidx.annotation.OptIn(markerClass = androidx.media3.common.util.UnstableApi.class)
final class Players {
    enum App {
        MUZA("muza", "app.falaplayer", "muza"),
        AUDIOPOLKA("audiopolka", "pl.audiopolka", "audiopół");

        final String key;
        final String pkg;
        final String label;

        App(String key, String pkg, String label) {
            this.key = key;
            this.pkg = pkg;
            this.label = label;
        }
    }

    private static final long WAIT_MS = 8000;
    private static final long LIST_WAIT_MS = 14_000;
    private static final long IDLE_MS = 90_000;
    private static final long LIST_MS = 60_000;
    private static final int PAGE = 20;
    private static final int PREVIEW = 6;
    private static final int MAX_COVERS = 3000;

    private final Context context;
    private final Handler main = new Handler(Looper.getMainLooper());
    private final Map<App, Link> links = new HashMap<>();
    private final Random random = new Random();
    /** klucz okładki, który zna zegarek, i miejsce, skąd ją wziąć */
    private final Map<String, Object> art = Collections.synchronizedMap(
            new LinkedHashMap<String, Object>(64, 0.75f, true) {
                @Override
                protected boolean removeEldestEntry(Map.Entry<String, Object> e) {
                    return size() > MAX_COVERS;
                }
            });

    private static final class Listing {
        final List<MediaItem> items;
        final long at = SystemClock.elapsedRealtime();

        Listing(List<MediaItem> items) {
            this.items = items;
        }
    }

    private final class Link {
        ListenableFuture<MediaBrowser> future;
        MediaBrowser browser;
        String root;
        long used;
        long sleepAt;
        final Map<String, Listing> lists = new HashMap<>();
        final Map<String, ListenableFuture<LibraryResult<ImmutableList<MediaItem>>>> loading = new HashMap<>();
        final Runnable check = this::check;
        final Runnable sleep = () -> {
            sleepAt = 0;
            if (browser != null) browser.pause();
        };

        // Bez pytań z zegarka i bez muzyki puszczamy apkę wolno, żeby mogła się zamknąć.
        void check() {
            main.removeCallbacks(check);
            if (future == null) return;
            boolean busy = browser != null && browser.isPlaying();
            if (!busy && sleepAt == 0 && SystemClock.elapsedRealtime() - used > IDLE_MS) close();
            else main.postDelayed(check, IDLE_MS / 3);
        }

        void close() {
            if (future != null) MediaBrowser.releaseFuture(future);
            future = null;
            browser = null;
            root = null;
            lists.clear();
            loading.clear();
            main.removeCallbacks(sleep);
            sleepAt = 0;
        }
    }

    Players(Context context) {
        this.context = context.getApplicationContext();
        for (App a : App.values()) links.put(a, new Link());
    }

    /** Usługa danej apki albo null, gdy apki nie ma na telefonie. */
    static ComponentName find(Context context, App app) {
        PackageManager pm = context.getPackageManager();
        ComponentName byLabel = null;
        for (String action : new String[] {"androidx.media3.session.MediaLibraryService", "android.media.browse.MediaBrowserService"}) {
            for (ResolveInfo r : pm.queryIntentServices(new Intent(action), 0)) {
                ComponentName c = new ComponentName(r.serviceInfo.packageName, r.serviceInfo.name);
                if (r.serviceInfo.packageName.equals(app.pkg)) return c;
                String name = String.valueOf(r.serviceInfo.applicationInfo.loadLabel(pm)).toLowerCase(Locale.ROOT);
                if (byLabel == null && name.startsWith(app.label)) byLabel = c;
            }
        }
        return byLabel;
    }

    void close() {
        main.post(() -> {
            for (Link l : links.values()) {
                main.removeCallbacks(l.check);
                l.close();
            }
        });
    }

    /** Wołane z wątku serwera. */
    String answer(String body) throws Exception {
        try {
            return run(body);
        } catch (java.util.concurrent.TimeoutException e) {
            return error("cisza");
        }
    }

    private String run(String body) throws Exception {
        JSONObject q = new JSONObject(body);
        App app = null;
        for (App a : App.values()) if (a.key.equals(q.optString("app"))) app = a;
        if (app == null) return error("nieznana");
        String what = q.optString("do");
        if (what.equals("okladka")) return cover(q.optString("k"), Math.max(32, Math.min(240, q.optInt("s", 133))), q.optInt("r", 20));

        ComponentName service = find(context, app);
        if (service == null) return error("brak");
        Link link = links.get(app);
        MediaBrowser b;
        try {
            b = connect(link, service);
        } catch (ExecutionException | java.util.concurrent.TimeoutException e) {
            android.util.Log.w("Pilot", app.key, e);
            onMain(() -> {
                link.close();
                return null;
            });
            return error("cisza");
        }
        if (what.equals("start")) return start(link, b);
        if (what.equals("lista")) return list(link, b, q.optString("id"), Math.max(0, q.optInt("od")));
        if (what.equals("kolejka")) return onMain(() -> queue(b, q.optInt("od", -1)));
        if (what.equals("otworz")) open(link, b, q.optString("w"), q.optString("id"), q.optBoolean("losowo"));
        else if (!what.equals("stan")) {
            // skok w trakcie wczytywania by przepadł
            if (what.equals("skok"))
                for (int i = 0; i < 30 && onMain(() -> b.getPlaybackState() == Player.STATE_BUFFERING); i++) Thread.sleep(100);
            boolean known = onMain(() -> act(link, b, what, q));
            if (!known) return error("nieznana");
        }
        // po zmianie odtwarzacz potrzebuje chwili, żeby podać nowy stan
        if (!what.equals("stan")) Thread.sleep(180);
        return onMain(() -> state(link, b).toString());
    }

    private static String error(String e) throws JSONException {
        return new JSONObject().put("e", e).toString();
    }

    private <T> T onMain(Callable<T> c) throws Exception {
        FutureTask<T> t = new FutureTask<>(c);
        main.post(t);
        try {
            return t.get(WAIT_MS, TimeUnit.MILLISECONDS);
        } catch (ExecutionException e) {
            if (e.getCause() instanceof Exception) throw (Exception) e.getCause();
            throw e;
        }
    }

    private MediaBrowser connect(Link link, ComponentName service) throws Exception {
        ListenableFuture<MediaBrowser> f = onMain(() -> {
            link.used = SystemClock.elapsedRealtime();
            if (link.browser != null && !link.browser.isConnected()) link.close();
            if (link.future == null) {
                link.future = new MediaBrowser.Builder(context, new SessionToken(context, service)).buildAsync();
                main.postDelayed(link.check, IDLE_MS / 3);
            }
            return link.future;
        });
        MediaBrowser b = f.get(WAIT_MS, TimeUnit.MILLISECONDS);
        onMain(() -> {
            if (link.future == f) link.browser = b;
            return null;
        });
        return b;
    }

    // ---------- co teraz gra ----------
    private JSONObject state(Link link, MediaBrowser b) throws JSONException {
        JSONObject r = new JSONObject();
        AudioManager audio = context.getSystemService(AudioManager.class);
        r.put("v", audio.getStreamVolume(AudioManager.STREAM_MUSIC)).put("vm", audio.getStreamMaxVolume(AudioManager.STREAM_MUSIC));
        MediaItem item = b.getCurrentMediaItem();
        if (item == null) return r.put("pusto", 1);
        // opis pozycji zmienia się od razu, opis z odtwarzacza dopiero po chwili
        MediaMetadata m = item.mediaMetadata;
        MediaMetadata p = b.getMediaMetadata();
        long d = b.getDuration();
        r.put("id", item.mediaId);
        r.put("t", first(m.title, m.displayTitle, p.title, p.displayTitle, "Bez tytułu"));
        r.put("a", first(m.artist, m.albumArtist, m.subtitle, p.artist, p.albumArtist));
        r.put("b", first(m.albumTitle, p.albumTitle));
        String key = coverKey(m);
        r.put("k", key.isEmpty() ? coverKey(p) : key);
        r.put("p", b.isPlaying() || (b.getPlayWhenReady() && b.getPlaybackState() == Player.STATE_BUFFERING) ? 1 : 0);
        r.put("at", Math.max(0, b.getCurrentPosition()));
        r.put("d", d == C.TIME_UNSET ? 0 : d);
        r.put("x", b.getPlaybackParameters().speed);
        r.put("s", b.getShuffleModeEnabled() ? 1 : 0);
        r.put("r", b.getRepeatMode());
        r.put("i", b.getCurrentMediaItemIndex());
        r.put("n", b.getMediaItemCount());
        if (link.sleepAt > 0) r.put("sen", (int) Math.ceil((link.sleepAt - SystemClock.elapsedRealtime()) / 60000.0));
        if (b.getPlayerError() != null) r.put("blad", 1);
        return r;
    }

    private static String first(CharSequence... all) {
        for (CharSequence s : all) if (s != null && s.length() > 0) return s.length() > 120 ? s.subSequence(0, 120).toString() : s.toString();
        return "";
    }

    private boolean act(Link link, MediaBrowser b, String what, JSONObject q) {
        switch (what) {
            case "graj":
                if (b.isPlaying()) b.pause();
                else {
                    if (b.getPlaybackState() == Player.STATE_ENDED) b.seekToDefaultPosition();
                    if (b.getPlaybackState() == Player.STATE_IDLE) b.prepare();
                    b.play();
                }
                return true;
            case "nastepny":
                b.seekToNext();
                return true;
            case "poprzedni":
                b.seekToPrevious();
                return true;
            case "skok":
                skip(b, q.optInt("ms"));
                return true;
            case "pozycja":
                if (q.optInt("i") < b.getMediaItemCount()) b.seekTo(q.optInt("i"), 0);
                b.play();
                return true;
            case "losowo":
                b.setShuffleModeEnabled(!b.getShuffleModeEnabled());
                return true;
            case "powtarzaj":
                b.setRepeatMode(b.getRepeatMode() == Player.REPEAT_MODE_OFF ? Player.REPEAT_MODE_ALL
                        : b.getRepeatMode() == Player.REPEAT_MODE_ALL ? Player.REPEAT_MODE_ONE : Player.REPEAT_MODE_OFF);
                return true;
            case "glosnosc":
                context.getSystemService(AudioManager.class).adjustStreamVolume(AudioManager.STREAM_MUSIC,
                        q.optInt("o") > 0 ? AudioManager.ADJUST_RAISE : AudioManager.ADJUST_LOWER, 0);
                return true;
            case "sen":
                main.removeCallbacks(link.sleep);
                int min = Math.max(0, Math.min(180, q.optInt("min")));
                link.sleepAt = min == 0 ? 0 : SystemClock.elapsedRealtime() + min * 60_000L;
                if (min > 0) main.postDelayed(link.sleep, min * 60_000L);
                return true;
            default:
                return false;
        }
    }

    // Skok może przejść do sąsiedniego pliku książki.
    private static void skip(Player p, long ms) {
        long to = p.getCurrentPosition() + ms;
        long d = p.getDuration();
        int i = p.getCurrentMediaItemIndex();
        if (d != C.TIME_UNSET && to >= d && p.hasNextMediaItem()) p.seekTo(p.getNextMediaItemIndex(), Math.max(0, to - d));
        else if (to < 0 && i > 0 && !p.getShuffleModeEnabled()) {
            long before = p.getCurrentTimeline().getWindow(i - 1, new Timeline.Window()).getDurationMs();
            if (before == C.TIME_UNSET) p.seekTo(0);
            else p.seekTo(i - 1, Math.max(0, before + to));
        } else p.seekTo(Math.max(0, d == C.TIME_UNSET ? to : Math.min(to, d)));
    }

    // Kolejka: pliki książki albo następne piosenki. od = -1: okolica bieżącej pozycji.
    private String queue(MediaBrowser b, int from) throws JSONException {
        int n = b.getMediaItemCount();
        int now = b.getCurrentMediaItemIndex();
        int start = from < 0 ? now / PAGE * PAGE : from;
        JSONArray items = new JSONArray();
        Timeline.Window w = new Timeline.Window();
        for (int i = start; i < Math.min(n, start + PAGE); i++) {
            MediaItem x = b.getMediaItemAt(i);
            long d = b.getCurrentTimeline().getWindow(i, w).getDurationMs();
            items.put(new JSONObject()
                    .put("i", i)
                    .put("t", first(x.mediaMetadata.title, x.mediaMetadata.displayTitle, "Część " + (i + 1)))
                    .put("d", d == C.TIME_UNSET ? 0 : d));
        }
        return new JSONObject().put("items", items).put("od", start).put("size", PAGE).put("n", n).put("i", now).toString();
    }

    // ---------- biblioteka ----------
    private List<MediaItem> children(Link link, MediaBrowser b, String id) throws Exception {
        Listing old = onMain(() -> link.lists.get(id));
        if (old != null && SystemClock.elapsedRealtime() - old.at < LIST_MS) return old.items;
        // Cała lista naraz: apka, która nie zna stron, mogłaby się na stronie wyłożyć.
        // Długą listę czytamy dalej w tle, więc ponowna prośba dostaje gotową.
        ListenableFuture<LibraryResult<ImmutableList<MediaItem>>> f = onMain(() -> {
            if (!link.loading.containsKey(id)) link.loading.put(id, b.getChildren(id, 0, Integer.MAX_VALUE, null));
            return link.loading.get(id);
        });
        List<MediaItem> v = f.get(LIST_WAIT_MS, TimeUnit.MILLISECONDS).value;
        List<MediaItem> items = v == null ? Collections.emptyList() : v;
        onMain(() -> {
            link.loading.remove(id);
            return link.lists.put(id, new Listing(items));
        });
        return items;
    }

    private String rootOf(Link link, MediaBrowser b) throws Exception {
        String known = onMain(() -> link.root);
        if (known != null) return known;
        ListenableFuture<LibraryResult<MediaItem>> f = onMain(() -> b.getLibraryRoot(null));
        MediaItem root = f.get(WAIT_MS, TimeUnit.MILLISECONDS).value;
        if (root == null) return null;
        onMain(() -> link.root = root.mediaId);
        return root.mediaId;
    }

    // Ekran główny zegarka: stan, działy i zawartość pierwszego działu, w którym coś jest.
    private String start(Link link, MediaBrowser b) throws Exception {
        String root = rootOf(link, b);
        if (root == null) return error("bez-listy");
        List<MediaItem> all = children(link, b, root);
        JSONObject r = new JSONObject().put("w", root).put("items", toJson(all, 0, PAGE));
        int looked = 0;
        for (MediaItem x : all) {
            if (Boolean.TRUE.equals(x.mediaMetadata.isPlayable) || ++looked > 4) break;
            List<MediaItem> inside = children(link, b, x.mediaId);
            if (inside.isEmpty() || !Boolean.TRUE.equals(inside.get(0).mediaMetadata.isPlayable)) continue;
            r.put("first", new JSONObject().put("id", x.mediaId).put("t", first(x.mediaMetadata.title, x.mediaMetadata.displayTitle, ""))
                    .put("n", inside.size()).put("items", toJson(inside, 0, PREVIEW)));
            break;
        }
        return r.put("stan", onMain(() -> state(link, b))).toString();
    }

    private String list(Link link, MediaBrowser b, String id, int from) throws Exception {
        String parent = id.isEmpty() ? rootOf(link, b) : id;
        if (parent == null) return error("bez-listy");
        List<MediaItem> all = children(link, b, parent);
        return new JSONObject().put("items", toJson(all, from, PAGE)).put("n", all.size()).put("w", parent).toString();
    }

    private JSONArray toJson(List<MediaItem> all, int from, int count) throws JSONException {
        JSONArray items = new JSONArray();
        for (MediaItem x : all.subList(Math.min(from, all.size()), Math.min(all.size(), from + count))) {
            MediaMetadata m = x.mediaMetadata;
            JSONObject o = new JSONObject()
                    .put("id", x.mediaId)
                    .put("t", first(m.title, m.displayTitle, "Bez tytułu"))
                    .put("a", first(m.artist, m.subtitle, m.albumArtist, ""))
                    .put("k", coverKey(m));
            if (Boolean.TRUE.equals(m.isBrowsable)) o.put("b", 1);
            if (Boolean.TRUE.equals(m.isPlayable)) o.put("g", 1);
            if (m.extras != null && m.extras.containsKey("androidx.media.MediaItem.Extras.COMPLETION_PERCENTAGE"))
                o.put("pr", Math.round(100 * m.extras.getDouble("androidx.media.MediaItem.Extras.COMPLETION_PERCENTAGE")));
            items.put(o);
        }
        return items;
    }

    private void open(Link link, MediaBrowser b, String parent, String id, boolean mix) throws Exception {
        MediaItem found = null;
        if (!parent.isEmpty()) {
            List<MediaItem> can = new ArrayList<>();
            for (MediaItem x : children(link, b, parent)) {
                if (x.mediaId.equals(id)) found = x;
                if (Boolean.TRUE.equals(x.mediaMetadata.isPlayable)) can.add(x);
            }
            if (id.isEmpty() && !can.isEmpty()) found = can.get(random.nextInt(can.size()));
        }
        MediaItem item = found != null ? found : new MediaItem.Builder().setMediaId(id).build();
        onMain(() -> {
            if (mix) b.setShuffleModeEnabled(true);
            b.setMediaItem(item);
            b.prepare();
            b.play();
            return null;
        });
        // nowa pozycja wczytuje się dłużej niż zwykła zmiana
        for (int i = 0; i < 20 && !onMain(b::isPlaying); i++) Thread.sleep(100);
    }

    // ---------- okładki ----------
    private String coverKey(MediaMetadata m) {
        Object source = m.artworkUri != null ? m.artworkUri : m.artworkData;
        if (source == null) return "";
        int h = source instanceof Uri ? source.toString().hashCode() : Arrays.hashCode((byte[]) source);
        String key = (source instanceof Uri ? "u" : "d") + Integer.toHexString(h);
        // gdy adres nie zadziała, przyda się obrazek dołączony do utworu
        art.put(key, m.artworkUri != null && m.artworkData != null ? new Object[] {m.artworkUri, m.artworkData} : new Object[] {source});
        return key;
    }

    private String cover(String key, int size, int radius) throws JSONException {
        Object[] from = (Object[]) art.get(key);
        if (from == null) return error("okladka");
        for (Object source : from) {
            try {
                Covers.Cover c = Covers.make(context, source, size, radius);
                return new JSONObject().put("p", Base64.encodeToString(c.png, Base64.NO_WRAP)).put("c", c.color).toString();
            } catch (Exception | OutOfMemoryError e) {
                android.util.Log.w("Pilot", "okładka " + key, e);
            }
        }
        return error("okladka");
    }
}
