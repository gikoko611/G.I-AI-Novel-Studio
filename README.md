# GI NOVEL STORY GENERATOR

Android APK-first Burmese novel writing studio, based on the original G.I AI Novel Studio repository.

## Phase 1 — Android foundation

- Native Android APK shell (Java + Android WebView)
- Silver / Graphite / Platinum mobile UI
- Original app icon reused from `frontend/icons/gi-novel-icon.png`
- On-device IndexedDB project library
- Create, browse, search, edit and delete story projects
- Android Storage Access Framework JSON backup and restore\n- Local story memory vault: story summary, character notes, canon/continuity notes and resume checkpoints\n- Memory settings and project memory included in JSON backup/restore
- GitHub Actions debug APK build

## Build APK with GitHub Actions

1. Open the repository's **Actions** tab.
2. Run **Android APK Build** (or push a change to the workflow).
3. Download the `GI-NOVEL-STORY-GENERATOR-debug-apk` artifact.
4. Install the APK on Android 6.0 or later.

The APK is self-contained for Phase 1 project management and local story-memory notes. Automatic AI summarization and model context injection are Phase 2 work.

## Local development

Requires JDK 17 and Gradle 8.9+.

```bash
gradle :app:assembleDebug
```

APK output: `app/build/outputs/apk/debug/app-debug.apk`

## Roadmap

- Phase 1: Android shell, Silver UI, local project library, backup/restore, story memory vault and resume checkpoints.
- Phase 2: Secure AI provider settings and outline-to-book generation pipeline.
- Phase 3: Story Bible, characters, locations, plot structure and continuity tools.
- Phase 4: Chapter editor, revisions, export to PDF / DOCX / EPUB and audiobook tools.

## Data and privacy

Novel projects are stored in the Android WebView's local IndexedDB storage. Backups are user-created JSON files. Clearing app data or uninstalling the app removes local data unless a backup was exported. AI provider credentials and generation features are not yet enabled in Phase 1.
