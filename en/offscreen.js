// Offscreen document: the only place in MV3 where background code has access to DOM and execCommand('copy').

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg?.target !== 'offscreen' || msg.type !== 'copy') return;
  try {
    copy(msg.text, msg.html);
    sendResponse({ ok: true });
  } catch (e) {
    sendResponse({ ok: false, error: String(e?.message || e) });
  }
});

function copy(text, html) {
  const ta = document.getElementById('buf');
  ta.value = text;
  ta.select();
  const onCopy = (e) => {
    e.clipboardData.setData('text/plain', text);
    if (html) e.clipboardData.setData('text/html', html);
    e.preventDefault();
  };
  document.addEventListener('copy', onCopy);
  const ok = document.execCommand('copy');
  document.removeEventListener('copy', onCopy);
  ta.value = '';
  if (!ok) throw new Error('execCommand("copy") failed');
}
