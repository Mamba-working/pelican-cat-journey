// The album: kraft pages, one memory a spread. Left, the photo (or the slot
// shaped like the thing the cat must bring); right, the pop-up stage that
// stands up from the page with the memory playing in its frame.
//
// Filling a page is the player's to do, one gesture at a time: the thing
// flies into its slot, the player rubs the milky photo until it shows, pulls
// the paper scene up, taps its frame to watch the day, and closes the album.
const $ = (s, el = document) => el.querySelector(s);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const PAW = '<svg viewBox="0 0 64 64"><ellipse cx="32" cy="40" rx="13" ry="11"/><ellipse cx="17" cy="26" rx="5.5" ry="7"/><ellipse cx="27" cy="18" rx="5.5" ry="7.5"/><ellipse cx="38" cy="18" rx="5.5" ry="7.5"/><ellipse cx="48" cy="26" rx="5.5" ry="7"/></svg>';

export class Album {
  // pages: [{ id, kind: 'cover'|'memory'|'later', title, photo, back, note, pop, frame, clip, stills, item, flip }]
  constructor(pages, { sound, items, hug, save, firstBack, video, wait, auto }) {
    this.pages = pages;
    this.sound = sound;
    this.items = items;
    this.hug = hug;
    this.save = save;
    this.firstBack = firstBack;
    // One video element for every memory: iOS lets it play with sound once it
    // has been started by a tap (see main.js, unlockVideo).
    this.video = video;
    this.wait = wait;
    this.auto = auto;
    this.root = $('#album');
    this.left = $('.page.l', this.root);
    this.right = $('.page.r', this.root);
    this.promptEl = $('#albumPrompt');
    this.filled = new Set(save.filled || []);
    this.sealed = save.sealed !== false;
    this.laterShown = Boolean(save.later);
    this.at = 0;
    this.busy = false;
    $('#albumClose').onclick = () => this.close();
    this.root.querySelectorAll('#albumNav button').forEach((b) => { b.onclick = () => this.turn(Number(b.dataset.d)); });
    this.root.addEventListener('click', (e) => { if (e.target === this.root) this.close(); });
    let sx = null;
    this.root.addEventListener('pointerdown', (e) => { if (!e.target.closest('.corner,.photo,.page.r')) sx = e.clientX; });
    this.root.addEventListener('pointerup', (e) => { if (sx !== null && Math.abs(e.clientX - sx) > 60) this.turn(e.clientX < sx ? 1 : -1); sx = null; });
  }

  persist() {
    this.save.filled = [...this.filled];
    this.save.sealed = this.sealed;
    this.save.later = this.laterShown;
    this.save.store();
  }

  index(id) { return this.pages.findIndex((p) => p.id === id); }

  // The line under the book that says what to do now ('' hides it).
  prompt(text) {
    this.promptEl.textContent = text;
    this.promptEl.classList.toggle('show', Boolean(text));
  }

  open(at = this.at) {
    this.at = Math.max(0, Math.min(this.pages.length - 1, at));
    this.render();
    this.root.classList.add('show');
    this.sound?.paper();
    return new Promise((r) => { this.onClose = r; });
  }

  close() {
    if (this.busy) return;
    this.root.classList.remove('show', 'working');
    this.stopVideo();
    this.prompt('');
    $('#albumClose').classList.remove('call');
    this.sound?.paper(0.2);
    const r = this.onClose;
    this.onClose = null;
    r?.();
  }

  turn(d) {
    if (this.busy) return;
    this.flipTo(this.at + d);
  }

  // The page turns as a leaf of paper does: the old page lifts off its side
  // and comes over the spine, the next spread already lying under it, and
  // what was printed on its back comes down as the other page. A turn asked
  // for while one is under way lets that one land at once.
  flipTo(to, seconds = 0.72) {
    to = Math.max(0, Math.min(this.pages.length - 1, to));
    if (to === this.at) return Promise.resolve();
    this.turning?.();
    const fwd = to > this.at, book = this.left.parentNode;
    const oldL = this.left.cloneNode(true), oldR = this.right.cloneNode(true);
    this.at = to;
    this.render();
    this.sound?.paper();
    // The leaf: its face the old page of the side it leaves, its back the new page of the side it lands on.
    const leaf = document.createElement('div');
    leaf.className = `turnleaf ${fwd ? 'fwd' : 'bwd'}`;
    const face = fwd ? oldR : oldL, back = (fwd ? this.left : this.right).cloneNode(true);
    face.classList.add('face');
    back.classList.add('back');
    // The side it lands on keeps its old page until the leaf is down on it.
    const under = fwd ? oldL : oldR;
    under.classList.add('under');
    const shade = document.createElement('div');
    shade.className = `leafshade ${fwd ? 'fwd' : 'bwd'}`;
    leaf.append(face, back);
    book.append(under, shade, leaf);
    const turn = fwd ? -180 : 180, ms = seconds * 1000, ease = 'cubic-bezier(.42,.02,.3,1)';
    const anim = leaf.animate([{ transform: 'perspective(2200px) rotateY(0deg)' }, { transform: `perspective(2200px) rotateY(${turn}deg)` }], { duration: ms, easing: ease, fill: 'forwards' });
    // Edge-on it is in its own shade. (On each side of the leaf, not on the leaf: a filter there would press its two sides into one.)
    for (const side of [face, back]) side.animate([{ filter: 'brightness(1)' }, { filter: 'brightness(.8)' }, { filter: 'brightness(1)' }], { duration: ms, easing: ease });
    shade.animate([{ opacity: 0 }, { opacity: 0.55, offset: 0.45 }, { opacity: 0 }], { duration: ms, easing: ease });
    return new Promise((resolve) => {
      const land = () => {
        if (this.turning !== land) return;
        this.turning = null;
        anim.cancel();
        leaf.remove();
        under.remove();
        shade.remove();
        resolve();
      };
      this.turning = land;
      anim.finished.then(land, land);
    });
  }

  head(p) { return `<div class="pg-title">${p.title}</div><div class="pg-no">${this.at} / ${this.pages.length - 1}</div>`; }

  // A page as it is now (for leafing through).
  render() {
    const p = this.pages[this.at];
    this.stopVideo();
    if (p.kind === 'cover') {
      this.left.classList.remove('later');
      this.right.classList.remove('later');
      this.left.innerHTML = `<div class="cover-title"><div><b>我们要一起做的事</b><span>一本旧相册</span></div></div>`;
      this.right.innerHTML = `<div class="cover-title"><div><span>（后面还都是空页）</span></div></div>${this.stamp(70, 76)}`;
      return;
    }
    if (p.kind === 'later') {
      const shown = this.laterShown && p.photo;
      this.left.innerHTML = `<div class="pg-title">以后</div><div class="pg-no">${this.at} / ${this.pages.length - 1}</div>` + (shown ? this.photoHTML(p, true) + `<div class="pg-note imagined">${p.note}</div>` : '');
      this.left.classList.toggle('later', !shown);
      this.right.innerHTML = `<div class="pg-title" style="left:50%;top:50%;transform:translate(-50%,-50%);opacity:.4">以后</div>`;
      this.right.classList.add('later');
      return;
    }
    this.left.classList.remove('later');
    this.right.classList.remove('later');
    const done = this.filled.has(p.id);
    this.left.innerHTML = this.head(p) + (done ? this.photoHTML(p, true) + this.keepHTML(p) + `<div class="pg-note ${p.imagined ? 'imagined' : ''}">${p.note}</div>` : this.slotHTML(p));
    this.right.innerHTML = done ? this.popHTML(p) : this.stamp(60, 64);
    if (done) {
      const ph = $('.photo', this.left);
      ph.onclick = () => this.tapPhoto(p, ph);
      $('.pop .play', this.right)?.addEventListener('click', () => this.playMemory(p));
      if (p.flip) this.wireFlipbook(p);
      requestAnimationFrame(() => $('.pop', this.right)?.classList.add('up'));
      this.frameStill(p);
    }
  }

  stamp(x, y) { return `<div class="paw-stamp" style="left:${x}%;top:${y}%">${PAW}</div>`; }

  // The first photo is held down by a strip of tape until the very end.
  photoHTML(p, developed) {
    const first = p.id === this.pages[1].id, sealed = first && this.sealed;
    return `<div class="photo ${developed ? 'developed' : ''} ${sealed ? '' : 'unsealed'}" style="transform:rotate(${p.tilt ?? -2}deg)">
      <div class="face"><img src="${p.photo}" alt=""><div class="tape tl"></div><div class="tape br"></div></div>
      <div class="back">${first ? this.firstBack : p.back}</div>${first ? '<div class="seal"></div>' : ''}</div>`;
  }

  slotHTML(p) {
    const it = this.items[p.item];
    return `<div class="slot">${it ? `<img src="${it.src}" alt="">` : ''}</div>` + (it ? `<div class="what">这一页，等着一样东西：${it.name}</div>` : '');
  }

  // The thing that brought the photo out stays on its page, taped by the
  // photo's corner with its name: what it stands for is the page's own note.
  keepHTML(p) {
    const it = this.items[p.item];
    return it ? `<div class="keep" title="${it.what || ''}"><img src="${it.src}" alt=""><span>${it.name}</span></div>` : '';
  }

  // Frames are measured on the pop-up image (3:2). The pop box on the page is
  // narrower (92% x 80% of a 0.95 page = 1.09:1) and the image covers it, so
  // its sides are cut off; move the frame into the box's own fractions.
  popHTML(p) {
    const shown = (0.92 * 0.95) / 0.8 / 1.5, cut = (1 - shown) / 2;
    const f = [(p.frame[0] - cut) / shown, p.frame[1], p.frame[2] / shown, p.frame[3]];
    const inner = p.flip ? `<div class="flipbook"><img src="" alt=""></div>` : `<img class="still" src="${p.stills?.[0] || p.photo}" alt="">`;
    return `<div class="pop"><img class="stage" src="${p.pop}" alt="">
      <div class="frame" style="left:${f[0] * 100}%;top:${f[1] * 100}%;width:${f[2] * 100}%;height:${f[3] * 100}%">${inner}</div>
      <div class="front"></div>
      ${p.clip ? '<button class="play">▶ 再看一次</button>' : ''}</div>` + (p.flip ? '<div class="corner"></div>' : '');
  }

  // Photos turn over to show the line on their back. The first one is taped shut.
  tapPhoto(p, el) {
    if (p.id === this.pages[1].id && this.sealed) {
      el.animate([{ transform: 'rotate(-2deg)' }, { transform: 'rotate(1deg) rotateY(18deg)' }, { transform: 'rotate(-2deg)' }], { duration: 500 });
      this.sound?.tap(false, 0.2);
      this.say?.('这张被胶带粘住了，翻不开。');
      this.onSealedTap?.();
      return;
    }
    el.classList.toggle('flip');
    this.sound?.paper(0.25);
  }

  // Stills in the frame cross-fade slowly while the page is open.
  frameStill(p) {
    if (!p.stills || p.stills.length < 2 || p.flip) return;
    clearInterval(this.stillTimer);
    let i = 0;
    const img = $('.pop .frame .still', this.right);
    if (!img) return;
    img.style.transition = 'opacity .5s';
    this.stillTimer = setInterval(() => { if (!img.isConnected) return clearInterval(this.stillTimer); i = (i + 1) % p.stills.length; img.style.opacity = 0; setTimeout(() => { img.src = p.stills[i]; img.style.opacity = 1; }, 500); }, 2600);
  }

  wireFlipbook(p) {
    const H = this.hug, img = $('.flipbook img', this.right), corner = $('.corner', this.right);
    if (!H || !img || !corner) return;
    let f = 0;
    const show = (k) => { f = ((k % H.length) + H.length) % H.length; img.src = H[f]; };
    show(0);
    let x0 = null, f0 = 0;
    corner.addEventListener('pointerdown', (e) => { e.stopPropagation(); x0 = e.clientX; f0 = f; corner.setPointerCapture(e.pointerId); });
    corner.addEventListener('pointermove', (e) => { if (x0 === null) return; const k = f0 + Math.round((x0 - e.clientX) / 14); if (k !== f) { show(k); this.sound?.flick(); this.flipped = (this.flipped || 0) + 1; } });
    corner.addEventListener('pointerup', () => { x0 = null; });
    this.flipShow = show;
  }

  async playFlip(times = 1) {
    if (!this.flipShow) return;
    for (let k = 0; k < this.hug.length * times; k++) { this.flipShow(k); this.sound?.flick(); await this.wait(0.12); }
    this.flipShow(this.hug.length - 1);
  }

  stopVideo() {
    clearInterval(this.stillTimer);
    const v = this.video;
    v.pause();
    v.onended = null;
    v.onclick = null;
    v.style.transition = 'none';
    v.style.display = 'none';
  }

  // The memory starts in its frame and opens out to the whole screen; a tap
  // (or its end) brings it back into the frame.
  async playMemory(p) {
    if (!p.clip) return;
    const frame = $('.pop .frame', this.right);
    if (!frame) return;
    const was = this.busy;
    this.busy = true;
    this.sound?.duck(true);
    const r = frame.getBoundingClientRect(), v = this.video;
    v.style.transition = 'none';
    Object.assign(v.style, { display: 'block', left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px', objectFit: 'cover' });
    v.src = p.clip;
    v.muted = false;
    await v.play().catch(() => { v.muted = true; return v.play().catch(() => {}); });
    if (this.auto) v.playbackRate = 4;
    v.getBoundingClientRect();
    v.style.transition = 'all .9s cubic-bezier(.5,0,.2,1)';
    await this.wait(0.5);
    Object.assign(v.style, { left: '0px', top: '0px', width: innerWidth + 'px', height: innerHeight + 'px', objectFit: 'contain' });
    await new Promise((res) => {
      v.onended = res;
      setTimeout(() => { v.onclick = res; }, 900);
      setTimeout(res, ((v.duration || 20) * 1000) / (this.auto ? 4 : 1) + 1500);
    });
    v.onclick = null;
    const r2 = frame.getBoundingClientRect();
    Object.assign(v.style, { left: r2.left + 'px', top: r2.top + 'px', width: r2.width + 'px', height: r2.height + 'px', objectFit: 'cover' });
    await this.wait(1);
    this.stopVideo();
    this.sound?.duck(false);
    this.busy = was;
  }

  // The milky photo clears where the finger rubs; once most of it shows, the
  // rest comes up by itself.
  rub(photo) {
    const face = $('.face', photo), img = $('img', face);
    photo.classList.add('developed');
    const cv = document.createElement('canvas');
    cv.className = 'fog';
    face.appendChild(cv);
    const w = img.offsetWidth, h = img.offsetHeight, dpr = Math.min(2, devicePixelRatio || 1);
    Object.assign(cv.style, { left: img.offsetLeft + 'px', top: img.offsetTop + 'px', width: w + 'px', height: h + 'px' });
    cv.width = Math.round(w * dpr);
    cv.height = Math.round(h * dpr);
    const g = cv.getContext('2d');
    const fog = g.createLinearGradient(0, 0, cv.width, cv.height);
    fog.addColorStop(0, '#e9e6df');
    fog.addColorStop(1, '#d5dbe0');
    g.fillStyle = fog;
    g.fillRect(0, 0, cv.width, cv.height);
    for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(${Math.random() < 0.5 ? '255,255,255' : '150,150,160'},.08)`; g.fillRect(Math.random() * cv.width, Math.random() * cv.height, 2, 2); }
    g.globalCompositeOperation = 'destination-out';
    const R = cv.width * 0.12, cols = 16, rows = 11, seen = new Set();
    const hand = document.createElement('div');
    hand.className = 'rubhint';
    face.appendChild(hand);
    let last = null, sounded = 0, done = false;
    return new Promise((resolve) => {
      const finish = () => {
        if (done) return;
        done = true;
        cleanup();
        hand.remove();
        cv.style.transition = 'opacity 1s';
        cv.style.opacity = 0;
        this.sound?.note(1318.51, 0.12);
        setTimeout(() => { cv.remove(); resolve(); }, 1000);
      };
      const brush = (x, y) => {
        const gr = g.createRadialGradient(x, y, 0, x, y, R);
        gr.addColorStop(0, 'rgba(0,0,0,1)');
        gr.addColorStop(0.6, 'rgba(0,0,0,.7)');
        gr.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = gr;
        g.fillRect(x - R, y - R, 2 * R, 2 * R);
        const cx = Math.floor((x / cv.width) * cols), cy = Math.floor((y / cv.height) * rows), rc = Math.ceil((R / cv.width) * cols * 0.7);
        for (let i = -rc; i <= rc; i++) for (let j = -rc; j <= rc; j++) {
          const a = cx + i, b = cy + j;
          if (a >= 0 && a < cols && b >= 0 && b < rows) seen.add(a + b * cols);
        }
        if (seen.size >= cols * rows * 0.55) finish();
      };
      // Pointer to the photo's own (untilted) pixels.
      const local = (e) => {
        const r = cv.getBoundingClientRect(), tilt = ((parseFloat(photo.style.transform.replace(/[^-\d.]/g, '')) || 0) * Math.PI) / 180;
        const dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
        const lx = dx * Math.cos(-tilt) - dy * Math.sin(-tilt), ly = dx * Math.sin(-tilt) + dy * Math.cos(-tilt);
        return [(lx + w / 2) * dpr, (ly + h / 2) * dpr];
      };
      let pressed = false;
      const stroke = (e) => {
        const p = local(e);
        if (last) {
          const n = Math.ceil(Math.hypot(p[0] - last[0], p[1] - last[1]) / (R * 0.35));
          for (let i = 1; i <= n; i++) brush(last[0] + ((p[0] - last[0]) * i) / n, last[1] + ((p[1] - last[1]) * i) / n);
        } else brush(...p);
        last = p;
        hand.classList.add('gone');
        const now = performance.now();
        if (now - sounded > 140) { sounded = now; this.sound?.paper(0.05); }
      };
      const down = (e) => { e.preventDefault(); e.stopPropagation(); pressed = true; last = null; cv.setPointerCapture?.(e.pointerId); stroke(e); };
      const move = (e) => { if (pressed) stroke(e); };
      const up = () => { pressed = false; last = null; };
      cv.addEventListener('pointerdown', down);
      cv.addEventListener('pointermove', move);
      cv.addEventListener('pointerup', up);
      cv.addEventListener('pointercancel', up);
      const cleanup = () => { cv.removeEventListener('pointerdown', down); cv.removeEventListener('pointermove', move); cv.removeEventListener('pointerup', up); cv.removeEventListener('pointercancel', up); };
      if (this.auto) (async () => { for (let i = 0; i <= 40 && !done; i++) { const u = i / 40; brush(cv.width * (0.1 + 0.8 * u), cv.height * (0.5 + 0.38 * Math.sin(u * 18))); await this.wait(0.02); } finish(); })();
    });
  }

  // The scene lies flat on the page; the player pulls it up (a plain tap on
  // the page stands it up too).
  pullUp() {
    const pop = $('.pop', this.right), page = this.right;
    const tab = document.createElement('div');
    tab.className = 'pulltab';
    tab.innerHTML = '<i></i><span>往上拉</span>';
    page.appendChild(tab);
    pop.style.transition = 'none';
    let y0 = null, k = 0, done = false;
    const set = (v) => { k = v; pop.style.transform = `rotateX(${86 - 86 * v}deg)`; };
    return new Promise((resolve) => {
      const stand = () => {
        if (done) return;
        done = true;
        cleanup();
        tab.remove();
        pop.style.transition = '';
        pop.style.transform = '';
        pop.classList.add('up');
        this.sound?.paper(0.35);
        setTimeout(resolve, 1500);
      };
      const down = (e) => { e.preventDefault(); y0 = e.clientY; k = 0; page.setPointerCapture?.(e.pointerId); };
      const move = (e) => {
        if (y0 === null) return;
        set(clamp((y0 - e.clientY) / (page.clientHeight * 0.4), 0, 1));
        tab.classList.add('gone');
        if (k > 0.7) stand();
      };
      const up = () => {
        if (y0 === null || done) return;
        y0 = null;
        if (k > 0.3 || k < 0.03) stand();
        else { pop.style.transition = 'transform .45s cubic-bezier(.3,1.4,.5,1)'; set(0); setTimeout(() => { if (!done) pop.style.transition = 'none'; }, 460); }
      };
      page.addEventListener('pointerdown', down);
      page.addEventListener('pointermove', move);
      page.addEventListener('pointerup', up);
      page.addEventListener('pointercancel', up);
      const cleanup = () => { page.removeEventListener('pointerdown', down); page.removeEventListener('pointermove', move); page.removeEventListener('pointerup', up); page.removeEventListener('pointercancel', up); };
      if (this.auto) setTimeout(stand, 500);
    });
  }

  // The frame holds the day: tap it to watch. A flipbook is flipped by its corner.
  async watch(p) {
    const frame = $('.pop .frame', this.right);
    if (p.clip && frame) {
      const h = document.createElement('div');
      h.className = 'playhint';
      h.innerHTML = '<b>▶</b><span>点一下，看那天</span>';
      frame.appendChild(h);
      this.prompt('点一下框里的画面');
      await new Promise((res) => { frame.onclick = () => { frame.onclick = null; res(); }; if (this.auto) setTimeout(res, 500); });
      h.remove();
      this.prompt('');
      await this.playMemory(p);
    } else if (p.flip) {
      this.flipped = 0;
      this.prompt('按住右下角的书角，往左拨');
      const t0 = performance.now();
      while ((this.flipped || 0) < 6 && !this.auto && performance.now() - t0 < 20000) await this.wait(0.2);
      if (this.auto) await this.playFlip(1);
    } else if (p.stills) {
      this.frameStill(p);
      await this.wait(2.6);
    }
  }

  // Done for now: the close button glows and waits for the player.
  waitClose(text = '看完了，合上相册') {
    this.busy = false;
    this.root.classList.remove('working');
    this.prompt(text);
    $('#albumClose').classList.add('call');
    return new Promise((r) => { this.onClose = r; if (this.auto) setTimeout(() => this.close(), 700); });
  }

  // The thing the cat brought flies in from the album button and settles in its slot.
  async flyIn(img, from) {
    const slot = $('.slot', this.left), r = slot.getBoundingClientRect(), size = 70;
    const el = document.createElement('img');
    el.src = img.src;
    el.className = 'flyer';
    const fx = from ? from.left + from.width / 2 : innerWidth / 2, fy = from ? from.top + from.height / 2 : innerHeight;
    Object.assign(el.style, { left: fx - size / 2 + 'px', top: fy - size / 2 + 'px', width: size + 'px', height: size + 'px' });
    document.body.appendChild(el);
    const dx = r.left + r.width / 2 - fx, dy = r.top + r.height / 2 - fy;
    await el.animate([
      { transform: 'translate(0,0) scale(.5)', opacity: 0.6 },
      { transform: `translate(${dx * 0.5}px,${dy * 0.5 - 60}px) scale(1.5)`, opacity: 1, offset: 0.55 },
      { transform: `translate(${dx}px,${dy}px) scale(1.25)`, opacity: 1 }
    ], { duration: 900 / (this.auto ? 3 : 1), easing: 'cubic-bezier(.4,0,.2,1)', fill: 'forwards' }).finished;
    slot.classList.add('filled');
    this.sound?.tap(true, 0.35);
    this.sound?.note(987.77, 0.14);
    // What it is, under it, before the photo it brings out takes the slot's place.
    const what = $('.what', this.left), it = this.items[this.pages[this.at].item];
    if (what && it?.what) { what.textContent = it.what; what.classList.add('got'); }
    await el.animate([{ transform: `translate(${dx}px,${dy}px) scale(1.25)`, opacity: 1 }, { transform: `translate(${dx}px,${dy}px) scale(.9)`, opacity: 0 }], { duration: 380, fill: 'forwards' }).finished;
    el.remove();
    await this.wait(this.auto ? 0.35 : 2.6);
  }

  // The cat brought a thing: its page opens and the player fills it.
  async place(id, itemImg, from) {
    this.at = this.index(id);
    const p = this.pages[this.at];
    this.busy = true;
    this.left.classList.remove('later');
    this.right.classList.remove('later');
    this.left.innerHTML = this.head(p) + this.slotHTML(p);
    this.right.innerHTML = this.popHTML(p);
    this.root.classList.add('show', 'working');
    this.sound?.paper();
    await this.wait(0.5);
    if (itemImg) await this.flyIn(itemImg, from);
    this.filled.add(id);
    this.persist();
    await this.fill(p);
    await this.waitClose();
  }

  // Rub, pull up, watch: the three gestures of a page.
  async fill(p) {
    this.left.innerHTML = this.head(p) + this.photoHTML(p, false) + this.keepHTML(p) + `<div class="pg-note ${p.imagined ? 'imagined' : ''}" style="opacity:0;transition:opacity 1.6s">${p.note}</div>`;
    const ph = $('.photo', this.left);
    this.prompt('用手指擦一擦照片，它会慢慢显出来');
    await this.rub(ph);
    ph.onclick = () => this.tapPhoto(p, ph);
    $('.pg-note', this.left).style.opacity = 1;
    this.prompt('把右边的纸景往上拉起来');
    await this.pullUp();
    if (p.flip) this.wireFlipbook(p);
    $('.pop .play', this.right)?.addEventListener('click', () => this.playMemory(p));
    await this.watch(p);
  }

  // Chapter 1 ends with the album given: the player opens it and fills its
  // first page; that photo is taped shut.
  async first() {
    this.at = 0;
    this.busy = true;
    this.render();
    this.root.classList.add('show', 'working', 'cover');
    this.sound?.paper();
    this.prompt('点一下，翻开它');
    await new Promise((res) => {
      this.root.onclick = (e) => { if (e.target.closest('.book')) { this.root.onclick = null; res(); } };
      if (this.auto) setTimeout(res, 700);
    });
    this.root.onclick = null;
    this.root.classList.remove('cover');
    this.sound?.paper(0.4);
    this.at = 1;
    const p = this.pages[1];
    this.filled.add(p.id);
    this.persist();
    this.right.innerHTML = this.popHTML(p);
    await this.fill(p);
    this.prompt('点一下照片，看看背面');
    const ph = $('.photo', this.left);
    await new Promise((res) => { this.onSealedTap = res; if (this.auto) setTimeout(() => ph.click(), 500); });
    this.onSealedTap = null;
    await this.wait(1.4);
    await this.waitClose('合上相册');
  }

  // Ending: the tape that held the first photo down has come loose; the
  // player turns it over at last (the tap that only shook it in chapter 1).
  async unseal() {
    this.filled.add(this.pages[1].id);
    this.at = 1;
    this.sealed = true;
    this.render();
    this.root.classList.add('show', 'working');
    this.sound?.paper();
    this.busy = true;
    await this.wait(1.6);
    const ph = $('.photo', this.left);
    ph.classList.add('unsealed');
    this.sound?.paper(0.35);
    this.sealed = false;
    this.persist();
    await this.wait(1.5);
    this.prompt('胶带松开了。点一下照片，翻到背面');
    ph.classList.add('ready');
    await new Promise((res) => {
      ph.onclick = () => { ph.onclick = () => this.tapPhoto(this.pages[1], ph); ph.classList.remove('ready'); ph.classList.add('flip'); this.sound?.paper(0.3); res(); };
      if (this.auto) setTimeout(() => ph.onclick(), 600);
    });
    this.prompt('');
    await this.wait(5.5);
  }

  // Ending: the first page of "以后" gets its photo, rubbed clear like every other.
  async later() {
    await this.flipTo(this.pages.findIndex((p) => p.kind === 'later'), 0.9);
    this.laterShown = true;
    this.persist();
    const p = this.pages[this.at];
    this.left.classList.remove('later');
    this.left.innerHTML = `<div class="pg-title">以后</div><div class="pg-no">${this.at} / ${this.pages.length - 1}</div>` + this.photoHTML(p, false) + `<div class="pg-note imagined" style="opacity:0;transition:opacity 1.6s">${p.note}</div>`;
    this.right.classList.add('later');
    this.right.innerHTML = `<div class="pg-title" style="left:50%;top:50%;transform:translate(-50%,-50%);opacity:.4">以后</div>`;
    await this.wait(0.5);
    this.prompt('这一页有照片了。用手指擦一擦');
    await this.rub($('.photo', this.left));
    this.prompt('');
    $('.pg-note', this.left).style.opacity = 1;
    await this.wait(5);
    this.root.classList.remove('working');
  }

  // Chapter 4: the cat turns the pages by itself, to the empty ones.
  async leaf() {
    this.root.classList.add('show');
    this.busy = true;
    this.at = 1;
    this.render();
    await this.wait(0.9);
    for (let i = 2; i < this.pages.length; i++) { await this.flipTo(i, 0.6); await this.wait(i === this.pages.length - 1 ? 0.1 : 0.45); }
    await this.wait(2.4);
    this.busy = false;
  }
}
