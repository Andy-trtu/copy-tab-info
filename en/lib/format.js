// Text formatting from tab list. Used by background script and options page.
export const PRESETS = [
{ id: 'title_url',     label: 'Title, URL below',                template: '{title}\n{url}' },
{ id: 'url_title',     label: 'URL, Title below',                template: '{url}\n{title}' },
{ id: 'title_dash',    label: 'Title — URL (single line)',       template: '{title} — {url}' },
{ id: 'url_only',      label: 'URL only',                        template: '{url}' },
{ id: 'title_only',    label: 'Title only',                      template: '{title}' },
{ id: 'markdown',      label: 'Markdown: title',          template: '{title_md}' },
{ id: 'markdown_list', label: 'Markdown list',                   template: '- {title_md}' },
{ id: 'html',          label: 'HTML: ',                  template: '{title_html}' },
{ id: 'tsv',           label: 'Table (TAB): title ⇥ url',        template: '{title}\t{url}' },
{ id: 'csv',           label: 'CSV: "title";"url"',              template: '{title_csv};{url_csv}' },
{ id: 'custom',        label: 'Custom template',                 template: null }
];
export const PLACEHOLDERS = [
['{title}', 'page title'],
['{url}', 'page URL'],
['{host}', 'domain (example.com)'],
['{n}', 'tab index in list'],
['{count}', 'total tab count'],
['{date}', 'date YYYY-MM-DD'],
['{time}', 'time HH:MM:SS'],
['\n', 'new line'],
['\t', 'tab character']
];
const SEPARATORS = { newline: '\n', blank: '\n\n' };
const PLACEHOLDER_RE = /{([a-z]+)(?:_(md|html|csv))?}/g;
export function unescapeTemplate(s) {
return String(s ?? '').replace(/\(n\vert{}t\vert{}\)/g, (_, c) => (c === 'n' ? '\n' : c === 't' ? '\t' : '\'));
}
const ESCAPERS = {
md: (v, name) => (name === 'url'
? v.replace(/[ ()<>]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase().padStart(2, '0'))
: v.replace(/([\[]])/g, '$1')),
html: (v) => escapeHtml(v),
csv: (v) => '"' + v.replace(/"/g, '""') + '"'
};
export function escapeHtml(v) {
return String(v).replace(/[&<>"']/g, (c) => ({ '&': '&', '<': '<', '>': '>', '"': '"', "'": ''' }[c]));
}
export function fillTemplate(template, vars) {
return template.replace(PLACEHOLDER_RE, (match, name, esc) => {
if (!(name in vars)) return match;
const value = String(vars[name]);
return esc ? ESCAPERS[esc](value, name) : value;
});
}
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
date: ${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())},
time: ${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}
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
if (s.lineEnding === 'crlf') return '\r\n'; if (s.lineEnding === 'lf') return '\n'; return os === 'win' ? '\r\n' : '\n';
}
export function applyLineEnding(text, s, os) {
const nl = eol(s, os);
return text.replace(/\r?\n/g, nl);
}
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
.map((v) => <a href="${escapeHtml(v.url)}">${escapeHtml(v.title)}</a>)
.join('
\n');
return { text: applyLineEnding(text, s, os), html, count: items.length };
}
const TEXT_EXT_RE = /.(txt|text|md|markdown|html?|csv|tsv|json|log|xml|adoc|rst)$/i;
export function buildFileName(pattern, tabs, now = new Date()) {
const first = tabs || {};
const vars = {
...dateVars(now),
count: tabs.length,
host: hostOf(first.url || ''),
title: (first.title || '').slice(0, 80)
};
const filled = fillTemplate(String(pattern || ''), vars);
const parts = filled
.replace(/\/g, '/')
.split('/')
.map((p) => p.replace(/[<>:"|?*\u0000-\u001f]/g, '-').replace(/\s+/g, ' ').trim().replace(/^[.\s]+|[.\s]+$/g, ''))
.filter((p) => p && p !== '..');
if (!parts.length) return 'links.txt';
const name = parts.join('/');
return TEXT_EXT_RE.test(name) ? name : name + '.txt';
}
export function mimeForFile(name) {
const ext = (name.match(/.([a-z0-9]+)$/i) || )?.toLowerCase();
return { html: 'text/html', htm: 'text/html', csv: 'text/csv', md: 'text/markdown' }[ext] || 'text/plain';
}