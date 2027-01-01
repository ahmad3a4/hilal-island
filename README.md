<div align="center">

<img src="assets/icons/icon.png" width="104" alt="Hilal icon" />

# Hilal

**A Dynamic Island for Windows.**<br>
Your music, a volume mixer, a system monitor, your downloads, prayer times with the azan, and a verse or dhikr every few minutes, all in one small pill at the top of your screen.

[**Download for Windows**](https://github.com/ahmad3a4/hilal-island/releases/latest) &nbsp;·&nbsp; [العربية](README.ar.md)

<img src="docs/screenshots/hero.png" alt="Hilal showing a Quran verse, today's prayer times and the song that's playing" />

</div>

## What is Hilal?

Hilal (هلال, "crescent moon") sits at the top-center of your screen as a small black pill, like the Dynamic Island on the iPhone. It shows what matters right now: the next prayer, the song that's playing, a download in progress. Click it and it opens into a full panel.

It was made for Muslims who spend their day at a Windows PC. When the azan time comes, Hilal plays the azan and **pauses whatever music or video is playing**, so you never miss a prayer because your headphones were on.

<div align="center">
<img src="docs/screenshots/compact.png" width="420" alt="The island in its small form: next prayer, the song playing, two downloads with the music in a bubble" />
</div>

When nothing is happening, the island shows the next prayer. When a song plays it shows the song, and when you download something it shows the progress. If two things happen at once, the second one moves into a small bubble next to it.

## Features

### Prayer times and the azan

<img src="docs/screenshots/prayer.png" alt="Prayer times panel with a countdown to the next prayer and the Hijri date" />

- Today's six times with a live countdown to the next prayer, plus the Hijri date.
- 18 calculation methods (Egyptian, Umm al-Qura, Muslim World League, ISNA, Karachi, Dubai, Kuwait, Qatar, Turkey and more) and over 100 cities. You can also let Windows detect your location.
- Asr by the standard method or Hanafi, a Hijri date adjustment, and per-prayer fine-tuning to match your local mosque.
- A heads-up a few minutes before each prayer, with a countdown.
- **Ramadan mode:** in Ramadan the island counts down to iftar and to the end of suhoor, with a reminder before Fajr. It turns on by itself, and the Hijri date adjustment moves it if your country starts on another day.
- At prayer time Hilal plays the azan (four voices included, or use your own file, with a separate voice for Fajr if you like), **pauses Spotify, YouTube and any other media app**, and afterwards shows the du'a after the azan.
- For apps that can't be paused, such as some games and players, it can mute them until the azan ends.

<p>
<img src="docs/screenshots/prealert.png" width="49%" alt="A heads-up ten minutes before Asr" />
<img src="docs/screenshots/azan.png" width="49%" alt="The azan screen at Dhuhr" />
</p>

### Ayat and azkar

<img src="docs/screenshots/ayah.png" alt="A Quran verse shown on the island" />

- Every 5 minutes (or 1, 2, 10, 15, 30 or 60) the island shows a Quran verse, a dhikr or a du'a. **Hover over it and it stays** until you finish reading.
- 80 hand-picked verses about remembrance, du'a, patience and mercy, in the Uthmani script, copied verbatim from the [Tanzil project](https://tanzil.net).
- 34 authentic azkar and du'a with their sources, from Sahih al-Bukhari, Sahih Muslim, at-Tirmidhi, Abu Dawud and Ibn Majah.
- It stays quiet while you play or watch something in fullscreen, and you can pause it for an hour from the tray.
- The Azkar tab has a tasbih counter (33 / 33 / 34).

<img src="docs/screenshots/azkar.png" alt="The Azkar tab with a verse and the tasbih counter" />

### Music

<img src="docs/screenshots/music.png" alt="Music panel with album art, progress and controls" />

Works with any app that uses the Windows media controls, such as Spotify, YouTube and other sites in Chrome, Edge or Firefox, and Windows Media Player. You get the album art, the progress bar and play/pause/next/previous controls. The colors follow the album cover.

**Lyrics.** Press the lyrics button in the Music tab and the line being sung shows on the island, while the Music tab shows the whole song and follows it. Click a line to jump there, in players that allow it. Lyrics are off until you turn them on, because Hilal has to send the name of the song to a lyrics site to find them (see [Privacy](#privacy)). For songs on YouTube, also turn on Settings → *Music & calls* → More options → **Lyrics for browsers and other apps**. Not every song has lyrics, and some have them without times; then you scroll along yourself.

### Sound and brightness

<img src="docs/screenshots/sound.png" alt="The Sound tab: volume, monitor brightness and every app's volume with live levels" />

- **A volume mixer on the island.** The Sound tab has one line for everything you hear, one for each app that plays sound, and one for your screen's brightness. The bright part of a slider moves with the sound. Click an app's icon to mute it.
- **A nicer volume pop-up.** Press the volume keys and the island shows the new volume instead of the Windows pop-up. In fullscreen games and videos the keys work as usual.
- **Scroll on the island** to change the volume, or hold **Shift** while scrolling to change the brightness.
- Brightness works on laptop screens and on most external monitors (through DDC/CI, which some monitors have to switch on in their own menu).
- **Mute your microphone everywhere** with **Ctrl+Alt+K**, or any key combination you choose (Settings → Mic & devices → Change, then press your keys): Discord, games and browsers all go quiet at once. A red mic stays on the island while you're muted, also in the corner of fullscreen games, with a short tone when it changes.
- **Voice calls.** While you're in a call in Discord, Teams, Zoom, Slack, Webex, TeamSpeak or Mumble, a small circle next to the island shows the minutes, in a ring that fills up once a minute, and your song or lyrics stay where they are. Click the circle to mute your microphone, change how loud the call is, or have your music play quieter until the call ends. Settings → *Music & calls* turns it off. Calls in a browser, WhatsApp or Telegram aren't noticed.

<img src="docs/screenshots/volume.png" width="60%" alt="The volume and brightness pop-ups on the island" />

### System monitor

<img src="docs/screenshots/system.png" alt="The System tab: CPU, memory, GPU and network with a one-minute graph, and free space on each drive" />

- **CPU, memory, GPU and network at a glance**, each with a graph of the last minute. With an NVIDIA card you also see the GPU temperature and video memory.
- **Free space on every drive**, in red when a drive is almost full.
- Turn on Settings → App → **CPU and GPU on the island** to keep CPU use and GPU temperature next to whatever the island is showing.
- **FPS counter.** In fullscreen games, a small FPS counter appears in the corner you choose instead of the island. It reads Windows' own frame events, like Game Bar does, so nothing touches the game and it's safe with anti-cheat. Windows asks for an administrator's OK once (Settings → App → **Allow**), then you sign out and back in. Works with DirectX games.
- **Bluetooth battery.** When your headphones, controller or mouse connect, the island shows it with the battery level, and it warns you at 20% and 10%. The System tab lists your Bluetooth devices. PlayStation controllers show their battery over USB, or over Bluetooth while Steam is running.
- **Play time.** How long you played each game today and this week, with a 7-day chart in the System tab. It counts the games Windows knows (the same list Game Bar uses) and games in Steam, Epic and other game folders, while they're open in fullscreen. Videos and browsers never count.
- It only takes readings while you're looking (or while that readout is on), and never during fullscreen games. The island pet, if you choose one, looks at the CPU every 3 seconds.

### Downloads

<img src="docs/screenshots/downloads.png" alt="Downloads panel with two downloads in progress and one finished" />

- Paste a link, or **copy a link to a file anywhere** and Hilal offers to download it.
- Up to 16 connections per file, like a download accelerator. Downloads pause and resume, even after a restart.
- Downloads you start in Chrome, Edge or Firefox show up too, when they're saved to your Downloads folder.

<img src="docs/screenshots/clipboard.png" width="60%" alt="Hilal offering to download a copied link" />

### Settings

<img src="docs/screenshots/settings.png" alt="The settings panel" />

Everything is in the island itself (the gear icon), on eight short pages. What people change most comes first, the rest is under **More options**, and a line at the bottom explains the setting under your mouse: location and calculation method, azan voice, length and volume, which prayers have an azan, how often reminders appear, the download folder, the volume pop-up, the island's position, start with Windows, and more.

**Themes.** Under Settings → *Look*, pick a theme (Black, Graphite, Night blue, Emerald, Plum, Glass, Light, or Automatic to follow the light or dark mode of Windows) and a highlight color (gold, green, blue, purple, pink or orange). Glass lets you see what is behind the island, with a slider for how much.

**Island pet.** Under Settings → *Look* → **Island pet**, choose who lives on the island: **Mishmish** the orange cat, **Kiwi** the gray cat, **Fanak** the desert fox, **Qamar** the moon, **Dino** the dinosaur, **Batriq** the penguin or **Robo** the robot. It sleeps when nothing happens, wakes up when your mouse comes near, dances while music plays, and runs when your PC works hard, faster the harder it works. Rub it with your mouse and little hearts come out. It wears a headset while you're in a voice call, jumps for joy when a download is done (and is sad when one fails), and sleeps under a blanket late at night. Now and then it stretches, sneezes, yawns or meets a butterfly. It stays away from fullscreen games and videos, and stands still if Windows is set to show no animations.

<img src="docs/screenshots/pet.png" width="75%" alt="The seven island pets: some asleep, some awake, some dancing to a song, and the penguin sliding along while the CPU is busy" />

The interface is in English or Arabic (right to left). It follows the language of Windows; to choose one yourself, open Settings → *Look* → *Language · اللغة*. Prayer names, verses and azkar are always in Arabic.

## Install

1. Download **`Hilal-Setup-….exe`** from the [latest release](https://github.com/ahmad3a4/hilal-island/releases/latest). To update later, just install the new version over the old one; your settings stay.
2. Run it. The installer isn't code-signed yet, so Windows may show *"Windows protected your PC"*. Click **More info**, then **Run anyway**.
3. Pick English or Arabic and a folder. Hilal starts when the installer finishes.

Requires Windows 10 or 11, 64-bit. No admin rights needed.

## First steps

1. The first time, Hilal asks for your city: pick it from the list or press **Detect**. No azan sounds until you do. The calculation method is set from your city, and you can change both later in Settings (the **gear** icon).
2. Press **Test azan** to hear it, and choose a voice you like.
3. Right-click the tray icon (near the clock) and turn on **Start with Windows**.

| You want to | Do this |
|---|---|
| Open the panel | Click the island |
| Close it | Move the mouse away, or press Esc |
| Move it up or down | Drag the island. Settings → Look → More options → *Position* puts it back, and *Lock position* keeps it in place |
| Change the volume | Scroll on the island (hold Shift for brightness), or use the volume keys |
| Mute your microphone | Ctrl+Alt+K, or the tray icon |
| Change the volume of a call | Click the circle next to the island |
| See your keyboard language | Switch with Alt+Shift: the island shows ع العربية or EN English (and Caps Lock) |
| Pause the pop-ups for a while | Tray icon → *Pause reminders for 1 hour* |
| Stop the azan | The **إيقاف الأذان** button, or the tray icon |
| Hide the island | Tray icon → *Hide the island* |

## Privacy

Hilal works offline. It has no account, no ads, no analytics, and it sends nothing about you anywhere. Prayer times are calculated on your PC. The internet is used only for files you choose to download, and once a day to ask GitHub whether there is a new version, or the Microsoft Store if you got Hilal there (you can turn that off in Settings, and update from there with one click), and location detection uses Windows' own location service, which stays on your device. Your settings live in `%APPDATA%\Hilal`.

**If you turn on lyrics,** Hilal sends the names of the song, the artist and the album, and how long the song is, to [lrclib.net](https://lrclib.net), a free and open lyrics collection. Lyrics are off until you turn them on. Only known music apps are included; titles from browsers and other apps are sent only if you turn that on as well.

## Build from source

You need Windows, [Node.js](https://nodejs.org) 20 or newer and [Rust](https://rustup.rs). Visual Studio is *not* needed: if Rust's installer offers it, choose "Don't install the prerequisites".

```bash
git clone https://github.com/ahmad3a4/hilal-island.git
cd hilal-island
npm install      # also downloads Electron and builds the native helper
npm start        # run Hilal
npm run dist     # build the installer into dist/
npm run dist:store  # build the Microsoft Store package (needs store.json, see scripts/build-store.js)
```

Other scripts: `npm test` runs the offline tests (which azans sound, your settings file, the Arabic translation, the themes, updates, the downloader, the lyrics, the island pets and the native helper), `npm run test:prayer` compares the prayer times with the Aladhan API, `npm run test:downloads` checks the downloader against a local server that imitates difficult hosts, `npm run fetch:ayat` re-downloads the verses from Tanzil, and `scripts/screenshots.ps1` retakes the screenshots in this README.

## How it works

```
src/main/        Electron main process
  main.js          window, tray, the azan sequence, wiring
  prayer.js        prayer-time astronomy (matches Aladhan within a minute)
  scheduler.js     azan and heads-up timers, verse/dhikr rotation
  downloads.js     multi-connection downloader + browser download watcher
  settings.js      settings, saved in %APPDATA%\Hilal
src/renderer/    the island itself (HTML, CSS, JavaScript)
native/          HilalHelper, a small Rust program that reads and controls
                 Windows media sessions, the volume of each app and the screen
                 brightness, reads the GPU and network, and detects fullscreen apps
assets/          fonts, azan recordings, verses, azkar, icon
```

The texts of the interface are written in English inside `tr('…')`, and their Arabic is in `src/shared/i18n.js`. `npm run test:language` lists the ones that have no translation yet.

The themes are at the top of `src/renderer/styles.css`, and their names in `src/shared/themes.js`. `npm run test:theme` checks that every text is readable in every theme and color.

The native helper is a single small file with nothing to install next to it. `npm run build:helper` builds it; the first time, Rust also downloads the toolchain it needs.

## Troubleshooting

- **The music didn't pause at azan time.** That app doesn't support the Windows media controls. Turn on *Mute other apps too* in Settings → Azan → More options.
- **The times differ from my mosque by a minute or two.** Use Settings → Prayer times → More options → *Fine-tune times*.
- **Detect doesn't find my location.** Turn on *Settings → Privacy & security → Location* in Windows, including *Let desktop apps access your location*, or just pick your city.
- **There's no Brightness slider in the Sound tab.** Your monitor doesn't answer brightness requests. Turn on *DDC/CI* in the monitor's own on-screen menu, then restart Hilal.
- **The island didn't react to a click.** `%APPDATA%\Hilal\activity.log` records what the island did (fullscreen apps, hiding and showing, clicks). Attach it to an issue.
- **Something else.** Errors are written to `%APPDATA%\Hilal\error.log`. Please [open an issue](https://github.com/ahmad3a4/hilal-island/issues) and attach it.

## Credits

- **Quran text:** [Tanzil Project](https://tanzil.net), Uthmani text, used verbatim under its terms (the notice is inside `assets/data/ayat.json`).
- **Lyrics:** [LRCLIB](https://lrclib.net), if you turn them on.
- **Azkar and du'a:** from the authentic Sunnah collections. The source is shown under each one.
- **Windows APIs in Rust:** [windows-rs](https://github.com/microsoft/windows-rs) by Microsoft, MIT or Apache 2.0 license.
- **Fonts:** [Amiri Quran](https://github.com/aliftype/amiri) and [IBM Plex Sans Arabic](https://github.com/IBM/plex), SIL Open Font License.
- **Azan recordings:** Abdullah Al-Zaili (Al-Furqan Mosque, Jeddah), and three from Wikimedia Commons, CC0 and CC BY-SA 4.0. See [`assets/audio/CREDITS.md`](assets/audio/CREDITS.md).
- **Prayer-time math:** the standard astronomical formulas, as used by PrayTimes.org and the Adhan libraries.

## License

The code is released under the [MIT License](LICENSE). The bundled content (Quran text, fonts, recordings) keeps its own license, listed above and in `LICENSE`.

<div align="center">
<sub>Made with care for everyone who wants to remember Allah while they work.</sub>
</div>
