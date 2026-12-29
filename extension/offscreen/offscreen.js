// A service worker cannot create a file URL, so this hidden page does it.
chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
  if (msg.target !== 'offscreen') return;
  reply(URL.createObjectURL(new Blob([msg.text], { type: msg.type })));
});
