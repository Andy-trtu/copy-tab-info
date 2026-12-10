[English](README.md) | [Русский](README.ru.md)

# Copy Page Title & URL

A lightweight, zero-dependency browser extension for Chromium-based browsers (Chrome, Yandex Browser, Edge, Opera, Vivaldi) on Windows and Linux.

* **Left-click** the toolbar icon — copies the title and URL of the current page (or multiple tabs) to the clipboard and/or saves them to a file.
* **Right-click** — opens a context menu with **⚙ Settings…** and quick actions (copy current tab, copy all window tabs, save all window tabs to a file).
* **Hotkey** — `Alt+Shift+C` (customizable at `chrome://extensions/shortcuts`).

After clicking, a status badge briefly appears on the icon: `✓` (done), a number (count of processed tabs), or `!` (error — hover over the icon to see details).

## Installation (Local / Developer Mode)

1. Go to the **[Latest Release](../../releases/latest)** page and download the archive for your preferred language:
   * `copy-tab-info-v1.0.0-en.zip` — English interface
   * `copy-tab-info-v1.0.0-ru.zip` — Russian interface
2. Extract the archive into a permanent folder (e.g., `C:\Programs\copy-tab-info` or `~/.local/share/copy-tab-info`). **Do not delete this folder** after installation — the browser loads the extension directly from it.
3. Open the extensions page in your browser:
   * Chrome / Chromium / Vivaldi / Opera: `chrome://extensions`
   * Microsoft Edge: `edge://extensions`
   * Yandex Browser: `browser://extensions`
4. Enable **Developer mode** in the top-right corner.
5. Click **Load unpacked** and select the extracted folder containing `manifest.json`.
6. Pin the extension icon to your toolbar via the puzzle piece menu.

### Updating
Download the new archive from **[Releases](../../releases/latest)**, overwrite the files in your folder, and click the **Reload** icon (circular arrow) on the extension card. All your settings will be preserved.

## Features & Settings

### What to Copy
* **Built-in Presets:** Title + URL (two lines or single line), URL only, Title only, Markdown link, Markdown list, HTML link, Tab-separated values (pastes cleanly into two columns in Excel), and CSV.
* **Custom Templates:** Build your own format using placeholders: `{title}`, `{url}`, `{host}`, `{n}` (index), `{count}` (total), `{date}`, `{time}`, `\n` (newline), `\t` (tab). Append `_md`, `_html`, or `_csv` to `{title}` or `{url}` for automatic escaping (e.g., `{title_md}`).
* **Separators & Headers:** Custom tab separators and optional list headers (e.g., `Tabs {date} {time}`).
* **Readable Cyrillic URLs:** Decodes percent-encoded Cyrillic paths (`.../wiki/Москва` instead of `.../wiki/%D0%9C%D0%BE...`) while keeping special characters like `%20` intact so links remain valid.
* **Rich HTML Clipboard:** Optionally copies clickable HTML links alongside plain text for seamless pasting into Word, Google Docs, or email clients.

### Tab Scope
* Current tab, highlighted (selected via `Ctrl`/`Shift` + click) tabs, all tabs in the current window, or all tabs across all windows.
* Option to skip internal browser pages (`chrome://`, `browser://`, extension pages) and pinned tabs.

### Destination & File Saving
* Save to **Clipboard**, **File**, or **Both**.
* Files are saved to your browser's `Downloads` folder (supports subfolders like `links/links_{date}_{time}.txt`) or via a "Save As" prompt.
* **Append Mode:** Appends new entries to a single cumulative file. Since browsers restrict extensions from modifying existing disk files directly, the log is stored inside the extension and rewritten cleanly on each action.
* **Line Endings & Encoding:** Auto-detects OS (`CRLF` on Windows, `LF` on Linux) or allows manual selection. Supports `UTF-8 BOM` for legacy Windows apps like Excel.

*The Settings page includes a live preview powered by your currently open tabs.*

## Browser Limitations

* Right-clicking an extension icon always opens the native browser context menu, so **⚙ Settings…** is placed at the very top for quick access.
* Copying on restricted internal pages (`chrome://...`, Web Store) works via the Manifest V3 Offscreen API. On very old Chromium builds without Offscreen support, copying on internal pages will show a `!` badge.
* When saving to a file, the browser displays its standard download notification.

## Project Structure

```text
manifest.json       Extension manifest (Manifest V3)
background.js       Service worker: clicks, context menu, clipboard, file downloads
offscreen.html/js   Offscreen document for MV3 DOM clipboard access
options.html/css/js Settings UI and live tab preview
lib/format.js       Template engine, escaping, and filename formatting
lib/settings.js     Default configuration and storage helpers
icons/              Extension icons (16, 32, 48, 128 px)
```

## License

MIT License.
