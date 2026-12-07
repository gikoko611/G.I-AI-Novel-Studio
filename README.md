# GI NOVEL STORY GENERATOR

Android APK for Burmese-first AI novel creation. Uses the original G.I novel icon and bundles Noto Sans Myanmar for offline Burmese typography.

## Version 2.1.1

- Android WebView APK with silver / graphite mobile interface.
- Native Android long-press text selection, Select all, Copy and Paste toolbar enabled throughout the writing UI.
- On-device IndexedDB storage for projects, outlines, chapters, Story Bible, canon lock, timeline and continuity memory.
- Sequential AI chapter generation with live streaming, primary/fallback model rotation, pause and chapter checkpoints.
- Draft checkpoints during generation; interrupted chapters can resume from the saved partial draft after reopening the app.
- Chapter editor with automatic save, AI polish, reading mode and AI continuity review.
- OpenAI-compatible and Gemini provider settings.
- Fetch model IDs from the provider Models API, choose from an autocomplete list, and filter models explicitly tagged as free/trial. Free availability still depends on the provider and account.
- Live internet monitor (online/offline) with periodic checks and manual refresh.
- API key encryption using Android Keystore (AES-GCM) on supported native APK builds.
- JSON backup and restore. API keys are intentionally excluded from backups.
- TXT, Markdown, HTML, EPUB (bundled Noto Sans Myanmar font), DOCX and Android Print-to-PDF export.

## Build

GitHub Actions -> Android APK Build. Download artifact `GI-NOVEL-STORY-GENERATOR-debug-apk`.

Local build: `gradle :app:assembleDebug` with JDK 17 and Gradle 8.9+.

## Important notes

- AI generation requires the user's own provider API key and an internet connection.
- Project content and memory remain on the device. Export a JSON backup before clearing app data or uninstalling.
- EPUB includes the bundled Myanmar font. DOCX uses the reader application's available Myanmar fonts; embedded DOCX font packaging is not included.
- PDF is generated through Android's print framework; choose “Save as PDF” in the Android print dialog.
- Audiobook rendering and visual plot-map features are not included in this release.

## Compatibility

Minimum Android 6.0 (API 23). The APK uses Android WebView and is intended for mobile devices.

## Version 2.1.1
- Fixed bookshelf/recent-project navigation into project details.
- Improved project title search resilience and clarified checkpoint resume action.
- Replaced Android WebView datalist with a searchable model list and free-tag filter.
