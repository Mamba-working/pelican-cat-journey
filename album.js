// The album: kraft pages, one memory a spread. Left, the photo (or the slot
// shaped like the thing the cat must bring); right, the pop-up stage that
// stands up from the page with the memory playing in its frame.
const $ = (s, el = document) => el.querySelector(s);
const wait = (s) => new Promise((r) => setTimeout(r, s * 1000));
const PAW = '<svg viewBox="0 0 64 64"><ellipse cx="32" cy="40" rx="13" ry="11"/><ellipse cx="17" cy="26" rx="5.5" ry="7"/><ellipse cx="27" cy="18" rx="5.5" ry="7.5"/><ellipse cx="38" cy="18" rx="5.5" ry="7.5"/><ellipse cx="48" cy="26" rx="5.5" ry="7"/></svg>';

export class Album {
  // pages: [{ id, kind: 'cover'|'memory'|'later', title, photo, back, note, pop, frame, clip, stills, item, flip }]
  constructor(pages, { sound, items, hug, save, firstBack, video }) {
    this.pages = pages;
    // One video element for every memory: iOS lets it play with sound once it
    // has been started by a tap (see main.js, unlockVideo).
    this.video = video;
    this.sound = sound;
    this.items = items;
    this.hug = hug;
    this.save = save;
    this.firstBack = firstBack;
    this.root = $('#album');
    this.left = $('.page.l', this.root);
    this.right = $('.page.r', this.root);
    this.filled = new Set(save.filled || []);
    this.sealed = save.sealed !== false;
    this.laterShown = Boolean(save.later);
    this.at = 0;
    this.busy = false;
    $('#albumClose').onclick = () => this.close();
    this.root.querySelectorAll('#albumNav button').forEach((b) => { b.onclick = () => this.turn(Number(b.dataset.d)); });
    this.root.addEventListener('click', (e) => { if (e.target === this.root) this.close(); });
    let sx = null;
    this.root.addEventListener('pointerdown', (e) => { if (!e.target.closest('.corner,.token,.photo')) sx = e.clientX; });
    this.root.addEventListener('pointerup', (e) => { if (sx !== null && Math.abs(e.clientX - sx) > 60) this.turn(e.clientX < sx ? 1 : -1); sx = null; });
  }

  persist() {
    this.save.filled = [...this.filled];
    this.save.sealed = this.sealed;
    this.save.later = this.laterShown;
    this.save.store();
  }

  index(id) { return this.pages.findIndex((p) => p.id === id); }

  open(at = this.at) {
    this.at = Math.max(0, Math.min(this.pages.length - 1, at));
    this.render();
    this.root.classList.add('show');
    this.sound?.paper();
    return new Promise((r) => { this.onClose = r; });
  }

  close() {
    if (this.busy) return;
    this.root.classList.remove('show');
    this.stopVideo();
    $('.token')?.remove();
    this.sound?.paper(0.2);
    const r = this.onClose;
    this.onClose = null;
    r?.();
  }

  turn(d) {
    if (this.busy) return;
    const to = Math.max(0, Math.min(this.pages.length - 1, this.at + d));
    if (to === this.at) return;
    this.at = to;
    this.sound?.paper();
    this.render();
  }

  render() {
    const p = this.pages[this.at];
    this.stopVideo();
    const no = `<div class="pg-no">${this.at ? this.at + ' / ' + (this.pages.length - 1) : ''}</div>`;
    if (p.kind === 'cover') {
      this.left.innerHTML = `<div class="cover-title"><div><b>我们要一起做的事</b><span>一本旧相册</span></div></div>`;
      this.right.innerHTML = `<div class="cover-title"><div><span>（后面还都是空页）</span></div></div>${this.stamp(70, 76)}`;
      return;
    }
    if (p.kind === 'later') {
      const shown = this.laterShown && p.photo;
      this.left.innerHTML = `<div class="pg-title">以后</div>${no}` + (shown ? this.photoHTML(p, true) + `<div class="pg-note imagined">${p.note}</div>` : '');
      this.left.classList.toggle('later', !shown);
      this.right.innerHTML = `<div class="pg-title" style="left:50%;top:50%;transform:translate(-50%,-50%);opacity:.4">以后</div>`;
      this.right.classList.add('later');
      return;
    }
    this.left.classList.remove('later');
    this.right.classList.remove('later');
    const done = this.filled.has(p.id);
    this.left.innerHTML = `<div class="pg-title">${p.title}</div>${no}` + (done ? this.photoHTML(p, true) : this.slotHTML(p)) + (done ? `<div class="pg-note ${p.imagined ? 'imagined' : ''}">${p.note}</div>` : '');
    this.right.innerHTML = done ? this.popHTML(p) : this.stamp(60, 64);
    if (done) {
      const ph = $('.photo', this.left);
      ph.onclick = () => this.tapPhoto(p, ph);
      $('.pop .play', this.right)?.addEventListener('click', () => this.playMemory(p, true));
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
    return `<div class="slot">${it ? `<img src="${it.src}" alt="">` : ''}</div>`;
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
      ${p.clip || p.stills?.length > 1 ? '<button class="play">▶ 再看一次</button>' : ''}</div>` + (p.flip ? '<div class="corner"></div>' : '');
  }

  // Photos turn over to show the line on their back. The first one is taped shut.
  tapPhoto(p, el) {
    if (p.id === this.pages[1].id && this.sealed) {
      el.animate([{ transform: 'rotate(-2deg)' }, { transform: 'rotate(1deg) rotateY(18deg)' }, { transform: 'rotate(-2deg)' }], { duration: 500 });
      this.say?.('这张被胶带粘住了，翻不开。');
      return;
    }
    el.classList.toggle('flip');
    this.sound?.paper(0.25);
  }

  // Stills in the frame cross-fade slowly while the page is open.
  frameStill(p) {
    if (!p.stills || p.stills.length < 2 || p.flip) return;
    let i = 0;
    const img = $('.pop .frame .still', this.right);
    this.stillTimer = setInterval(() => { if (!img.isConnected) return clearInterval(this.stillTimer); i = (i + 1) % p.stills.length; img.style.opacity = 0; setTimeout(() => { img.src = p.stills[i]; img.style.opacity = 1; }, 500); }, 2600);
    img.style.transition = 'opacity .5s';
  }

  wireFlipbook(p) {
    const H = this.hug, img = $('.flipbook img', this.right), corner = $('.corner', this.right);
    if (!H) return;
    let f = 0;
    const show = (k) => { f = ((k % H.length) + H.length) % H.length; img.src = H[f]; };
    show(0);
    let x0 = null, f0 = 0;
    corner.addEventListener('pointerdown', (e) => { x0 = e.clientX; f0 = f; corner.setPointerCapture(e.pointerId); });
    corner.addEventListener('pointermove', (e) => { if (x0 === null) return; const k = f0 + Math.round((x0 - e.clientX) / 14); if (k !== f) { show(k); this.sound?.paper(0.08); } });
    corner.addEventListener('pointerup', () => { x0 = null; });
    this.flipShow = show;
  }

  async playFlip(times = 2) {
    if (!this.flipShow) return;
    for (let k = 0; k < this.hug.length * times; k++) { this.flipShow(k); this.sound?.paper(0.05); await wait(0.12); }
    this.flipShow(this.hug.length - 1);
  }

  stopVideo() {
    clearInterval(this.stillTimer);
    const v = this.video;
    v.pause();
    v.onended = null;
    v.style.transition = 'none';
    v.style.display = 'none';
  }

  // The memory plays in the frame, opens out to the whole screen, and goes back.
  async playMemory(p, again = false) {
    if (!p.clip) { if (p.flip) await this.playFlip(again ? 1 : 2); return; }
    const frame = $('.pop .frame', this.right);
    if (!frame) return;
    this.busy = true;
    this.sound?.duck(true);
    const r = frame.getBoundingClientRect();
    const v = this.video;
    v.style.transition = 'none';
    Object.assign(v.style, { display: 'block', opacity: 1, left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px', objectFit: 'cover' });
    v.src = p.clip;
    v.muted = false;
    await v.play().catch(() => { v.muted = true; return v.play().catch(() => {}); });
    v.getBoundingClientRect();
    v.style.transition = 'all 1.1s cubic-bezier(.5,0,.2,1)';
    await wait(1.4);
    Object.assign(v.style, { left: '0px', top: '0px', width: innerWidth + 'px', height: innerHeight + 'px', objectFit: 'contain' });
    await new Promise((res) => { v.onended = res; setTimeout(res, (v.duration || 20) * 1000 + 1500); });
    const r2 = frame.getBoundingClientRect();
    Object.assign(v.style, { left: r2.left + 'px', top: r2.top + 'px', width: r2.width + 'px', height: r2.height + 'px', objectFit: 'cover' });
    await wait(1.2);
    this.stopVideo();
    this.sound?.duck(false);
    this.busy = false;
  }

  // The cat brings a thing: the album opens on its page, the thing is put in
  // its slot, the photo develops, the stage stands up and the memory plays.
  async place(id, itemImg) {
    this.at = this.index(id);
    this.render();
    this.root.classList.add('show');
    this.sound?.paper();
    this.busy = true;
    const slot = $('.slot', this.left);
    slot.classList.add('ready');
    await this.dragIn(slot, itemImg);
    this.filled.add(id);
    this.persist();
    const p = this.pages[this.at];
    this.left.innerHTML = `<div class="pg-title">${p.title}</div><div class="pg-no">${this.at} / ${this.pages.length - 1}</div>` + this.photoHTML(p, false) + `<div class="pg-note ${p.imagined ? 'imagined' : ''}" style="opacity:0;transition:opacity 2s 3s">${p.note}</div>`;
    const ph = $('.photo', this.left);
    ph.onclick = () => this.tapPhoto(p, ph);
    this.sound?.paper(0.2);
    await wait(0.15);
    ph.classList.add('developed');
    $('.pg-note', this.left).style.opacity = 1;
    await wait(3.8);
    this.right.innerHTML = this.popHTML(p);
    if (p.flip) this.wireFlipbook(p);
    $('.pop .play', this.right)?.addEventListener('click', () => this.playMemory(p, true));
    await wait(0.05);
    $('.pop', this.right).classList.add('up');
    this.sound?.paper(0.3);
    await wait(1.6);
    this.busy = false;
    await this.playMemory(p);
    this.busy = true;
    if (!p.flip) {
      $('.pop', this.right)?.classList.remove('up');
      this.sound?.paper(0.2);
      await wait(1.3);
      this.busy = false;
      this.close();
    } else {
      this.busy = false;
      this.say?.('拨一拨右下角的书角。');
      if (this.auto) setTimeout(() => this.close(), 2500);
      await new Promise((r) => { this.onClose = r; });
    }
  }

  // Drag the thing the cat brought into its slot (a tap on the slot also works).
  dragIn(slot, img) {
    return new Promise((resolve) => {
      const t = document.createElement('div');
      t.className = 'token';
      t.innerHTML = `<img src="${img.src}" alt="">`;
      document.body.appendChild(t);
      const home = () => { t.style.left = innerWidth / 2 - 36 + 'px'; t.style.top = innerHeight - 92 + 'px'; };
      home();
      t.animate([{ transform: 'translateY(40px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 500 });
      const done = () => {
        const r = slot.getBoundingClientRect();
        t.style.transition = 'all .5s ease';
        t.style.left = r.left + r.width / 2 - 36 + 'px';
        t.style.top = r.top + r.height / 2 - 36 + 'px';
        t.style.opacity = 0;
        setTimeout(() => { t.remove(); slot.classList.remove('ready'); resolve(); }, 520);
      };
      slot.onclick = done;
      let dx = 0, dy = 0, on = false;
      t.onpointerdown = (e) => { on = true; t.setPointerCapture(e.pointerId); const r = t.getBoundingClientRect(); dx = e.clientX - r.left; dy = e.clientY - r.top; };
      t.onpointermove = (e) => { if (!on) return; t.style.left = e.clientX - dx + 'px'; t.style.top = e.clientY - dy + 'px'; };
      t.onpointerup = (e) => {
        on = false;
        const r = slot.getBoundingClientRect();
        if (e.clientX > r.left - 40 && e.clientX < r.right + 40 && e.clientY > r.top - 40 && e.clientY < r.bottom + 40) done();
        else home();
      };
    });
  }

  // Ending: the tape comes away and the first photo turns over by itself.
  async unseal() {
    this.filled.add(this.pages[1].id);
    this.at = 1;
    this.sealed = true;
    this.render();
    this.root.classList.add('show');
    this.busy = true;
    await wait(1.8);
    const ph = $('.photo', this.left);
    ph.classList.add('unsealed');
    this.sound?.paper(0.35);
    await wait(1.9);
    ph.classList.add('flip');
    this.sound?.paper(0.3);
    this.sealed = false;
    this.persist();
    await wait(6);
    this.busy = false;
  }

  // Ending: the first page of "以后" gets its photo.
  async later() {
    this.at = this.pages.findIndex((p) => p.kind === 'later');
    this.laterShown = true;
    this.persist();
    const p = this.pages[this.at];
    this.left.classList.remove('later');
    this.left.innerHTML = `<div class="pg-title">以后</div><div class="pg-no">${this.at} / ${this.pages.length - 1}</div>` + this.photoHTML(p, false) + `<div class="pg-note imagined" style="opacity:0;transition:opacity 2s 3.5s">${p.note}</div>`;
    this.right.classList.add('later');
    this.right.innerHTML = `<div class="pg-title" style="left:50%;top:50%;transform:translate(-50%,-50%);opacity:.4">以后</div>`;
    this.sound?.paper();
    await wait(0.4);
    $('.photo', this.left).classList.add('developed');
    $('.pg-note', this.left).style.opacity = 1;
    await wait(6.5);
  }

  // Chapter 4: the cat turns the pages by itself, to the empty ones.
  async leaf() {
    this.root.classList.add('show');
    this.busy = true;
    for (let i = 1; i < this.pages.length; i++) { this.at = i; this.render(); this.sound?.paper(0.25); await wait(i === this.pages.length - 1 ? 0.1 : 0.9); }
    await wait(2.4);
    this.busy = false;
  }
}
