# Baani: Habit Tracker

A small habit and content tracker that installs on desktop and Android, works offline and syncs through your own Firebase project.

| Home | Calendar | Habits | Content |
|---|---|---|---|
| <img src="docs/home.png" width="200" alt="Home, where each habit is logged with a tap"> | <img src="docs/calendar.png" width="200" alt="Calendar with a weekly streak column"> | <img src="docs/habits.png" width="200" alt="Habits with monthly totals, goals and graphs"> | <img src="docs/content.png" width="200" alt="Content counters for each page"> |

The screenshots show sample data.

## Download

| Device | File | First time you open it |
|---|---|---|
| Mac | [Baani-Mac.dmg](https://github.com/dipakcodes/Baani-Habit-Tracker/releases/latest/download/Baani-Mac.dmg) | Drag Baani to Applications and open it. When macOS blocks it, go to System Settings, Privacy & Security, and choose Open Anyway. |
| Windows | [Baani-Windows.exe](https://github.com/dipakcodes/Baani-Habit-Tracker/releases/latest/download/Baani-Windows.exe) | If a blue warning appears, choose More info, then Run anyway. |
| Android | [Baani-Android.apk](https://github.com/dipakcodes/Baani-Habit-Tracker/releases/latest/download/Baani-Android.apk) | Open the file and allow installs from your browser when asked. |

The warnings appear because the apps are not signed with paid Apple or Microsoft certificates. Every file is built from this code by [GitHub Actions](.github/workflows/downloads.yml).

The downloads keep everything on your device and do not sync. Deleting the app can delete your logs. To sync between devices, set up your own Firebase project as described below.

## Run it

1. `npm install`
2. `npm run dev`, then open http://localhost:5180

It works without Firebase, keeping everything in the browser.

## Turn on sync

1. Create a Firebase project on the free Spark plan. Turn on Google sign-in and create a Firestore database in production mode.
2. Copy `.env.example` to `.env.local` and fill in your web app's settings.
3. `npx firebase login`, then `npx firebase use --add` to pick your project.
4. `npm run build`, then `npx firebase deploy`

After your own first sign-in, turn off new sign-ups in Firebase under Authentication, Settings, User actions.

## Privacy

Your logs live in your own Firebase project. `firestore.rules` lets each person read and write only their own data. `.env.local`, `.firebaserc` and `private-starter.json` are ignored by git and must stay that way.

## License

[MIT](LICENSE)
