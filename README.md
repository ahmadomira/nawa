# Nawa

A multilingual reader for learning through songs. Personal project. All rights reserved.

The web app starts with an empty library. It has no backend, analytics, dependencies, or built-in song collection. Private packages belong in Files or iCloud Drive. Never commit your music, packages or personal exports to this repository.

## Study and interface languages

Choose **العربية**, **English**, or **Русский** beside the settings icon to change the menus. The **I’m learning** selector above the lyrics or in Settings controls the lesson. Existing readers keep their earlier preferences. The menu language and the study language are independent.

- **Arabic** keeps the original reading experience. Choose English, Russian, both or hidden translations and any combination of Latin and Cyrillic readings.
- **English** pairs a familiar Arabic lyric with its English translation. For an original English track, the English lyric appears first. Explanations use Arabic. The **Phrases** tab collects the expressions in the lesson. The **Sounds** tab explains pronunciation for Arabic speakers.
- **Russian** uses the Russian translation in existing Arabic files. Original Russian tracks can supply their own reading guides and Arabic explanations. The amount of material depends on the package.

Use **Translated** to read both languages. Use the speaker button to hear English. For Russian, **Guided** adds an Arabic-script reading when available. To concentrate on the target text, choose **English only** or **Russian only**. **Listen** hides the text. **Recall** shows an Arabic prompt. Reveal a single line when ready. Each target remembers its reading mode.

The triangle plays the recorded track. The speaker reads one study line, pausing the recording. Speech uses an installed local voice with a matching language, or a spoken clip in the package. Choose **Included** in Settings if you prefer the bundled clips. Without either source the text remains available. The app does not send lyrics to a speech service.

To add study material to a previously imported song, import the updated collection. When the song identifier, original lines and translations match, confirm the lesson update to retain your recording and timing edits. If the reader offers to replace the recording instead, export your edits before accepting.


## iPhone

1. Open the Pages address in Safari. Tap Share, Add to Home Screen, then Open as Web App.
2. Launch from the new icon while connected. Use **Choose a ZIP file** or **Выбрать ZIP-файл** to import one or more original ZIP files from Files. Do not unzip them first.
3. Tap **Nawa** to switch songs. Check for **Available offline** or **Доступно офлайн** and test a fresh launch in airplane mode. Retain the original packages as backups. A new browser, a different origin, or cleared storage may require reimporting.
4. The center **Play** button plays the full song from the time shown. Tap or drag the progress bar to move. A paused track stays paused. If music was playing, it continues from the new position.
5. The cover menu opens timing edits and ZIP export. After edits, save a new ZIP to Files. Importing another package with the same id replaces its audio and timestamps after confirmation. Bookmarks and preferences stay on the device.

## Practicing a line

The **Song / Line** switch controls what happens when you tap a lyric. New installations start in Song mode. Existing installations keep their last selection.

- In **Song**, tap a lyric to play from its original timestamp and continue through the track.
- In **Line**, choose **1**, **3** or **∞** in the bottom player, then tap a lyric. The count is the total number of plays. Change it while listening to extend a practice session or finish after the current pass. Choosing **1** during a gap cancels the next repeat. The selection stays in effect for the next line.
- Beside the count, set **Pause between repeats** to **0**, **2**, **4** or **6** seconds. Changing it during a pause counts the time already spent waiting. The player and Settings share the same saved value.
- Switch to **Song** while a line is playing to continue from that exact point. If playback is stopped, press the center button to play the song from the displayed position. Tap the lyric itself to practice it again.

## Line calibration

Open **Settings → Playback → Line calibration** to adjust single lines and their repeats. Start and End both default to 100 milliseconds earlier, keeping the duration the same unless a clip reaches a track boundary. Drag the sliders or use the buttons for 10 millisecond steps. The fade at both edges defaults to 5 milliseconds.

**This song** opens with the settings for the current song. Changing any slider saves a separate set of values for that song on this device. **Use defaults** removes its override. **Defaults** changes the shared settings for all songs without an override. Your previous calibration remains the shared default.

Use the arrows to choose a line. **Original** plays the saved boundaries without fades. **Adjusted** previews the selected settings once. These controls leave full-song playback, highlighting, and exported timestamps unchanged.

Nawa cuts each practice clip locally in memory. While decoding, or if a recording is too large or cannot be decoded, playback uses a separate player that seeks to the adjusted times. The end may be less precise and fades are unavailable in that mode.

## One-time import

Choose one Nawa ZIP or a collection in Files. A collection is a single ZIP containing intact song ZIPs, optionally inside one folder. Use a maximum of 40 songs and 80 MiB total. The reader checks the whole collection before writing it to local storage, and asks before replacing an existing song.

**Paste iCloud link** tries a shared iCloud Drive file through Apple alone. It uses no credentials, proxy, or stored link. Apple may restrict cross-origin access, change how links work, or require sign-in. In that case, open the link in iCloud and select the downloaded ZIP in Files. Folder links require selecting the files. Private files do not need to be made public. The standalone HTML copy has local file import only.

## Adding a package

Use **Save song package** on a local example as a template. A package is a ZIP of root-level files. Store them uncompressed for widest compatibility. Deflated entries require browser support for deflate-raw. Maximum archive size is 80 MiB, MP3 size 75 MiB and each JSON file 2 MiB.

| File | Content |
| --- | --- |
| metadata.json | version 1, stable unique id, title in Arabic, name in Russian, artist, dialect, art (night or dunes), verified boolean, summary with ru and en, optional sounds keyed by Arabic letter with ru and en notes |
| lyrics.json | Ordered array of occurrences, each with key, ar, section (Russian heading or empty string), note (id or empty string), start and end in seconds |
| translations.json | One object per lyric key, with ru and en text |
| pronunciation.json | One object per lyric key, with cyr and lat readings |
| notes.json | One object per note id, with phrase, ru, en |
| audio.mp3 | Optional track, also attachable through the cover menu |

Packages may supply optional strings `nameEn`, `artistEn`, and `dialectEn` in metadata and `sectionEn` on each line. These override the supplied labels in the English interface. Standard Russian section and dialect labels are translated automatically. Other imported names stay as supplied when the package has no English alternative.

Use short ASCII letters, numbers, underscores and hyphens for identifiers. Give each new song a distinct id. Repeat keys to share wording, but keep a separate timing for each occurrence. Set both times to null for an unaligned line. Insert a new record in the local package to change recordings or dialects. The app expects up to 1000 non-overlapping lines.

### Additional study material and original tracks

An optional study.json contains one entry per study language. Each has an optional Arabic summary and a required entries map indexed by lyric key. Each entry may supply a target-language phrase, an Arabic explanation (ar) and a base64-encoded MP3 (voice, up to 300000 characters). Russian entries can also supply an Arabic-script reading (reading). The reader ignores older English reading hints and keeps them intact when exporting. The total study file must fit within 2 MiB. The reader skips unavailable aids. Fields containing text are rendered as text.

For version 2 use the same ZIP layout with the following fields. This is a minimal example for one untimed English line.

```json
{
  "metadata": {"version":2,"id":"my-lesson","source":"en","title":"A question","artist":"Example"},
  "lyrics": [{"key":"a","text":"Are we there yet?","section":"Verse","sectionAr":"المقطع","start":null,"end":null}],
  "translations": {"a":{"ar":"هل وصلنا؟"}},
  "study": {"en":{"entries":{"a":{"phrase":"yet","ar":"تأتي في آخر السؤال للاستفسار عمّا إذا كان الأمر قد حدث حتى الآن."}}}}
}
```

Save each top-level value in a separate file named after its key with a .json extension. Add audio.mp3 and times in seconds to enable synchronized playback. Use source ru and a ru study entry for Russian. Version 2 automatically selects the recorded language without changing your preference for other songs. The pronunciation and notes files are optional for this version. Optional localized metadata fields include nameAr, nameEn, artistEn and artistAr.

## Deployment and updates

Serve this directory at the root of a GitHub Pages project from the main branch. All paths are relative. Increment the cache version in sw.js with every release. Reopen online and close all old windows to allow a waiting worker to activate. The browser caches the app files, while the songs are stored in IndexedDB. No upload or background synchronization with iCloud is performed.

For local development run `python3 -m http.server 8080 --bind 127.0.0.1` from this folder. Use localhost for the service worker. Check imports, export and reimport, both reading scripts, spoken readings, recall, repeat playback and offline relaunch before each release.
