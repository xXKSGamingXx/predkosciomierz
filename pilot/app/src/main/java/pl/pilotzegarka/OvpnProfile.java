package pl.pilotzegarka;

import java.io.ByteArrayInputStream;
import java.nio.charset.StandardCharsets;
import java.security.cert.Certificate;
import java.security.cert.CertificateException;
import java.security.cert.CertificateFactory;
import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.Locale;

/** Plik .ovpn: tylko to, czego potrzebuje {@link OpenVpn}. Zły profil kończy się zdaniem dla właściciela. */
final class OvpnProfile {
    static final class Bad extends Exception {
        Bad(String message) {
            super(message);
        }
    }

    static final class Remote {
        final String host;
        final int port;

        Remote(String host, int port) {
            this.host = host;
            this.port = port;
        }
    }

    final List<Remote> remotes = new ArrayList<>();
    Collection<? extends Certificate> ca;
    byte[] staticKey; // tls-auth, 256 bajtów
    int direction = -1;
    String auth = "SHA1";
    String cipher = "AES-256-GCM";
    boolean framed; // comp-lzo dokłada bajt przed każdym pakietem
    boolean serverOnly; // remote-cert-tls server

    static OvpnProfile parse(String file) throws Bad {
        OvpnProfile p = new OvpnProfile();
        int port = 1194;
        String proto = "udp";
        List<String[]> addresses = new ArrayList<>();
        String[] lines = file.replace("\uFEFF", "").split("\r?\n");
        for (int i = 0; i < lines.length; i++) {
            String line = lines[i].trim();
            if (line.isEmpty() || line.startsWith("#") || line.startsWith(";")) continue;
            if (line.startsWith("<") && line.endsWith(">") && !line.startsWith("</")) {
                String name = line.substring(1, line.length() - 1);
                StringBuilder block = new StringBuilder();
                for (i++; i < lines.length && !lines[i].trim().equals("</" + name + ">"); i++) block.append(lines[i].trim()).append('\n');
                p.block(name, block.toString());
                continue;
            }
            String[] w = line.split("\\s+");
            String arg = w.length > 1 ? w[1] : "";
            switch (w[0].toLowerCase(Locale.ROOT)) {
                case "remote":
                    if (w.length > 1) addresses.add(w);
                    break;
                case "port":
                    port = number(arg);
                    break;
                case "proto":
                    proto = arg;
                    break;
                case "dev":
                case "dev-type":
                    if (arg.startsWith("tap")) throw new Bad("Ten profil używa trybu TAP. Potrzebny jest TUN.");
                    break;
                case "auth":
                    p.auth = arg.toUpperCase(Locale.ROOT);
                    break;
                case "cipher":
                    p.cipher = arg.toUpperCase(Locale.ROOT);
                    break;
                case "key-direction":
                    p.direction = number(arg);
                    break;
                case "comp-lzo":
                    p.framed = true;
                    break;
                case "remote-cert-tls":
                    p.serverOnly = arg.equals("server");
                    break;
                case "ca":
                case "tls-auth":
                    throw new Bad("Profil wskazuje na osobny plik (" + w[0] + "). Potrzebny jest jeden plik .ovpn z kluczami w środku.");
                case "cert":
                case "pkcs12":
                    throw new Bad("Ten profil wymaga certyfikatu użytkownika. Pilot obsługuje login i hasło.");
                case "tls-crypt":
                case "tls-crypt-v2":
                    throw new Bad("Ten profil używa " + w[0] + ". Pilot obsługuje tls-auth.");
                case "secret":
                    throw new Bad("Ten profil używa stałego klucza zamiast logowania.");
                default:
            }
        }
        for (String[] w : addresses) {
            String how = w.length > 3 ? w[3] : proto;
            if (how.startsWith("tcp")) continue;
            p.remotes.add(new Remote(w[1], w.length > 2 ? number(w[2]) : port));
        }
        if (addresses.isEmpty()) throw new Bad("To nie wygląda na profil OpenVPN, nie ma w nim adresu serwera.");
        if (p.remotes.isEmpty()) throw new Bad("Ten profil łączy się po TCP. Pilot obsługuje UDP.");
        if (p.ca == null) throw new Bad("W profilu brakuje certyfikatu serwera (ca).");
        return p;
    }

    private void block(String name, String body) throws Bad {
        switch (name) {
            case "ca":
                try {
                    ca = CertificateFactory.getInstance("X.509").generateCertificates(
                            new ByteArrayInputStream(onlyPem(body).getBytes(StandardCharsets.US_ASCII)));
                } catch (CertificateException e) {
                    throw new Bad("Nie da się odczytać certyfikatu z profilu.");
                }
                if (ca.isEmpty()) throw new Bad("Nie da się odczytać certyfikatu z profilu.");
                break;
            case "tls-auth":
                staticKey = hex(body);
                break;
            case "tls-crypt":
            case "tls-crypt-v2":
                throw new Bad("Ten profil używa " + name + ". Pilot obsługuje tls-auth.");
            case "cert":
            case "pkcs12":
                throw new Bad("Ten profil wymaga certyfikatu użytkownika. Pilot obsługuje login i hasło.");
            default:
        }
    }

    // opisy certyfikatów między blokami przeszkadzają starszym Androidom
    private static String onlyPem(String body) {
        StringBuilder out = new StringBuilder();
        boolean in = false;
        for (String l : body.split("\n")) {
            if (l.startsWith("-----BEGIN")) in = true;
            if (in) out.append(l).append('\n');
            if (l.startsWith("-----END")) in = false;
        }
        return out.toString();
    }

    private static byte[] hex(String body) throws Bad {
        StringBuilder digits = new StringBuilder();
        for (String l : body.split("\n")) if (!l.startsWith("-") && !l.startsWith("#")) digits.append(l);
        if (digits.length() != 512) throw new Bad("Klucz tls-auth w profilu jest uszkodzony.");
        byte[] out = new byte[256];
        try {
            for (int i = 0; i < 256; i++) out[i] = (byte) Integer.parseInt(digits.substring(2 * i, 2 * i + 2), 16);
        } catch (NumberFormatException e) {
            throw new Bad("Klucz tls-auth w profilu jest uszkodzony.");
        }
        return out;
    }

    private static int number(String s) throws Bad {
        try {
            int n = Integer.parseInt(s);
            if (n >= 0 && n <= 65535) return n;
        } catch (NumberFormatException e) {
            // niżej
        }
        throw new Bad("W profilu jest zła liczba: " + s);
    }
}
