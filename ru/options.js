import { DEFAULTS, loadSettings, saveSettings, resetSettings } from './lib/settings.js';
import { PRESETS, PLACEHOLDERS, buildOutput, buildFileName, filterTabs } from './lib/format.js';

const $ = (sel) => document.querySelector(sel);
const fields = () => document.querySelectorAll('input[name], select[name], textarea[name]');

let settings = { ...DEFAULTS };
let os = 'linux';

// ---------- Инициализация ----------

init();

async function init() {
  ({ os } = await chrome.runtime.getPlatformInfo());
  $('#osLabel').textContent = os === 'win' ? '(сейчас Windows → CRLF)' : '(сейчас LF)';

  const presetSelect = $('#preset');
  for (const p of PRESETS) presetSelect.add(new Option(p.label, p.id));

  const chips = $('#chips');
  for (const [ph, desc] of PLACEHOLDERS) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'chip';
    b.textContent = ph;
    b.title = desc;
    b.addEventListener('click', () => insertIntoTemplate(ph));
    chips.append(b);
  }

  settings = await loadSettings();
  fillForm(settings);
  refreshVisibility();
  refreshPreview();
  refreshLogInfo();
  refreshShortcut();

  document.addEventListener('input', onFieldChange);
  document.addEventListener('change', onFieldChange);

  $('#reset').addEventListener('click', onReset);
  $('#clearLog').addEventListener('click', () => chrome.storage.local.remove('appendLog'));
  $('#copyPreview').addEventListener('click', onCopyPreview);
  $('#editShortcut').addEventListener('click', () => chrome.tabs.create({ url: 'chrome://extensions/shortcuts' }));

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && changes.appendLog) refreshLogInfo();
  });
  chrome.tabs.onUpdated.addListener(debounce(refreshPreview, 300));
  chrome.tabs.onRemoved.addListener(debounce(refreshPreview, 300));
  chrome.tabs.onHighlighted.addListener(debounce(refreshPreview, 300));
}

function fillForm(s) {
  for (const el of fields()) {
    const v = s[el.name];
    if (el.type === 'checkbox') el.checked = !!v;
    else if (el.type === 'radio') el.checked = el.value === v;
    else el.value = v ?? '';
  }
}

// ---------- Изменения ----------

const saveDebounced = debounce(async (patch) => {
  await saveSettings(patch);
  const badge = $('#saved');
  badge.textContent = 'Сохранено ✓';
  badge.classList.add('show');
  clearTimeout(badge._t);
  badge._t = setTimeout(() => badge.classList.remove('show'), 1200);
}, 250);

let pending = {};

function onFieldChange(e) {
  const el = e.target;
  if (!el.name || !(el.name in DEFAULTS)) return;
  if (el.type === 'radio' && !el.checked) return;

  const value = el.type === 'checkbox' ? el.checked : el.value;
  if (settings[el.name] === value) return;
  settings[el.name] = value;
  pending[el.name] = value;

  if (el.name === 'preset') {
    const p = PRESETS.find((x) => x.id === value);
    if (p?.template != null) {
      settings.template = pending.template = p.template;
      $('#template').value = p.template;
    }
  } else if (el.name === 'template') {
    // Если шаблон отредактирован вручную — переключаемся на «Свой шаблон».
    const match = PRESETS.find((x) => x.template === value);
    const preset = match ? match.id : 'custom';
    if (preset !== settings.preset) {
      settings.preset = pending.preset = preset;
      $('#preset').value = preset;
    }
  }

  const patch = pending;
  pending = {};
  saveDebounced(patch);
  refreshVisibility();
  refreshPreview();
}

// debounce с накоплением: несколько быстрых изменений сохраняются одним вызовом
function debounce(fn, ms) {
  let t, acc = null;
  return (arg) => {
    if (arg && typeof arg === 'object' && !(arg instanceof Event)) acc = { ...(acc || {}), ...arg };
    clearTimeout(t);
    t = setTimeout(() => { const a = acc; acc = null; fn(a); }, ms);
  };
}

function insertIntoTemplate(text) {
  const ta = $('#template');
  const start = ta.selectionStart ?? ta.value.length;
  const end = ta.selectionEnd ?? ta.value.length;
  ta.setRangeText(text, start, end, 'end');
  ta.focus();
  ta.dispatchEvent(new Event('input', { bubbles: true }));
}

async function onReset() {
  if (!confirm('Вернуть все настройки по умолчанию?')) return;
  await resetSettings();
  settings = { ...DEFAULTS };
  fillForm(settings);
  refreshVisibility();
  refreshPreview();
}

// ---------- Видимость блоков ----------

function refreshVisibility() {
  const toFile = settings.destination !== 'clipboard';
  const append = settings.fileMode === 'append';
  $('#fileOptions').classList.toggle('hidden', !toFile);
  $('#fileNameField').classList.toggle('hidden', append);
  $('#saveAsField').classList.toggle('hidden', append);
  $('#appendField').classList.toggle('hidden', !append);
  $('#customSeparator').classList.toggle('hidden', settings.separator !== 'custom');
}

// ---------- Предпросмотр на реальных вкладках ----------

async function previewTabs() {
  const self = await chrome.tabs.getCurrent();
  const win = self?.windowId;
  const notSelf = (t) => t.id !== self?.id;

  switch (settings.scope) {
    case 'highlighted': {
      const hl = (await chrome.tabs.query({ windowId: win, highlighted: true })).filter(notSelf);
      return hl.length ? hl : lastUsedTab(win, notSelf);
    }
    case 'window': return chrome.tabs.query({ windowId: win });
    case 'all': return (await chrome.tabs.query({})).sort((a, b) => a.windowId - b.windowId || a.index - b.index);
    default: return lastUsedTab(win, notSelf);
  }
}

// Для «текущей вкладки» показываем последнюю открытую до страницы настроек.
async function lastUsedTab(win, notSelf) {
  const tabs = (await chrome.tabs.query({ windowId: win })).filter(notSelf);
  tabs.sort((a, b) => (b.lastAccessed || 0) - (a.lastAccessed || 0));
  return tabs.slice(0, 1);
}

let lastPreviewText = '';

async function refreshPreview() {
  const now = new Date();
  const tabs = filterTabs(await previewTabs(), settings);
  const out = buildOutput(tabs, settings, { now, os });
  lastPreviewText = out.text;

  $('#preview').textContent = out.text || '(нет подходящих вкладок)';
  $('#previewInfo').textContent = `— ${out.count} вкл.`;

  const fp = $('#filePreview');
  if (settings.destination === 'clipboard') {
    fp.textContent = '';
  } else {
    const pattern = settings.fileMode === 'append' ? settings.appendFileName : settings.fileName;
    fp.textContent = 'Файл: Загрузки/' + buildFileName(pattern, tabs, now);
  }
}

async function onCopyPreview() {
  const btn = $('#copyPreview');
  try {
    await navigator.clipboard.writeText(lastPreviewText);
    btn.textContent = 'Скопировано ✓';
  } catch (e) {
    btn.textContent = 'Ошибка: ' + e.message;
  }
  setTimeout(() => { btn.textContent = 'Скопировать это'; }, 1500);
}

// ---------- Накопительный файл и горячая клавиша ----------

async function refreshLogInfo() {
  const { appendLog = '' } = await chrome.storage.local.get('appendLog');
  const kb = new Blob([appendLog]).size / 1024;
  $('#logInfo').textContent = appendLog
    ? `Накоплено: ${appendLog.split('\n').length} строк, ${kb < 1 ? '<1' : kb.toFixed(0)} КБ`
    : 'Накопленный список пуст';
}

async function refreshShortcut() {
  const cmds = await chrome.commands.getAll();
  const cmd = cmds.find((c) => c.name === '_execute_action');
  $('#shortcut').textContent = cmd?.shortcut || 'не задана';
}
