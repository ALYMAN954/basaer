'use strict';
{
const CATS = [['stories', 'قصص من السنة'], ['verses', 'آيات'], ['surahs', 'سور كاملة'], ['duas', 'أدعية وأذكار'],
  ['advice', 'مواعظ'], ['reciters', 'قرّاء'], ['other', 'أخرى']];
const CAT = Object.fromEntries(CATS);
const app = document.getElementById('app'), toastEl = document.getElementById('toast');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const norm = s => String(s ?? '').normalize('NFKC').replace(/[\u0610-\u061a\u0640\u064b-\u065f\u0670\u06d6-\u06ed]/g, '')
  .replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي').replace(/ء/g, '')
  .replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
const nf = new Intl.NumberFormat('en');
const df = new Intl.DateTimeFormat('ar-u-ca-gregory-nu-latn', {day: 'numeric', month: 'long', year: 'numeric'});
const views = n => n === 1 ? 'مشاهدة واحدة' : n === 2 ? 'مشاهدتان' : n % 100 >= 3 && n % 100 <= 10 ? nf.format(n) + ' مشاهدات' : nf.format(n) + ' مشاهدة';
const clips = n => n === 1 ? 'مقطع واحد' : n === 2 ? 'مقطعان' : n % 100 >= 3 && n % 100 <= 10 ? n + ' مقاطع' : n + ' مقطعًا';
const time = s => s ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : '';
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem('basaer.' + k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('basaer.' + k, JSON.stringify(v)); } catch { /* التصفح الخاص */ } }
};
const icon = {
  play: '<svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>',
  heart: '<svg viewBox="0 0 24 24"><path d="M12 20S4 15 4 9a4.300 4.300 0 0 1 8-2 4.300 4.300 0 0 1 8 2c0 6-8 11-8 11z"/></svg>',
  share: '<svg viewBox="0 0 24 24"><path d="M4 20l1.300-4A8 8 0 1 1 8 18.700zM9 9c0 3 3 6 6 6l1-2-2-1-1 1-2-2 1-1-1-2z"/></svg>',
  link: '<svg viewBox="0 0 24 24"><path d="M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1M14 10a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1"/></svg>',
  find: '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.500"/><path d="m16 16 4 4"/></svg>'
};
let all = [], byId = {}, state = {q: '', cat: '', sort: 'new'}, player = null, tick = 0, token = 0, toastT = 0;

const toast = m => { toastEl.textContent = m; toastEl.className = 'on'; clearTimeout(toastT); toastT = setTimeout(() => toastEl.className = '', 2200); };
const thumb = v => `https://i.ytimg.com/vi/${v.id}/${v.short ? 'oar2' : 'mqdefault'}.jpg`;
const ayahs = v => v.ayah ? (v.ayah[0] === v.ayah[1] ? `آية ${v.ayah[0]}` : `الآيات ${v.ayah[0]}–${v.ayah[1]}`) : '';
const sub = v => [v.cat === 'verses' && v.surahName ? `سورة ${v.surahName}، ${ayahs(v)}` : '', v.cat !== 'reciters' && v.reciter].filter(Boolean).join(' · ');
const pic = (v, lazy = true) => `<img src="${thumb(v)}" alt="" ${lazy ? 'loading="lazy"' : ''} data-id="${v.id}">`;
// بعض المقاطع ليس لها صورة طولية
document.addEventListener('error', e => { const i = e.target; if (i.dataset?.id && !i.dataset.f) { i.dataset.f = 1; i.src = `https://i.ytimg.com/vi/${i.dataset.id}/hqdefault.jpg`; } }, true);

const box = v => {
  const p = store.get('pos', {})[v.id];
  return `<span class="th">${pic(v)}${v.dur ? `<i>${time(v.dur)}</i>` : ''}${p ? `<span class="bar"><b style="width:${Math.min(100, p.t / p.d * 100)}%"></b></span>` : ''}</span>`;
};
const card = v => `<a class="card ${v.short ? '' : 'wide'}" href="#/v/${v.id}">${box(v)}<strong>${esc(v.title)}</strong><small>${esc(sub(v)) || views(v.views)}</small></a>`;
const item = v => `<li><a class="item ${v.short ? '' : 'wide'}" href="#/v/${v.id}">${box(v)}<span><strong>${esc(v.title)}</strong>${sub(v) ? `<small>${esc(sub(v))}</small>` : ''}<small>${[time(v.dur), views(v.views), df.format(new Date(v.date))].filter(Boolean).join(' · ')}</small></span></a></li>`;
const row = (title, list, href) => list.length ? `<section><div class="head"><h2>${title}</h2>${href ? `<a href="${href}">عرض الكل (${list.length})</a>` : ''}</div><div class="row">${list.slice(0, 14).map(card).join('')}</div></section>` : '';

function home() {
  const top = all.find(v => v.cat === 'stories') || all[0];
  const pos = store.get('pos', {});
  const cont = Object.entries(pos).sort((a, b) => b[1].at - a[1].at).map(([id]) => byId[id]).filter(Boolean);
  app.innerHTML = `<div class="hero"><div class="say"><h1>${esc(top.title)}</h1>
    <p>${esc(top.hadith?.lessons?.[0] || sub(top) || 'أحدث مقاطع القناة')}${top.hadith ? `<br>${esc(top.hadith.source)}` : ''}</p>
    <a class="btn main" href="#/v/${top.id}">${icon.play}شاهد القصة</a></div>
    <a class="pic" href="#/v/${top.id}" aria-label="شغّل ${esc(top.title)}">${pic(top, false)}<span class="play">${icon.play}</span></a></div>`
    + row('أكمل المشاهدة', cont) + row('الجديد', all.slice(0, 10), '').replace('عرض الكل', '')
    + CATS.map(([k, n]) => row(n, all.filter(v => v.cat === k), '#/index/' + k)).join('');
}

// بداية الكلمة تكفي، والكلمة القصيرة (يس، ق) لازم تطابق كاملة
const hit = (hay, w) => ['', 'ال', 'و', 'وال', 'ب', 'لل'].some(p => hay.includes(' ' + p + w + (w.length < 3 ? ' ' : '')));

function results() {
  const words = norm(state.q).split(' ').filter(Boolean);
  let l = all.filter(v => (!state.cat || v.cat === state.cat) && words.every(w => hit(v.hay, w)));
  if (state.sort === 'views') l = [...l].sort((a, b) => b.views - a.views);
  if (state.sort === 'mushaf') l = l.filter(v => v.surah).sort((a, b) => a.surah - b.surah || (a.ayah?.[0] || 0) - (b.ayah?.[0] || 0));
  document.getElementById('count').textContent = l.length ? clips(l.length) : '';
  let last = 0;
  document.getElementById('list').innerHTML = l.map(v => {
    const h = state.sort === 'mushaf' && v.surah !== last ? `<li class="sura">سورة ${esc(v.surahName)}</li>` : '';
    last = v.surah;
    return h + item(v);
  }).join('') || `<li class="sura empty">ما لقينا مقطعًا بهذا البحث. جرّب كلمة أقصر أو قسمًا ثانيًا.</li>`;
}

function index(cat) {
  state.cat = CAT[cat] ? cat : '';
  app.innerHTML = `<div class="tools"><h1>الفهرس</h1><div class="find">
    <label>${icon.find}<input id="q" type="search" placeholder="ابحث بالعنوان أو السورة أو القارئ" aria-label="بحث" value="${esc(state.q)}" autocomplete="off"></label>
    <select id="sort" aria-label="الترتيب"><option value="new">الأحدث</option><option value="views">الأكثر مشاهدة</option><option value="mushaf">ترتيب المصحف</option></select></div>
    <div class="chips"><button data-cat="" aria-pressed="${!state.cat}">الكل</button>${CATS.filter(([k]) => all.some(v => v.cat === k)).map(([k, n]) => `<button data-cat="${k}" aria-pressed="${state.cat === k}">${n}</button>`).join('')}</div>
    <p class="count" id="count" aria-live="polite"></p></div><ul class="list" id="list"></ul>`;
  const sort = document.getElementById('sort');
  sort.value = state.sort;
  sort.onchange = () => { state.sort = sort.value; results(); };
  document.getElementById('q').oninput = e => { state.q = e.target.value; results(); };
  app.querySelector('.chips').onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    state.cat = b.dataset.cat;
    app.querySelectorAll('.chips button').forEach(x => x.setAttribute('aria-pressed', x === b));
    history.replaceState(null, '', '#/index' + (state.cat ? '/' + state.cat : ''));
    results();
  };
  results();
}

function saved() {
  const l = store.get('fav', []).map(id => byId[id]).filter(Boolean);
  app.innerHTML = `<div class="tools"><h1>المفضلة</h1></div>` + (l.length ? `<ul class="list">${l.map(item).join('')}</ul>`
    : `<div class="empty"><p>ما حفظت أي مقطع بعد. اضغط «حفظ» تحت أي مقطع ليظهر هنا.</p><a class="btn main" href="#/index">تصفّح الفهرس</a></div>`);
}

function watch(id) {
  const v = byId[id];
  if (!v) { app.innerHTML = `<div class="empty"><p>هذا المقطع غير موجود.</p><a class="btn main" href="#/index">تصفّح الفهرس</a></div>`; return; }
  const group = all.filter(x => x.cat === v.cat), i = group.indexOf(v), prev = group[i - 1], next = group[i + 1];
  const fav = store.get('fav', []).includes(id), h = v.hadith, long = h && h.text.length > 700;
  app.innerHTML = `<div class="watch ${v.short ? '' : 'wide'}"><div class="frame"><div id="yt"></div></div><div class="info">
    <h1>${esc(v.title)}</h1><small>${[sub(v), views(v.views), df.format(new Date(v.date))].filter(Boolean).map(esc).join(' · ')}</small>
    <div class="acts"><button class="btn" id="fav" aria-pressed="${fav}">${icon.heart}<span>${fav ? 'محفوظ' : 'حفظ'}</span></button>
    <a class="btn" id="wa" target="_blank" rel="noopener">${icon.share}واتساب</a><button class="btn" id="copy">${icon.link}نسخ الرابط</button>
    <a class="btn" target="_blank" rel="noopener" href="https://www.youtube.com/${v.short ? 'shorts/' : 'watch?v='}${id}">افتح في يوتيوب</a></div>
    ${v.verse ? `<p class="verse">${v.verse.map(([n, t]) => `${esc(t)} <span>﴿${n.toLocaleString('ar-EG')}﴾</span>`).join(' ')}</p><p class="ref">سورة ${esc(v.surahName)}، ${ayahs(v)}</p>` : ''}
    ${h ? `<h2>نص الحديث</h2><p class="had ${long ? 'fold' : ''}" id="had">${esc(h.text)}</p>${long ? '<button class="btn" id="more">اقرأ الحديث كاملًا</button>' : ''}<p class="ref">${h.url ? `<a target="_blank" rel="noopener" href="${esc(h.url)}">${esc(h.source)}</a>` : esc(h.source)}</p>
      ${h.lessons ? `<h2>ماذا نستفيد؟</h2><ul>${h.lessons.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}` : ''}
    <div class="hop">${prev ? `<a class="btn" href="#/v/${prev.id}">السابق</a>` : '<span></span>'}${next ? `<a class="btn main" href="#/v/${next.id}">التالي</a>` : ''}</div>
    </div></div>` + row('من نفس القسم', group.filter(x => x !== v), '');
  const url = new URL(`v/${id}.html`, location.href.split('#')[0]).href;
  document.getElementById('wa').href = 'https://wa.me/?text=' + encodeURIComponent(v.title + '\n' + url);
  document.getElementById('copy').onclick = async () => {
    try { await navigator.clipboard.writeText(url); toast('تم نسخ الرابط'); } catch { prompt('انسخ الرابط:', url); }
  };
  document.getElementById('fav').onclick = e => {
    const l = store.get('fav', []), on = !l.includes(id), b = e.currentTarget;
    store.set('fav', on ? [id, ...l] : l.filter(x => x !== id));
    b.setAttribute('aria-pressed', on); b.querySelector('span').textContent = on ? 'محفوظ' : 'حفظ';
    toast(on ? 'انحفظ في المفضلة' : 'انحذف من المفضلة');
  };
  const more = document.getElementById('more');
  if (more) more.onclick = () => { document.getElementById('had').classList.remove('fold'); more.remove(); };
  play(v);
}

let api;
const loadApi = () => api ||= new Promise((ok, no) => {
  window.onYouTubeIframeAPIReady = ok;
  const s = document.createElement('script');
  s.src = 'https://www.youtube.com/iframe_api';
  s.onerror = () => { api = null; no(); };
  document.head.append(s);
});
function keep(v) {
  try {
    const t = player.getCurrentTime(), d = player.getDuration(), pos = store.get('pos', {});
    if (!d) return;
    if (t > 4 && t < d - 4) pos[v.id] = {t: Math.floor(t), d: Math.floor(d), at: Date.now()};
    else if (t >= d - 4) delete pos[v.id];
    store.set('pos', pos);
  } catch { /* المشغّل لم يجهز */ }
}
function stop() { clearInterval(tick); token++; if (player) { try { player.destroy(); } catch { /* أُزيل */ } player = null; } }
async function play(v) {
  const my = token;
  try { await loadApi(); } catch {
    const y = document.getElementById('yt');
    if (y && my === token) y.innerHTML = '<p class="wait">تعذّر تشغيل المقطع. تأكد من اتصال الإنترنت.</p>';
    return;
  }
  if (my !== token) return;
  const start = store.get('pos', {})[v.id]?.t || 0;
  const p = player = new YT.Player('yt', {
    videoId: v.id, width: '100%', height: '100%',
    playerVars: {playsinline: 1, rel: 0, start, hl: 'ar', origin: location.origin},
    events: {onStateChange: e => {
      if (p !== player) return;
      clearInterval(tick);
      if (e.data === 1) tick = setInterval(() => keep(v), 2000); else if (e.data === 2 || e.data === 0) keep(v);
    }}
  });
}

let from = '', listY = 0;
addEventListener('scroll', () => { if (from === 'index' && location.hash.startsWith('#/index')) listY = scrollY; }, {passive: true});
history.scrollRestoration = 'manual';
function route() {
  stop();
  const [, page, arg] = location.hash.split('/');
  const tab = page === 'index' || page === 'saved' ? page : page === 'v' ? '' : 'home';
  document.querySelectorAll('.tabs a').forEach(a => a.dataset.tab === tab ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  page === 'index' ? index(arg) : page === 'saved' ? saved() : page === 'v' ? watch(arg) : home();
  document.title = page === 'v' && byId[arg] ? byId[arg].title + ' - بصائر وهداية' : 'بصائر وهداية';
  scrollTo(0, page === 'index' && from === 'v' ? listY : 0); // الرجوع لنفس المكان في الفهرس
  from = page;
}

fetch('data/videos.json').then(r => { if (!r.ok) throw 0; return r.json(); }).then(d => {
  all = d.videos;
  for (const v of all) {
    byId[v.id] = v;
    v.hay = ' ' + norm([v.title, v.raw, v.surahName && 'سورة ' + v.surahName, v.reciter, CAT[v.cat], v.hadith?.text, v.verse?.length && v.title].join(' ')) + ' ';
  }
  addEventListener('hashchange', route);
  route();
}).catch(() => { app.innerHTML = '<p class="wait">تعذّر تحميل المقاطع. تأكد من الإنترنت ثم أعد فتح التطبيق.</p>'; });
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
}
