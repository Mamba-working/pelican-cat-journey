// Real cat recordings run on the audio clock unlocked by the player's first tap.
window.CatVoices = class CatVoices {
  constructor(context, output, bank) {
    this.context = context;
    this.output = output;
    this.cues = bank.cues;
    this.active = null;
    const bytes = Uint8Array.from(atob(bank.aac), c => c.charCodeAt(0));
    this.decoded = context.decodeAudioData(bytes.buffer).catch(error => {
      console.warn('猫声音轨无法解码', error);
      return null;
    });
  }

  play(name, {level, seconds, attack = .015, release = .09}) {
    if (this.active?.name === name) return;
    this.stop(.06);
    const item = {name};
    this.active = item;
    this.decoded.then(buffer => {
      if (this.active !== item) return;
      if (!buffer) { this.active = null; return; }
      const [offset, available] = this.cues[name];
      const duration = Math.min(seconds ?? available, available);
      const t = this.context.currentTime;
      const source = this.context.createBufferSource();
      const bus = this.context.createGain();
      source.buffer = buffer;
      source.connect(bus).connect(this.output);
      const gain = bus.gain;
      gain.setValueAtTime(0, t);
      gain.linearRampToValueAtTime(level, t + attack);
      gain.setValueAtTime(level, t + Math.max(attack, duration - release));
      gain.linearRampToValueAtTime(0, t + duration);
      Object.assign(item, {source, gain});
      source.onended = () => {
        source.disconnect();
        bus.disconnect();
        if (this.active === item) this.active = null;
      };
      source.start(t, offset, duration);
    });
  }

  stop(fade = .12) {
    const item = this.active;
    this.active = null;
    if (!item?.source) return;
    const now = this.context.currentTime;
    if (typeof item.gain.cancelAndHoldAtTime === 'function') item.gain.cancelAndHoldAtTime(now);
    else {
      const value = item.gain.value;
      item.gain.cancelScheduledValues(now);
      item.gain.setValueAtTime(value, now);
    }
    item.gain.linearRampToValueAtTime(0, now + fade);
    item.source.stop(now + fade);
  }
};
