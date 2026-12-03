# Harmony Hub - Music Education Interface

MEI helps trumpet, clarinet, oboe and flute players practise fingering, pitch and intonation. The Community Edition is available under the GNU Affero General Public License v3.0.

## Practice and privacy

No account is needed. The microphone is used for on-device feedback. Instrument and practice preferences are stored locally, and legacy Firebase authentication and research uploads have been removed. Open **Options → Privacy policy** for information about local data, microphone use and the previous research versions.

The public [web app](https://lobster-app-n5bs2.ondigitalocean.app/home/exercise) is a static Community deployment on DigitalOcean App Platform. The static site serves the contents of `www` and uses `index.html` as its catch-all document for direct links such as `/home/intonation` and `/privacy`. Firebase Hosting is obsolete.

## Build and test

Use Node.js 22. Install dependencies with `npm ci`, start a development server with `npm start`, or build the production site with `npm run build`. Run `npm run lint` and `npm run test:ci` with Chrome available. The [iOS build notes](docs/ios-build.md) and [Android build notes](docs/android-build.md) cover local native builds.

Run `npm run compodoc` to generate local API documentation.

## Translations

Interface strings are in `src/app/i18n/messages.ts`. Add one key with a complete translation for every supported locale, matching any named placeholders such as `{count}`. Use `TranslatePipe` in templates and `LocalizationService` for dialogs and generated messages. `npm run check:i18n` checks locale and placeholder coverage and detects literal text in templates. Angular's strict template checks validate key references.

Use `LocalizationService.number` for displayed numbers and units. Keep musical notation and time axes in their semantic orientation. Check long labels, Arabic RTL, mobile layouts and both colour themes. The **App language** setting follows the device by default and is independent of the **Note names** setting.

## Version Updates
- In `ios/App/App.xcodeproj/project.pbxproj`, update `CURRENT_PROJECT_VERSION` and `MARKETING_VERSION`.
- In `android/app/build.gradle`, update `versionCode` and `versionName`.

---

## Technical Roadmap & How to Contribute
For the latest technical roadmap, upcoming features, and contribution guidelines, please see:

👉 [Technical Roadmap & Contribution Guide](https://github.com/albertoacquilino/music-education-interface-ionic/issues/35)

- Learn about planned features and improvements
- Find out how you can get involved
- See contribution tips and contact information

Let's build a better music education platform together! 🎶
