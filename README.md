# Planner
I had been frustrated for a while about my inability to merge multiple calendars and tasks and get a full view of my day. So on one train ride and with aid of caltrain WIFI and Claude this was built. 
I have not written a single line of code here but it seems to work for me. 
A personal day planner in the spirit of Structured and Morgen. Tasks get a date, a time and a duration and sit next to your Google Calendar events. Everything syncs between your Mac, your Android phone and a browser through your own Koofr storage.

![Planner](docs/planner.png)

## What's in it

- **Planner**: one day as a timeline. Tasks and Google events in order, free time between them (tap a gap to plan something), a "now" line, progress for the day, and an "Anytime" list for tasks without a time.
- **Needs attention (today)**: a card at the top of today's Planner with the tasks left behind, in two groups. **Overdue** tasks are past their due date. **Unfinished** tasks were planned for an earlier day and not done. Each row has **Today** (goes in Anytime), **Tomorrow** (same time) and **⋯** (next free time today, pick a date, unschedule, remove due date). "Move all to today" puts them all in Anytime, so nothing lands in the past or on top of something else. A task leaves the card once it's done or planned again for today or later.
- **Always in view**: the sidebar lists the tasks that need attention under the month calendar, on every screen (the first 5, then "Show all", which opens the All tab). Tick them off, click to open, or drag one onto the calendar to schedule it. On phones the Tasks tab shows the count as a red badge instead.
- **Adjustable columns** (desktop): drag the edge of the sidebar or the Calendar's To schedule panel to resize it (sidebar 200–320 px, panel 220–480 px; the calendar keeps at least 480 px). Double-click an edge to reset it, or focus it and use ← / →. Drag a column well past its minimum to collapse it. `⌘\\` (or the button by the Planner name) folds the sidebar into a slim strip of icons, with the Needs attention count on the Tasks icon. Widths are remembered per device; in small windows the side columns give up space before the calendar.
- **Keyboard scrolling**: ↑ / ↓ scroll the panel under the pointer (or the screen's main one, or the task pane when it's open); ⌥↑ / ⌥↓ and Page Up / Page Down scroll a page; ⌘↑ / ⌘↓ and Home / End jump to the top or bottom. Not while typing in a box.
- **Missed tasks**: a task on the timeline whose time has passed without being ticked off is faded and marked "Missed", with "Move to 5:00 PM" (the next free time that fits) and "Tomorrow". Missed tasks don't raise clash warnings, since that time has gone.
- **Clashes in the Planner**: overlapping items are grouped on one card with an orange bracket. Each clashing task says what it overlaps and by how much, with a button that moves it to the next free time that fits, for example "Move to 4:30 PM". Clashing Google events are flagged too, with a note to change them in Google Calendar, since Planner can't edit them. Back-to-back items and completed tasks don't count as clashes.
- **Calendar**: Day, 3‑day, Week and Month views like Google Calendar.
  - Click an empty slot to add a task. Drag across slots to set its length.
  - Drag a task to move it. Drag its bottom edge to change its duration.
  - Drag tasks from the "To schedule" panel (needs attention, inbox, anytime) onto the grid.
- **Tasks**: four tabs in a bar under the title, and the last one you used is remembered.
  - **All** (first): every open task grouped by when: Needs attention, Today, Tomorrow, Next 7 days, Later, No date. A task goes under the earlier of its scheduled day and its due date; one planned again after its deadline passed goes under its new day. Needs attention rows have the same Today / Tomorrow / ⋯ buttons as the Planner card.
  - **Unscheduled** has tasks without a day; **Scheduled** has tasks with one. Both list tasks without a due date first, then the rest by due date.
  - **Agenda** shows the next 45 days of tasks and events.
  - Completed tasks are folded away at the bottom of each task tab.
- **Scheduled, unscheduled and due.** A task can be scheduled for a day and optional time (when you'll do it), or left unscheduled to plan later. Either kind can also have a **due date** (deadline).
  - Unscheduled tasks wait in the calendar's "To schedule" panel, nearest deadline first. Drag one onto the grid to schedule it.
  - Deadlines show as flags in the lists and as dashed chips on the calendar. "Due today" gets its own section in the Planner.
  - A task past its due date is overdue; one planned for an earlier day and not done is unfinished. A task scheduled after its due date gets a warning.
- **Task pane**: pick a day from a 14-day strip, or "Pick a date" for any other day. The pane then shows that day's timeline with your events and other tasks in grey. Click to place the task, drag it to move it, drag its bottom edge to change its length, or keep it "Anytime". Clashes are flagged ("Overlaps: Team standup").
- **Quick add**: type in the box and press Enter to open the new-task pane pre-filled with what you typed (⌘+Enter adds without the pane). It understands plain text, for example `Gym tomorrow 7am 1h`, `Call mom fri at 5:30pm for 20m`, `Report due fri`, `Taxes by apr 15`, `Draft slides mon due dec 24`.
- **Google Calendar import**, read-only, any number of calendars, each with its own color. Recurring events, moved and cancelled occurrences and time zones are handled.
- **Koofr sync**: a single file, `/Planner/planner.json`, merged item by item. Edits on different devices don't overwrite each other, and deletes sync too.
- Light and dark mode (Settings → Preferences → Appearance: Match system / Light / Dark, saved per device; the Mac app's window and dialogs follow it too), keyboard shortcuts (`⌘N` new task, `⌘P` planner, `⌘K` calendar in its last view, `⌘T` tasks, `⌘,` settings (Ctrl on Linux/Windows), `N` new task, `T` today, `←`/`→` move, `1`/`2`/`3` switch views, `D`/`X`/`W`/`M` calendar Day / 3 days / Week / Month, `⌘←`/`⌘→` switch Tasks tabs or calendar views (wrapping around; not while typing, where they move the cursor), `⌘1`–`⌘4` jump to a Tasks tab), works offline.

| Week view | Phone |
|---|---|
| ![Week](docs/calendar-week.png) | ![Phone](docs/phones.png) |

## Mac app

A small native app: Swift plus the WebKit engine built into macOS, with no bundled browser. It's about 1 MB on disk and uses about half the memory of an Electron build (see "Memory" below). Building it only needs the Xcode command-line tools.

```sh
npm install
npm run mac            # → release/mac/Planner.app and release/Planner-1.0.0.dmg (Apple Silicon + Intel)
npm run mac:install    # copy it to /Applications (moves data over from the old Electron build the first time)
```

The app is ad‑hoc signed, not notarized. A copy you build yourself opens normally. If you copy it to another Mac, right‑click → Open the first time.

Data is saved to `~/Library/Application Support/Planner/planner-storage.json`.

## Connect Koofr

1. In Koofr, open **Preferences → Passwords** (https://app.koofr.net/app/admin/preferences/password) and create an app password, for example "Planner".
2. In Planner, go to **Settings → Koofr sync** and enter your Koofr email, the app password and a folder name (default `Planner`). Then press **Connect & sync**.
3. Do the same on each device. They all read and write `/Planner/planner.json`.

Sync runs when you change something, every 3 minutes, and whenever the app comes to the front. A wrong password or Koofr rate limiting pauses automatic sync until you press **Sync now**, so a typo can't keep hitting Koofr.

## Import Google Calendar

1. Open Google Calendar settings in a browser: https://calendar.google.com/calendar/r/settings
2. On the left, under **Settings for my calendars**, pick a calendar.
3. Under **Integrate calendar**, copy **Secret address in iCal format**.
4. In Planner, go to **Settings → Google Calendar**, paste it, pick a name and color, and press **Add calendar**.

Repeat for each calendar. The list of calendars syncs through Koofr, so you only add them once. Events refresh every 15 minutes, or press **Refresh**.

The secret address gives read-only access to that calendar. Keep it private. You can reset it in Google Calendar at any time.

## Android app

**Install:** on your Android phone (8.0 or newer), open
[github.com/iidsample/planner/releases/latest/download/Planner.apk](https://github.com/iidsample/planner/releases/latest/download/Planner.apk),
then allow "install unknown apps" when asked. New builds install over the old one and keep your data.

GitHub builds the app on its own servers on every push to `main` (`.github/workflows/android.yml`,
free for public repositories), signs it with the key in the repository secrets `PLANNER_KEYSTORE_B64`
and `PLANNER_KEYSTORE_PASSWORD`, and publishes it as a release. Android only installs updates signed
with the same key, so keep a backup of that key.

To build on your own computer instead (needs Java 21 and the Android SDK; such builds can't update the
GitHub-built app because they're signed with a different key):

```sh
./scripts/setup-android.sh      # asks you to accept the Android SDK licenses
```

This produces `release/Planner.apk`. To install it, upload the APK to Koofr, open it in the Koofr app on your phone and allow "install unknown apps" when asked. You can also use `adb install release/Planner.apk`.

After the first setup, rebuild with `npm run android:apk`, or open the project in Android Studio with `npm run android:open`.

## Web version

`npm run build` creates a static site in `dist/`. Host it anywhere (Netlify drop, Cloudflare Pages, GitHub Pages) or open it locally with `npm run preview`.

- Koofr sync works from the browser because Koofr's API allows cross-site requests.
- Google blocks browsers from downloading its calendar feeds. The web version shows the events your Mac or phone already saved to Koofr. A CORS proxy can be set in Settings if you want the browser to fetch feeds itself.
- Koofr itself can't host web pages. It's used for storage only.

## Development

```sh
npm run dev          # browser dev server
npm run dev:shell    # run the app in the Chromium dev shell
npm run check        # typecheck + unit tests + build
npm run screenshots  # render all views with demo data into screenshots/
npx electron scripts/e2e.cjs /tmp/planner-e2e   # end-to-end check of the Mac shell (throwaway profile)
```

Layout:

- `src/`: the shared app (React + TypeScript), used by all three platforms.
  - `components/`: the screens.
  - `state/`: stores, sync and calendar refresh.
  - `lib/`: Koofr client, merge logic, iCal parser, quick-add parser, layout.
- `macos/`: native Mac app (Swift + WebKit). It does HTTP and storage natively, has a self-test mode (`npm run mac:selftest`), and builds with `scripts/build-mac.sh`.
- `electron/`: Chromium dev shell for screenshots, the end-to-end test and memory comparisons. It isn't shipped.
- `android/`: Capacitor Android project. iCal feeds go through native HTTP.
- `scripts/`: icons, screenshots, end-to-end test, Android setup.

### How sync works

Each task and calendar carries an `updatedAt` timestamp. A sync goes like this:

1. Download `planner.json`.
2. Merge it with the local copy, keeping the newest version of each item. Deletes are kept as tombstones for 90 days.
3. Upload only if the merged result differs from what was downloaded.

The app also stores the downloaded Google events in the file. That's how the web version gets events without fetching Google itself.

### Memory

Measured with `footprint` (the number Activity Monitor shows), whole app including helper processes:

| | Normal use | Heavy (1,500 tasks, 4,000 events) |
|---|---|---|
| Electron build (before) | 232 MB | 388 MB |
| Native Mac app | **113 MB** | **138 MB** |

The app's own JavaScript data is only 3–11 MB. Most memory goes to the browser engine, so the native WebKit shell is the big saving. Other choices that keep memory down:
- Long lists render the first 150 rows, with "Show all".
- Calendar events are kept for the past month and the next 8 months.
- Events are stored separately from tasks.
- The network session keeps no cookies or cache.
- WebKit's own storage isn't used.

Remeasure with `npm run mac && scripts/memmeasure-mac.sh normal "demo=1&view=calendar"`. `scripts/memmeasure-chromium.sh` does the same for the Chromium dev shell.

### Notes

- Data lives in the app's local storage on each device, with Koofr as the shared copy. The Koofr app password is stored in that local storage. App passwords can be revoked in Koofr at any time.
- Google Calendar is imported read-only. Edit events in Google.

## License

MIT, see [LICENSE](LICENSE).
