package lt.strikkz.yuriytv;

import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** Shows the player page (assets) full screen and installs updates of the app. */
public class MainActivity extends Activity {

    static final String REPO = "strikkz/yuriytv";

    private final ExecutorService io = Executors.newSingleThreadExecutor();
    private WebView web;
    private Relay relay;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);

        relay = new Relay(new Relay.Files() {
            @Override
            public InputStream open(String name) throws IOException {
                return getAssets().open(name);
            }
        });

        web = new WebView(this);
        web.setBackgroundColor(Color.rgb(15, 18, 22));
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);
        s.setTextZoom(100);
        web.addJavascriptInterface(new Bridge(), "Native");
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public Bitmap getDefaultVideoPoster() { // a plain black player instead of Android's big grey icon
                return Bitmap.createBitmap(2, 2, Bitmap.Config.ARGB_8888);
            }
        });
        web.setWebViewClient(new WebViewClient() {
            @Override
            @SuppressWarnings("deprecation")
            public boolean shouldOverrideUrlLoading(WebView v, String url) {
                return true; // the app never leaves its own page
            }
        });
        setContentView(web);
        web.requestFocus();
        io.execute(new Runnable() { // Android allows no network work on the main thread
            @Override
            public void run() {
                try {
                    final String page = relay.start();
                    runOnUiThread(new Runnable() {
                        @Override
                        public void run() {
                            if (!isDestroyed()) web.loadUrl(page);
                        }
                    });
                } catch (IOException e) {
                    finish();
                }
            }
        });
    }

    @Override
    public void onWindowFocusChanged(boolean focused) {
        super.onWindowFocusChanged(focused);
        if (focused) web.setSystemUiVisibility(View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY);
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        web.evaluateJavascript("window.onBack ? onBack() : false", new ValueCallback<String>() {
            @Override
            public void onReceiveValue(String handled) {
                if (!"true".equals(handled)) finish();
            }
        });
    }

    @Override
    protected void onStop() {
        js("window.onHide && onHide()"); // no sound from the background
        super.onStop();
    }

    @Override
    protected void onStart() {
        super.onStart();
        js("window.onShow && onShow()");
    }

    @Override
    protected void onDestroy() {
        io.shutdown();
        relay.stop();
        web.destroy();
        super.onDestroy();
    }

    private void js(final String code) {
        runOnUiThread(new Runnable() {
            @Override
            public void run() {
                if (web != null && !isDestroyed()) web.evaluateJavascript(code, null);
            }
        });
    }

    private PackageInfo info() {
        try {
            return getPackageManager().getPackageInfo(getPackageName(), 0);
        } catch (Exception e) {
            return new PackageInfo();
        }
    }

    private class Bridge {
        @JavascriptInterface
        public String version() {
            return info().versionName;
        }

        /** Downloads an APK from this app's own Releases page and opens Android's installer. */
        @JavascriptInterface
        public void install(final String url) {
            if (!url.startsWith("https://github.com/" + REPO + "/releases/download/")) {
                js("onInstall(false)");
                return;
            }
            io.execute(new Runnable() {
                @Override
                public void run() {
                    HttpURLConnection c = null;
                    try {
                        c = (HttpURLConnection) new URL(url).openConnection();
                        c.setConnectTimeout(15000);
                        c.setReadTimeout(30000);
                        if (c.getResponseCode() != 200) throw new IOException("HTTP " + c.getResponseCode());
                        long total = c.getContentLength(), done = 0;
                        int shown = -1;
                        File apk = ApkProvider.file(MainActivity.this);
                        InputStream in = c.getInputStream();
                        FileOutputStream out = new FileOutputStream(apk);
                        try {
                            byte[] buf = new byte[65536];
                            for (int n; (n = in.read(buf)) > 0; ) {
                                out.write(buf, 0, n);
                                done += n;
                                int percent = total > 0 ? (int) (done * 100 / total) : 0;
                                if (percent != shown) js("onProgress(" + (shown = percent) + ")");
                            }
                        } finally {
                            out.close();
                            in.close();
                        }
                        if (total > 0 && done != total) throw new IOException("incomplete");
                        // Android 5 and 6 can install only from a plain file address.
                        Uri uri = Build.VERSION.SDK_INT >= 24 ? ApkProvider.uri(MainActivity.this) : Uri.fromFile(apk);
                        startActivity(new Intent(Intent.ACTION_VIEW)
                                .setDataAndType(uri, ApkProvider.TYPE)
                                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION));
                        js("onInstall(true)");
                    } catch (Exception e) {
                        js("onInstall(false)");
                    } finally {
                        if (c != null) c.disconnect();
                    }
                }
            });
        }
    }
}
