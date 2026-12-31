package lt.strikkz.yuriytv;

import java.io.BufferedInputStream;
import java.io.BufferedOutputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.InetAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.net.URL;
import java.net.URLDecoder;
import java.net.URLEncoder;
import java.security.SecureRandom;
import java.security.cert.X509Certificate;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import javax.net.ssl.HostnameVerifier;
import javax.net.ssl.HttpsURLConnection;
import javax.net.ssl.SSLContext;
import javax.net.ssl.SSLException;
import javax.net.ssl.SSLSession;
import javax.net.ssl.SSLSocketFactory;
import javax.net.ssl.TrustManager;
import javax.net.ssl.X509TrustManager;

/**
 * A small web server that listens only inside the TV (127.0.0.1). It serves the player page and passes
 * streams through, adding the Referer / User-Agent headers that some channels require and a web page cannot send.
 */
class Relay {

    /** Files of the player page. */
    interface Files {
        InputStream open(String name) throws IOException;
    }

    static final int PORT = 47231; // fixed, because the page's saved favourites belong to this address
    private static final String UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36";
    private static final Pattern URI_ATTR = Pattern.compile("URI=\"([^\"]+)\"");
    private static final int MAX_LIST = 4 * 1024 * 1024;

    private final Files files;
    private final String token = Long.toHexString(new SecureRandom().nextLong());
    private final ExecutorService pool = Executors.newCachedThreadPool();
    private final ExecutorService probes = Executors.newFixedThreadPool(24);
    private ServerSocket server;

    Relay(Files files) {
        this.files = files;
    }

    /** Starts the server and returns the address of the player page. */
    String start() throws IOException {
        InetAddress local = InetAddress.getByName("127.0.0.1");
        try {
            server = new ServerSocket(PORT, 64, local);
        } catch (IOException busy) {
            server = new ServerSocket(0, 64, local);
        }
        final ServerSocket s = server;
        pool.execute(new Runnable() {
            @Override
            public void run() {
                while (!s.isClosed()) {
                    try {
                        final Socket c = s.accept();
                        pool.execute(new Runnable() {
                            @Override
                            public void run() {
                                serve(c);
                            }
                        });
                    } catch (Exception e) {
                        if (s.isClosed()) return;
                    }
                }
            }
        });
        return "http://127.0.0.1:" + server.getLocalPort() + "/?k=" + token;
    }

    void stop() {
        try {
            if (server != null) server.close();
        } catch (IOException ignored) {
        }
        pool.shutdownNow();
        probes.shutdownNow();
    }

    // ------------------------------------------------------------------ requests

    private void serve(Socket c) {
        try {
            c.setSoTimeout(30000);
            c.setTcpNoDelay(true);
            InputStream in = new BufferedInputStream(c.getInputStream());
            OutputStream out = new BufferedOutputStream(c.getOutputStream(), 32 * 1024);
            String first = line(in);
            if (first == null) return;
            String[] req = first.split(" ");
            Map<String, String> head = new HashMap<String, String>();
            for (String l; (l = line(in)) != null && l.length() > 0; ) {
                int i = l.indexOf(':');
                if (i > 0) head.put(l.substring(0, i).trim().toLowerCase(Locale.ROOT), l.substring(i + 1).trim());
            }
            if (req.length < 2) return;
            int q = req[1].indexOf('?');
            String path = q < 0 ? req[1] : req[1].substring(0, q);
            Map<String, String> args = query(q < 0 ? "" : req[1].substring(q + 1));
            if (path.equals("/p") || path.equals("/probe")) {
                if (!token.equals(args.get("k"))) {
                    simple(out, 403, "text/plain", new byte[0]); // other programs may not use the relay
                } else if (path.equals("/p")) {
                    pass(args.get("u"), args.get("r"), args.get("a"), head.get("range"), out);
                } else {
                    String n = head.get("content-length");
                    probe(new String(read(in, n == null ? 0 : Math.min(MAX_LIST, Integer.parseInt(n))), "UTF-8"), out);
                }
            } else {
                file(path.equals("/") ? "index.html" : path.substring(1), out);
            }
            out.flush();
        } catch (Exception ignored) { // the page closed the connection, for example when switching channels
        } finally {
            try {
                c.close();
            } catch (IOException ignored) {
            }
        }
    }

    private void file(String name, OutputStream out) throws IOException {
        if (name.contains("..") || name.contains("/")) {
            simple(out, 404, "text/plain", new byte[0]);
            return;
        }
        byte[] body;
        try {
            InputStream f = files.open(name);
            try {
                body = readAll(f, 16 * 1024 * 1024);
            } finally {
                f.close();
            }
        } catch (IOException e) {
            simple(out, 404, "text/plain", new byte[0]);
            return;
        }
        String type = name.endsWith(".js") ? "text/javascript; charset=utf-8" : name.endsWith(".html") ? "text/html; charset=utf-8" : "application/octet-stream";
        simple(out, 200, type, body);
    }

    private static void simple(OutputStream out, int status, String type, byte[] body) throws IOException {
        head(out, status, "Content-Type: " + type + "\r\nContent-Length: " + body.length + "\r\nCache-Control: no-store\r\n");
        out.write(body);
    }

    private static void head(OutputStream out, int status, String headers) throws IOException {
        out.write(("HTTP/1.1 " + status + " X\r\n" + headers + "Connection: close\r\n\r\n").getBytes("UTF-8"));
    }

    // ------------------------------------------------------------------ streams

    private void pass(String url, String ref, String ua, String range, OutputStream out) throws IOException {
        HttpURLConnection c;
        int status;
        try {
            c = open(url, ref, ua, range, 6000, 20000);
            status = c.getResponseCode();
        } catch (Exception e) {
            simple(out, 502, "text/plain", new byte[0]);
            return;
        }
        try {
            InputStream body = status >= 400 ? c.getErrorStream() : c.getInputStream();
            if (body == null) {
                simple(out, status, "text/plain", new byte[0]);
                return;
            }
            BufferedInputStream in = new BufferedInputStream(body, 64 * 1024);
            String finalUrl = c.getURL().toString();
            if (status < 400 && isHls(in)) {
                String list = new String(readAll(in, MAX_LIST), "UTF-8");
                simple(out, 200, "application/vnd.apple.mpegurl", rewrite(list, c.getURL(), ref, ua).getBytes("UTF-8"));
                return;
            }
            StringBuilder h = new StringBuilder("Cache-Control: no-store\r\nX-Final-Url: ").append(finalUrl).append("\r\n");
            for (String k : new String[]{"Content-Type", "Content-Length", "Content-Range", "Accept-Ranges"}) {
                String v = c.getHeaderField(k);
                if (v != null) h.append(k).append(": ").append(v).append("\r\n");
            }
            head(out, status, h.toString());
            out.flush();
            byte[] buf = new byte[32 * 1024];
            for (int n; (n = in.read(buf)) > 0; ) {
                out.write(buf, 0, n);
                if (in.available() == 0) out.flush();
            }
        } finally {
            c.disconnect();
        }
    }

    /** Opens a web address, following redirects also between http and https. */
    private static HttpURLConnection open(String url, String ref, String ua, String range, int connectMs, int readMs) throws IOException {
        boolean trusting = false;
        for (int hop = 0; hop < 8; hop++) {
            URL u = new URL(url);
            if (!u.getProtocol().equals("http") && !u.getProtocol().equals("https")) throw new IOException("scheme");
            HttpURLConnection c = (HttpURLConnection) u.openConnection();
            if (trusting && c instanceof HttpsURLConnection) trustAll((HttpsURLConnection) c);
            c.setConnectTimeout(connectMs);
            c.setReadTimeout(readMs);
            c.setInstanceFollowRedirects(false);
            c.setUseCaches(false);
            c.setRequestProperty("User-Agent", ua == null || ua.isEmpty() ? UA : ua);
            c.setRequestProperty("Accept", "*/*");
            c.setRequestProperty("Accept-Encoding", "identity");
            if (ref != null && !ref.isEmpty()) {
                c.setRequestProperty("Referer", ref);
                URL r = new URL(ref);
                c.setRequestProperty("Origin", r.getProtocol() + "://" + r.getAuthority());
            }
            if (range != null) c.setRequestProperty("Range", range);
            int status;
            try {
                status = c.getResponseCode();
            } catch (SSLException e) {
                c.disconnect();
                if (trusting) throw e;
                trusting = true; // many public TV servers have broken certificates; only video goes this way, never updates
                continue;
            }
            String to = c.getHeaderField("Location");
            if (status >= 300 && status < 400 && status != 304 && to != null) {
                c.disconnect();
                url = new URL(u, to).toString();
                continue;
            }
            return c;
        }
        throw new IOException("too many redirects");
    }

    private static boolean isHls(BufferedInputStream in) throws IOException {
        return peek(in, 64).contains("#EXTM3U");
    }

    private static String peek(BufferedInputStream in, int size) throws IOException {
        in.mark(size + 1);
        byte[] b = new byte[size];
        int n = 0;
        for (int r; n < size && (r = in.read(b, n, size - n)) > 0; ) n += r;
        in.reset();
        return new String(b, 0, n, "UTF-8");
    }

    /** Points every link inside an HLS playlist back at the relay. */
    private String rewrite(String list, URL base, String ref, String ua) throws IOException {
        StringBuilder out = new StringBuilder(list.length() * 2);
        for (String raw : list.split("\n")) {
            String l = raw.trim();
            if (l.startsWith("#")) {
                Matcher m = URI_ATTR.matcher(l);
                StringBuffer sb = new StringBuffer();
                while (m.find()) m.appendReplacement(sb, Matcher.quoteReplacement("URI=\"" + via(m.group(1), base, ref, ua) + "\""));
                m.appendTail(sb);
                l = sb.toString();
            } else if (l.length() > 0) {
                l = via(l, base, ref, ua);
            }
            out.append(l).append('\n');
        }
        return out.toString();
    }

    private String via(String link, URL base, String ref, String ua) throws IOException {
        if (link.startsWith("data:") || link.startsWith("skd:")) return link;
        String s = "/p?k=" + token + "&u=" + URLEncoder.encode(new URL(base, link).toString(), "UTF-8");
        if (ref != null && !ref.isEmpty()) s += "&r=" + URLEncoder.encode(ref, "UTF-8");
        if (ua != null && !ua.isEmpty()) s += "&a=" + URLEncoder.encode(ua, "UTF-8");
        return s;
    }

    // ------------------------------------------------------------------ checking which streams work

    /** Body: one stream per line, "url TAB referer TAB user-agent". Answers "index 1|0" lines as the checks finish. */
    private void probe(String body, final OutputStream out) throws Exception {
        head(out, 200, "Content-Type: text/plain\r\nCache-Control: no-store\r\n");
        out.flush();
        final String[] lines = body.split("\n");
        final java.util.concurrent.CountDownLatch left = new java.util.concurrent.CountDownLatch(lines.length);
        for (int i = 0; i < lines.length; i++) {
            final int index = i;
            probes.execute(new Runnable() {
                @Override
                public void run() {
                    try {
                        String[] f = lines[index].split("\t", -1);
                        boolean ok = alive(f[0], f.length > 1 ? f[1] : "", f.length > 2 ? f[2] : "", 0);
                        synchronized (out) {
                            out.write((index + " " + (ok ? 1 : 0) + "\n").getBytes("UTF-8"));
                            out.flush();
                        }
                    } catch (IOException ignored) {
                    } finally {
                        left.countDown();
                    }
                }
            });
        }
        left.await();
    }

    private static boolean alive(String url, String ref, String ua, int depth) {
        HttpURLConnection c = null;
        try {
            c = open(url, ref, ua, null, 5000, 8000);
            if (c.getResponseCode() >= 400) return false;
            BufferedInputStream in = new BufferedInputStream(c.getInputStream(), 8192);
            if (!isHls(in)) {
                String start = peek(in, 512);
                String type = String.valueOf(c.getContentType());
                return start.contains("<MPD") || (start.length() > 0 && (type.startsWith("video/") || type.contains("octet-stream")));
            }
            String list = new String(readAll(in, MAX_LIST), "UTF-8");
            if (!list.contains("#EXT-X-STREAM-INF")) return list.contains("#EXTINF");
            if (depth > 1) return false;
            for (String l : list.split("\n")) {
                l = l.trim();
                if (l.length() > 0 && !l.startsWith("#")) return alive(new URL(c.getURL(), l).toString(), ref, ua, depth + 1);
            }
            return false;
        } catch (Exception e) {
            return false;
        } finally {
            if (c != null) c.disconnect();
        }
    }

    // ------------------------------------------------------------------ helpers

    private static String line(InputStream in) throws IOException {
        ByteArrayOutputStream b = new ByteArrayOutputStream();
        for (int ch; (ch = in.read()) != '\n'; ) {
            if (ch < 0) return b.size() == 0 ? null : b.toString("UTF-8");
            if (ch != '\r') b.write(ch);
            if (b.size() > 64 * 1024) throw new IOException("line too long");
        }
        return b.toString("UTF-8");
    }

    private static Map<String, String> query(String q) throws IOException {
        Map<String, String> m = new HashMap<String, String>();
        for (String p : q.split("&")) {
            int i = p.indexOf('=');
            if (i > 0) m.put(p.substring(0, i), URLDecoder.decode(p.substring(i + 1), "UTF-8"));
        }
        return m;
    }

    private static byte[] read(InputStream in, int size) throws IOException {
        byte[] b = new byte[size];
        for (int n = 0, r; n < size; n += r) if ((r = in.read(b, n, size - n)) <= 0) throw new IOException("short body");
        return b;
    }

    private static byte[] readAll(InputStream in, int max) throws IOException {
        ByteArrayOutputStream b = new ByteArrayOutputStream();
        byte[] buf = new byte[16 * 1024];
        for (int n; (n = in.read(buf)) > 0; ) {
            b.write(buf, 0, n);
            if (b.size() > max) throw new IOException("too big");
        }
        return b.toByteArray();
    }

    private static SSLSocketFactory lenient;

    private static synchronized void trustAll(HttpsURLConnection c) throws IOException {
        try {
            if (lenient == null) {
                SSLContext s = SSLContext.getInstance("TLS");
                s.init(null, new TrustManager[]{new X509TrustManager() {
                    @Override
                    public void checkClientTrusted(X509Certificate[] chain, String type) {
                    }

                    @Override
                    public void checkServerTrusted(X509Certificate[] chain, String type) {
                    }

                    @Override
                    public X509Certificate[] getAcceptedIssuers() {
                        return new X509Certificate[0];
                    }
                }}, null);
                lenient = s.getSocketFactory();
            }
            c.setSSLSocketFactory(lenient);
            c.setHostnameVerifier(new HostnameVerifier() {
                @Override
                public boolean verify(String host, SSLSession session) {
                    return true;
                }
            });
        } catch (Exception e) {
            throw new IOException("tls");
        }
    }
}
