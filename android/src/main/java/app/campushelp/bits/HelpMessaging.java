package app.campushelp.bits;

import android.app.*;
import android.content.*;
import com.google.firebase.messaging.*;
import java.util.Map;

public final class HelpMessaging extends FirebaseMessagingService {
  static final String CHANNEL = "requests";

  static void channel(Context context) {
    NotificationChannel channel =
        new NotificationChannel(CHANNEL, "Campus requests", NotificationManager.IMPORTANCE_HIGH);
    channel.setLockscreenVisibility(Notification.VISIBILITY_PRIVATE);
    context.getSystemService(NotificationManager.class).createNotificationChannel(channel);
  }

  @Override
  public void onNewToken(String token) {
    Api api = new Api(this);
    int user = api.prefs.getInt("pushUser", 0);
    if (user <= 0) return;
    try {
      api.send("android-push", Api.json("user", user, "registration", token));
    } catch (Exception ignored) {
      /* The next signed-in launch repeats registration. */
    }
  }

  @Override
  public void onMessageReceived(RemoteMessage message) {
    Api api = new Api(this);
    Map<String, String> data = message.getData();
    int user = api.prefs.getInt("pushUser", 0);
    if (user <= 0 || !Integer.toString(user).equals(data.get("user"))) return;
    int id;
    try {
      if (Long.parseLong(data.get("expires")) <= System.currentTimeMillis()) return;
      id = Integer.parseInt(data.get("request"));
    } catch (NumberFormatException e) {
      return;
    }
    channel(this);
    NotificationManager manager = getSystemService(NotificationManager.class);
    if (!manager.areNotificationsEnabled()) return;
    Intent intent =
        new Intent(this, MainActivity.class)
            .putExtra("request", id)
            .addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
    PendingIntent open =
        PendingIntent.getActivity(
            this, id, intent, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    Notification alert =
        new Notification.Builder(this, CHANNEL)
            .setSmallIcon(R.drawable.ic_alert)
            .setColor(0xff255ae1)
            .setContentTitle(data.get("title"))
            .setContentText(data.get("body"))
            .setVisibility(Notification.VISIBILITY_PRIVATE)
            .setContentIntent(open)
            .setAutoCancel(true)
            .build();
    try {
      manager.notify(id, alert);
    } catch (SecurityException ignored) {
      /* Revoked permission */
    }
  }
}
