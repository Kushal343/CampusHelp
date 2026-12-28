package app.campushelp.bits;

import static app.campushelp.bits.Api.json;

import android.Manifest;
import android.app.*;
import android.content.*;
import android.content.pm.PackageManager;
import android.graphics.*;
import android.graphics.drawable.GradientDrawable;
import android.location.*;
import android.net.Uri;
import android.os.*;
import android.provider.Settings;
import android.text.*;
import android.view.*;
import android.widget.*;
import androidx.credentials.*;
import androidx.credentials.exceptions.GetCredentialException;
import com.google.android.gms.tasks.Tasks;
import com.google.android.libraries.identity.googleid.*;
import com.google.firebase.FirebaseApp;
import com.google.firebase.messaging.FirebaseMessaging;
import java.io.*;
import java.util.*;
import java.util.concurrent.*;
import org.json.*;

public class MainActivity extends Activity {
  static final int INK = 0xff172947,
      BLUE = 0xff204fc5,
      GRAY = 0xff526484,
      WHITE = 0xffffffff,
      PALE = 0xffe7edff,
      GREEN = 0xff006954;
  static final String[] CATEGORIES = {"Errands", "Food", "Academics", "Borrow", "Other"};
  static final String[] TABS = {"Board", "Ask", "Alerts", "Account"};
  final ExecutorService io = Executors.newSingleThreadExecutor();
  final Handler handler = new Handler(Looper.getMainLooper());
  Api api;
  JSONObject state = json(), me, campuses;
  LinearLayout page, nav;
  ScrollView scroll;
  ProgressBar progress;
  boolean busy, preview, active, synced;
  int tab, selected;
  LocationListener listener;
  final Runnable timeout =
      () -> {
        stopGps();
        toast("No precise fix. Try outdoors or choose a landmark.");
      };
  final Runnable expire =
      () -> {
        if (active && tab == 2 && me != null && !busy) refresh();
      };

  @Override
  protected void onCreate(Bundle saved) {
    super.onCreate(saved);
    if (Build.VERSION.SDK_INT >= 27)
      getWindow()
          .getDecorView()
          .setSystemUiVisibility(
              View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);
    api = new Api(this);
    try (BufferedReader in =
        new BufferedReader(new InputStreamReader(getAssets().open("campuses.json")))) {
      campuses = new JSONObject(in.readLine());
    } catch (Exception e) {
      throw new IllegalStateException(e);
    }
    LinearLayout root = new LinearLayout(this);
    root.setOrientation(LinearLayout.VERTICAL);
    root.setBackgroundColor(0xfff5f7fc);
    root.setOnApplyWindowInsetsListener(
        (v, i) -> {
          if (Build.VERSION.SDK_INT >= 30) {
            android.graphics.Insets b =
                i.getInsets(
                    WindowInsets.Type.systemBars()
                        | WindowInsets.Type.ime()
                        | WindowInsets.Type.displayCutout());
            v.setPadding(b.left, b.top, b.right, b.bottom);
          } else
            v.setPadding(
                i.getSystemWindowInsetLeft(),
                i.getSystemWindowInsetTop(),
                i.getSystemWindowInsetRight(),
                i.getSystemWindowInsetBottom());
          return i;
        });
    progress = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
    progress.setIndeterminate(true);
    root.addView(progress, new LinearLayout.LayoutParams(-1, dp(4)));
    scroll = new ScrollView(this);
    root.addView(scroll, new LinearLayout.LayoutParams(-1, 0, 1));
    page = new LinearLayout(this);
    page.setOrientation(LinearLayout.VERTICAL);
    page.setPadding(dp(20), dp(14), dp(20), dp(30));
    scroll.addView(page);
    nav = new LinearLayout(this);
    nav.setBackgroundColor(WHITE);
    root.addView(nav);
    setContentView(root);
    selected = getIntent().getIntExtra("request", 0);
    if (getIntent().hasExtra("request") && selected == 0) tab = 2;
    render();
    refresh();
  }

  @Override
  public void onNewIntent(Intent i) {
    super.onNewIntent(i);
    setIntent(i);
    selected = i.getIntExtra("request", 0);
    tab = selected > 0 ? 0 : 2;
    refresh();
  }

  @Override
  public void onResume() {
    super.onResume();
    active = true;
    if (tab == 2 && me != null && !busy) refresh();
  }

  @Override
  public void onPause() {
    active = false;
    stopGps();
    handler.removeCallbacks(expire);
    super.onPause();
  }

  @Override
  public void onDestroy() {
    io.shutdown();
    handler.removeCallbacksAndMessages(null);
    super.onDestroy();
  }

  int dp(int x) {
    return Math.round(x * getResources().getDisplayMetrics().density);
  }

  void toast(String msg) {
    Toast.makeText(this, msg, Toast.LENGTH_LONG).show();
  }

  GradientDrawable bg(int c, int r) {
    GradientDrawable d = new GradientDrawable();
    d.setColor(c);
    d.setCornerRadius(dp(r));
    return d;
  }

  void add(LinearLayout p, View v, int top) {
    LinearLayout.LayoutParams l = new LinearLayout.LayoutParams(-1, -2);
    l.topMargin = dp(top);
    p.addView(v, l);
  }

  LinearLayout panel(int color) {
    LinearLayout p = new LinearLayout(this);
    p.setOrientation(LinearLayout.VERTICAL);
    p.setPadding(dp(16), dp(10), dp(16), dp(16));
    p.setBackground(bg(color, 18));
    add(page, p, 14);
    return p;
  }

  TextView text(LinearLayout p, String value, int size, int color, boolean bold) {
    TextView v = new TextView(this);
    v.setText(value);
    v.setTextSize(size);
    v.setTextColor(color);
    if (bold) v.setTypeface(Typeface.DEFAULT_BOLD);
    v.setLineSpacing(dp(2), 1);
    add(p, v, 6);
    return v;
  }

  void note(LinearLayout p, String value) {
    text(p, value, 15, GRAY, false);
  }

  void title(String s) {
    text(page, s, 29, INK, true);
  }

  Button button(LinearLayout p, String label, boolean primary, Runnable action) {
    Button v = new Button(this);
    v.setAllCaps(false);
    v.setText(label);
    v.setMinHeight(dp(48));
    v.setTextSize(15);
    v.setTextColor(primary ? WHITE : BLUE);
    v.setBackground(bg(primary ? BLUE : PALE, 14));
    v.setPadding(dp(8), dp(10), dp(8), dp(10));
    v.setOnClickListener(
        x -> {
          if (!busy) action.run();
        });
    add(p, v, 10);
    return v;
  }

  EditText field(LinearLayout p, String label, int limit) {
    text(p, label, 14, INK, true);
    EditText v = new EditText(this);
    v.setHint(label);
    v.setTextSize(16);
    v.setFilters(new InputFilter[] {new InputFilter.LengthFilter(limit)});
    add(p, v, 0);
    return v;
  }

  Spinner choose(LinearLayout p, String label, String[] options) {
    text(p, label, 14, GRAY, true);
    Spinner v = new Spinner(this);
    v.setMinimumHeight(dp(48));
    v.setAdapter(
        new ArrayAdapter<String>(this, android.R.layout.simple_spinner_dropdown_item, options));
    add(p, v, 0);
    return v;
  }

  String[] places() {
    JSONArray a = campuses.optJSONObject(me.optString("campusId")).optJSONArray("places");
    String[] list = new String[a.length()];
    for (int i = 0; i < list.length; i++) list[i] = a.optString(i);
    return list;
  }

  int id() {
    return me == null ? 0 : me.optInt("id");
  }

  interface Work {
    void run() throws Exception;
  }

  void task(Work work, Runnable done) {
    if (busy) return;
    busy = true;
    progress.setVisibility(View.VISIBLE);
    io.execute(
        () -> {
          String error = null;
          try {
            work.run();
          } catch (Exception e) {
            error =
                e instanceof IOException
                    ? e.getMessage()
                    : "Could not complete the request. Check your connection and retry.";
          }
          final String message = error;
          runOnUiThread(
              () -> {
                if (isDestroyed() || isFinishing()) return;
                busy = false;
                progress.setVisibility(View.INVISIBLE);
                if (message != null) {
                  toast(message);
                  if (me == null) render();
                  return;
                }
                done.run();
              });
        });
  }

  void refresh() {
    if (preview) {
      render();
      return;
    }
    task(this::load, this::loaded);
  }

  JSONObject pending;

  void load() throws Exception {
    pending = api.send("state", null);
  }

  void loaded() {
    state = pending;
    me = state.optJSONObject("me");
    if (me == null) {
      if (api.prefs.contains("pushUser")) disableLocal();
      api.clear();
      synced = false;
      tab = 0;
    }
    render();
    if (!synced
        && id() != 0
        && id() == api.prefs.getInt("pushUser", 0)
        && configured()
        && notificationsAllowed()) {
      synced = true;
      register(false);
    }
  }

  void change(String path, JSONObject data, String message, int next) {
    if (preview) {
      toast("Preview only. Sign in to make changes.");
      return;
    }
    task(
        () -> {
          api.send(path, data);
          load();
        },
        () -> {
          tab = next;
          selected = 0;
          loaded();
          toast(message);
        });
  }

  void render() {
    handler.removeCallbacks(expire);
    page.removeAllViews();
    nav.removeAllViews();
    scroll.scrollTo(0, 0);
    text(
        page,
        "CampusHelp   /   "
            + (me == null ? "BITS" : me.optString("campusId"))
            + (preview ? "   ·   Offline preview" : ""),
        15,
        BLUE,
        true);
    if (me == null) {
      login();
      return;
    }
    if (me.isNull("name") || me.optString("name").isEmpty()) {
      profile();
      return;
    }
    for (int i = 0; i < TABS.length; i++) {
      final int index = i;
      TextView b = new TextView(this);
      b.setText(TABS[i]);
      b.setTextSize(14);
      b.setGravity(Gravity.CENTER);
      b.setTextColor(i == tab ? BLUE : GRAY);
      b.setTypeface(Typeface.DEFAULT_BOLD);
      b.setMinHeight(dp(58));
      b.setClickable(true);
      b.setFocusable(true);
      b.setOnClickListener(
          v -> {
            if (!busy) {
              stopGps();
              tab = index;
              selected = 0;
              if (index == 1) render();
              else refresh();
            }
          });
      nav.addView(b, new LinearLayout.LayoutParams(0, -2, 1));
    }
    if (preview)
      button(
          page,
          "Exit preview",
          false,
          () -> {
            preview = false;
            me = null;
            tab = selected = 0;
            state = json();
            render();
            refresh();
          });
    switch (tab) {
      case 1:
        ask();
        break;
      case 2:
        alerts();
        break;
      case 3:
        account();
        break;
      default:
        board();
    }
  }

  void login() {
    LinearLayout hero = panel(BLUE);
    text(hero, "Help is nearby.", 30, WHITE, true);
    text(hero, "Ask a classmate, offer a hand or meet at a campus landmark.", 17, WHITE, false);
    title("Student sign-in");
    note(page, "Use your BITS Google account for Hyderabad, Goa or Pilani.");
    CheckBox agree = new CheckBox(this);
    agree.setText(R.string.rules);
    add(page, agree, 14);
    button(
        page,
        "Sign in with Google",
        true,
        () -> {
          if (!agree.isChecked()) {
            toast("Please accept the community rules first.");
            return;
          }
          if (state.optString("googleClientId", "").isEmpty()) {
            refresh();
            toast("Refreshing sign-in. Tap again when connected.");
            return;
          }
          task(() -> api.send("google-challenge", json()), this::google);
        });
    button(page, "Explore sample requests offline", false, this::demo);
    button(page, "Privacy and account deletion", false, this::privacy);
  }

  void google() {
    GetSignInWithGoogleOption option =
        new GetSignInWithGoogleOption.Builder(state.optString("googleClientId"))
            .setNonce(api.prefs.getString("challenge", ""))
            .build();
    GetCredentialRequest request =
        new GetCredentialRequest.Builder().addCredentialOption(option).build();
    CredentialManager.create(this)
        .getCredentialAsync(
            this,
            request,
            null,
            command -> runOnUiThread(command),
            new CredentialManagerCallback<GetCredentialResponse, GetCredentialException>() {
              public void onResult(GetCredentialResponse response) {
                if (isDestroyed() || preview || me != null) return;
                task(
                    () -> {
                      String token =
                          GoogleIdTokenCredential.createFrom(response.getCredential().getData())
                              .getIdToken();
                      api.send("google", json("credential", token));
                      load();
                    },
                    MainActivity.this::loaded);
              }

              public void onError(GetCredentialException e) {
                if (e instanceof androidx.credentials.exceptions.NoCredentialException) {
                  toast("Add your BITS Google account on this device first.");
                  return;
                }
                toast(
                    "Google sign-in was cancelled or unavailable. Check your BITS account and the"
                        + " Android OAuth registration.");
              }
            });
  }

  void demo() {
    preview = true;
    tab = selected = 0;
    me = json("name", "Sample student", "campusId", "HYD", "id", 100);
    state =
        json(
            "me",
            me,
            "availability",
            json("mode", "busy", "preferences", new JSONArray(Arrays.asList(CATEGORIES))),
            "alerts",
            new JSONArray(),
            "messages",
            new JSONArray(),
            "blocked",
            new JSONArray(),
            "requests",
            new JSONArray()
                .put(
                    json(
                        "id",
                        1,
                        "owner",
                        101,
                        "name",
                        "Anya",
                        "state",
                        "open",
                        "category",
                        "Errands",
                        "title",
                        "Pick up a notebook",
                        "details",
                        "One ruled notebook, please.",
                        "pickup",
                        "Stationery Shop",
                        "meet",
                        "Library"))
                .put(
                    json(
                        "id",
                        2,
                        "owner",
                        102,
                        "name",
                        "Dev",
                        "state",
                        "open",
                        "category",
                        "Academics",
                        "title",
                        "Study together",
                        "details",
                        "Review graph algorithms for 20 minutes.",
                        "pickup",
                        "Library",
                        "meet",
                        "Library")));
    render();
  }

  void profile() {
    title("Create your profile");
    EditText name = field(page, "Display name", 40);
    note(
        page,
        "Pick a private starting landmark for a 15-minute check-in. Location permission is"
            + " optional.");
    Spinner place = choose(page, "Campus landmark", places());
    button(
        page,
        "Save profile",
        true,
        () ->
            change(
                "profile",
                json("name", name.getText().toString(), "place", place.getSelectedItem()),
                "Profile saved",
                0));
    button(page, "Sign out", false, this::logout);
  }

  void board() {
    title("Campus board");
    JSONObject a = state.optJSONObject("availability");
    boolean free = a != null && !"busy".equals(a.optString("mode"));
    LinearLayout hero = panel(BLUE);
    text(hero, free ? "Available to help" : "Nearby invitations paused", 19, WHITE, true);
    text(hero, area(), 15, WHITE, false);
    button(
        hero,
        "Manage nearby alerts",
        false,
        () -> {
          tab = 2;
          selected = 0;
          render();
        });
    button(
        page,
        selected == 0 ? "Refresh board" : "Show all requests",
        false,
        () -> {
          selected = 0;
          refresh();
        });
    JSONArray requests = state.optJSONArray("requests");
    int shown = 0;
    for (int i = 0; i < requests.length(); i++) {
      JSONObject r = requests.optJSONObject(i);
      if (!r.isNull("itemDate") || (selected > 0 && selected != r.optInt("id"))) continue;
      if (r.optString("state").equals("open") && blocked(r.optInt("owner"))) continue;
      if (selected == 0 && !Arrays.asList("open", "accepted").contains(r.optString("state")))
        continue;
      LinearLayout card = panel(WHITE);
      text(card, r.optString("category") + "   /   " + r.optString("state"), 14, BLUE, true);
      text(card, r.optString("title"), 20, INK, true);
      note(card, r.optString("pickup") + "  →  " + r.optString("meet"));
      note(
          card,
          "From "
              + r.optString("name")
              + (r.optInt("spendLimit") > 0 ? "   ·   Up to ₹" + r.optInt("spendLimit") : ""));
      if (selected == 0)
        button(
            card,
            "View request",
            false,
            () -> {
              selected = r.optInt("id");
              render();
            });
      else detail(card, r);
      shown++;
    }
    if (shown == 0)
      note(
          page,
          selected == 0
              ? "No active requests. Tap Ask to post one."
              : "That request is no longer available.");
  }

  boolean blocked(int user) {
    JSONArray ids = state.optJSONArray("blocked");
    if (ids != null) for (int i = 0; i < ids.length(); i++) if (ids.optInt(i) == user) return true;
    return false;
  }

  void action(LinearLayout p, String label, String command, JSONObject extra) {
    int request = selected;
    button(
        p,
        label,
        !command.equals("cancel") && !command.equals("release"),
        () -> {
          try {
            extra.put("id", request).put("action", command);
          } catch (JSONException e) {
            return;
          }
          change("action", extra, "Request updated", 0);
        });
  }

  void detail(LinearLayout card, JSONObject r) {
    note(card, r.optString("details"));
    boolean owner = r.optInt("owner") == id(),
        helper = r.optInt("helper") == id(),
        open = "open".equals(r.optString("state"));
    boolean accepted = "accepted".equals(r.optString("state")),
        loan = !r.isNull("loanMinutes"),
        borrowed = !r.isNull("borrowedAt"),
        returning = !r.isNull("returnRequestedAt");
    if (loan) note(card, "Loan duration: " + r.optInt("loanMinutes") + " min");
    int other = r.optInt(owner ? "helper" : "owner");
    if (open && !owner) action(card, "Offer to help", "accept", json());
    if ((accepted || open) && owner && !borrowed) action(card, "Cancel request", "cancel", json());
    if (accepted && (owner || helper)) {
      note(card, "Helper: " + r.optString("helperName"));
      if (helper && !borrowed) action(card, "Release request", "release", json());
      if (borrowed && !returning && owner) action(card, "Start return", "return", json());
      boolean inPerson =
          r.optString("pickup").equals(r.optString("meet")) && r.optInt("spendLimit") == 0;
      boolean ready =
          loan ? (!borrowed || returning) : !r.isNull(inPerson ? "pickedAt" : "enRouteAt");
      if (helper && !loan && r.isNull("pickedAt")) {
        EditText cost = field(card, "Amount spent in ₹ (0 if none)", 7);
        cost.setInputType(android.text.InputType.TYPE_CLASS_NUMBER);
        button(
            card,
            inPerson ? "Start helping" : "Confirm pickup",
            true,
            () ->
                change(
                    "action",
                    json(
                        "id",
                        selected,
                        "action",
                        "pickup",
                        "spent",
                        cost.length() == 0 ? 0 : Integer.parseInt(cost.getText().toString())),
                    "Pickup saved",
                    0));
      } else if (helper && !loan && !ready) action(card, "On my way", "travel", json());
      if (ready) {
        if (owner != returning) {
          text(card, "Handoff code   " + r.optString("handoffCode", "Expired"), 19, GREEN, true);
          note(card, "Only share this code after receiving the item or help.");
          action(card, "Refresh code", "renew", json());
        } else {
          EditText code = field(card, "Handoff code", 8);
          button(
              card,
              "Verify handoff",
              true,
              () ->
                  change(
                      "action",
                      json("id", selected, "action", "verify", "code", code.getText().toString()),
                      "Handoff confirmed",
                      0));
        }
      }
      if (!blocked(other)) {
        LinearLayout chat = panel(WHITE);
        text(chat, "Messages", 18, INK, true);
        JSONArray messages = state.optJSONArray("messages");
        for (int i = 0; i < messages.length(); i++) {
          JSONObject m = messages.optJSONObject(i);
          if (m.optInt("request") == selected)
            note(chat, (m.optInt("user") == id() ? "You" : "Partner") + ": " + m.optString("text"));
        }
        EditText msg = field(chat, "Message", 500);
        button(
            chat,
            "Send",
            true,
            () -> {
              if (!preview)
                task(
                    () -> {
                      api.send(
                          "action",
                          json(
                              "id",
                              selected,
                              "action",
                              "message",
                              "text",
                              msg.getText().toString()));
                      load();
                    },
                    this::loaded);
            });
        button(chat, "Refresh conversation", false, this::refresh);
      }
    }
    if (other > 0 && other != id()) {
      button(page, "Report this request or student", false, () -> report(other));
      if (!blocked(other))
        button(
            page,
            "Block this student",
            false,
            () -> change("block", json("subject", other), "Blocked for requests and chat", 0));
    }
  }

  void report(int other) {
    LinearLayout form = panel(WHITE);
    Spinner reason =
        choose(
            form,
            "Reason",
            new String[] {
              "Harassment",
              "Fraud or payment issue",
              "Misleading request",
              "Unsafe behaviour",
              "Spam",
              "Other"
            });
    EditText detail = field(form, "What happened?", 600);
    button(
        form,
        "Submit report",
        true,
        () ->
            change(
                "report",
                json(
                    "id",
                    selected,
                    "subject",
                    other,
                    "reason",
                    reason.getSelectedItem(),
                    "details",
                    detail.getText().toString()),
                "Report sent",
                0));
    scroll.post(() -> scroll.fullScroll(View.FOCUS_DOWN));
  }

  void ask() {
    title("Ask for help");
    note(page, "Visible to your campus. Meet in public and keep contact details private.");
    LinearLayout form = panel(WHITE);
    Spinner category = choose(form, "Category", CATEGORIES);
    EditText name = field(form, "What do you need?", 70), details = field(form, "Details", 360);
    Spinner pickup = choose(form, "Pickup", places()),
        meet = choose(form, "Meeting point", places());
    Spinner duration =
        choose(form, "Expires in minutes", new String[] {"15", "30", "60", "120", "240"});
    note(
        form,
        "Borrow requests use the meeting point and a 30-minute loan. No spending is required.");
    button(
        form,
        "Post request",
        true,
        () ->
            change(
                "request",
                json(
                    "title",
                    name.getText().toString(),
                    "details",
                    details.getText().toString(),
                    "category",
                    category.getSelectedItem(),
                    "pickup",
                    pickup.getSelectedItem(),
                    "meet",
                    meet.getSelectedItem(),
                    "duration",
                    Integer.parseInt(duration.getSelectedItem().toString())),
                "Request posted",
                0));
  }

  String area() {
    JSONObject gps = state.optJSONObject("gps");
    if (gps != null) {
      JSONArray places = gps.optJSONArray("places");
      long left = gps.optLong("expires") - System.currentTimeMillis();
      if (left <= 0) return "GPS check-in expired";
      return (places.length() == 0 ? "No pickups within 200 m" : "Near " + places.optString(0))
          + "   ·   "
          + ((left + 59999) / 60000)
          + " min left";
    }
    return state.optBoolean("areaActive")
        ? "Checked in at " + me.optString("place")
        : "Check in to match with pickups.";
  }

  void alerts() {
    title("Nearby alerts");
    LinearLayout loc = panel(WHITE);
    text(loc, area(), 18, GREEN, true);
    note(
        loc,
        "One precise location fix goes to CampusHelp to find pickups within 200 m. Only matching"
            + " landmarks are stored for 15 minutes. No background tracking.");
    button(loc, "Check in with GPS", true, this::gps);
    if (state.optJSONObject("gps") != null) {
      button(
          loc,
          "Clear GPS check-in",
          false,
          () -> change("gps", json("user", id(), "stop", true), "GPS cleared", 2));
      handler.postDelayed(
          expire,
          Math.max(
              2000,
              state.optJSONObject("gps").optLong("expires") - System.currentTimeMillis() + 500));
    }
    Spinner place = choose(loc, "Or choose a landmark", places());
    button(
        loc,
        "Use landmark for 15 minutes",
        false,
        () ->
            change(
                "profile",
                json(
                    "name", me.optString("name"), "place", place.getSelectedItem(), "duration", 15),
                "Checked in",
                2));
    LinearLayout avail = panel(WHITE);
    JSONObject a = state.optJSONObject("availability");
    String[] modes = {"busy", "on", "timed"};
    Spinner mode =
        choose(
            avail,
            "Availability",
            new String[] {"Busy · pause invites", "Available to help", "Available for 30 minutes"});
    mode.setSelection(Math.max(0, Arrays.asList(modes).indexOf(a.optString("mode"))));
    if (!a.isNull("origin")) note(avail, "Saving ends your current trip.");
    if (state.optBoolean("quiet")) note(avail, "Invitations pause from 11 pm to 7 am IST.");
    List<CheckBox> boxes = new ArrayList<>();
    for (String cat : CATEGORIES) {
      CheckBox c = new CheckBox(this);
      c.setText(cat);
      c.setMinHeight(dp(48));
      c.setChecked(a.optJSONArray("preferences").toString().contains(cat));
      boxes.add(c);
      add(avail, c, 0);
    }
    button(
        avail,
        "Save availability",
        true,
        () -> {
          JSONArray cats = new JSONArray();
          for (CheckBox c : boxes) if (c.isChecked()) cats.put(c.getText().toString());
          JSONObject body =
              json("mode", modes[mode.getSelectedItemPosition()], "preferences", cats);
          if (cats.length() == 0 && mode.getSelectedItemPosition() == 0) body.remove("preferences");
          change("availability", body, "Preferences saved", 2);
        });
    LinearLayout push = panel(WHITE);
    text(push, "Device notifications", 19, INK, true);
    JSONObject remote = state.optJSONObject("androidPush");
    if (!configured() || remote == null || !remote.optBoolean("configured"))
      note(push, "Firebase is unavailable in this build or server. In-app alerts still work.");
    else {
      note(
          push,
          "Firebase will deliver invitations and updates to this device. You can turn them off"
              + " here.");
      if (remote.optBoolean("enabled")
          && notificationsAllowed()
          && api.prefs.getInt("pushUser", 0) == id()) {
        button(
            push,
            "Send test notification",
            true,
            () -> change("android-push", json("user", id(), "test", true), "Test sent", 2));
      } else button(push, "Enable notifications", true, this::enable);
      if (remote.optBoolean("enabled"))
        button(
            push,
            "Disable on this phone",
            false,
            () -> {
              task(
                  () -> {
                    api.send("android-push", json("user", id(), "disable", true));
                    disableLocal();
                    load();
                  },
                  this::loaded);
            });
    }
    button(
        push,
        "Android notification settings",
        false,
        () ->
            startActivity(
                new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS)
                    .putExtra(Settings.EXTRA_APP_PACKAGE, getPackageName())));
    text(page, "Inbox", 21, INK, true);
    button(page, "Refresh alerts", false, this::refresh);
    JSONArray inbox = state.optJSONArray("alerts");
    if (inbox.length() == 0) note(page, "No alerts yet.");
    for (int i = 0; i < inbox.length(); i++) {
      JSONObject x = inbox.optJSONObject(i);
      if (x.optInt("request") > 0)
        button(
            page,
            x.optString("text"),
            false,
            () -> {
              selected = x.optInt("request");
              tab = 0;
              render();
            });
      else note(page, x.optString("text"));
    }
  }

  void gps() {
    if (preview) {
      toast("Sign in to share your location.");
      return;
    }
    if (checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION)
        != PackageManager.PERMISSION_GRANTED) {
      requestPermissions(
          new String[] {
            Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION
          },
          10);
      return;
    }
    stopGps();
    LocationManager m = getSystemService(LocationManager.class);
    listener =
        new LocationListener() {
          public void onLocationChanged(Location l) {
            if (listener != this
                || !active
                || busy
                || tab != 2
                || !l.hasAccuracy()
                || l.getAccuracy() > 100
                || SystemClock.elapsedRealtimeNanos() - l.getElapsedRealtimeNanos() > 15000000000L)
              return;
            stopGps();
            change(
                "gps",
                json(
                    "user",
                    id(),
                    "latitude",
                    l.getLatitude(),
                    "longitude",
                    l.getLongitude(),
                    "accuracy",
                    l.getAccuracy()),
                "Location checked",
                2);
          }

          public void onStatusChanged(String p, int status, Bundle extras) {}

          public void onProviderEnabled(String p) {}

          public void onProviderDisabled(String p) {}
        };
    boolean started = false;
    for (String source :
        new String[] {LocationManager.GPS_PROVIDER, LocationManager.NETWORK_PROVIDER}) {
      if (m.isProviderEnabled(source)) {
        m.requestLocationUpdates(source, 1000, 0, listener);
        started = true;
      }
    }
    if (!started) {
      stopGps();
      toast("Turn on device location in Settings.");
      return;
    }
    toast("Finding your location…");
    handler.postDelayed(timeout, 20000);
  }

  void stopGps() {
    handler.removeCallbacks(timeout);
    if (listener != null) {
      getSystemService(LocationManager.class).removeUpdates(listener);
      listener = null;
    }
  }

  @Override
  public void onRequestPermissionsResult(int code, String[] permissions, int[] grants) {
    super.onRequestPermissionsResult(code, permissions, grants);
    if (grants.length == 0 || grants[0] != PackageManager.PERMISSION_GRANTED) {
      toast("Permission declined. You can change this in Android settings.");
      return;
    }
    if (me == null || preview || tab != 2) return;
    if (code == 10) gps();
    else if (code == 11) enable();
  }

  boolean configured() {
    return !preview && !FirebaseApp.getApps(this).isEmpty();
  }

  boolean notificationsAllowed() {
    NotificationManager nm = getSystemService(NotificationManager.class);
    NotificationChannel ch = nm.getNotificationChannel(HelpMessaging.CHANNEL);
    return nm.areNotificationsEnabled()
        && (ch == null || ch.getImportance() != NotificationManager.IMPORTANCE_NONE);
  }

  void enable() {
    if (Build.VERSION.SDK_INT >= 33
        && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)
            != PackageManager.PERMISSION_GRANTED) {
      requestPermissions(new String[] {Manifest.permission.POST_NOTIFICATIONS}, 11);
      return;
    }
    HelpMessaging.channel(this);
    if (!notificationsAllowed()) {
      toast("Allow notifications in Android settings.");
      return;
    }
    register(true);
  }

  void register(boolean explicit) {
    int user = id();
    task(
        () -> {
          FirebaseMessaging fcm = FirebaseMessaging.getInstance();
          String token = Tasks.await(fcm.getToken(), 30, TimeUnit.SECONDS);
          api.send("android-push", json("user", user, "registration", token));
          api.prefs.edit().putInt("pushUser", user).apply();
          fcm.setAutoInitEnabled(true);
          if (explicit) load();
        },
        () -> {
          if (explicit) {
            synced = true;
            loaded();
            toast("Notifications enabled");
          }
        });
  }

  void disableLocal() {
    api.prefs.edit().remove("pushUser").apply();
    getSystemService(NotificationManager.class).cancelAll();
    if (configured()) {
      FirebaseMessaging fcm = FirebaseMessaging.getInstance();
      fcm.setAutoInitEnabled(false);
      fcm.deleteToken();
    }
  }

  void account() {
    title(me.optString("name"));
    note(page, me.optString("email", "Sample profile"));
    LinearLayout p = panel(WHITE);
    text(p, "Community rules", 18, INK, true);
    note(
        p,
        "Report unsafe or abusive requests from the request details. Blocking stops new request"
            + " matches and chat with that student. Complete or release ongoing handoffs.");
    JSONArray ids = state.optJSONArray("blocked");
    if (ids != null)
      for (int i = 0; i < ids.length(); i++) {
        int user = ids.optInt(i);
        button(
            p,
            "Unblock student #" + user,
            false,
            () -> change("block", json("subject", user, "undo", true), "Unblocked", 3));
      }
    button(page, "Privacy and account deletion", false, this::privacy);
    button(page, "Request account deletion", false, this::deletion);
    if (!preview) button(page, "Sign out", true, this::logout);
  }

  void privacy() {
    new AlertDialog.Builder(this)
        .setTitle("Your data")
        .setMessage(
            "CampusHelp uses your BITS account for campus access. Optional GPS fixes are converted"
                + " into nearby landmarks for 15 minutes. Firebase uses an installation ID and a"
                + " registration token to deliver optional alerts. Turn them off under Alerts. To"
                + " request deletion of your account and associated data, email"
                + " bodaciousphantom@gmail.com from your BITS address.")
        .setPositiveButton(
            "Full policy",
            (d, w) ->
                startActivity(
                    new Intent(Intent.ACTION_VIEW, Uri.parse(Api.ORIGIN + "/privacy.html"))))
        .setNeutralButton("Delete account", (d, w) -> deletion())
        .setNegativeButton("Close", null)
        .show();
  }

  void deletion() {
    try {
      startActivity(
          new Intent(
              Intent.ACTION_SENDTO,
              Uri.parse(
                  "mailto:bodaciousphantom@gmail.com?subject=CampusHelp%20account%20and%20data%20deletion&body=Please%20delete%20my%20CampusHelp%20account%20and%20associated%20data.")));
    } catch (ActivityNotFoundException e) {
      toast("Email bodaciousphantom@gmail.com from your BITS account to request deletion.");
    }
  }

  void logout() {
    task(
        () -> {
          api.send("logout", json());
          disableLocal();
          load();
        },
        () -> {
          selected = tab = 0;
          loaded();
        });
  }
}
