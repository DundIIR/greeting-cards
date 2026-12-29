/** Snow particles move continuously in the globe's own coordinate system. */
export const SNOW_RADIUS = 74;
export const SNOW_COUNT = 84;
export const COMPACT_SNOW_COUNT = 48;
export const MAX_SNOW_SHAKES = 5;
export const BONUS_SNOW_COUNT = 44;
export const COMPACT_BONUS_COUNT = 22;
export type SnowBonus = { energy: number; count: number; visibility: number[] };

export function createBonus(): SnowBonus {
  return { energy: 0, count: 0, visibility: Array<number>(MAX_SNOW_SHAKES).fill(0) };
}

/** Each shake releases one new layer until the globe is full. */
export function addBonus(bonus: SnowBonus): SnowBonus {
  return { ...bonus, count: Math.min(MAX_SNOW_SHAKES, bonus.count + 1), energy: 1 };
}
export type SnowParticle = {
  x: number; y: number; vx: number; vy: number;
  radius: number; fall: number; phase: number; alpha: number; gold: boolean;
};

export function createSnow(count: number, random = Math.random): SnowParticle[] {
  return Array.from({length: count}, () => {
    const angle = random() * Math.PI * 2;
    const distance = Math.sqrt(random()) * SNOW_RADIUS;
    const fall = 9 + random() * 15;
    return {
      x: Math.cos(angle) * distance, y: Math.sin(angle) * distance,
      vx: (random() - .5) * 5, vy: fall,
      radius: .55 + random() * 1.15, fall,
      phase: random() * Math.PI * 2, alpha: .58 + random() * .39,
      gold: random() < .18,
    };
  });
}

/** Change only velocity, never reset where the flakes currently are. */
export function shakeSnow(particles: SnowParticle[], random = Math.random) {
  const turn = random() < .5 ? -1 : 1;
  for (const p of particles) {
    const angle = random() * Math.PI * 2;
    const force = 45 + random() * 85;
    p.vx = p.vx * .35 + Math.cos(angle) * force - turn * p.y * .64;
    p.vy = p.vy * .35 + Math.sin(angle) * force + turn * p.x * .64 - 28;
    const speed = Math.hypot(p.vx, p.vy);
    if (speed > 150) { p.vx *= 150 / speed; p.vy *= 150 / speed; }
  }
}

export function advanceSnow(particles: SnowParticle[], dt: number, time: number, turbulence: number, random = Math.random) {
  const next = turbulence * Math.exp(-dt / .58);
  const drag = 1 - Math.exp(-dt * (2.1 + (1 - next) * 1.7));
  for (const p of particles) {
    const drift = Math.sin(time * 1.7 + p.phase) * 4;
    const targetX = drift + next * Math.sin(time * 8 + p.phase * 2) * 49;
    const targetY = p.fall + next * Math.cos(time * 7 + p.phase) * 56;
    p.vx += (targetX - p.vx) * drag;
    p.vy += (targetY - p.vy) * drag;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    const distance = Math.hypot(p.x, p.y);
    if (distance <= SNOW_RADIUS) continue;
    const nx = p.x / distance, ny = p.y / distance;
    if (next < .07 && ny > .35 && p.vy > 0) {
      // Only quietly falling flakes recycle, through the opposite glass edge.
      p.x = (random() * 2 - 1) * SNOW_RADIUS * .86;
      p.y = -Math.sqrt(SNOW_RADIUS ** 2 - p.x ** 2) + .1;
      p.vx = drift;
      p.vy = p.fall;
    } else {
      // During a shake, reflect off the glass instead of teleporting.
      p.x = nx * (SNOW_RADIUS - .1);
      p.y = ny * (SNOW_RADIUS - .1);
      const outward = p.vx * nx + p.vy * ny;
      if (outward > 0) { p.vx -= 1.55 * outward * nx; p.vy -= 1.55 * outward * ny; }
    }
  }
  return next;
}

export function snowOpacity(p: SnowParticle, turbulence: number) {
  const edge = Math.sqrt(Math.max(0, SNOW_RADIUS ** 2 - p.x ** 2));
  const verticalFade = Math.max(0, Math.min(1, (edge - Math.abs(p.y)) / 9));
  return p.alpha * (verticalFade + (1 - verticalFade) * Math.min(1, turbulence * 5));
}

// Extra snow is initially invisible, rising from the bottom when the globe is shaken.
export function liftExtraSnow(particles: SnowParticle[], random = Math.random) {
  for (const p of particles) {
    p.y = SNOW_RADIUS * (.12 + random() * .76);
    const halfWidth = Math.sqrt(SNOW_RADIUS ** 2 - p.y ** 2);
    p.x = (random()*2-1) * halfWidth * .92;
    p.vx = 0;
    p.vy = -30 - random()*45;
  }
}
export function advanceBonus(bonus: SnowBonus, dt: number): SnowBonus {
  const energy = bonus.energy * Math.exp(-dt / .78);
  const blend = 1 - Math.exp(-dt * 12);
  const visibility = bonus.visibility.map((value, i) => {
    const next = value + ((i < bonus.count ? energy : 0) - value) * blend;
    return next < .009 ? 0 : next;
  });
  const active = energy >= .009 || visibility.some(value => value > 0);
  return { energy: energy < .009 ? 0 : energy, count: active ? bonus.count : 0, visibility };
}
