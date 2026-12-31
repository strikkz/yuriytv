package lt.strikkz.yuriytv;

import java.io.BufferedReader;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.file.Files;
import java.nio.file.Paths;

/** Runs the app's own stream check on a computer: input is "url TAB referer TAB user-agent" lines. */
public class StreamCheck {
    public static void main(String[] a) throws Exception {
        Relay r = new Relay(new Relay.Files() {
            public InputStream open(String n) throws IOException { return new ByteArrayInputStream(new byte[0]); }
        });
        String page = r.start();
        HttpURLConnection c = (HttpURLConnection) new URL(page.replace("/?", "/probe?")).openConnection();
        c.setRequestMethod("POST");
        c.setDoOutput(true);
        c.getOutputStream().write(Files.readAllBytes(Paths.get(a[0])));
        BufferedReader in = new BufferedReader(new InputStreamReader(c.getInputStream()));
        for (String l; (l = in.readLine()) != null; ) System.out.println(l);
        System.exit(0);
    }
}
