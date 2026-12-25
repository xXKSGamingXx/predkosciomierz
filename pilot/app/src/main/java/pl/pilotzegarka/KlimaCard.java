package pl.pilotzegarka;

import android.content.Intent;
import android.content.res.ColorStateList;
import android.database.Cursor;
import android.net.Uri;
import android.provider.OpenableColumns;
import android.text.InputType;
import android.view.View;
import android.view.ViewGroup;
import android.view.inputmethod.InputMethodManager;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.TextView;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;

/** Karta Klimy: stan i jednorazowe ustawienie VPN. Wpisany tekst przeżywa wyjście po plik. */
final class KlimaCard {
    static final int PICK = 9;
    private static final int MAX_FILE = 200_000;

    private final MainActivity ui;
    private LinearLayout box;
    private TextView info;
    private EditText login, password, host;
    private boolean open, busy, had;
    private String typedLogin = "", typedPassword = "", typedHost = "", profile = "", file = "", result = "";

    KlimaCard(MainActivity ui) {
        this.ui = ui;
    }

    View build() {
        keep();
        box = ui.cardBox();
        box.setPadding(ui.dp(18), ui.dp(16), ui.dp(18), ui.dp(18));
        fill();
        return box;
    }

    void refresh() {
        if (info == null) return;
        info.setText(Klima.isSet(ui) ? Klima.status()
                : "Poza domem Pilot sam połączy się z domem przez OpenVPN, gdy otworzysz Klimę na zegarku. Rozłączy się, gdy z niej wyjdziesz.");
    }

    private void keep() {
        if (login == null) return;
        typedLogin = login.getText().toString();
        typedPassword = password.getText().toString();
        typedHost = host.getText().toString();
    }

    private void fill() {
        box.removeAllViews();
        info = null;
        login = password = host = null;
        box.addView(ui.label("Klima poza domem", 17, ui.text, true));
        if (open) form();
        else {
            info = ui.label("", 14, ui.soft, false);
            box.addView(info, ui.space(4));
            if (!result.isEmpty()) verdict();
            boolean set = Klima.isSet(ui);
            TextView b = ui.action();
            b.setText(set ? "Zmień ustawienia" : "Ustaw");
            ui.paint(b, !set);
            b.setOnClickListener(v -> start());
            box.addView(b, ui.space(14));
            refresh();
        }
    }

    private void start() {
        Klima.Setup s = Klima.setup(ui);
        had = s != null;
        if (s == null) s = new Klima.Setup();
        typedLogin = s.login;
        typedPassword = "";
        typedHost = (s.host.isEmpty() ? Klima.seen(ui) : s.host).replaceAll(":3002$", "");
        profile = s.profile;
        file = s.file;
        result = "";
        open = true;
        fill();
    }

    private void form() {
        box.addView(ui.label("1. Plik .ovpn, ten sam co do OpenVPN Connect", 14, ui.soft, false), ui.space(12));
        TextView pick = ui.action();
        pick.setText(file.isEmpty() ? "Wybierz plik" : file);
        pick.setSingleLine(true);
        pick.setMinHeight(ui.dp(50));
        pick.setEllipsize(android.text.TextUtils.TruncateAt.MIDDLE);
        pick.setPadding(ui.dp(18), 0, ui.dp(18), 0);
        ui.paint(pick, file.isEmpty());
        pick.setEnabled(!busy);
        pick.setOnClickListener(v -> ui.startActivityForResult(
                new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*")
                        .putExtra("android.content.extra.SHOW_ADVANCED", true), PICK));
        box.addView(pick, ui.space(8));

        box.addView(ui.label("2. Login i hasło do VPN", 14, ui.soft, false), ui.space(18));
        login = field("Login", typedLogin, InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS);
        password = field(had ? "Hasło zapisane, wpisz tylko nowe" : "Hasło", typedPassword, InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_PASSWORD);

        box.addView(ui.label("3. Adres serwera Klima w domu, ten sam co na zegarku", 14, ui.soft, false), ui.space(18));
        host = field("np. 192.168.1.10", typedHost, InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_URI);

        if (!result.isEmpty()) verdict();
        TextView save = ui.action();
        save.setText(busy ? "Sprawdzam połączenie…" : "Zapisz i sprawdź");
        ui.paint(save, !busy);
        save.setEnabled(!busy);
        save.setOnClickListener(v -> submit());
        box.addView(save, ui.space(18));
        if (busy) return;
        LinearLayout both = ui.row();
        both.addView(link("Zamknij", () -> {
            open = false;
            result = "";
            fill();
        }), new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1));
        if (Klima.isSet(ui)) both.addView(link("Usuń ustawienia", () -> {
            Klima.clear(ui);
            open = false;
            result = "";
            fill();
        }), new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1));
        box.addView(both, ui.space(6));
    }

    private void verdict() {
        boolean good = result.startsWith("+");
        TextView t = ui.label(good ? result.substring(1) : result, 15, good ? ui.light ? 0xFF14804F : 0xFF4FD8A2 : ui.light ? 0xFFB3521B : 0xFFFFB06B, true);
        box.addView(t, ui.space(14));
    }

    private EditText field(String hint, String value, int type) {
        EditText e = new EditText(ui);
        e.setHint(hint);
        // odwrotna kolejność zdejmuje kropki z hasła
        e.setSingleLine(true);
        e.setInputType(type);
        e.setTypeface(android.graphics.Typeface.DEFAULT);
        e.setText(value);
        e.setTextSize(16);
        e.setTextColor(ui.text);
        e.setHintTextColor(ui.soft);
        e.setEnabled(!busy);
        e.setMinHeight(ui.dp(50));
        e.setPadding(ui.dp(16), 0, ui.dp(16), 0);
        e.setBackground(ui.round(ui.line, 16));
        e.setBackgroundTintList((ColorStateList) null);
        // hasło do VPN nie ma trafić do podpowiedzi innych apek
        e.setImportantForAutofill(View.IMPORTANT_FOR_AUTOFILL_NO_EXCLUDE_DESCENDANTS);
        e.setImeOptions(e.getImeOptions() | android.view.inputmethod.EditorInfo.IME_FLAG_NO_PERSONALIZED_LEARNING);
        box.addView(e, ui.space(8));
        return e;
    }

    private TextView link(String name, Runnable run) {
        TextView t = ui.label(name, 14, ui.accent, true);
        t.setGravity(android.view.Gravity.CENTER);
        t.setMinHeight(ui.dp(48));
        t.setOnClickListener(v -> run.run());
        return t;
    }

    private void say(String s) {
        keep();
        result = s;
        fill();
    }

    void picked(Uri uri) {
        try {
            String text = read(uri);
            OvpnProfile.parse(text);
            profile = text;
            file = name(uri);
            say("");
        } catch (OvpnProfile.Bad e) {
            say(e.getMessage());
        } catch (IOException | RuntimeException e) {
            say("Nie da się odczytać tego pliku.");
        }
    }

    private String read(Uri uri) throws IOException {
        try (InputStream in = ui.getContentResolver().openInputStream(uri)) {
            if (in == null) throw new IOException("brak pliku");
            ByteArrayOutputStream b = new ByteArrayOutputStream();
            byte[] part = new byte[8192];
            for (int n = in.read(part); n >= 0; n = in.read(part)) {
                b.write(part, 0, n);
                if (b.size() > MAX_FILE) throw new IOException("za duży plik");
            }
            return new String(b.toByteArray(), StandardCharsets.UTF_8);
        }
    }

    private String name(Uri uri) {
        try (Cursor c = ui.getContentResolver().query(uri, new String[] {OpenableColumns.DISPLAY_NAME}, null, null, null)) {
            if (c != null && c.moveToFirst() && c.getString(0) != null) return c.getString(0);
        }
        return "Plik wybrany";
    }

    private void submit() {
        keep();
        Klima.Setup old = Klima.setup(ui);
        Klima.Setup s = new Klima.Setup();
        s.profile = profile;
        s.file = file;
        s.login = typedLogin.trim();
        s.password = typedPassword.isEmpty() && old != null ? old.password : typedPassword;
        s.host = typedHost.trim();
        if (!s.host.contains(":")) s.host += ":3002";
        if (s.profile.isEmpty()) {
            say("Wybierz plik .ovpn.");
            return;
        }
        if (s.login.isEmpty() || s.password.isEmpty()) {
            say("Wpisz login i hasło do VPN.");
            return;
        }
        if (!Home.allowed(s.host)) {
            say("Adres serwera ma wyglądać tak: 192.168.1.10");
            return;
        }
        try {
            Klima.save(ui, s);
        } catch (Exception e) {
            say("Telefon nie pozwolił zapisać ustawień.");
            return;
        }
        ui.getSystemService(InputMethodManager.class).hideSoftInputFromWindow(box.getWindowToken(), 0);
        had = true;
        typedPassword = "";
        password.setText("");
        busy = true;
        say("");
        new Thread(() -> {
            String r = Klima.check(s);
            ui.runOnUiThread(() -> {
                busy = false;
                open = !r.startsWith("+");
                say(r);
            });
        }, "pilot-proba").start();
    }
}
