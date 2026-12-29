import { RANGES, parseHost, parseHosts } from '../lib/match.js';
import { getSettings, saveSettings } from '../lib/settings.js';

const $ = (id) => document.getElementById(id);
const settings = await getSettings();
window.setTheme(settings.theme);

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

/* ---------- Keep list ---------- */

function drawKeepList() {
  const save = () => saveSettings({ keepList: settings.keepList });
  $('keep-rows').replaceChildren(
    ...settings.keepList.map((site) => {
      const box = el('input', { type: 'checkbox', checked: site.subdomains });
      box.onchange = () => {
        site.subdomains = box.checked;
        save();
      };
      const remove = el('button', { type: 'button', className: 'link danger', textContent: 'Remove' });
      remove.setAttribute('aria-label', `Remove ${site.host}`);
      remove.onclick = () => {
        settings.keepList = settings.keepList.filter((s) => s !== site);
        save();
        drawKeepList();
        $('add').focus();
      };
      return el('div', { className: 'keep' }, el('strong', { textContent: site.host }), el('label', { className: 'check' }, box, 'Include subdomains'), remove);
    }),
  );
}

$('add-form').onsubmit = (e) => {
  e.preventDefault();
  const host = parseHost($('add').value);
  if (!host) $('add-error').textContent = 'Enter a full address, such as example.com';
  else if (settings.keepList.some((s) => s.host === host)) $('add-error').textContent = `${host} is already on your keep list`;
  else {
    settings.keepList.push({ host, subdomains: true });
    saveSettings({ keepList: settings.keepList });
    $('add-error').textContent = '';
    $('add').value = '';
    drawKeepList();
  }
};

/* ---------- Profiles ---------- */

let editing = null;

function describe(p) {
  const what = { all: 'everything', sites: p.hosts?.join(', '), keyword: `pages with "${p.keyword}"` }[p.scope];
  return `Clears ${what} from ${RANGES[p.range].label}${settings.keepList.length ? ', except your keep list' : ''}.`;
}

function drawProfiles() {
  $('profile-cards').replaceChildren(
    ...settings.profiles.map((p) => {
      const preview = el('button', { type: 'button', className: 'soft', textContent: 'Preview' });
      preview.onclick = () => chrome.windows.create({ url: chrome.runtime.getURL(`popup/popup.html?profile=${p.id}`), type: 'popup', width: 396, height: 640 });
      const edit = el('button', { type: 'button', className: 'link', textContent: 'Edit', onclick: () => openEditor(p) });
      edit.setAttribute('aria-label', `Edit ${p.name}`);
      return el('div', { className: 'card' }, el('h3', { textContent: p.name }), el('p', { className: 'muted', textContent: describe(p) }), el('div', {}, preview, edit));
    }),
    el('button', { type: 'button', id: 'new-profile', textContent: 'New profile', onclick: () => openEditor(null) }),
  );
}

function drawTerm() {
  const scope = $('p-scope').value;
  $('p-term-row').hidden = scope === 'all';
  $('p-term-label').textContent = scope === 'sites' ? 'Websites, separated by commas' : 'Word in the page title or address';
  $('p-term').placeholder = scope === 'sites' ? 'example.com, example.org' : 'recipe';
}

function openEditor(profile) {
  editing = profile;
  $('editor-title').textContent = profile ? 'Edit profile' : 'New profile';
  $('p-name').value = profile?.name ?? '';
  $('p-scope').value = profile?.scope ?? 'all';
  $('p-term').value = profile?.hosts?.join(', ') ?? profile?.keyword ?? '';
  $('p-range').value = profile?.range ?? '24h';
  $('p-delete').hidden = !profile;
  $('p-error').textContent = '';
  drawTerm();
  $('editor').showModal();
}

function saveProfiles() {
  saveSettings({ profiles: settings.profiles });
  drawProfiles();
  $('editor').close();
}

$('p-scope').onchange = () => {
  $('p-term').value = '';
  drawTerm();
};
$('p-cancel').onclick = () => $('editor').close();
$('p-delete').onclick = () => {
  settings.profiles = settings.profiles.filter((p) => p !== editing);
  saveProfiles();
};
$('editor-form').onsubmit = (e) => {
  e.preventDefault();
  const profile = { id: editing?.id ?? crypto.randomUUID(), name: $('p-name').value.trim(), scope: $('p-scope').value, range: $('p-range').value };
  const fail = (text, field) => {
    $('p-error').textContent = text;
    $(field).focus();
  };
  if (!profile.name) return fail('Give the profile a name', 'p-name');
  if (profile.scope === 'sites') {
    const { hosts, invalid } = parseHosts($('p-term').value);
    if (invalid.length || !hosts.length) return fail('Enter full addresses, such as example.com', 'p-term');
    profile.hosts = hosts;
  }
  if (profile.scope === 'keyword') {
    profile.keyword = $('p-term').value.trim();
    if (!profile.keyword) return fail('Enter a word to look for', 'p-term');
  }
  if (editing) settings.profiles[settings.profiles.indexOf(editing)] = profile;
  else settings.profiles.push(profile);
  saveProfiles();
};

/* ---------- Backups and theme ---------- */

$('offer-backup').checked = settings.offerBackup;
$('offer-backup').onchange = (e) => saveSettings({ offerBackup: e.target.checked });
for (const [name, key] of [['format', 'backupFormat'], ['theme', 'theme']]) {
  for (const input of document.querySelectorAll(`input[name=${name}]`)) {
    input.checked = input.value === settings[key];
    input.onchange = () => {
      saveSettings({ [key]: input.value });
      if (key === 'theme') window.setTheme(input.value);
    };
  }
}

drawKeepList();
drawProfiles();
if (location.hash) document.querySelector(location.hash)?.scrollIntoView();
