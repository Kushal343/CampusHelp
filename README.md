# CampusHelp · BITS Hyderabad, Goa and Pilani

**[Open the live app](https://campushelp-bits.vercel.app)**

The [native Android client](android/README.md) supports Google sign-in, GPS check-ins and optional Firebase notifications. See [GitHub Releases](https://github.com/Kushal343/CampusHelp/releases) for downloads. Version 1.0 opens the website. Version 2.0 is the native testing build.

A mobile-friendly web app for students to request and offer help around campus. Node.js 24 serves the UI and a SQLite database. Dependencies are installed in this workspace. On a fresh checkout run `npm ci --ignore-scripts` before starting. No build step is required.

## Campus isolation

| Campus | ID | Sample student email |
| --- | --- | --- |
| Hyderabad | HYD | `f20240001@hyderabad.bits-pilani.ac.in` |
| Goa | GOA | `f20240001@goa.bits-pilani.ac.in` |
| Pilani | PIL | `f20240001@pilani.bits-pilani.ac.in` |

A successful email challenge assigns one fixed campus. The server uses the session account for every campus check. Requests, groups, listings and board posts inherit membership from their creator. Check a parent within that campus before accessing child records, including chats, photos and votes. Hostel polls also require the matching hostel. All three campuses use IST and INR.

Migration 010 assigns pre-existing Hyderabad accounts to HYD without changing IDs, sessions or posts. Back up SQLite and stop older server processes before upgrading. Start the updated server once to migrate. For a rollback, restore the matching backup and application together.

In the local preview choose **Student sign-in** and tap a campus to fill a sample email. Sample feeds and the instant demo profiles belong to Hyderabad. Goa and Pilani start empty. Use a separate browser profile and a second student number to test local matching.

## Run locally

On Windows, double-click **Start CampusHelp.cmd** in this folder. Keep the window open while using the app. Alternatively, from the project folder run the following with Node 24 or newer.

```sh
node server.mjs
```

Open the loopback URL printed in the terminal. The server defaults to [port 4242](http://127.0.0.1:4242). The Windows launcher uses [port 4243](http://127.0.0.1:4243).

The first visit opens a sample profile. Select your avatar and **Student sign-in** to try a student account. For example, use `f20240001@hyderabad.bits-pilani.ac.in`. The preview shows the code on screen and sends no mail. Use fictional details only. Anyone who can access the local preview can switch demo accounts or view a preview code. Keep it on loopback.

Use the left sidebar to switch sections. Select the panel icon to collapse it to icons or expand it. The browser remembers your choice. On phones and tablets, tap the menu in the upper left to open the navigation drawer.

## Test a handoff

1. Open the same preview URL in a normal window and a private window. As Aarav in the normal window, select **Busy**, then **Available for 30 minutes**. Check in at Connaught Place and save.
2. In the private window, choose the avatar, **Switch demo student**, then Rohan. Choose **Ask for help**. Request a tennis ball from Connaught Place with a ₹150 limit and meet at Tennis Courts.
3. Open Aarav’s bell and select the new request. During quiet hours or a cooldown, use the campus feed instead. Confirm that you can help. Only one student can accept.
4. As Aarav, open **Helping → View progress**, enter ₹120 as the actual cost, select **Mark picked up**, then **I’m on the way**. The app rejects amounts above the limit. A blank or zero limit means no spending is approved. Students arrange reimbursement directly.
5. As Rohan, open **My requests → View progress**. Only the requester sees the four-digit code. Share it in person once the handoff is complete. As Aarav, enter the code and select **Verify handoff**. Both sides see confirmation. The helper earns 10 karma points once, visible in the account menu and on future requests.

Codes expire in 15 minutes and lock after five incorrect attempts. The requester can replace a code from the same screen. A withdrawal or cancellation invalidates it and closes the chat. Same-location requests with no purchase use **Start helping** and skip the delivery steps. Progress is updated by the helper. It never displays a student's GPS trail.

## Pool deliveries

When at least two open deliveries have pickups in the same campus area and the same exact meeting point, the feed offers **Plan a pool**. In the preview, try the tennis ball and sports drink going to Tennis Courts. Choose two to five deliveries, check each limit and the combined maximum, then select **Accept pool**. If someone else accepted any selection, the whole operation stops. Check the updated feed and select again.

**My trip** suggests pools matching the route and selected categories. Trip capacity defaults to three and can range from one to five. Choose one to disable pooling during that trip. Accepting ends the trip listing. Under **Helping**, open each request in the pool for its own chat, expense entry, release and handoff code. Each completion earns its own karma. Borrowing, same-location requests and Lost & found posts are excluded.

## Borrow and return

1. Choose **Ask for help → Borrow**. Pick one public exchange location and a free loan term from 30 minutes to one week. **Keep open for** controls how long other students have to offer help.
2. A second student selects **Offer to lend**. Once the borrower receives the item, the lender enters the borrower’s pickup code. This starts the loan clock. Both students see the due time in IST and can still chat. A single due reminder goes to each participant if the loan remains open.
3. The borrower selects **Start return**. Once the lender receives the item back, the borrower enters the lender’s return code. The lender earns 10 karma points once. Both codes follow the 15-minute expiry and five-attempt rules. Only the current code holder can replace it.

After pickup, neither party can cancel the loan or release it. Use **Report a concern** for disputes. Migration 003 gives existing open, unpaid Borrow requests a 30-minute loan term. Accepted requests and existing requests with spending limits keep the original handoff process.

## Lost & found

Post a lost or found item with the date, approximate landmark and public description. Keep one identifying detail private. Search by title, description or landmark. Open posts expire after 14 days and do not trigger nearby alerts. Each student can have up to five active posts, separate from their request allowance.

Other students can send one private reply per post. The poster can decline a reply or select **Match & chat** to open a private conversation. Either participant can end a mistaken match, which clears that chat and reopens the listing. The poster can mark the item reunited or withdraw the post. Both actions close the listing and delete replies and chat. Check **My posts** for your history and **Matches** for active conversations.

## Phase 4 · Cab sharing, group orders and recurring routes

Open **Groups**. Search for a destination, restaurant or campus stop, then choose a listing. **My groups** includes the groups you host and join. The demo includes an airport cab, pizza and snacks. In two separate browser sessions, try joining as Aarav and opening the same group as its organizer, Rohan or Ananya.

### Cab sharing

Select **Start a group → Cab sharing**. Choose a direction, campus landmark, city stop, departure in IST, total fare and capacity of 2–8 people including yourself. Each student can claim one seat. The estimated share changes as riders join and leave. The server checks capacity and membership in one transaction.

### Group orders

Select **Start a group → Group order**. Enter the shop, collection landmark, cutoff in IST, capacity of 2–30 people including yourself, delivery fee and your items. Each participant can add up to ten item lines with quantities and whole-rupee prices. Only the buyer and organizer see the buyer’s items. Each buyer pays their own subtotal plus a delivery share. The organizer also sees the combined order total.

### Managing a group

- The organizer and members coordinate bookings, purchases and payment directly. CampusHelp does not book a ride, send an order to a merchant or collect money.
- Open listings are visible to signed-in students. Only members see the roster and group chat, including earlier messages. Keep identifying details out of public notes. Leaving removes your items and messages.
- Joining, leaving and item edits stop at the departure or cutoff, or when the organizer chooses **Close joining**. Shared costs split evenly in paise, with any leftover paise allocated in join order. The organizer can mark a locked group complete or cancel an active group. Unfinished groups expire 24 hours after the cutoff. Completion, cancellation and expiry clear chat.
- Group posts never trigger campus-wide invitations. Membership changes update one organizer notification per group per 15 minutes. Manually closing signups, completing or cancelling sends an update to current members. Group chat refreshes while open without pushing each message.

### Recurring routes

Select **Groups → Recurring routes → Add route**, or open **Going somewhere? → Recurring routes**. Set two campus landmarks, weekdays, start time in IST, duration, capacity and categories. The full weekly schedule stays private. Only the active trip appears in **Campus trips**.

The server starts scheduled trips even if the browser is closed or the student is Busy. It uses the selected landmarks without tracking background GPS. Invitation limits and quiet hours apply. Active handoffs and overlapping trips cause a run to be skipped. Missed runs are never replayed. Each trip ends in Busy when accepted, ended or timed out. **Skip next** skips one future start. **Pause** or **Delete route** also ends the current run of that schedule. **Resume** schedules the next future start.

## Phase 5 · Marketplace

Open **Market** to search listings by title, category, description or pickup landmark. Filter by category or listing type and sort by price or posting time. **My activity** contains your listings, offers, current exchanges and history.

### Buy, sell and give away

1. Select **List an item**. Choose **Buy & sell**, **Rentals** or **Free**. Set the condition, a public campus pickup landmark and a description. Prices are in whole rupees. An optional JPEG, PNG or WebP photo up to 10 MB is resized and converted to JPEG by the browser. Only signed-in students with access to the listing can load its photo.
2. Graduating seniors can check **I’m graduating** on a sale listing to include it in **Graduation sale**. Graduation status is self-reported. The app has no graduation records.
3. Open an item and choose **Make an offer**. The other student can accept, decline or counter. Only the seller and that buyer see their negotiation. A changed offer must be reviewed again before acceptance. For a giveaway, select **Request giveaway**. The giver chooses a recipient and the price stays zero.
4. Acceptance reserves the item for one student, declines other pending offers and opens a private chat. Either participant can cancel the reservation before pickup. The seller can withdraw an open listing. Cancellations and completed exchanges clear chat.
5. Inspect the item at pickup and settle payment directly. CampusHelp does not handle funds or verify payment. After receiving the item, the buyer shares a four-digit code and the seller enters it to finish the handoff. Codes expire after 15 minutes or five failed guesses. The code holder can issue a replacement. Marketplace transactions do not award help-request karma.

### Rentals

Choose **Request rental** and enter a daily rate and 1–30 days. The total updates as you type. Counteroffers change the rate and keep the rental length. The clock starts at verified pickup. Both students see the due time in IST and receive one reminder if the item is still out. To return, the renter selects **Start return**. The owner shares their return code after receiving the item, and the renter enters it. The owner can then use **List again** to post a fresh listing.

### Wishlist

Open **Market → Wishlist → Add wish**. Save keywords with an optional category, type and price ceiling. The price ceiling is a daily rate for rentals. All keywords must match somewhere in the title, description or category. Existing matches appear immediately. New listings trigger one inbox alert per matching student, even if several wishes match. The seller is excluded. Removing a wish stops future matches from that wish.

Enable Web Push from the bell for closed-site alerts. Wishlist pushes respect campus quiet hours and are suppressed when another match arrived in the last 20 minutes. Offers, private messages and exchange updates go only to the affected students. The preview includes six sample items. To try both sides, use two browser sessions and switch one to Rohan or Ananya.

## Phase 6 · Academic assistance

Open **Academics** and choose **New post**. Use the course selector to narrow the board. Students supply course codes or subject names. The app groups common variants such as `csf111` and `CS F111`. It has no registration or transcript integration. Use **My posts** for your own posts and **Joined** for requests you sent and groups you joined.

- **Study partners** ranks same-course posts using study time and mode once you publish your preferences. Send a short introduction. The author can approve one connection and open a private chat.
- **Teammates** supports course projects, personal projects and hackathons. List the desired skills and team size. Applicants join after the host accepts them.

Only the author sees incoming introductions. Members can see the roster and the last 80 chat messages, including messages sent before they joined. Closing the post ends access to its chat. Alerts go to the students involved. The database retains posts from retired categories and excludes them from the board, alerts and API.

To try teammate recruitment in the local preview, apply to a project. Switch to its host using **Account menu → Switch demo student** and open **Academics → My posts** to accept the application.

## Phase 7 · Sports and polls

Open **Sports & polls**. Select **New post** to choose a post type. Search by venue, sport or name, or use **My activity** to find your own posts, sign-ups and votes.

### Sports partners

Choose a sport, skill level, preferred time and campus meeting point. Interested players send a short introduction. The author accepts one player to open partner chat. Only the author sees introductions. Ending the partnership closes that search.

### Matches

Set the start time in IST and a total of 2–50 players. Count yourself and friends who have already committed under **Already playing**. For example, if seven players are ready for a ten-player match, three spots are available. Sign-ups are first come, first served. Leaving releases a spot. The organizer can cancel and notify players. Sign-ups and chat close at kickoff. Confirmed players can view other signed-up players and the last 80 messages, including earlier messages. Listing a game does not reserve a facility.

### Polls

Choose **Campus-wide** or **My hostel**, enter two to six choices on separate lines and set a closing time in IST. Each student gets one final vote. The app shows totals after voting or when the poll ends. Authors can end voting early. The database stores the account ID with each vote to prevent duplicates. Other students, including poll authors, see only totals and their own selection.

For hostel polls, add the hostel name without a room number under **Account menu → Edit profile**. The app matches names regardless of case, spacing and common hostel suffixes. It checks the profile on each request. Changing your hostel changes which polls you can access. Hostel membership is self-reported. Polls are suitable for informal decisions. They do not send mass notifications or use location check-ins.

## Ratings and helper profiles

Open a completed handoff and choose **Rate your helper**, or find unfinished ratings under **My requests → To rate**. Only the requester can submit a rating. Choose one to five stars and optionally add a preset compliment. Ratings are final. A pooled request becomes eligible after its own handoff, and a loan becomes eligible after verified return. Lost & found posts do not earn karma or ratings.

Choose **View profile** in a request to see the other student’s verified handoffs, karma, average rating, compliment counts and earned badges. The profile excludes contact information, location, request history and individual reviews. The aggregate includes the first rating, so a helper may be able to infer who submitted it. Ratings never change karma or trigger a push.

Your avatar menu opens **My helper profile**, including private progress toward six badges. Badges use verified handoffs, unique students helped, pooled deliveries, loan returns and category variety. Existing verified handoffs count.

## Campus leaderboard

Open **Campus leaderboard** in the avatar menu. Everyone starts off both boards. **Join leaderboard** opts into weekly and all-time rankings. Membership shows your name, avatar, helper profile and verified totals to signed-in students. **Leave leaderboard** removes you from both rankings without changing your karma. A student with no qualifying handoffs has no rank.

Rankings use karma earned through verified handoffs. Weekly totals start Monday at midnight IST. Equal totals share a rank. Each board shows the top ten ranks, including ties, plus your own rank if you fall below them.

## Report a concern

Students can report a public request or the other participant in a match. The form records a reason and description for a private operator review. The person being reported cannot read the report. Each reporter can submit once per request and subject.

An operator with access to the server and database can run the following commands from the project directory. Replace `12` with the report ID. The last argument selects the campus (HYD, GOA or PIL) and defaults to HYD for existing commands. Use `live` instead of `preview` for the production database.

```sh
node scripts/reports.mjs preview list GOA
node scripts/reports.mjs preview resolve 12 GOA
node scripts/reports.mjs preview dismiss 12 GOA
```

Review decisions update the report record only. They do not automatically block students or remove requests. Keep review output private.

## Availability and trips

Students start **Busy**. Select that status to opt into **Available to help** or **Available for 30 minutes** and choose request categories. The ongoing setting stays on until changed, but invitations always require a current location or active trip. Students handling a delivery or awaiting loan pickup are skipped. A checked-out loan or Lost & found conversation leaves the student eligible. Busy students can still browse and accept in the feed.

Choose **Going somewhere?** to share a route for 10, 15, 20 or 30 minutes. Your name and both landmarks are visible to signed-in students in **Campus trips**. Selecting a route fills out a new public request. Matching trips get priority within the same alert limits. The traveller can also open **My trip** to see existing matching requests without waiting for an alert. Sharing a trip replaces the previous availability setting. Ending it, accepting a request or reaching its time limit restores Busy. Signing out removes device push registration. A shared trip remains visible until ended or expired.

## Invitation limits

Open the bell or availability settings and choose **Invitation limits**. Choose a maximum of zero to six invitations in a rolling 24 hours, a minimum interval of 20, 30, 60 or 120 minutes, and an invitation window within 7 am to 11 pm IST. A maximum of zero pauses invitations. To undo changes, choose **Restore campus defaults** and **Save limits**.

These limits apply across all devices, GPS check-ins, landmark check-ins and trips. Saving them preserves your availability, check-in, trip and recent invitation count. Chat, request updates and loan reminders still get through. A request posted before your daily window opens will not trigger a later invitation that morning.

- The server invites at most 3 students immediately, 3 more after 45 seconds and 5 more after 90 seconds. After three minutes the request stays in the feed only. Short batches are never filled by notifying everyone else.
- Each student gets at most 2 invitations in a rolling hour and 6 in a rolling 24 hours. Invitations must be at least 20 minutes apart. No invitations are issued from 11 pm to 7 am IST. Personal messages, handoff updates and user-triggered test pushes are separate.
- Every batch rechecks eligibility, skips previous recipients and ranks by trip fit, proximity, location freshness, category preferences and recent invitation load. Acceptance or cancellation stops future batches. If a helper withdraws, only future slots in the original schedule are eligible.
- SQLite stores scheduled rounds and the recent invitation history. The server skips missed batches after downtime. Web Push delivery is best effort. An already dispatched push may arrive after acceptance.

## Location and alerts

Select the location above the feed, then **Use my GPS location**. Grant location access, then choose **Enable push notifications** and allow notifications. Open the bell to send a test or disable push. Select the location again to stop GPS, refresh it, or switch to a manual landmark check-in for 10, 15, 20 or 30 minutes. **Newest first → Near me** filters by the active check-in. A check-in by itself does not change Busy status.

The device supplies a high-accuracy location estimate, which can come from GPS, Wi-Fi or other location services. The server rejects estimates with more than 100 m of reported uncertainty. It compares the coordinates to pickup points within 200 m, then discards the coordinates. Only the matching landmark names in nearest-first order and expiration are kept for GPS. Other students cannot see these matches. Entering range makes a student eligible for the next scheduled batch.

While the page is visible, the app requests another fix each minute. A closed site cannot refresh GPS. Matching ends 15 minutes after the last successful fix, even if the student has moved in the meantime. Re-enable GPS after expiry. Manual landmark matching uses groups in `public/shared/campuses.js`. Check-ins are per account. A manual update supersedes GPS.

Pickup centres in `public/shared/campuses.js` are approximations derived from [© OpenStreetMap contributors, ODbL](https://www.openstreetmap.org/copyright). In Hyderabad, shops share the Connaught Place point. Cafeteria, Sports Ground and Hostel Gate use nearby representative points. Verify them on campus before rollout.

Display names, request text and both requested landmarks appear in the campus feed. The private check-in and email are not shown. Open requests expire after the selected duration. Matched requests stay active until someone completes, cancels or leaves the match.

## Web Push

The Node server sends encrypted Web Push through the browser provider to a service worker. A notification can appear with no CampusHelp tab open. Tap it to open the request. Delivery depends on network connectivity, OS settings and browser support. On iOS/iPadOS 16.4 or later, [add CampusHelp to the Home Screen](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/), open it from its icon and enable notifications there. A force-stopped browser or disabled background services may prevent delivery. See [Push API](https://developer.mozilla.org/en-US/docs/Web/API/Push_API) and [Geolocation](https://www.w3.org/TR/geolocation/).

Push registration is per device session. Sign-out, account switching or the seven-day session expiry removes that registration. Sign in again and re-enable push. Notifications can show the pickup landmark on the lock screen. Names, private messages and meeting points stay out of the push payload. The in-app inbox remains available if push delivery fails. An open tab checks for inbox updates every four seconds.

For phone access, host the live server behind HTTPS on a reachable domain and keep it running. The local demo is restricted to this computer. Permit outbound HTTPS to browser push services. The first start generates a VAPID key pair in SQLite. Keep the database private and persistent to preserve subscriptions. A database reset changes keys and requires resubscribing. Use a real `VAPID_SUBJECT` contact such as a monitored mailto URI, or leave it unset to use the live HTTPS origin. A local preview uses a placeholder contact. No Firebase project or paid messaging account is required for the standard Web Push flow.

## Vercel deployment and Google sign-in

The production site is [CampusHelp](https://campushelp-bits.vercel.app). The Vercel project serves `public/` as static assets. The Node functions under `api/` run in Mumbai. Use the Node 24 runtime and the Other framework preset. Deploy with `vercel deploy --prod` from the linked project directory. Local demo accounts, secrets and database files are excluded from uploads.

1. Connect a dedicated Turso database to Production. The integration sets `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN`. The database starts empty. Migration versions are tracked in `schema_migrations` on Turso and SQLite's user version locally.
2. Configure a Google OAuth Web application with the exact production HTTPS address as an authorized JavaScript origin, without a trailing slash. Register the same origin followed by `/api/google-redirect` as an authorized redirect URI. Add its public ID as `GOOGLE_CLIENT_ID` in Vercel Production. The Google Identity Services button uses a full-page redirect and posts the ID token to that URI. No client secret is needed. Set `APP_ORIGIN` if the canonical URL differs from Vercel's production domain.
3. Redeploy after changing variables. Incomplete configurations and preview deployments show a setup notice. Production does not enable demo sessions or email codes. The backend checks Google signatures, audience, nonce, email verification, Workspace domain and student email rules. An institutional account alone does not prove current enrolment.
4. Check `/api/state` for a signed-out response with demo disabled, then sign in from the authorized origin. Test with real college accounts before inviting students. Watch Vercel and Turso usage, especially polling, uploaded photos and background jobs.

Vercel functions run on demand. Vercel Queues wakes the private maintenance function for the next invitation round, scheduled trip or overdue reminder. Dates and invitation limits remain in the database. A deployment, provider outage or quota limit can delay scheduled work. The app checks for overdue tasks on incoming traffic as well.

## Standalone email sign-in

The preview uses `data/preview.db`. Live mode uses `data/campus.db`, disables sample accounts and requires a verified mailbox. The student ID pattern permits f, h or p followed by eight digits at one of the three exact domains listed above. Check this allowlist with campus IT for any additional programmes. Mailbox ownership alone does not confirm current enrolment.

Use a single Node process behind an HTTPS reverse proxy on the same machine. Set these variables before running `node server.mjs`, or copy `.env.example` to a private `.env`, supply the live values and use `node --env-file=.env server.mjs`.

| Variable | Value |
| --- | --- |
| NODE_ENV | production |
| APP_ORIGIN | Public HTTPS origin without a trailing slash |
| RESEND_API_KEY | Server-only Resend API key |
| MAIL_FROM | Sender on a verified Resend domain |
| PORT | Optional loopback port |

Email sign-in codes expire in ten minutes and allow five attempts. Restarting clears pending email codes. Protect the database and its backups. Before a student pilot, test actual mail delivery, agree on request retention and moderation with campus staff, and validate the landmark groups on site.

## Project layout

| Path | Responsibility |
| --- | --- |
| `server.mjs` | Starts the HTTP listener |
| `src/server/` | `app.mjs` wires services and assembles state. `routes.mjs` checks access and dispatches API calls. `http.mjs` handles HTTP and static assets. |
| `src/server/campuses/` | Student email resolution using the shared registry in `public/shared/campuses.js` |
| `src/server/db/` | SQLite connection, versioned SQL migrations and preview fixtures |
| `src/server/requests/` | Requests, pools, loans, lost and found, cab shares, orders, marketplace listings and offers, academic posts and participation, handoff codes, karma, ratings, profiles, rankings, reports and feed queries |
| `src/server/matching/` | GPS proximity, check-ins, availability, trips, recurring route schedules and invitation limits |
| `src/server/notifications/` | Stored alerts, push payloads, subscription controls and delivery |
| `public/js/core/` | Page definitions, navigation state, event dispatch, session lifecycle and incremental board data |
| `public/js/components/` | Shared page headers, filters, search fields, feedback and empty states |
| `public/js/features/` | Account, availability, feed, requests, pools, loans, item board, groups, recurring routes, marketplace, academics, sports, polls, community and invitation limits |
| `public/shared/` | Campus rules, course normalization and study preferences, marketplace categories and wishlist matching, cost splits, IST scheduling, handoffs, pooling, loan durations, items, badges and invitation limits |
| `public/css/` | Shared tokens, base styles, components, board layouts and feature styles |
| `scripts/` | Operator commands |
| `tests/` | Unit, integration and browser tests with shared test helpers |

Only `public/` is served to browsers. Keep credentials and database files outside it. SQLite migrations run at startup in version order and commit individually. Back up the database before deploying. Add a numbered SQL file and register it in `src/server/db/database.mjs` for future schema changes. Leave previously released migrations unchanged.

## Working on the interface

The app uses native ES modules. Keep section labels, symbols, navigation groups and primary actions together in `public/js/core/sections.js`. Use the exported `Page` names for navigation. Each feature registers its own `actions` and `forms` with the event dispatcher in `public/js/core/events.js`. Duplicate registrations are rejected. Shared UI helpers escape student content. Use `esc()` when interpolating any additional student text.

Use `public/css/tokens.css` for shared colors, type sizes, spacing, corner radii and shadows. Reuse the filter, search and empty-state helpers in `public/js/components/board.js`. Keep shared controls in `components.css`, layout rules in `boards.css` and specific exceptions in each feature stylesheet. Test the expanded sidebar, compact sidebar and mobile drawer. The browser design test checks narrow layouts, keyboard focus and recovery from an invalid form submission.

## Checks and assets

Run `npm test` for the unit and API suites, including database upgrades, notification limits, code visibility, spending caps, reporting, pool acceptance, return reminders, private item replies, verified ratings and leaderboard privacy. Run `npm run test:browser` with Chrome installed to exercise deliveries, pooling, borrowing, item recovery, invitation settings, ratings and rankings across phone and desktop layouts. Tests use temporary loopback servers and in-memory databases. They send no emails or real pushes.

Group tests cover competing claims for the last seat, order privacy, exact cost splits, cutoff enforcement, group chat, scheduled trips, push links and mobile layouts.

Marketplace tests cover overlapping wishes, photos, graduation listings, counteroffers, competing reservations, chat visibility, pickup codes, free items, rental reminders and returns.

Run `npm run format:check` to verify formatting and `npm run format` to apply it.

The campus illustration and sample portraits are generated artwork. Plus Jakarta Sans and Lucide assets are bundled with licenses under `public/assets`.
