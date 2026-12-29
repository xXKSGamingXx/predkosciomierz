package pl.pilotzegarka;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.content.res.ColorStateList;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.Drawable;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.RippleDrawable;
import android.media.projection.MediaProjectionManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;
import android.provider.Settings;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.Switch;
import android.widget.TextView;

/** Jeden ekran: włącznik, aparat, podgląd ekranu, klima, stan apek i bateria. */
public final class MainActivity extends Activity {
    private static final long SEEN_MS = 30_000;
    private static final int CAPTURE = 7;
    private static final int CAMERA = 2;
    private static final int PAIRING = 3;
    private static final boolean TOUCH = BuildConfig.FLAVOR.equals("dotyk");

    private final Handler handler = new Handler(Looper.getMainLooper());
    private final Runnable refresh = this::refresh;
    private SharedPreferences pref;
    boolean light;
    private int bg, card;
    int text, soft, accent, line;
    private final KlimaCard klima = new KlimaCard(this);
    private TextView headline, detail, battery, aparat, aparatInfo, preview, previewInfo, touch, touchInfo, forget;
    private LinearLayout pairing;
    private String pairingShown = "";
    private Switch power;
    private ScrollView scroll;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        pref = getSharedPreferences("pilot", MODE_PRIVATE);
        draw();
    }

    @Override
    protected void onResume() {
        super.onResume();
        revive();
        draw();
        refresh();
    }

    @Override
    protected void onPause() {
        super.onPause();
        handler.removeCallbacks(refresh);
    }

    int dp(float v) {
        return Math.round(v * getResources().getDisplayMetrics().density);
    }

    private void draw() {
        light = pref.getBoolean("light", false);
        bg = light ? 0xFFF4F3F8 : 0xFF0F0E13;
        card = light ? 0xFFFFFFFF : 0xFF1C1A22;
        text = light ? 0xFF16141C : 0xFFF5F4F8;
        soft = light ? 0xFF6A6775 : 0xFFA5A2B0;
        line = light ? 0xFFE4E2EB : 0xFF2C2935;
        accent = light ? 0xFF7C3AED : 0xFF9B7BFF;
        getWindow().getDecorView().setBackgroundColor(bg);
        getWindow().setStatusBarColor(bg);
        getWindow().setNavigationBarColor(bg);
        bars();

        LinearLayout page = column();
        page.setPadding(dp(20), dp(16), dp(20), dp(28));
        page.addView(top());
        page.addView(status(), space(18));
        pairing = cardBox();
        pairing.setVisibility(View.GONE);
        pairingShown = "";
        page.addView(pairing, space(14));
        page.addView(heading("Aparat na zegarku"), space(26));
        page.addView(cameraCard(), space(10));
        page.addView(heading("Ekran telefonu na zegarku"), space(26));
        page.addView(screenCard(), space(10));
        page.addView(heading("Klimatyzacja"), space(26));
        page.addView(klima.build(), space(10));
        page.addView(heading("Muzyka i książki"), space(26));
        LinearLayout apps = cardBox();
        boolean first = true;
        for (Players.App a : Players.App.values()) {
            if (!first) apps.addView(divider());
            apps.addView(appRow(a));
            first = false;
        }
        page.addView(apps, space(10));
        page.addView(heading("Żeby działało przy zgaszonym ekranie"), space(26));
        page.addView(batteryCard(), space(10));
        page.addView(label("Na zegarku otwórz Aparat, Ekran, Klimę, Muzę albo AudioPółkę. Zepp musi działać w telefonie, tak jak do powiadomień.", 14, soft, false), space(22));

        int y = scroll == null ? 0 : scroll.getScrollY();
        scroll = new ScrollView(this);
        scroll.setFillViewport(true);
        scroll.setBackgroundColor(bg);
        scroll.addView(page);
        scroll.setOnApplyWindowInsetsListener((v, in) -> {
            v.setPadding(in.getSystemWindowInsetLeft(), in.getSystemWindowInsetTop(), in.getSystemWindowInsetRight(), in.getSystemWindowInsetBottom());
            return in;
        });
        setContentView(scroll);
        scroll.requestApplyInsets();
        // powrót z wyboru pliku nie przeskakuje na górę
        scroll.post(() -> scroll.scrollTo(0, y));
    }

    private void bars() {
        if (Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController c = getWindow().getDecorView().getWindowInsetsController();
            int m = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
            if (c != null) c.setSystemBarsAppearance(light ? m : 0, m);
        } else {
            getWindow().getDecorView().setSystemUiVisibility(light ? View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR : 0);
        }
    }

    // ---------- części ekranu ----------
    private View top() {
        LinearLayout r = row();
        ImageView logo = new ImageView(this);
        logo.setImageResource(R.mipmap.ic_launcher);
        r.addView(logo, new LinearLayout.LayoutParams(dp(44), dp(44)));
        TextView name = label("Pilot", 26, text, true);
        LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1);
        p.leftMargin = dp(12);
        r.addView(name, p);
        TextView theme = label(light ? "Ciemny" : "Jasny", 14, accent, true);
        theme.setPadding(dp(14), dp(14), dp(14), dp(14));
        theme.setBackground(new RippleDrawable(ColorStateList.valueOf(line), null, round(Color.WHITE, 24)));
        theme.setOnClickListener(v -> {
            pref.edit().putBoolean("light", !light).apply();
            draw();
            refresh();
        });
        r.addView(theme);
        return r;
    }

    private View status() {
        LinearLayout box = row();
        GradientDrawable g = new GradientDrawable(GradientDrawable.Orientation.TL_BR, new int[] {0xFF4413B4, 0xFF7C3AED, 0xFF38ABE4});
        g.setCornerRadius(dp(26));
        box.setBackground(g);
        box.setPadding(dp(22), dp(22), dp(18), dp(22));
        LinearLayout words = column();
        headline = label("", 21, Color.WHITE, true);
        detail = label("", 15, 0xE6FFFFFF, false);
        words.addView(headline);
        words.addView(detail, space(4));
        box.addView(words, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1));
        power = new Switch(this);
        power.setContentDescription("Połączenie z zegarkiem");
        int[][] states = {{android.R.attr.state_checked}, {}};
        power.setThumbTintList(new ColorStateList(states, new int[] {Color.WHITE, 0xFFD9D2F2}));
        power.setTrackTintList(new ColorStateList(states, new int[] {0xCCFFFFFF, 0x66FFFFFF}));
        power.setScaleX(1.25f);
        power.setScaleY(1.25f);
        power.setMinimumHeight(dp(48));
        power.setChecked(PilotService.wanted(this));
        power.setOnCheckedChangeListener((v, on) -> {
            if (on && Build.VERSION.SDK_INT >= 33
                    && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED)
                requestPermissions(new String[] {Manifest.permission.POST_NOTIFICATIONS}, 1);
            PilotService.set(this, on);
            handler.removeCallbacks(refresh);
            handler.postDelayed(refresh, 300);
        });
        LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        p.leftMargin = dp(16);
        p.rightMargin = dp(6);
        box.addView(power, p);
        return box;
    }

    private View appRow(Players.App a) {
        ComponentName c = Players.find(this, a);
        Drawable icon = null;
        String name = a == Players.App.MUZA ? "Muza" : "AudioPółka";
        try {
            if (c != null) icon = getPackageManager().getApplicationIcon(c.getPackageName());
        } catch (PackageManager.NameNotFoundException e) {
            // została bez ikony
        }
        LinearLayout r = row();
        r.setPadding(dp(16), dp(14), dp(16), dp(14));
        ImageView i = new ImageView(this);
        if (icon != null) i.setImageDrawable(icon);
        else i.setBackground(round(line, 14));
        r.addView(i, new LinearLayout.LayoutParams(dp(46), dp(46)));
        LinearLayout words = column();
        words.addView(label(name, 17, text, true));
        words.addView(label(c != null ? "Gotowa do sterowania" : "Nie ma jej na tym telefonie", 14, soft, false), space(2));
        LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1);
        p.leftMargin = dp(14);
        r.addView(words, p);
        View dot = new View(this);
        dot.setBackground(round(c != null ? 0xFF2EC48A : 0xFFE5A33B, 5));
        r.addView(dot, new LinearLayout.LayoutParams(dp(10), dp(10)));
        return r;
    }

    @SuppressLint("BatteryLife") // bez tego Android nie pozwala włączyć muzyki z zegarka
    private View batteryCard() {
        LinearLayout box = cardBox();
        box.setPadding(dp(18), dp(16), dp(18), dp(18));
        box.addView(label("Bateria bez ograniczeń", 17, text, true));
        box.addView(label("Bez tego Android może uśpić Pilota i zablokować start muzyki z zegarka.", 14, soft, false), space(4));
        battery = action();
        battery.setOnClickListener(v -> {
            if (unlimited()) return;
            try {
                startActivity(new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:" + getPackageName())));
            } catch (android.content.ActivityNotFoundException e) {
                startActivity(new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS));
            }
        });
        box.addView(battery, space(14));
        return box;
    }

    private boolean unlimited() {
        return getSystemService(PowerManager.class).isIgnoringBatteryOptimizations(getPackageName());
    }

    private void refresh() {
        handler.removeCallbacks(refresh);
        boolean on = PilotService.wanted(this);
        if (!PilotService.problem.isEmpty()) {
            headline.setText("Coś blokuje Pilota");
            detail.setText(PilotService.problem);
        } else if (!on) {
            headline.setText("Wyłączony");
            detail.setText("Włącz, żeby sterować z zegarka.");
        } else if (!PilotService.running) {
            headline.setText("Włączam");
            detail.setText("");
        } else {
            boolean seen = System.currentTimeMillis() - PilotService.asked < SEEN_MS;
            headline.setText(seen ? "Zegarek połączony" : "Włączony");
            detail.setText(!seen ? "Czeka na zegarek." : CameraService.me != null && ScreenService.me == null ? "Możesz zgasić ekran, aparat jest gotowy." : ScreenService.me != null ? "Nie blokuj telefonu, włącz tryb kieszeni w menu na zegarku." : "Możesz schować telefon.");
        }
        boolean free = unlimited();
        battery.setText(free ? "Ustawione" : "Pozwól");
        paint(battery, !free);
        battery.setClickable(!free);
        boolean ready = CameraService.me != null;
        aparat.setText(ready ? "Wyłącz aparat" : "Włącz aparat");
        paint(aparat, !ready);
        aparatInfo.setText(!ready ? "Włącz przed zgaszeniem telefonu. Android nie pozwala zrobić tego z zegarka."
                : !CameraService.trouble().isEmpty() ? "Aparat się nie otwiera, próbuję dalej: " + CameraService.trouble() + ". " + Build.MODEL + ", Android " + Build.VERSION.RELEASE + "."
                : CameraService.guards() ? "Czuwa: sam zrobi zdjęcie albo film. Zakończysz to na zegarku albo w powiadomieniu."
                : CameraService.allowed(this, Manifest.permission.RECORD_AUDIO) ? "Gotowy, możesz zgasić ekran. Kamera włącza się tylko wtedy, gdy Aparat na zegarku jest otwarty albo czuwa. Zdjęcia są w folderze DCIM/Pilot."
                : "Gotowy, ale filmy będą bez dźwięku, bo Pilot nie ma zgody na mikrofon.");
        boolean sees = ScreenService.me != null;
        preview.setText(sees ? "Wyłącz podgląd" : "Włącz podgląd");
        paint(preview, !sees);
        previewInfo.setText(sees ? "Zegarek widzi ekran tego telefonu, dopóki go nie zablokujesz." : "Android zapyta o zgodę za każdym razem. Wybierz cały ekran.");
        boolean touches = TOUCH ? Touch.me != null : Settings.canDrawOverlays(this);
        touch.setText(touches ? "Włączone" : "Włącz w ustawieniach");
        paint(touch, !touches);
        if (!TOUCH) touchInfo.setText(touches ? "Stuknięcie w obraz na zegarku to pauza, przesunięcie w górę następny film. Tryb kieszeni jest w menu na zegarku."
                : "Pozwól Pilotowi wyświetlać się nad innymi apkami. Bez tego nie działa tryb kieszeni i otwieranie YouTube z zegarka.");
        else touchInfo.setText(touches ? "Możesz dotykać telefonu z zegarka i włączyć tryb kieszeni."
                : "Wybierz „Pilot: dotyk z zegarka”. Gdy Android to blokuje: informacje o apce Pilot, trzy kropki, zezwól na ustawienia z ograniczeniami.");
        forget.setVisibility(Pair.any(this) ? View.VISIBLE : View.GONE);
        klima.refresh();
        showPairing();
        handler.postDelayed(refresh, 1500);
    }

    // ---------- aparat ----------
    private View cameraCard() {
        LinearLayout box = cardBox();
        box.setPadding(dp(18), dp(16), dp(18), dp(18));
        box.addView(label("Zdjęcia i filmy z zegarka", 17, text, true));
        aparatInfo = label("", 14, soft, false);
        box.addView(aparatInfo, space(4));
        aparat = action();
        aparat.setOnClickListener(v -> {
            if (CameraService.me != null) CameraService.stop(this);
            else {
                java.util.ArrayList<String> ask = new java.util.ArrayList<>();
                ask.add(Manifest.permission.CAMERA);
                ask.add(Manifest.permission.RECORD_AUDIO);
                if (Build.VERSION.SDK_INT <= 28) ask.add(Manifest.permission.WRITE_EXTERNAL_STORAGE);
                if (Build.VERSION.SDK_INT >= 33) ask.add(Manifest.permission.POST_NOTIFICATIONS);
                ask.removeIf(p -> CameraService.allowed(this, p));
                if (ask.isEmpty()) startCamera();
                else requestPermissions(ask.toArray(new String[0]), CAMERA);
            }
            handler.removeCallbacks(refresh);
            handler.postDelayed(refresh, 300);
        });
        box.addView(aparat, space(14));
        return box;
    }

    /** Przełącznik jest włączony, ale Android nie uruchomił Pilota po aktualizacji albo go zamknął. */
    private void revive() {
        if (PilotService.wanted(this) && !PilotService.running) PilotService.set(this, true);
    }

    private void startCamera() {
        if (!PilotService.wanted(this)) power.setChecked(true);
        else revive();
        CameraService.start(this);
    }

    @Override
    public void onRequestPermissionsResult(int request, String[] names, int[] results) {
        super.onRequestPermissionsResult(request, names, results);
        if (request != CAMERA || names.length == 0) return;
        if (CameraService.ready(this)) startCamera();
        // po dwóch odmowach Android już nie pyta, zostają ustawienia
        else if (!shouldShowRequestPermissionRationale(Manifest.permission.CAMERA) && !CameraService.allowed(this, Manifest.permission.CAMERA))
            startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + getPackageName())));
    }

    // ---------- ekran na zegarku ----------
    private View screenCard() {
        LinearLayout box = cardBox();
        box.setPadding(dp(18), dp(16), dp(18), dp(18));
        box.addView(label("Podgląd ekranu", 17, text, true));
        previewInfo = label("", 14, soft, false);
        box.addView(previewInfo, space(4));
        preview = action();
        preview.setOnClickListener(v -> {
            if (ScreenService.me != null) {
                ScreenService.stop(this);
            } else {
                if (!PilotService.wanted(this)) power.setChecked(true);
                MediaProjectionManager m = getSystemService(MediaProjectionManager.class);
                startActivityForResult(Build.VERSION.SDK_INT >= 34
                        ? m.createScreenCaptureIntent(android.media.projection.MediaProjectionConfig.createConfigForDefaultDisplay())
                        : m.createScreenCaptureIntent(), CAPTURE);
            }
            handler.removeCallbacks(refresh);
            handler.postDelayed(refresh, 300);
        });
        box.addView(preview, space(14));
        box.addView(label(TOUCH ? "Dotykanie z zegarka" : "Kieszeń i sterowanie", 17, text, true), space(22));
        touchInfo = label("", 14, soft, false);
        box.addView(touchInfo, space(4));
        touch = action();
        touch.setOnClickListener(v -> startActivity(TOUCH ? new Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS)
                : new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:" + getPackageName()))));
        box.addView(touch, space(14));
        forget = label("Rozłącz zegarek", 14, accent, true);
        forget.setGravity(Gravity.CENTER);
        forget.setMinHeight(dp(48));
        forget.setOnClickListener(v -> {
            Pair.forget(this);
            refresh();
        });
        box.addView(forget, space(6));
        return box;
    }

    @Override
    protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        if (request == CAPTURE && result == RESULT_OK && data != null) ScreenService.start(this, result, data);
        if (request == KlimaCard.PICK && result == RESULT_OK && data != null && data.getData() != null) klima.picked(data.getData());
    }

    /** Zegarek prosi o parowanie: powiadomienie, a w otwartej apce karta z kodem. */
    static void call(Context c, Pair.Ask a) {
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        nm.createNotificationChannel(new NotificationChannel("parowanie", "Łączenie z zegarkiem", NotificationManager.IMPORTANCE_HIGH));
        nm.notify(PAIRING, new Notification.Builder(c, "parowanie")
                .setSmallIcon(R.drawable.ic_stat)
                .setContentTitle(a.who.title)
                .setContentText("Kod " + a.code + ". Dotknij, żeby zdecydować.")
                .setContentIntent(PendingIntent.getActivity(c, 0, new Intent(c, MainActivity.class), PendingIntent.FLAG_IMMUTABLE))
                .setAutoCancel(true)
                .setTimeoutAfter(120_000)
                .build());
    }

    private void showPairing() {
        Pair.Ask a = Pair.ask;
        String id = a != null && a.open() ? a.id : "";
        if (id.equals(pairingShown)) return;
        pairingShown = id;
        pairing.removeAllViews();
        pairing.setVisibility(id.isEmpty() ? View.GONE : View.VISIBLE);
        if (id.isEmpty()) return;
        pairing.setPadding(dp(18), dp(16), dp(18), dp(18));
        pairing.addView(label(a.who.title, 17, text, true));
        pairing.addView(label("Pozwól tylko wtedy, gdy na zegarku jest ten sam kod.", 14, soft, false), space(4));
        TextView code = label(a.code, 40, text, true);
        code.setLetterSpacing(0.2f);
        code.setGravity(Gravity.CENTER);
        pairing.addView(code, space(10));
        LinearLayout both = row();
        for (boolean yes : new boolean[] {false, true}) {
            TextView b = action();
            b.setText(yes ? "Pozwól" : "Odrzuć");
            paint(b, yes);
            b.setOnClickListener(v -> {
                Pair.decide(this, a, yes);
                getSystemService(NotificationManager.class).cancel(PAIRING);
                refresh();
            });
            LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1);
            if (yes) p.leftMargin = dp(10);
            both.addView(b, p);
        }
        pairing.addView(both, space(12));
    }

    // ---------- klocki ----------
    TextView action() {
        TextView t = label("", 16, Color.WHITE, true);
        t.setGravity(Gravity.CENTER);
        t.setMinHeight(dp(50));
        return t;
    }

    void paint(TextView t, boolean strong) {
        t.setTextColor(strong ? light ? Color.WHITE : 0xFF17112B : soft);
        t.setBackground(new RippleDrawable(ColorStateList.valueOf(0x33FFFFFF), round(strong ? accent : line, 25), null));
    }

    private LinearLayout column() {
        LinearLayout l = new LinearLayout(this);
        l.setOrientation(LinearLayout.VERTICAL);
        return l;
    }

    LinearLayout row() {
        LinearLayout l = new LinearLayout(this);
        l.setGravity(Gravity.CENTER_VERTICAL);
        return l;
    }

    LinearLayout cardBox() {
        LinearLayout l = column();
        l.setBackground(round(card, 22));
        return l;
    }

    private View divider() {
        View v = new View(this);
        v.setBackgroundColor(line);
        LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(1));
        p.leftMargin = dp(76);
        v.setLayoutParams(p);
        return v;
    }

    private TextView heading(String s) {
        return label(s, 14, soft, true);
    }

    TextView label(String s, float size, int color, boolean strong) {
        TextView t = new TextView(this);
        t.setText(s);
        t.setTextSize(size);
        t.setTextColor(color);
        t.setLineSpacing(0, 1.12f);
        if (strong) t.setTypeface(Typeface.create("sans-serif-medium", Typeface.NORMAL));
        return t;
    }

    GradientDrawable round(int color, float radius) {
        GradientDrawable d = new GradientDrawable();
        d.setColor(color);
        d.setCornerRadius(dp(radius));
        return d;
    }

    LinearLayout.LayoutParams space(float topDp) {
        LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        p.topMargin = dp(topDp);
        return p;
    }
}
