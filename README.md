# GI NOVEL STORY GENERATOR
Android APK for Burmese-first AI novel creation. Uses the original icon from `frontend/icons/gi-novel-icon.png`.

## Integrated build target
- Android WebView APK, silver / graphite interface.
- On-device IndexedDB projects, chapters, Story Bible and continuity memory.
- JSON backup and restore.
- OpenAI-compatible and Gemini API configuration.
- AI outline generation and sequential chapter generation with saved checkpoints.
- Chapter editor, AI polish, TXT/Markdown export and Android print-to-PDF through the print dialog.
- Resume after app close: completed chapters and memory remain on device.

## Build
GitHub Actions -> Android APK Build. Download artifact `GI-NOVEL-STORY-GENERATOR-debug-apk`.
`gradle :app:assembleDebug` with JDK 17 and Gradle 8.9+.

## Important limitations in this build
The app requires the user's own API key and internet access for AI generation. API keys are stored locally in app WebView localStorage; use a device lock and do not share the device. AI calls are sequential and checkpoint after each completed chapter. EPUB/DOCX export, multi-speaker audiobook rendering, advanced visual plot maps, and native encrypted key storage are not implemented in this build and must not be considered complete until separately implemented and tested. The print dialog can save a PDF where supported by Android.

## Data
Projects and memory are stored in the app's local IndexedDB. Export a JSON backup before clearing app data or uninstalling.
