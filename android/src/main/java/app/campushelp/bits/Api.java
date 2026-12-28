package app.campushelp.bits;

import android.app.NotificationManager;
import android.content.*;
import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.util.regex.*;
import org.json.*;

final class Api {
  static final String ORIGIN = "https://campushelp-bits.vercel.app";
  final SharedPreferences prefs;
  final Context app;

  Api(Context context) {
    app = context.getApplicationContext();
    prefs = app.getSharedPreferences("session", Context.MODE_PRIVATE);
  }

  static JSONObject json(Object... fields) {
    JSONObject value = new JSONObject();
    try {
      for (int i = 0; i < fields.length; i += 2) value.put((String) fields[i], fields[i + 1]);
    } catch (JSONException e) {
      throw new IllegalArgumentException(e);
    }
    return value;
  }

  void clear() {
    prefs.edit().clear().apply();
    app.getSystemService(NotificationManager.class).cancelAll();
  }

  JSONObject send(String endpoint, JSONObject body) throws Exception {
    String session = prefs.getString("session", "");
    String challenge = prefs.getString("challenge", "");
    HttpURLConnection c = (HttpURLConnection) new URL(ORIGIN + "/api/" + endpoint).openConnection();
    try {
      c.setInstanceFollowRedirects(false);
      c.setConnectTimeout(12000);
      c.setReadTimeout(18000);
      c.setUseCaches(false);
      c.setRequestProperty("Origin", ORIGIN);
      String cookie = session.isEmpty() ? "" : "campus=" + session;
      if (endpoint.equals("google"))
        cookie += (cookie.isEmpty() ? "" : "; ") + "__Host-campusNonce=" + challenge;
      if (!cookie.isEmpty()) c.setRequestProperty("Cookie", cookie);
      if (body != null) {
        c.setRequestMethod("POST");
        c.setRequestProperty("Content-Type", "application/json");
        c.setDoOutput(true);
        try (OutputStream out = c.getOutputStream()) {
          out.write(body.toString().getBytes(StandardCharsets.UTF_8));
        }
      }
      int status = c.getResponseCode();
      InputStream stream = status >= 400 ? c.getErrorStream() : c.getInputStream();
      if (stream == null || status / 100 == 3) throw new IOException("CampusHelp is unavailable.");
      StringBuilder raw = new StringBuilder();
      try (Reader reader = new InputStreamReader(stream, StandardCharsets.UTF_8)) {
        char[] buffer = new char[8192];
        for (int n; (n = reader.read(buffer)) != -1; ) raw.append(buffer, 0, n);
      }
      JSONObject result = new JSONObject(raw.toString());
      if (status / 100 != 2) throw new IOException(result.optString("error", "Please try again."));
      if (endpoint.equals("google-challenge"))
        prefs.edit().putString("challenge", result.getString("nonce")).apply();
      if (endpoint.equals("google")) {
        for (int i = 1; c.getHeaderField(i) != null; i++) {
          if (!"set-cookie".equalsIgnoreCase(c.getHeaderFieldKey(i))) continue;
          Matcher m =
              Pattern.compile("(?:^|,\\s*)campus=([a-f0-9]{64});").matcher(c.getHeaderField(i));
          if (m.find()) {
            clear();
            prefs.edit().putString("session", m.group(1)).apply();
            return result;
          }
        }
        throw new IOException("No session was returned. Sign in again.");
      }
      if (endpoint.equals("logout")) clear();
      return result;
    } finally {
      c.disconnect();
    }
  }
}
