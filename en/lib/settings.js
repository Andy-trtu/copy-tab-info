// Default settings and chrome.storage.sync helpers.

export const DEFAULTS = {
  // What to copy
  preset: 'title_url',
  template: '{title}\n{url}',
  header: '',
  separator: 'blank',        // newline | blank | custom
  customSeparator: '\\n---\\n',
  decodeUrl: true,           // show readable Cyrillic/UTF-8 characters in URLs instead of %D0%9F...
  richHtml: false,           // also copy HTML links to clipboard

  // Which tabs
  scope: 'current',          // current | highlighted | window | all
  skipInternal: false,       // skip internal pages (browser://, chrome:// ...)
  skipPinned: false,

  // Destination
  destination: 'clipboard',  // clipboard | file | both
  fileMode: 'new',           // new — a new file each time, append — cumulative log file
  fileName: 'links/links_{date}_{time}.txt',
  appendFileName: 'links/links.txt',
  saveAs: false,             // ask where to save each time
  lineEnding: 'auto',        // auto | lf | crlf
  bom: false                 // UTF-8 BOM at the beginning of the file
};

export async function loadSettings() {
  const stored = await chrome.storage.sync.get(DEFAULTS);
  return { ...DEFAULTS, ...stored };
}

export function saveSettings(patch) {
  return chrome.storage.sync.set(patch);
}

export function resetSettings() {
  return chrome.storage.sync.clear();
}
