// Second-order dynamics (t3ssel8r, "Giving Personality to Procedural
// Animations using Math"): a value that follows a target the way a body does.
//   f  natural frequency in Hz: how fast it responds
//   z  damping: 0 rings forever, 1 settles without overshoot, above 1 lags
//   r  initial response: 0 eases in, 1 follows at once, above 1 overshoots,
//      below 0 winds up the other way first (anticipation)
// Scalar; angles are unwrapped by the caller (follow the nearest turn).
export class SecondOrder {
  constructor(f, z, r, x0 = 0) {
    this.set(f, z, r);
    this.reset(x0);
  }

  set(f, z, r) {
    const w = 2 * Math.PI * f;
    this.k1 = z / (Math.PI * f);
    this.k2 = 1 / (w * w);
    this.k3 = (r * z) / w;
  }

  reset(x) {
    this.xp = x;
    this.y = x;
    this.yd = 0;
  }

  // `xd` is the target's own velocity when known; otherwise it is estimated.
  update(dt, x, xd) {
    if (dt <= 0) return this.y;
    if (xd === undefined) xd = (x - this.xp) / dt;
    this.xp = x;
    // Clamp the stiffness term so a long frame cannot blow the system up.
    const k2 = Math.max(this.k2, (dt * dt) / 2 + (dt * this.k1) / 2, dt * this.k1);
    this.y += dt * this.yd;
    this.yd += (dt * (x + this.k3 * xd - this.y - this.k1 * this.yd)) / k2;
    return this.y;
  }
}
