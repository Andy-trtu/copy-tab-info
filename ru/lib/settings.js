// Настройки по умолчанию и работа с chrome.storage.sync.

export const DEFAULTS = {
  // Что копировать
  preset: 'title_url',
  template: '{title}\n{url}',
  header: '',
  separator: 'blank',        // newline | blank | custom
  customSeparator: '\\n---\\n',
  decodeUrl: true,           // показывать кириллицу в адресе вместо %D0%9F...
  richHtml: false,           // дополнительно класть в буфер HTML-ссылки

  // Какие вкладки
  scope: 'current',          // current | highlighted | window | all
  skipInternal: false,       // пропускать служебные страницы (browser://, chrome:// ...)
  skipPinned: false,

  // Куда
  destination: 'clipboard',  // clipboard | file | both
  fileMode: 'new',           // new — новый файл каждый раз, append — накопительный файл
  fileName: 'links/links_{date}_{time}.txt',
  appendFileName: 'links/links.txt',
  saveAs: false,             // спрашивать, куда сохранить
  lineEnding: 'auto',        // auto | lf | crlf
  bom: false                 // UTF-8 BOM в начале файла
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
