(() => {
'use strict';
const C = window.SN_CONFIG;
const $ = s => document.querySelector(s);

// ---- Монеты Create: Numismatics (значения в шестерёнках) ----
// Экономика сервера использует только шестерёнку, коронку и солнышко (решение JETIC, 3 декабря).
const COINS = [
  { id: 'sun',   ru: 'Солнышко',   val: 64 },
  { id: 'crown', ru: 'Коронка',    val: 8 },
  { id: 'cog',   ru: 'Шестерёнка', val: 1 },
];
// Лот: самая маленькая пачка из LOTS, которая стоит не меньше LOT_MIN шестерёнок; цена лота округляется до целых.
const LOTS = [1, 2, 4, 8, 16, 32, 64], LOT_MIN = 10;
function lotOf(price) {
  const lot = LOTS.find(n => price * n >= LOT_MIN) || 64;
  return { lot, cost: Math.max(1, Math.round(price * lot)) };
}

let ICONS = null, ROWS = [], VIEW = [], shown = 0;
const PAGE = 120;
const state = { q: '', mod: '', cat: '', sort: 'name', qty: 'lot', priced: true };

// ---- CSV ----
function parseCSV(text) {
  const out = []; let row = [], f = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; }
      else f += c;
    } else if (c === '"') q = true;
    else if (c === ',') { row.push(f); f = ''; }
    else if (c === '\n') { row.push(f); out.push(row); row = []; f = ''; }
    else if (c !== '\r') f += c;
  }
  if (f !== '' || row.length) { row.push(f); out.push(row); }
  return out;
}
function num(s) {
  if (s == null) return null;
  s = String(s).trim().replace(/\s| /g, '').replace(',', '.');
  if (s === '') return null;
  const n = Number(s); return Number.isFinite(n) ? n : null;
}
function toRows(table) {
  const h = table[0].map(x => x.trim());
  const col = pred => h.findIndex(pred);
  const iName = col(x => x === 'Предмет'), iMod = col(x => x === 'Мод'), iCat = col(x => x === 'Категория');
  const iPrice = col(x => x.startsWith('Цена за 1')), iHow = col(x => x.startsWith('Как посчитано'));
  const iEn = col(x => x.startsWith('Название')), iId = col(x => x === 'ID');
  const iLot = col(x => x.startsWith('Лот')), iLotCost = col(x => x.startsWith('Цена лота'));
  if (iName < 0 || iPrice < 0) throw new Error('В таблице нет столбцов «Предмет» / «Цена за 1»');
  return table.slice(1).filter(r => r.length > 1 && (r[iName] || r[iId])).map(r => ({
    name: (r[iName] || '').trim() || (r[iEn] || '').trim() || r[iId],
    mod: (r[iMod] || '').trim() || '—',
    cat: (r[iCat] || '').trim(),
    price: num(r[iPrice]),
    how: iHow >= 0 ? (r[iHow] || '').trim() : '',
    en: iEn >= 0 ? (r[iEn] || '').trim() : '',
    id: iId >= 0 ? (r[iId] || '').trim() : '',
    lot: iLot >= 0 ? num(r[iLot]) : null,
    lotCost: iLotCost >= 0 ? num(r[iLotCost]) : null,
  })).map(r => {
    // лот и его цена берутся из таблицы; если столбцов нет — считаются по тем же правилам
    if (r.price != null && !(r.lot > 0 && r.lotCost > 0)) Object.assign(r, (({ lot, cost }) => ({ lot, lotCost: cost }))(lotOf(r.price)));
    if (r.price == null) r.lot = r.lotCost = null;
    return r;
  }).map(r => (r.name = r.name.replace(/§./g, ''), r.en = r.en.replace(/§./g, ''), r)).map(r => (r.s = (r.name + ' ' + r.en + ' ' + r.id).toLowerCase(), r));
}

async function loadData() {
  const r = await fetch(`${C.pricesCsv}?t=${Date.now()}`, { cache: 'no-store' });
  if (!r.ok) throw new Error('файл цен недоступен (' + r.status + ')');
  return toRows(parseCSV(await r.text()));
}

// ---- иконки ----
const DISP = 40;
function iconStyle(id, size = DISP) {
  const it = ICONS && ICONS.items[id];
  if (!it) return null;
  const [sheet, x, y] = it, T = ICONS.tile, k = size / T;
  const [w, h] = ICONS.sizes[sheet];
  return `background-image:url(icons/${ICONS.sheets[sheet]});background-size:${w * k}px ${h * k}px;background-position:-${x * T * k}px -${y * T * k}px;width:${size}px;height:${size}px`;
}
function modIcon(mod) {
  const ns = ICONS && ICONS.mods[mod];
  return ns ? `background-image:url(icons/mods/${ns}.webp)` : '';
}
const coinIcon = (c, size) => iconStyle('numismatics:' + c, size) || '';

// ---- монеты ----
function breakdown(cogs) {
  let s = Math.round(cogs);
  const parts = [];
  for (const c of COINS) { const n = Math.floor(s / c.val); if (n) { parts.push([c, n]); s -= n * c.val; } }
  return parts;
}
function coinsHTML(cogs, size = 18) {
  const p = breakdown(cogs);
  if (!p.length) return '';
  return p.map(([c, n]) => `<span class="coin" title="${c.ru}"><i style="${coinIcon(c.id, size)}"></i>${n.toLocaleString('ru')}</span>`).join('');
}
const fmt = n => Math.round(n).toLocaleString('ru');

// ---- фильтры ----
const collator = new Intl.Collator('ru');
function applyFilters() {
  const q = state.q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  VIEW = ROWS.filter(r =>
    (!state.mod || r.mod === state.mod) &&
    (!state.cat || r.cat === state.cat) &&
    (!state.priced || r.price != null) &&
    q.every(w => r.s.includes(w)));
  const byName = (a, b) => collator.compare(a.name, b.name);
  const p = r => r.price == null ? Infinity : r.price;
  const sorters = {
    'name': byName,
    'name-desc': (a, b) => -byName(a, b),
    'price-asc': (a, b) => p(a) - p(b) || byName(a, b),
    'price-desc': (a, b) => (b.price ?? -1) - (a.price ?? -1) || byName(a, b),
    'mod': (a, b) => modOrder(a.mod) - modOrder(b.mod) || collator.compare(a.mod, b.mod) || byName(a, b),
  };
  VIEW.sort(sorters[state.sort] || byName);
  shown = 0; $('#list').innerHTML = '';
  renderMore();
  $('#status').textContent = `Найдено: ${VIEW.length.toLocaleString('ru')} из ${ROWS.length.toLocaleString('ru')}`;
  saveHash();
}
const modOrder = m => m === C.vanillaMod ? 0 : 1;

function renderMore() {
  const frag = document.createDocumentFragment();
  const end = Math.min(VIEW.length, shown + PAGE);
  for (let i = shown; i < end; i++) frag.appendChild(rowEl(VIEW[i]));
  $('#list').appendChild(frag); shown = end;
  $('#more').textContent = shown < VIEW.length ? `Показано ${shown} из ${VIEW.length} — листайте ниже` : '';
}
function esc(s) { return String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }
function rowEl(r) {
  const d = document.createElement('div'); d.className = 'row';
  const st = iconStyle(r.id);
  // «Лот» — цена одного лота; «Стак» — 64 шт. = (64 / лот) лотов, всегда целое число шестерёнок
  const stack = state.qty === '64';
  const total = r.price == null ? null : stack ? r.lotCost * 64 / r.lot : r.lotCost;
  const per = stack ? 64 : r.lot;
  d.innerHTML =
    `<div class="ico${st ? '' : ' none'}" style="${st || modIcon(r.mod)}"></div>
     <div class="name"><b title="${esc(r.name)}">${esc(r.name)}</b>
       <div class="meta"><span class="mtag"><i style="${modIcon(r.mod)}"></i>${esc(r.mod)}</span>${r.cat ? `<span>· ${esc(r.cat)}</span>` : ''}${r.en && r.en !== r.name ? `<span>· ${esc(r.en)}</span>` : ''}<code>${esc(r.id)}</code></div></div>
     <div class="price" title="${esc(r.how)}">${total == null ? '<span class="na">цена не задана</span>' :
       `<div class="main">${fmt(total)} <small>шест. за ${per} шт.</small></div><div class="coinsrow">${coinsHTML(total)}</div>`}</div>`;
  return d;
}

function buildMods() {
  const counts = {};
  for (const r of ROWS) if (!state.priced || r.price != null) counts[r.mod] = (counts[r.mod] || 0) + 1;
  const mods = Object.keys(counts).sort((a, b) => modOrder(a) - modOrder(b) || collator.compare(a, b));
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  const li = (mod, label, n, ico) => `<li data-mod="${esc(mod)}" class="${state.mod === mod ? 'on' : ''}"><span class="mico${ico ? '' : ' all'}" style="${ico}">${ico ? '' : '∗'}</span><span>${esc(label)}</span><span class="n">${n}</span></li>`;
  let h = li('', 'Все моды', total, '');
  for (const m of mods) {
    h += li(m, m === C.vanillaMod ? 'Minecraft (оригинал)' : m, counts[m], modIcon(m));
    if (m === C.vanillaMod) h += '<li class="sep"></li>';
  }
  $('#mods').innerHTML = h;
}
function buildCats() {
  const cats = [...new Set(ROWS.filter(r => !state.mod || r.mod === state.mod).map(r => r.cat).filter(Boolean))].sort(collator.compare);
  if (state.cat && !cats.includes(state.cat)) state.cat = '';
  $('#cat').innerHTML = '<option value="">Все категории</option>' + cats.map(c => `<option${c === state.cat ? ' selected' : ''}>${esc(c)}</option>`).join('');
}

// ---- адрес страницы хранит фильтры, чтобы ссылкой можно было поделиться ----
function saveHash() {
  if (!location.hash.startsWith('#/') || location.hash.startsWith('#/coins')) return;
  const p = new URLSearchParams();
  for (const k of ['q', 'mod', 'cat']) if (state[k]) p.set(k, state[k]);
  if (state.sort !== 'name') p.set('sort', state.sort);
  if (state.qty !== 'lot') p.set('qty', state.qty);
  if (!state.priced) p.set('all', '1');
  history.replaceState(null, '', '#/' + (p.toString() ? '?' + p : ''));
}
function readHash() {
  const p = new URLSearchParams((location.hash.split('?')[1]) || '');
  state.q = p.get('q') || ''; state.mod = p.get('mod') || ''; state.cat = p.get('cat') || '';
  state.sort = p.get('sort') || 'name'; state.qty = p.get('qty') === '64' ? '64' : 'lot'; state.priced = !p.get('all');
}

let started = false;
function route() {
  const economy = location.hash.startsWith('#/');
  const coins = location.hash.startsWith('#/coins');
  $('#home').classList.toggle('hidden', economy);
  $('.tabs').classList.toggle('hidden', !economy);
  $('.foot').classList.toggle('hidden', !economy);
  $('#page-coins').classList.toggle('hidden', !coins);
  $('#page-prices').classList.toggle('hidden', !economy || coins);
  highlightSection(economy ? 'economy' : 'home');
  document.title = (coins ? 'Монеты' : economy ? 'Цены' : 'Главная') + ' · States & Nations Wiki';
  document.querySelectorAll('.tabs a').forEach(a => {
    const active = (a.dataset.page === 'coins') === coins;
    a.classList.toggle('active', active);
    if (active) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });
  if (economy && !started) {
    started = true;
    init();
  }
  window.scrollTo(0, 0);
}

function coinPage() {
  $('#coin-table').innerHTML = '<tr><th></th><th>Монета</th><th>В шестерёнках</th></tr>' +
    COINS.map(c => `<tr><td><i style="${coinIcon(c.id, 28)}"></i></td><td>${c.ru}</td><td>${c.val.toLocaleString('ru')}</td></tr>`).join('');
  const upd = () => { const v = num($('#calc-in').value) || 0; $('#calc-out').innerHTML = coinsHTML(v, 24); };
  $('#calc-in').addEventListener('input', upd); upd();
}

async function init() {
  readHash();
  $('#q').value = state.q; $('#sort').value = state.sort; $('#qty').value = state.qty; $('#priced').checked = state.priced;
  try { ICONS = await (await fetch('icons/index.json')).json(); } catch (e) { ICONS = { items: {}, mods: {}, sheets: [], sizes: [] }; }
  coinPage();
  try { ROWS = await loadData(); }
  catch (e) { $('#status').textContent = 'Не удалось загрузить цены: ' + e.message; $('#status').classList.add('err'); return; }
  buildMods(); buildCats(); applyFilters();

  let t; $('#q').addEventListener('input', e => { clearTimeout(t); t = setTimeout(() => { state.q = e.target.value; applyFilters(); }, 150); });
  $('#cat').addEventListener('change', e => { state.cat = e.target.value; applyFilters(); });
  $('#sort').addEventListener('change', e => { state.sort = e.target.value; applyFilters(); });
  $('#qty').addEventListener('change', e => { state.qty = e.target.value; applyFilters(); });
  $('#priced').addEventListener('change', e => { state.priced = e.target.checked; buildMods(); applyFilters(); });
  $('#mods').addEventListener('click', e => {
    const li = e.target.closest('li[data-mod]'); if (!li) return;
    state.mod = li.dataset.mod; buildMods(); buildCats(); applyFilters();
    window.scrollTo({ top: 0 });
  });
  new IntersectionObserver(es => { if (es[0].isIntersecting && shown < VIEW.length) renderMore(); }, { rootMargin: '600px' }).observe($('#more'));
}
window.addEventListener('hashchange', route);
route();
})();
