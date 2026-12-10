// Формирование текста из списка вкладок. Используется фоновым скриптом и страницей настроек.
// Модуль не обращается к chrome.*, поэтому его можно тестировать в обычной странице.

export const PRESETS = [
  { id: 'title_url',     label: 'Заголовок, ниже адрес',            template: '{title}\n{url}' },
  { id: 'url_title',     label: 'Адрес, ниже заголовок',            template: '{url}\n{title}' },
  { id: 'title_dash',    label: 'Заголовок — адрес (одна строка)',  template: '{title} — {url}' },
  { id: 'url_only',      label: 'Только адрес',                     template: '{url}' },
  { id: 'title_only',    label: 'Только заголовок',                 template: '{title}' },
  { id: 'markdown',      label: 'Markdown: [заголовок](адрес)',     template: '[{title_md}]({url_md})' },
  { id: 'markdown_list', label: 'Markdown-список',                  template: '- [{title_md}]({url_md})' },
  { id: 'html',          label: 'HTML: <a href>',                   template: '<a href="{url_html}">{title_html}</a>' },
  { id: 'tsv',           label: 'Таблица (TAB): заголовок ⇥ адрес', template: '{title}\\t{url}' },
  { id: 'csv',           label: 'CSV: "заголовок";"адрес"',         template: '{title_csv};{url_csv}' },
  { id: 'custom',        label: 'Свой шаблон',                      template: null }
];

export const PLACEHOLDERS = [
  ['{title}', 'заголовок страницы'],
  ['{url}', 'адрес страницы'],
  ['{host}', 'домен (example.com)'],
  ['{n}', 'номер вкладки в списке'],
  ['{count}', 'сколько всего вкладок'],
  ['{date}', 'дата ГГГГ-ММ-ДД'],
  ['{time}', 'время ЧЧ:ММ:СС'],
  ['\\n', 'перевод строки'],
  ['\\t', 'табуляция']
];

const SEPARATORS = { newline: '\n', blank: '\n\n' };

const PLACEHOLDER_RE = /\{([a-z]+)(?:_(md|html|csv))?\}/g;

// \n и \t в шаблоне — перевод строки и табуляция.
export function unescapeTemplate(s) {
  return String(s ?? '').replace(/\\(n|t|\\)/g, (_, c) => (c === 'n' ? '\n' : c === 't' ? '\t' : '\\'));
}

const ESCAPERS = {
  md: (v, name) => (name === 'url'
    ? v.replace(/[ ()<>]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase().padStart(2, '0'))
    : v.replace(/([\\[\]])/g, '\\$1')),
  html: (v) => escapeHtml(v),
  csv: (v) => '"' + v.replace(/"/g, '""') + '"'
};

export function escapeHtml(v) {
  return String(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export function fillTemplate(template, vars) {
  return template.replace(PLACEHOLDER_RE, (match, name, esc) => {
    if (!(name in vars)) return match;
    const value = String(vars[name]);
    return esc ? ESCAPERS[esc](value, name) : value;
  });
}

// Раскодирует только многобайтовые UTF-8 последовательности (кириллица и т.п.),
// а %20, %2F, %3F и прочие служебные символы оставляет как есть, чтобы ссылка не сломалась.
export function decodeReadableUrl(url) {
  return url.replace(/(?:%[89a-f][0-9a-f])+/gi, (seq) => {
    try { return decodeURIComponent(seq); } catch { return seq; }
  });
}

export function isInternalUrl(url) {
  return !/^(https?|ftp|file):/i.test(url || '');
}

function pad(n) { return String(n).padStart(2, '0'); }

export function dateVars(now) {
  return {
    date: `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`,
    time: `${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`
  };
}

function hostOf(url) {
  try { return new URL(url).hostname; } catch { return ''; }
}

export function filterTabs(tabs, s) {
  return tabs.filter((t) => !(s.skipInternal && isInternalUrl(t.url)) && !(s.skipPinned && t.pinned));
}

export function resolveSeparator(s) {
  return s.separator === 'custom' ? unescapeTemplate(s.customSeparator) : (SEPARATORS[s.separator] ?? '\n');
}

export function eol(s, os) {
  if (s.lineEnding === 'crlf') return '\r\n';
  if (s.lineEnding === 'lf') return '\n';
  return os === 'win' ? '\r\n' : '\n';
}

export function applyLineEnding(text, s, os) {
  const nl = eol(s, os);
  return text.replace(/\r?\n/g, nl);
}

// tabs: [{title, url, pinned}] → { text, html, count }
export function buildOutput(tabs, s, { now = new Date(), os = 'linux' } = {}) {
  const template = unescapeTemplate(s.template);
  const common = { count: tabs.length, ...dateVars(now) };

  const items = tabs.map((t, i) => {
    const rawUrl = t.url || t.pendingUrl || '';
    const url = s.decodeUrl ? decodeReadableUrl(rawUrl) : rawUrl;
    const title = (t.title || '').trim() || url;
    return { title, url, host: hostOf(rawUrl), n: i + 1, ...common };
  });

  let text = items.map((v) => fillTemplate(template, v)).join(resolveSeparator(s));
  if (s.header && items.length > 1) {
    text = fillTemplate(unescapeTemplate(s.header), common) + '\n' + text;
  }

  const html = items
    .map((v) => `<a href="${escapeHtml(v.url)}">${escapeHtml(v.title)}</a>`)
    .join('<br>\n');

  return { text: applyLineEnding(text, s, os), html, count: items.length };
}

// Расширения, которые оставляем как есть; иначе дописываем .txt (чтобы «ya.ru» не стал файлом без типа).
const TEXT_EXT_RE = /\.(txt|text|md|markdown|html?|csv|tsv|json|log|xml|adoc|rst)$/i;

// Имя файла: подставляет {date} {time} {host} {title} {count}, убирает запрещённые
// в Windows/Linux символы. Подпапки через "/" разрешены (внутри папки «Загрузки»).
export function buildFileName(pattern, tabs, now = new Date()) {
  const first = tabs[0] || {};
  const vars = {
    ...dateVars(now),
    count: tabs.length,
    host: hostOf(first.url || ''),
    title: (first.title || '').slice(0, 80)
  };
  const filled = fillTemplate(String(pattern || ''), vars);
  const parts = filled
    .replace(/\\/g, '/')
    .split('/')
    .map((p) => p.replace(/[<>:"|?*\u0000-\u001f]/g, '-').replace(/\s+/g, ' ').trim().replace(/^[.\s]+|[.\s]+$/g, ''))
    .filter((p) => p && p !== '..');
  if (!parts.length) return 'links.txt';
  const name = parts.join('/');
  return TEXT_EXT_RE.test(name) ? name : name + '.txt';
}

export function mimeForFile(name) {
  const ext = (name.match(/\.([a-z0-9]+)$/i) || [])[1]?.toLowerCase();
  return { html: 'text/html', htm: 'text/html', csv: 'text/csv', md: 'text/markdown' }[ext] || 'text/plain';
}
