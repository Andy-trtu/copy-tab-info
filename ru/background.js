import { loadSettings } from './lib/settings.js';
import { buildOutput, buildFileName, filterTabs, isInternalUrl, mimeForFile, applyLineEnding } from './lib/format.js';

const DEFAULT_TITLE = 'Копировать адрес и заголовок\nПКМ — настройки';
const APPEND_LOG_KEY = 'appendLog';

// ---------- Меню по правому клику на кнопке ----------

chrome.runtime.onInstalled.addListener(async ({ reason }) => {
  await chrome.contextMenus.removeAll();
  const items = [
    { id: 'options', title: '⚙ Настройки…' },
    { id: 'sep1', type: 'separator' },
    { id: 'copy-current', title: 'Копировать текущую вкладку' },
    { id: 'copy-window', title: 'Копировать все вкладки окна' },
    { id: 'file-window', title: 'Сохранить все вкладки окна в файл' }
  ];
  for (const item of items) chrome.contextMenus.create({ ...item, contexts: ['action'] });

  if (reason === 'install') chrome.runtime.openOptionsPage();
});

chrome.contextMenus.onClicked.addListener((info, tab) => {
  switch (info.menuItemId) {
    case 'options': return chrome.runtime.openOptionsPage();
    case 'copy-current': return run(tab, { scope: 'current', destination: 'clipboard' });
    case 'copy-window': return run(tab, { scope: 'window', destination: 'clipboard' });
    case 'file-window': return run(tab, { scope: 'window', destination: 'file' });
  }
});

// ---------- Левый клик и горячая клавиша ----------

chrome.action.onClicked.addListener((tab) => run(tab));

async function run(tab, overrides = {}) {
  try {
    const s = { ...(await loadSettings()), ...overrides };
    const { os } = await chrome.runtime.getPlatformInfo();
    const tabs = filterTabs(await getTabs(tab, s.scope), s);
    if (!tabs.length) return flash('0', '#d93025', 'Нет подходящих вкладок', 4000);

    const now = new Date();
    const out = buildOutput(tabs, s, { now, os });

    if (s.destination === 'clipboard' || s.destination === 'both') {
      await copyToClipboard(out.text, s.richHtml ? out.html : '', tab);
    }
    if (s.destination === 'file' || s.destination === 'both') {
      await saveToFile(tabs, s, os, now);
    }

    const where = s.destination === 'clipboard' ? 'Скопировано' : s.destination === 'file' ? 'Сохранено в файл' : 'Скопировано и сохранено';
    flash(out.count > 1 ? String(out.count) : '✓', '#188038', `${where}: ${out.count} вкл.`);
  } catch (e) {
    console.error(e);
    flash('!', '#d93025', 'Ошибка: ' + (e?.message || e), 8000);
  }
}

async function getTabs(tab, scope) {
  switch (scope) {
    case 'highlighted': return chrome.tabs.query({ highlighted: true, windowId: tab.windowId });
    case 'window': return chrome.tabs.query({ windowId: tab.windowId });
    case 'all': {
      const all = await chrome.tabs.query({});
      return all.sort((a, b) => a.windowId - b.windowId || a.index - b.index);
    }
    default: return [tab];
  }
}

// ---------- Буфер обмена ----------
// В MV3 у фонового service worker нет DOM, поэтому копируем через offscreen-документ.
// Если offscreen недоступен (старая сборка браузера) — через скрипт во вкладке.

async function copyToClipboard(text, html, tab) {
  try {
    await copyViaOffscreen(text, html);
  } catch (offscreenError) {
    if (!tab?.id || isInternalUrl(tab.url)) throw offscreenError;
    await copyViaTab(tab.id, text, html);
  }
}

let creatingOffscreen = null;

async function ensureOffscreen() {
  if (!chrome.offscreen) throw new Error('offscreen API недоступен');
  if (chrome.runtime.getContexts) {
    const ctx = await chrome.runtime.getContexts({ contextTypes: ['OFFSCREEN_DOCUMENT'] });
    if (ctx.length) return;
  }
  creatingOffscreen ??= chrome.offscreen
    .createDocument({ url: 'offscreen.html', reasons: ['CLIPBOARD'], justification: 'Копирование ссылок в буфер обмена' })
    .catch((e) => { if (!/single offscreen/i.test(String(e?.message))) throw e; })
    .finally(() => { creatingOffscreen = null; });
  await creatingOffscreen;
}

async function copyViaOffscreen(text, html) {
  await ensureOffscreen();
  const res = await chrome.runtime.sendMessage({ target: 'offscreen', type: 'copy', text, html });
  if (!res?.ok) throw new Error(res?.error || 'не удалось скопировать');
}

async function copyViaTab(tabId, text, html) {
  const [{ result } = {}] = await chrome.scripting.executeScript({
    target: { tabId },
    args: [text, html],
    func: (text, html) => {
      const onCopy = (e) => {
        e.clipboardData.setData('text/plain', text);
        if (html) e.clipboardData.setData('text/html', html);
        e.preventDefault();
      };
      document.addEventListener('copy', onCopy, true);
      const ok = document.execCommand('copy');
      document.removeEventListener('copy', onCopy, true);
      return ok;
    }
  });
  if (!result) throw new Error('не удалось скопировать');
}

// ---------- Сохранение в файл ----------
// Файл пишется через chrome.downloads в папку «Загрузки» (или куда укажете при saveAs).
// Режим «накопительный файл»: история хранится в расширении, файл каждый раз перезаписывается целиком.

async function saveToFile(tabs, s, os, now) {
  if (s.fileMode === 'append') {
    const entry = buildOutput(tabs, { ...s, lineEnding: 'lf' }, { now, os }).text;
    const { [APPEND_LOG_KEY]: prev = '' } = await chrome.storage.local.get(APPEND_LOG_KEY);
    const log = prev ? prev + '\n\n' + entry : entry;
    await chrome.storage.local.set({ [APPEND_LOG_KEY]: log });
    const name = buildFileName(s.appendFileName, tabs, now);
    return download(name, applyLineEnding(log, s, os), s.bom, false, 'overwrite');
  }
  const name = buildFileName(s.fileName, tabs, now);
  const text = buildOutput(tabs, s, { now, os }).text;
  return download(name, text, s.bom, s.saveAs, 'uniquify');
}

async function download(filename, text, bom, saveAs, conflictAction) {
  const content = (bom ? '﻿' : '') + text;
  const url = `data:${mimeForFile(filename)};charset=utf-8;base64,${utf8ToBase64(content)}`;
  const id = await chrome.downloads.download({ url, filename, saveAs, conflictAction });
  if (id === undefined) throw new Error(chrome.runtime.lastError?.message || 'загрузка отменена');
  return id;
}

function utf8ToBase64(str) {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  }
  return btoa(bin);
}

// ---------- Индикация на кнопке ----------

let flashTimer;

async function flash(text, color, title, ms = 2000) {
  clearTimeout(flashTimer);
  await chrome.action.setBadgeBackgroundColor({ color });
  chrome.action.setBadgeTextColor?.({ color: '#ffffff' });
  await chrome.action.setBadgeText({ text });
  await chrome.action.setTitle({ title });
  flashTimer = setTimeout(() => {
    chrome.action.setBadgeText({ text: '' });
    chrome.action.setTitle({ title: DEFAULT_TITLE });
  }, ms);
}
