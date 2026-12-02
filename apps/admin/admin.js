// Bao admin portal: edits the app's remote settings (the shop's boards and the game settings:
// stakes, rewards, leagues, timers, ads). Every read and write
// goes through the admin Cloud Functions, which let only the project's Owners through; this
// page holds no privileges of its own.
import { initializeApp } from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-app.js';
import {
  connectAuthEmulator,
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-auth.js';
import { connectFunctionsEmulator, getFunctions, httpsCallable } from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-functions.js';

const REGION = 'europe-west1';
const LOCAL = ['localhost', '127.0.0.1'].includes(location.hostname);

const COLORS = [
  ['wood', 'Wood'],
  ['woodEdge', 'Wood edge'],
  ['pit', 'Pit'],
  ['pitRim', 'Pit rim'],
  ['seed', 'Seed'],
  ['seedShade', 'Seed shade'],
];
// Uploads are scaled down to this (longest side) and saved as WebP: textures are drawn small.
const TEXTURE_MAX = { texture: 1600, pitTexture: 512 };
const SAMPLE = [2, 4, 1, 3, 2, 5];

// ——— Firebase ———

async function firebaseConfig() {
  try {
    const res = await fetch('/__/firebase/init.json');
    if (res.ok) return await res.json();
  } catch {}
  // The local Hosting emulator may not serve it; the emulators accept any key.
  return { projectId: 'demo-bao', apiKey: 'demo-key', authDomain: location.host };
}

const config = await firebaseConfig();
if (LOCAL) config.apiKey ||= 'demo-key';
const app = initializeApp(config);
const auth = getAuth(app);
const functions = getFunctions(app, REGION);
if (LOCAL) {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  connectFunctionsEmulator(functions, '127.0.0.1', 5001);
}
const call = (name) => async (data) => (await httpsCallable(functions, name, { timeout: 120_000 })(data)).data;
const api = {
  status: call('adminStatus'),
  getShop: call('adminGetShop'),
  saveShop: call('adminSaveShop'),
  owners: call('adminBoardOwners'),
  upload: call('adminUploadTexture'),
  getSettings: call('adminGetSettings'),
  saveSettings: call('adminSaveSettings'),
  listAnnouncements: call('adminListAnnouncements'),
  saveAnnouncement: call('adminSaveAnnouncement'),
  deleteAnnouncement: call('adminDeleteAnnouncement'),
  pushAnnouncement: call('adminPushAnnouncement'),
  coinBags: call('adminCoinBags'),
};

// ——— Small DOM helpers ———

const $ = (id) => document.getElementById(id);
function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (k in el && k !== 'list') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat()) if (c !== null && c !== undefined && c !== false) el.append(c instanceof Node ? c : String(c));
  return el;
}

let toastTimer;
function toast(text, kind = '') {
  const t = $('toast');
  t.textContent = text;
  t.className = `toast ${kind}`;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (t.hidden = true), 4000);
}
const errorText = (e) => e?.message?.replace(/^.*?: /, '') || String(e);

// ——— State ———

const state = {
  email: null,
  section: 'boards',
  boards: [],
  saved: [], // as last loaded or saved, to tell what changed
  savedIds: new Set(),
  baseUpdatedAt: null,
  updatedBy: null,
  fromDefaults: false,
  problems: [],
  busy: false,
};
const clone = (x) => JSON.parse(JSON.stringify(x));
const dirty = () => JSON.stringify(state.boards) !== JSON.stringify(state.saved);
window.addEventListener('beforeunload', (e) => {
  if (dirty() || settingsDirty()) e.preventDefault();
});

// ——— Sign-in ———

function showSignIn(message, isError = false) {
  $('sections').hidden = true;
  $('who').replaceChildren();
  $('main').replaceChildren(
    h(
      'div',
      { className: 'signin' },
      h('h1', {}, 'Bao admin'),
      h('p', { className: 'muted' }, 'Remote settings for the Bao app. Only the project’s Owners can sign in.'),
      message ? h('p', { className: isError ? 'error' : 'muted' }, message) : null,
      h('button', { className: 'btn primary', onClick: () => signInWithPopup(auth, new GoogleAuthProvider()).catch((e) => showSignIn(errorText(e), true)) }, 'Sign in with Google'),
    ),
  );
}

onAuthStateChanged(auth, async (user) => {
  if (!user) return showSignIn();
  $('main').replaceChildren(h('p', { className: 'muted center' }, 'Checking access…'));
  try {
    const s = await api.status();
    state.email = s.email;
    $('who').replaceChildren(h('span', {}, `${s.email} · ${s.project}`), h('button', { className: 'btn small', onClick: () => signOut(auth) }, 'Sign out'));
    $('sections').hidden = false;
    await Promise.all([loadBoards(), loadSettings()]);
    render();
  } catch (e) {
    await signOut(auth);
    showSignIn(errorText(e), true);
  }
});

for (const b of document.querySelectorAll('#sections button')) {
  b.addEventListener('click', () => {
    state.section = b.dataset.section;
    for (const o of document.querySelectorAll('#sections button')) o.classList.toggle('on', o === b);
    render();
  });
}

// ——— Boards ———

async function loadBoards() {
  const shop = await api.getShop();
  state.boards = clone(shop.boards);
  state.saved = clone(shop.boards);
  state.savedIds = new Set(shop.boards.map((b) => b.id));
  state.baseUpdatedAt = shop.updatedAt;
  state.updatedBy = shop.updatedBy;
  state.fromDefaults = !shop.saved;
  state.problems = [];
}

function render() {
  if (state.section === 'coins') return renderCoins();
  if (state.section === 'announcements') return renderAnnouncements();
  if (state.section === 'settings') return renderSettings();
  renderBoards();
}

function renderBoards() {
  const when = state.baseUpdatedAt ? new Date(state.baseUpdatedAt).toLocaleString() : null;
  const stateText = dirty()
    ? 'Unsaved changes'
    : state.fromDefaults
      ? 'Not saved yet: the app is using its built-in boards'
      : `Saved ${when}${state.updatedBy ? ` by ${state.updatedBy}` : ''}`;
  const bar = h(
    'div',
    { className: 'bar' },
    h('h1', {}, 'Boards'),
    h('span', { className: `state${dirty() ? ' dirty' : ''}`, id: 'saveState' }, stateText),
    h('span', { className: 'spacer' }),
    h('button', { className: 'btn', onClick: addBoard, disabled: state.busy }, '+ Add board'),
    h('button', { className: 'btn', id: 'discard', onClick: discard, disabled: state.busy || !dirty() }, 'Discard changes'),
    h('button', { className: 'btn primary', id: 'save', onClick: save, disabled: state.busy || (!dirty() && !state.fromDefaults) }, state.busy ? 'Saving…' : 'Save'),
  );
  const problems = state.problems.length
    ? h('div', { className: 'problems' }, h('strong', {}, 'Fix these before saving:'), h('ul', {}, state.problems.map((p) => h('li', {}, p))))
    : null;
  const intro = h(
    'p',
    { className: 'muted' },
    'Boards show in the app’s shop in this order. Players see changes the next time they open the shop. ',
    'To stop selling a board, turn off “On sale”: owners keep it. Deleting a board turns it back into Classic for everyone who owns it.',
  );
  $('main').replaceChildren(bar, problems ?? '', intro, ...state.boards.map((b, i) => boardCard(b, i)));
}

/** Refreshes the save bar without re-rendering the cards (keeps focus while typing). */
function refreshBar() {
  const s = $('saveState');
  if (!s) return;
  s.textContent = dirty() ? 'Unsaved changes' : 'No changes';
  s.className = `state${dirty() ? ' dirty' : ''}`;
  $('save').disabled = state.busy || (!dirty() && !state.fromDefaults);
  $('discard').disabled = state.busy || !dirty();
}

function boardCard(board, index) {
  const isNew = !!board._new;
  const preview = h('div', { className: 'preview' });
  const drawPreview = () => preview.replaceChildren(previewOf(board), h('div', { className: 'caption' }, 'Preview'));
  drawPreview();
  const changed = () => {
    drawPreview();
    refreshBar();
  };

  const field = (label, input) => h('label', { className: 'field' }, label, input);
  const classic = board.id === 'classic';
  const tags = [
    classic ? h('span', { className: 'tag green' }, 'Everyone owns it') : null,
    board.pro ? h('span', { className: 'tag gold' }, 'Bao Pro') : null,
    board.onSale === false ? h('span', { className: 'tag' }, 'Off sale') : null,
    isNew ? h('span', { className: 'tag gold' }, 'New') : null,
  ];

  const idInput = h('input', {
    type: 'text',
    value: board.id,
    disabled: !isNew,
    title: isNew ? 'Lowercase letters, digits, - or _. Can’t be changed once saved.' : 'Ids can’t change once saved (players’ wallets refer to them).',
    onInput: (e) => {
      board.id = e.target.value.trim();
      refreshBar();
    },
  });
  const nameInput = h('input', {
    type: 'text',
    value: board.name,
    maxLength: 40,
    onInput: (e) => {
      board.name = e.target.value;
      card.querySelector('h2').textContent = board.name || '(no name)';
      changed();
    },
  });
  const priceInput = h('input', {
    type: 'number',
    min: 0,
    step: 1,
    value: board.price,
    disabled: classic || board.pro,
    onInput: (e) => {
      board.price = e.target.value === '' ? 0 : Number(e.target.value);
      refreshBar();
    },
  });
  const check = (label, value, set, disabled) =>
    h('label', { className: 'check' }, h('input', { type: 'checkbox', checked: value, disabled, onChange: (e) => (set(e.target.checked), render()) }), label);

  const colors = h(
    'div',
    { className: 'colors' },
    COLORS.map(([key, label]) => {
      const hex = h('input', { type: 'text', value: board.colors[key], maxLength: 9, spellcheck: false, 'aria-label': `${label} hex` });
      const pick = h('input', { type: 'color', value: board.colors[key].slice(0, 7), 'aria-label': label });
      pick.addEventListener('input', () => {
        board.colors[key] = pick.value.toUpperCase();
        hex.value = board.colors[key];
        changed();
      });
      hex.addEventListener('input', () => {
        board.colors[key] = hex.value.trim();
        if (/^#[0-9a-fA-F]{6}$/.test(board.colors[key])) pick.value = board.colors[key];
        changed();
      });
      return h('div', { className: 'color' }, pick, h('div', {}, h('div', {}, label), hex));
    }),
  );

  const card = h(
    'section',
    { className: `board${board.onSale === false ? ' off' : ''}` },
    preview,
    h(
      'div',
      {},
      h(
        'div',
        { className: 'head' },
        h('h2', {}, board.name || '(no name)'),
        ...tags,
        h('button', { className: 'btn icon', title: 'Move up', disabled: index === 0, onClick: () => move(index, -1) }, '↑'),
        h('button', { className: 'btn icon', title: 'Move down', disabled: index === state.boards.length - 1, onClick: () => move(index, 1) }, '↓'),
        classic ? null : h('button', { className: 'btn icon danger', title: 'Delete', onClick: () => remove(index) }, 'Delete'),
      ),
      h(
        'div',
        { className: 'fields' },
        field('Name', nameInput),
        field('Id', idInput),
        field(board.pro ? 'Price (comes with Pro)' : 'Price (coins)', priceInput),
        classic ? null : check('Bao Pro board', !!board.pro, (v) => (v ? (board.pro = true, (board.price = 0)) : delete board.pro)),
        classic ? null : check('On sale', board.onSale !== false, (v) => (v ? delete board.onSale : (board.onSale = false))),
      ),
      colors,
      h('div', { className: 'textures' }, textureEditor(board, 'texture', 'Wood texture', changed), textureEditor(board, 'pitTexture', 'Pit texture', changed)),
    ),
  );
  return card;
}

function textureEditor(board, key, title, changed) {
  const t = board[key];
  const box = h('div', { className: 'texture' }, h('div', { className: 'title' }, title));
  const file = h('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp', hidden: true });
  file.addEventListener('change', async () => {
    const f = file.files?.[0];
    if (!f) return;
    upload.disabled = true;
    upload.textContent = 'Uploading…';
    try {
      const data = await shrink(f, TEXTURE_MAX[key]);
      const { url, bytes } = await api.upload({ data });
      board[key] = { ...(board[key] ?? {}), url };
      toast(`Uploaded (${Math.round(bytes / 1024)} KB)`, 'ok');
      render();
    } catch (e) {
      toast(errorText(e), 'bad');
      upload.disabled = false;
      upload.textContent = t ? 'Replace' : 'Upload image';
    }
  });
  const upload = h('button', { className: 'btn small', onClick: () => file.click() }, t ? 'Replace' : 'Upload image');
  if (!t) {
    box.append(
      h('div', { className: 'row' }, upload, file),
      h('div', { className: 'hint' }, key === 'texture' ? 'Over the board’s wood. About 1024×512, or a small seamless tile.' : 'On each pit’s floor. About 256×256; fine grain reads best.'),
    );
    return box;
  }
  const mode = h('select', {}, h('option', { value: 'cover' }, 'Stretch to fit'), h('option', { value: 'tile' }, 'Tile'));
  mode.value = t.mode ?? 'cover';
  mode.addEventListener('change', () => {
    if (mode.value === 'tile') t.mode = 'tile';
    else delete t.mode;
    changed();
  });
  const opacity = h('input', { type: 'range', min: 0, max: 1, step: 0.05, value: t.opacity ?? 1, title: 'How strongly it shows over the colour' });
  opacity.addEventListener('input', () => {
    const v = Number(opacity.value);
    if (v >= 1) delete t.opacity;
    else t.opacity = v;
    changed();
  });
  box.append(
    h('div', { className: 'row' }, h('div', { className: 'thumb', style: { backgroundImage: `url("${t.url}")` } }), upload, file, h('button', { className: 'btn small danger', onClick: () => (delete board[key], render()) }, 'Remove')),
    h('div', { className: 'row' }, mode, h('span', { className: 'hint' }, 'Strength'), opacity),
  );
  return box;
}

/** The board as the app draws it: wood (colour, texture, light), pits (floor, texture, seeds). */
function previewOf(b) {
  const c = b.colors;
  const textureLayer = (t) =>
    t
      ? h('div', {
          className: 'layer',
          style: {
            backgroundImage: `url("${t.url}")`,
            backgroundSize: t.mode === 'tile' ? 'auto' : 'cover',
            backgroundRepeat: t.mode === 'tile' ? 'repeat' : 'no-repeat',
            backgroundPosition: 'center',
            opacity: t.opacity ?? 1,
          },
        })
      : null;
  const wood = h(
    'div',
    { className: 'wood', style: { borderColor: c.woodEdge, background: c.wood } },
    h('div', { className: 'layer', style: { background: `linear-gradient(${c.wood}, ${c.wood})` } }),
    textureLayer(b.texture),
    h('div', { className: 'layer', style: { background: 'linear-gradient(rgba(255,255,255,.12), rgba(0,0,0,0) 50%, rgba(0,0,0,.22))' } }),
    SAMPLE.map((n) =>
      h(
        'div',
        { className: 'pit', style: { borderColor: c.pitRim, background: c.pit } },
        h('div', { className: 'layer', style: { background: 'rgba(0,0,0,.4)' } }),
        h(
          'div',
          { className: 'floor', style: { background: c.pit } },
          textureLayer(b.pitTexture),
          b.pitTexture ? h('div', { className: 'layer', style: { background: 'linear-gradient(rgba(0,0,0,.45), rgba(0,0,0,0) 55%, rgba(255,255,255,.08))' } }) : null,
        ),
        h(
          'div',
          { className: 'seeds' },
          Array.from({ length: n }, () => h('div', { className: 'seed', style: { background: c.seed, boxShadow: `inset -1px -2px 0 ${c.seedShade}` } })),
        ),
      ),
    ),
  );
  return wood;
}

/** Scales an image down to `max` px on its longest side and encodes it as WebP (base64). */
async function shrink(file, max) {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/webp', 0.86));
  const out = blob && blob.type === 'image/webp' ? blob : await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.86));
  const buf = new Uint8Array(await out.arrayBuffer());
  let s = '';
  for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  return btoa(s);
}

function addBoard() {
  let n = state.boards.length;
  let id;
  do id = `board-${++n}`;
  while (state.boards.some((b) => b.id === id));
  state.boards.push({ id, name: 'New board', price: 500, onSale: false, colors: clone(state.boards[0]?.colors ?? {}), _new: true });
  render();
  window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' });
  toast('Added as “off sale”: turn on “On sale” when it’s ready.');
}

function move(index, by) {
  const [b] = state.boards.splice(index, 1);
  state.boards.splice(index + by, 0, b);
  render();
}

async function remove(index) {
  const b = state.boards[index];
  let owners = 0;
  if (state.savedIds.has(b.id) && !b._new) {
    try {
      owners = (await api.owners({ id: b.id })).owners;
    } catch (e) {
      return toast(errorText(e), 'bad');
    }
  }
  const warn = owners
    ? `${owners} player${owners === 1 ? ' owns' : 's own'} “${b.name}”. Deleting it turns their board back into Classic.\n\nTo stop selling it instead, cancel and turn off “On sale”.\n\nDelete anyway?`
    : `Delete “${b.name}”?`;
  if (!confirm(warn)) return;
  state.boards.splice(index, 1);
  render();
}

function discard() {
  if (!confirm('Discard all unsaved changes?')) return;
  state.boards = clone(state.saved);
  state.problems = [];
  render();
}

async function save() {
  state.busy = true;
  state.problems = [];
  render();
  const boards = state.boards.map(({ _new, ...b }) => b);
  try {
    const { updatedAt, count } = await api.saveShop({ boards, baseUpdatedAt: state.baseUpdatedAt });
    state.baseUpdatedAt = updatedAt;
    state.updatedBy = state.email;
    state.fromDefaults = false;
    state.boards = clone(boards);
    state.saved = clone(boards);
    state.savedIds = new Set(boards.map((b) => b.id));
    toast(`Saved ${count} boards. Players get them next time they open the shop.`, 'ok');
  } catch (e) {
    const problems = e?.details?.problems;
    if (problems) state.problems = problems;
    else toast(errorText(e), 'bad');
  } finally {
    state.busy = false;
    render();
  }
}

// ——— Game settings ———
// The form is drawn from the server's description of each setting (SETTINGS_SPEC in the
// engine), so a setting added there shows up here with no change to this page.

const gs = { spec: [], defaults: {}, values: {}, saved: {}, baseUpdatedAt: null, updatedBy: null, fromDefaults: false, problems: [], busy: false };
const settingsDirty = () => JSON.stringify(gs.values) !== JSON.stringify(gs.saved);

async function loadSettings() {
  const r = await api.getSettings();
  gs.spec = r.spec;
  gs.defaults = r.defaults;
  gs.values = clone(r.values);
  gs.saved = clone(r.values);
  gs.baseUpdatedAt = r.updatedAt;
  gs.updatedBy = r.updatedBy;
  gs.fromDefaults = !r.saved;
  gs.problems = [];
}

const isList = (spec) => spec.type === 'ints' || spec.type === 'fractions';
const showValue = (spec, v) => (isList(spec) ? (Array.isArray(v) ? v.join(', ') : '') : String(v ?? ''));
/** What was typed, as the setting's value (lists are comma separated). Bad input is kept as text so the save check names it. */
function readValue(spec, text) {
  const num = (t) => (t.trim() === '' ? NaN : Number(t.trim()));
  if (!isList(spec)) return num(text);
  return text.split(/[,\s]+/).filter(Boolean).map(num);
}
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

function renderSettings() {
  const when = gs.baseUpdatedAt ? new Date(gs.baseUpdatedAt).toLocaleString() : null;
  const stateText = settingsDirty()
    ? 'Unsaved changes'
    : gs.fromDefaults
      ? 'Not saved yet: the game is using its defaults'
      : `Saved ${when}${gs.updatedBy ? ` by ${gs.updatedBy}` : ''}`;
  const bar = h(
    'div',
    { className: 'bar' },
    h('h1', {}, 'Game settings'),
    h('span', { className: `state${settingsDirty() ? ' dirty' : ''}`, id: 'settingsState' }, stateText),
    h('span', { className: 'spacer' }),
    h('button', { className: 'btn', id: 'settingsDiscard', onClick: discardSettings, disabled: gs.busy || !settingsDirty() }, 'Discard changes'),
    h('button', { className: 'btn primary', id: 'settingsSave', onClick: saveSettings, disabled: gs.busy || !settingsDirty() }, gs.busy ? 'Saving…' : 'Save'),
  );
  const problems = gs.problems.length
    ? h('div', { className: 'problems' }, h('strong', {}, 'Fix these before saving:'), h('ul', {}, gs.problems.map((p) => h('li', {}, p))))
    : null;
  const intro = h(
    'p',
    { className: 'muted' },
    'These tune the game for everyone. The server applies a change within about 30 seconds; players’ apps pick it up next time they open. ',
    'Games and leagues already under way keep the house cut, prize split and points they started with.',
  );
  const sections = [...new Set(gs.spec.map((s) => s.section))];
  $('main').replaceChildren(
    bar,
    problems ?? '',
    intro,
    ...sections.map((section) =>
      h('section', { className: 'settings' }, h('h2', {}, section), ...gs.spec.filter((s) => s.section === section).map(settingRow)),
    ),
  );
}

function refreshSettingsBar() {
  const s = $('settingsState');
  if (!s) return;
  s.textContent = settingsDirty() ? 'Unsaved changes' : 'No changes';
  s.className = `state${settingsDirty() ? ' dirty' : ''}`;
  $('settingsSave').disabled = gs.busy || !settingsDirty();
  $('settingsDiscard').disabled = gs.busy || !settingsDirty();
}

function settingRow(spec) {
  const def = gs.defaults[spec.key];
  const input = h('input', {
    type: isList(spec) ? 'text' : 'number',
    value: showValue(spec, gs.values[spec.key]),
    step: spec.type === 'int' ? 1 : 'any',
    min: isList(spec) ? undefined : spec.min,
    max: isList(spec) ? undefined : spec.max,
    'aria-label': spec.label,
    spellcheck: false,
  });
  const marks = () => {
    const changed = !same(gs.values[spec.key], gs.saved[spec.key]);
    const custom = !same(gs.values[spec.key], def);
    row.classList.toggle('changed', changed);
    reset.hidden = !custom;
  };
  input.addEventListener('input', () => {
    gs.values[spec.key] = readValue(spec, input.value);
    marks();
    refreshSettingsBar();
  });
  const reset = h(
    'button',
    {
      className: 'link',
      title: 'Set back to the default',
      onClick: () => {
        gs.values[spec.key] = clone(def);
        input.value = showValue(spec, def);
        marks();
        refreshSettingsBar();
      },
    },
    'Reset to default',
  );
  const range = isList(spec)
    ? `Comma separated, each ${spec.min}–${spec.max}${spec.ascending ? ', going up' : ''}`
    : `${spec.min}–${spec.max}`;
  const row = h(
    'div',
    { className: 'setting' },
    h('div', { className: 'what' }, h('label', {}, spec.label), h('div', { className: 'help' }, spec.help)),
    h(
      'div',
      { className: 'how' },
      h('div', { className: 'input' }, input, spec.unit ? h('span', { className: 'unit' }, spec.unit) : null),
      h('div', { className: 'hint' }, `${range} · default ${showValue(spec, def)}`, ' ', reset),
    ),
  );
  marks();
  return row;
}

function discardSettings() {
  if (!confirm('Discard all unsaved changes to the game settings?')) return;
  gs.values = clone(gs.saved);
  gs.problems = [];
  render();
}

async function saveSettings() {
  gs.busy = true;
  gs.problems = [];
  render();
  try {
    const { updatedAt } = await api.saveSettings({ values: gs.values, baseUpdatedAt: gs.baseUpdatedAt });
    gs.baseUpdatedAt = updatedAt;
    gs.updatedBy = state.email;
    gs.fromDefaults = false;
    gs.saved = clone(gs.values);
    toast('Saved. The game uses the new settings within about 30 seconds.', 'ok');
  } catch (e) {
    const problems = e?.details?.problems;
    if (problems) gs.problems = problems;
    else toast(errorText(e), 'bad');
  } finally {
    gs.busy = false;
    render();
  }
}

// ——— Coin bags (managed in the stores) ———

function renderCoins() {
  const main = $('main');
  const intro = h(
    'div',
    { className: 'info' },
    h('p', {}, 'Coin bags are real-money products: they’re created in the stores and RevenueCat, and listed here as RevenueCat has them. A bag is ', h('code', {}, 'coins_<number>'), '; the app shows the ones in the ', h('code', {}, 'coins'), ' offering, smallest first.'),
    h('p', { className: 'muted' }, 'Test Store prices come from RevenueCat; Google Play and App Store prices are set in those stores’ consoles.'),
  );
  const list = h('div', { className: 'settings' }, h('p', { className: 'muted' }, 'Loading the bags from RevenueCat…'));
  main.replaceChildren(h('div', { className: 'bar' }, h('h1', {}, 'Coin bags'), h('span', { className: 'spacer' }), h('button', { className: 'btn small', onClick: renderCoins }, 'Refresh')), list, intro);
  api
    .coinBags({})
    .then(({ offering, bags }) => {
      if (state.section !== 'coins') return;
      if (!bags.length) return list.replaceChildren(h('p', { className: 'muted' }, 'RevenueCat has no coins_<number> products yet.'));
      const money = (p) => new Intl.NumberFormat(undefined, { style: 'currency', currency: p.currency }).format(p.amount);
      list.replaceChildren(
        ...(offering ? [] : [h('p', { className: 'error' }, 'There’s no “coins” offering in RevenueCat, so the app shows no bags.')]),
        h(
          'table',
          { className: 'bags' },
          h('thead', {}, h('tr', {}, h('th', {}, 'Bag'), h('th', {}, 'Product'), h('th', {}, 'Store'), h('th', {}, 'Price'), h('th', {}, 'In the app'))),
          h(
            'tbody',
            {},
            bags.map((b) =>
              h(
                'tr',
                { className: b.offered && !b.archived ? '' : 'off' },
                h('td', {}, `${b.coins.toLocaleString()} coins`),
                h('td', {}, h('code', {}, b.productId)),
                h('td', {}, b.store),
                h('td', {}, b.prices.length ? b.prices.map(money).join(', ') : h('span', { className: 'muted' }, b.storeType === 'test_store' ? 'no price' : 'set in the store')),
                h('td', {}, b.archived ? h('span', { className: 'tag' }, 'Archived') : b.offered ? h('span', { className: 'tag green' }, 'Offered') : h('span', { className: 'tag' }, 'Not in offering')),
              ),
            ),
          ),
        ),
      );
    })
    .catch((e) => list.replaceChildren(h('p', { className: 'error' }, errorText(e))));
}

// ——— Announcements ———

const APP_LINKS = [
  ['', 'No button'],
  ['/shop', 'Shop: coin bags'],
  ['/shop?tab=boards', 'Shop: boards'],
  ['/online', 'Play online'],
  ['/friends', 'Play with a friend'],
  ['/leagues', 'Leagues'],
  ['/leaderboard', 'Leaderboard'],
  ['/profile', 'Profile (daily bonus)'],
  ['/guide', 'How to play'],
  ['web', 'A web page (https://…)'],
];
const blankAnnouncement = () => ({ id: null, title: '', body: '', link: '/shop', linkLabel: '', pinned: false, active: true, startsAt: null, endsAt: null, pushedAt: null, reward: null });
const TASK_KINDS = [
  ['play', 'Finish online games'],
  ['win', 'Win online games'],
  ['friend', 'Play friends (invite or challenge)'],
  ['ad', 'Watch rewarded ads'],
  ['daily', 'Claim the daily bonus'],
];
const GAMES = [
  ['', 'Any game'],
  ['bao-kiswahili', 'Bao la Kiswahili'],
  ['bao-kujifunza', 'Bao la Kujifunza'],
  ['kalah', 'Kalah'],
  ['oware', 'Oware'],
];
const taskText = (t) => `${(TASK_KINDS.find(([k]) => k === t.kind) ?? [, t.kind])[1]} × ${t.target}${t.variant ? ` (${(GAMES.find(([g]) => g === t.variant) ?? [, t.variant])[1]})` : ''}`;
const toLocalInput = (ms) => (ms ? new Date(ms - new Date(ms).getTimezoneOffset() * 60_000).toISOString().slice(0, 16) : '');
const fromLocalInput = (v) => (v ? new Date(v).getTime() : null);

async function renderAnnouncements() {
  const main = $('main');
  main.replaceChildren(h('p', { className: 'muted center' }, 'Loading announcements…'));
  let list;
  try {
    list = (await api.listAnnouncements({})).announcements;
  } catch (e) {
    return main.replaceChildren(h('p', { className: 'error' }, errorText(e)));
  }
  if (state.section !== 'announcements') return;
  const now = Date.now();
  const live = (a) => a.active && a.startsAt <= now && (a.endsAt === null || now < a.endsAt);
  main.replaceChildren(
    h('div', { className: 'bar' }, h('h1', {}, 'Announcements'), h('span', { className: 'spacer' }), h('button', { className: 'btn primary', onClick: () => editAnnouncement(blankAnnouncement()) }, 'New announcement')),
    h('div', { className: 'info' }, h('p', {}, 'Announcements show in every player’s notifications (the bell). Pinned ones stay at the top and can’t be dismissed while they run: use them for campaigns. A button can open a screen in the app, like the shop for a discount. You can also push one to every player with notifications on.')),
    ...(list.length
      ? list.map((a) =>
          h(
            'div',
            { className: 'board' + (live(a) ? '' : ' off') },
            h(
              'div',
              {},
              h('div', { className: 'head' }, h('h2', {}, a.title), a.pinned ? h('span', { className: 'tag gold' }, 'Pinned') : null, live(a) ? h('span', { className: 'tag green' }, 'Live') : h('span', { className: 'tag' }, a.active ? 'Scheduled / ended' : 'Off')),
              h('p', {}, a.body),
              h('p', { className: 'muted' }, a.link ? `Button: ${a.linkLabel || 'Open'} → ${a.link}` : 'No button'),
              a.reward ? h('p', {}, h('span', { className: 'tag gold' }, `Reward: ${a.reward.coins} coins`), ' ', a.reward.tasks.length ? a.reward.tasks.map(taskText).join(' · ') : 'no tasks: a gift to claim') : null,
              h('p', { className: 'muted' }, [a.startsAt ? `From ${new Date(a.startsAt).toLocaleString()}` : 'From now', a.endsAt ? ` until ${new Date(a.endsAt).toLocaleString()}` : ', no end', a.pushedAt ? ` · pushed ${new Date(a.pushedAt).toLocaleString()}` : ''].join('')),
            ),
            h(
              'div',
              { className: 'row', style: { display: 'flex', gap: '8px', alignItems: 'flex-start', flexWrap: 'wrap' } },
              h('button', { className: 'btn small', onClick: () => editAnnouncement(a) }, 'Edit'),
              h('button', { className: 'btn small', onClick: () => pushAnnouncement(a) }, 'Push to everyone'),
              h('button', { className: 'btn small danger', onClick: () => deleteAnnouncement(a) }, 'Delete'),
            ),
          ),
        )
      : [h('p', { className: 'muted' }, 'No announcements yet.')]),
  );
}

function editAnnouncement(a) {
  const draft = { ...a, link: a.link ?? '', reward: a.reward ? JSON.parse(JSON.stringify(a.reward)) : null };
  const isWeb = draft.link && !APP_LINKS.some(([v]) => v === draft.link);
  let problems = [];
  const main = $('main');
  const field = (label, input, help) => h('div', { className: 'setting' }, h('div', {}, h('label', {}, label), help ? h('div', { className: 'help' }, help) : null), h('div', {}, input));
  const text = (key, max, multiline) => {
    const el = h(multiline ? 'textarea' : 'input', { value: draft[key] ?? '', maxLength: max, rows: multiline ? 3 : undefined, style: { width: '100%' }, onInput: (e) => (draft[key] = e.target.value) });
    if (multiline) el.value = draft[key] ?? '';
    return el;
  };
  const web = h('input', { value: isWeb ? draft.link : 'https://', style: { width: '100%' }, hidden: !isWeb, onInput: (e) => (draft.link = e.target.value) });
  const linkSelect = h(
    'select',
    {
      onChange: (e) => {
        const v = e.target.value;
        web.hidden = v !== 'web';
        draft.link = v === 'web' ? web.value : v;
      },
    },
    APP_LINKS.map(([v, label]) => h('option', { value: v, selected: isWeb ? v === 'web' : v === draft.link }, label)),
  );
  const check = (key, label) => h('label', { className: 'check' }, h('input', { type: 'checkbox', checked: !!draft[key], onChange: (e) => (draft[key] = e.target.checked) }), label);
  const when = (key) => h('input', { type: 'datetime-local', value: toLocalInput(draft[key]), onInput: (e) => (draft[key] = fromLocalInput(e.target.value)) });
  // Reward campaign: coins for finishing the tasks (none: a gift to claim).
  const rewardBox = h('div');
  const drawReward = () => {
    if (!draft.reward) {
      rewardBox.replaceChildren(h('button', { className: 'btn small', onClick: () => ((draft.reward = { coins: 100, tasks: [] }), drawReward()) }, 'Make it a reward campaign'));
      return;
    }
    const r = draft.reward;
    rewardBox.replaceChildren(
      h('div', { className: 'input' }, h('input', { type: 'number', min: 1, max: 100000, step: 1, value: r.coins, onInput: (e) => (r.coins = Number(e.target.value)) }), h('span', { className: 'unit' }, 'coins')),
      ...r.tasks.map((t, i) =>
        h(
          'div',
          { className: 'input', style: { marginTop: '8px' } },
          h('select', { onChange: (e) => (t.kind = e.target.value) }, TASK_KINDS.map(([k, label]) => h('option', { value: k, selected: k === t.kind }, label))),
          h('input', { type: 'number', min: 1, max: 100, step: 1, value: t.target, style: { width: '70px', flex: 'none' }, onInput: (e) => (t.target = Number(e.target.value)) }),
          h('select', { onChange: (e) => (t.variant = e.target.value || null) }, GAMES.map(([g, label]) => h('option', { value: g, selected: (t.variant ?? '') === g }, label))),
          h('button', { className: 'btn small danger', onClick: () => (r.tasks.splice(i, 1), drawReward()) }, '✕'),
        ),
      ),
      h(
        'div',
        { style: { display: 'flex', gap: '8px', marginTop: '8px' } },
        r.tasks.length < 5 ? h('button', { className: 'btn small', onClick: () => (r.tasks.push({ kind: 'win', target: 1, variant: null }), drawReward()) }, 'Add task') : null,
        h('button', { className: 'btn small danger', onClick: () => ((draft.reward = null), drawReward()) }, 'No reward'),
      ),
    );
  };
  drawReward();
  const problemsBox = h('div');
  const save = async () => {
    try {
      const payload = { id: draft.id ?? undefined, title: draft.title, body: draft.body, link: draft.link || null, linkLabel: draft.linkLabel || null, pinned: draft.pinned, active: draft.active, startsAt: draft.startsAt, endsAt: draft.endsAt, reward: draft.reward };
      await api.saveAnnouncement(payload);
      toast('Announcement saved', 'ok');
      renderAnnouncements();
    } catch (e) {
      problems = e?.details?.problems ?? [errorText(e)];
      problemsBox.replaceChildren(h('div', { className: 'problems' }, h('strong', {}, 'Fix these first:'), h('ul', {}, problems.map((p) => h('li', {}, p)))));
    }
  };
  main.replaceChildren(
    h('div', { className: 'bar' }, h('h1', {}, a.id ? 'Edit announcement' : 'New announcement'), h('span', { className: 'spacer' }), h('button', { className: 'btn', onClick: renderAnnouncements }, 'Cancel'), h('button', { className: 'btn primary', onClick: save }, 'Save')),
    problemsBox,
    h(
      'div',
      { className: 'settings' },
      field('Title', text('title', 80), 'Short, like “Weekend sale: coin bags 50% off”.'),
      field('Message', text('body', 400, true), 'Shown under the title, and as the push notification’s text.'),
      field('Button', h('div', {}, linkSelect, web), 'Where the button (and a tap on the push) takes the player.'),
      field('Button label', text('linkLabel', 30), 'Optional, e.g. “Open the shop”.'),
      field('Pinned', check('pinned', 'Keep at the top of the notifications; can’t be dismissed while it runs'), 'For campaigns.'),
      field('Active', check('active', 'Show it'), 'Untick to take it down without deleting it.'),
      field('Starts', when('startsAt'), 'Empty: straight away.'),
      field('Ends', when('endsAt'), 'Empty: until you take it down.'),
      field('Reward', rewardBox, 'Coins each player can claim once they finish the tasks; their progress shows on the card. Only what happens while it runs counts. No tasks: a gift anyone can claim.'),
    ),
  );
}

async function pushAnnouncement(a) {
  if (!confirm(`Push “${a.title}” to every player with notifications on?`)) return;
  try {
    const { devices } = await api.pushAnnouncement({ id: a.id });
    toast(`Pushed to ${devices} device${devices === 1 ? '' : 's'}`, 'ok');
    renderAnnouncements();
  } catch (e) {
    toast(errorText(e), 'bad');
  }
}

async function deleteAnnouncement(a) {
  if (!confirm(`Delete “${a.title}”? It disappears from every player’s notifications.`)) return;
  try {
    await api.deleteAnnouncement({ id: a.id });
    toast('Deleted', 'ok');
    renderAnnouncements();
  } catch (e) {
    toast(errorText(e), 'bad');
  }
}
