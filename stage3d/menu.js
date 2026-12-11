// The game's shell: the pause sheet (settings, controls, the little things
// found), the title's main button, and the credits.
const $ = (id) => document.getElementById(id);
const PAW = '<svg viewBox="0 0 64 64"><ellipse cx="32" cy="40" rx="13" ry="11"/><ellipse cx="17" cy="26" rx="5.5" ry="7"/><ellipse cx="27" cy="18" rx="5.5" ry="7.5"/><ellipse cx="38" cy="18" rx="5.5" ry="7.5"/><ellipse cx="48" cy="26" rx="5.5" ry="7"/></svg>';
const TOUCH = ['点一下地方、东西或人：走过去', '手指在小猫身上来回划：摸摸它', '按住小猫不放：打呼噜', '右下角的圆钮：叫一声'];
const KEYS = '方向键或 WASD 走 · Shift 跑 · 空格 跳 · E 互动 · Q 叫一声 · M 静音 · Esc 暂停';
const CREDITS = [
  ['音乐', 'Down by the Salley Gardens（爱尔兰民谣），Joanie Madden 演奏'],
  ['字体', '霞鹜文楷 LXGW WenKai（SIL OFL 1.1）'],
  ['音效', '脚步声取自 Kenney「Impact Sounds」（CC0）'],
  ['程序', 'three.js · Spark']
];
const ASK = {
  restart: { text: '这一章会从头开始。', yes: '重玩' },
  title: { text: '回到标题，这一章下次从头开始。', yes: '回到标题' }
};
const name = (a, sep) => [a.chapter, a.title].filter(Boolean).join(sep);

// audio: GameAudio. store: { get, set } over the save record. acts: story.js ACTS.
// little: [{ id, act, text }], found ids in the record's `little`.
// chapter(): the chapter index playing. ready(): whether a game is on and no memory is open.
// start(index): begin the story at a chapter (from the title). first: the chapter a ?act= link names, or null.
// onPause(on): the game lets go of what it held (keys, a finger on the cat).
// test: never pause on its own (automated players).
export function initMenu({ audio, store, acts, little = [], chapter, ready, start, first = null, onPause = () => {}, test = false }) {
  const coarse = matchMedia('(pointer:coarse)').matches;
  const settings = { music: 1, sfx: 1, muted: false, ...store.get().settings };
  const save = () => store.set({ ...store.get(), settings: { ...settings } });
  audio.setVolume('music', settings.music);
  audio.setVolume('sfx', settings.sfx);
  audio.setMuted(settings.muted);
  const ui = (sound, ...args) => audio.ui(sound, ...args);

  // ------------------------------------------------------------ pause sheet
  const el = document.createElement('div');
  el.id = 'pause';
  el.innerHTML = `<div class="sheet" role="dialog" aria-label="暂停"><div class="cols">
    <div class="col">
      <h1>暂停</h1><p class="sub"></p>
      <div class="acts">
        <div class="row now"><button data-do="resume">继续</button><button class="soft" data-do="restart">重玩这一章</button><button class="soft" data-do="title">回到标题</button></div>
        <div class="row ask" hidden><span></span><button data-do="yes">重玩</button><button class="soft" data-do="no">算了</button></div>
      </div>
      <div class="sound">
        <label><span>音乐</span><input type="range" min="0" max="100" step="1" data-k="music"></label>
        <label><span>音效</span><input type="range" min="0" max="100" step="1" data-k="sfx"></label>
        <button class="switch" role="switch" data-do="mute"><span>静音</span><i></i></button>
      </div>
    </div>
    <div class="col">
      <h2>操作</h2>
      <ul class="how">${TOUCH.map((t) => `<li>${t}</li>`).join('')}${coarse ? '' : `<li class="keys">${KEYS.split(' · ').map((k, i, all) => `<span>${k}${i < all.length - 1 ? ' ·' : ''}</span>`).join(' ')}</li>`}</ul>
      <section class="little"${little.length ? '' : ' hidden'}><h2>它自己的小事<small></small></h2><div class="paws"></div><p class="said"></p></section>
    </div>
  </div></div>`;
  document.body.appendChild(el);
  const sheet = el.querySelector('.sheet'), now = el.querySelector('.now'), ask = el.querySelector('.ask');
  const sliders = [...el.querySelectorAll('input[type=range]')], mute = el.querySelector('.switch');
  let paused = false, asking = null, stopped = [];

  const showSound = () => {
    for (const s of sliders) { s.value = Math.round(settings[s.dataset.k] * 100); s.style.setProperty('--v', `${s.value}%`); }
    mute.setAttribute('aria-checked', String(settings.muted));
    $('menuBtn')?.classList.toggle('muted', settings.muted);
  };
  const setMuted = (on) => { settings.muted = on; audio.setMuted(on); save(); showSound(); };
  const showLittle = () => {
    if (!little.length) return;
    const found = new Set(store.get().little || []);
    el.querySelector('.little small').textContent = `${little.filter((l) => found.has(l.id)).length} / ${little.length}`;
    el.querySelector('.paws').innerHTML = little.map((l, i) => `<button class="paw${found.has(l.id) ? ' got' : ''}" data-i="${i}" aria-label="${found.has(l.id) ? l.text : '还没发现'}">${found.has(l.id) ? PAW : ''}</button>`).join('');
    const last = [...little].reverse().find((l) => found.has(l.id));
    say(last ? last.text : '还一件都没发现。', !last);
  };
  const say = (text, quiet = false) => {
    const p = el.querySelector('.said');
    p.textContent = text;
    p.classList.toggle('quiet', quiet);
  };
  const showAsk = (kind) => {
    asking = kind;
    now.hidden = Boolean(kind);
    ask.hidden = !kind;
    if (kind) {
      ask.querySelector('span').textContent = ASK[kind].text;
      ask.querySelector('[data-do=yes]').textContent = ASK[kind].yes;
      if (ask.contains(document.activeElement) || now.contains(document.activeElement)) ask.querySelector('[data-do=no]').focus({ preventScroll: true });
    }
  };

  // (A thing just found is held up on a card of its own, which sends it on to the album by itself: no pause under it.)
  const blocked = () => !ready() || paused || document.body.classList.contains('remembering') || document.querySelector('.found.show') || ['film', 'album', 'title', 'credits'].some((id) => $(id)?.classList.contains('show'));
  // A key moves the focus onto the sheet's buttons; a tap or a click leaves no ring on them.
  function open(byKey = false) {
    if (blocked()) return false;
    paused = true;
    onPause(true);
    audio.setPaused(true);
    stopped = [...document.querySelectorAll('video')].filter((v) => !v.paused);
    for (const v of stopped) v.pause();
    const i = chapter();
    el.querySelector('.sub').textContent = acts[i] ? name(acts[i], ' · ') : '';
    now.querySelector('[data-do=restart]').disabled = i < 0;
    showAsk(null);
    showSound();
    showLittle();
    sheet.scrollTop = 0;
    el.classList.add('show');
    ui('paper', 0.3);
    if (byKey) now.querySelector('[data-do=resume]').focus({ preventScroll: true });
    return true;
  }
  function close() {
    if (!paused) return;
    paused = false;
    el.classList.remove('show');
    document.activeElement?.blur?.();
    audio.setPaused(false);
    ui('paper', 0.22);
    for (const v of stopped) v.play().catch(() => {});
    stopped = [];
    onPause(false);
  }
  // Scripts cannot be stopped halfway: a chapter starts over, or the title comes back, on a fresh page.
  function leave(kind) {
    const q = new URLSearchParams(location.search);
    q.delete('act');
    if (kind === 'restart') q.set('act', chapter() + 1);
    const s = q.toString().replace(/=(?=&|$)/g, '');
    el.classList.add('away');
    setTimeout(() => location.assign(location.pathname + (s ? `?${s}` : '')), 450);
  }

  el.addEventListener('click', (e) => {
    if (!sheet.contains(e.target)) return close();
    const b = e.target.closest('button');
    if (!b || b.disabled) return;
    const what = b.dataset.do;
    if (what === 'resume') return close();
    if (what === 'restart' || what === 'title') { ui('tap', false, 0.45); return showAsk(what); }
    if (what === 'no') { ui('tap', false, 0.35); showAsk(null); return now.querySelector(`[data-do=${asking ?? 'resume'}]`)?.focus({ preventScroll: true }); }
    if (what === 'yes') { ui('tap', true, 0.45); return leave(asking); }
    if (what === 'mute') { setMuted(!settings.muted); return ui('tap', !settings.muted, 0.45); }
    if (b.classList.contains('paw')) {
      const l = little[Number(b.dataset.i)], found = b.classList.contains('got');
      ui('tap', found, found ? 0.4 : 0.25);
      b.animate([{ scale: 1 }, { scale: found ? 1.18 : 0.9 }, { scale: 1 }], { duration: 260, easing: 'ease-out' });
      return say(found ? l.text : '这一件还没发现。', !found);
    }
  });
  for (const s of sliders) {
    s.addEventListener('input', () => {
      settings[s.dataset.k] = s.value / 100;
      audio.setVolume(s.dataset.k, settings[s.dataset.k]);
      s.style.setProperty('--v', `${s.value}%`);
    });
    // The sound of a slider let go, at the level it now plays effects (the music speaks for itself).
    s.addEventListener('change', () => { save(); if (s.dataset.k === 'sfx') ui('tap', true, 0.55); });
  }

  showSound();
  const btn = $('menuBtn');
  btn.addEventListener('click', () => { if (!open()) ui('tap', false, 0.3); });

  // Keys reach the game only while it runs: a capture here comes first.
  addEventListener('keydown', (e) => {
    if (e.code === 'KeyM' && !e.repeat) {
      setMuted(!settings.muted);
      toast(settings.muted ? '静音' : '声音开');
      e.stopImmediatePropagation();
      return;
    }
    if (paused) {
      if (e.code === 'Escape' || (e.code === 'KeyP' && !e.repeat)) {
        if (e.code === 'Escape' && asking) { showAsk(null); ui('tap', false, 0.35); }
        else close();
        e.preventDefault();
      }
      e.stopImmediatePropagation();
      return;
    }
    if ((e.code === 'Escape' || e.code === 'KeyP') && !e.repeat && open(true)) {
      e.preventDefault();
      e.stopImmediatePropagation();
    }
  }, true);
  // Back from another app, a phone finds its game waiting under the pause sheet.
  if (!test) document.addEventListener('visibilitychange', () => { if (document.hidden) open(); });

  let toastTimer = 0;
  function toast(text) {
    let t = $('menuToast');
    if (!t) { t = document.createElement('div'); t.id = 'menuToast'; document.body.appendChild(t); }
    t.textContent = text;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), 1300);
  }

  // ------------------------------------------------------------ title
  const lastIndex = Math.max(0, acts.findIndex((a) => a.last));
  function titleButtons() {
    const saved = store.get(), at = saved.act ?? 0, done = (saved.reached ?? 0) > lastIndex;
    let main = { text: '开始', index: 0 }, fresh = false;
    if (first !== null) main = { text: '开始', index: first };
    else if (at > 0 && at < acts.length && !(done && at >= lastIndex)) { main = { text: `继续 · ${name(acts[at], ' ')}`, index: at }; fresh = true; }
    else if (done) main = { text: '再走一遍', index: 0 };
    $('start').textContent = main.text;
    $('start').dataset.i = main.index;
    $('start').classList.toggle('long', main.text.length > 4);
    $('fresh').hidden = !fresh;
  }
  $('start').addEventListener('click', () => { ui('tap', true, 0.4); start(Number($('start').dataset.i)); });
  $('fresh').addEventListener('click', () => { ui('tap', false, 0.4); start(0); });
  $('thanks').addEventListener('click', () => { ui('paper', 0.3); credits(false); });
  titleButtons();

  // ------------------------------------------------------------ credits
  const cr = document.createElement('div');
  cr.id = 'credits';
  cr.innerHTML = `<div class="sheet"><h1>猫的旅程</h1>
    <p class="lead">故事来自两个人和一只猫的真实生活。标着 ✎ 的部分是想象。</p>
    <dl>${CREDITS.map(([k, v]) => `<div><dt>${k}</dt><dd>　${v}</dd></div>`).join('')}</dl>
    <p class="thanks">谢谢你陪它走完这一程。</p>
    <button type="button">回到标题</button></div>`;
  document.body.appendChild(cr);
  let creditsDone = null;
  // After the story the credits stand alone (resolved by their button); from the title they lie over it.
  function credits(after = true) {
    cr.classList.toggle('after', after);
    cr.classList.add('show');
    // (An automated player has no finger for the button.)
    if (test) setTimeout(closeCredits, 1500);
    return new Promise((resolve) => { creditsDone = resolve; });
  }
  const closeCredits = () => {
    if (!cr.classList.contains('show')) return;
    cr.classList.remove('show');
    titleButtons();
    creditsDone?.();
    creditsDone = null;
  };
  cr.addEventListener('click', (e) => {
    const onButton = e.target.closest('button');
    if (!onButton && (cr.classList.contains('after') || cr.querySelector('.sheet').contains(e.target))) return;
    ui('tap', false, 0.4);
    closeCredits();
  });
  addEventListener('keydown', (e) => {
    if (e.code === 'Escape' && cr.classList.contains('show') && !cr.classList.contains('after')) { closeCredits(); e.stopImmediatePropagation(); }
  }, true);

  return { get paused() { return paused; }, open, close, credits, titleButtons };
}
