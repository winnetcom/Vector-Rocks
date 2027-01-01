import {
  ASTEROID_RADII,
  ASTEROID_SPEEDS,
  ASTEROID_SPIN,
  BULLET_LIFE,
  BULLET_SPEED,
  SAUCER_BULLET_LIFE,
  SAUCER_BULLET_SPEED,
  SAUCER_LARGE_SPEED,
  SAUCER_SMALL_SPEED,
  SHIP_FRICTION,
  SHIP_MAX_SPEED,
  SHIP_RADIUS,
  SHIP_THRUST,
  WORLD_H,
  WORLD_W,
} from './constants';
import { chance, len, normalize, randRange, randSign, Vec, wrapPos } from './math';

export type RockSize = 'large' | 'medium' | 'small';

export type Ship = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  alive: boolean;
  thrusting: boolean;
  invuln: number;
  radius: number;
};

export type Bullet = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  fromSaucer: boolean;
};

export type Asteroid = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  spin: number;
  size: RockSize;
  radius: number;
  shape: number;
  verts: Vec[];
};

export type Saucer = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  small: boolean;
  radius: number;
  fireTimer: number;
  dirTimer: number;
};

export type Debris = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  x2: number;
  y2: number;
  line: boolean;
};

/** Unit rock outlines: ~10–12 verts, radii ~0.55–1.0, with deep concave notches. */
function rockVert(deg: number, r: number): Vec {
  const a = (deg * Math.PI) / 180;
  return { x: Math.cos(a) * r, y: Math.sin(a) * r };
}

const ROCK_SHAPES: Vec[][] = [
  // Deep bite on the right, second notch lower-left
  [
    rockVert(-95, 1.0),
    rockVert(-60, 0.82),
    rockVert(-25, 0.98),
    rockVert(5, 0.72),
    rockVert(28, 0.55),
    rockVert(48, 0.88),
    rockVert(85, 1.0),
    rockVert(125, 0.7),
    rockVert(155, 0.95),
    rockVert(190, 0.58),
    rockVert(225, 0.9),
    rockVert(265, 0.75),
  ],
  // Flat top, sharp inward notch at bottom
  [
    rockVert(-110, 0.78),
    rockVert(-70, 1.0),
    rockVert(-30, 0.68),
    rockVert(5, 0.95),
    rockVert(40, 0.8),
    rockVert(75, 1.0),
    rockVert(105, 0.62),
    rockVert(135, 0.92),
    rockVert(170, 0.55),
    rockVert(200, 0.85),
    rockVert(240, 0.7),
    rockVert(280, 0.98),
  ],
  // Two opposing bites (east + west)
  [
    rockVert(-80, 0.95),
    rockVert(-45, 0.7),
    rockVert(-10, 1.0),
    rockVert(20, 0.58),
    rockVert(55, 0.88),
    rockVert(95, 0.75),
    rockVert(130, 1.0),
    rockVert(165, 0.65),
    rockVert(200, 0.92),
    rockVert(235, 0.55),
    rockVert(270, 0.85),
    rockVert(310, 0.72),
  ],
  // Jagged crown + deep south notch
  [
    rockVert(-100, 0.88),
    rockVert(-75, 0.6),
    rockVert(-50, 1.0),
    rockVert(-15, 0.78),
    rockVert(20, 0.95),
    rockVert(55, 0.68),
    rockVert(90, 1.0),
    rockVert(120, 0.72),
    rockVert(150, 0.9),
    rockVert(180, 0.55),
    rockVert(215, 0.82),
    rockVert(255, 0.98),
    rockVert(295, 0.65),
  ],
];

export function createShip(): Ship {
  return {
    x: WORLD_W / 2,
    y: WORLD_H / 2,
    vx: 0,
    vy: 0,
    angle: -Math.PI / 2,
    alive: true,
    thrusting: false,
    invuln: 0,
    radius: SHIP_RADIUS,
  };
}

export function resetShip(ship: Ship): void {
  ship.x = WORLD_W / 2;
  ship.y = WORLD_H / 2;
  ship.vx = 0;
  ship.vy = 0;
  ship.angle = -Math.PI / 2;
  ship.alive = true;
  ship.thrusting = false;
}

export function updateShip(ship: Ship, dt: number, thrust: boolean): void {
  if (!ship.alive) return;
  ship.thrusting = thrust;
  if (thrust) {
    ship.vx += Math.cos(ship.angle) * SHIP_THRUST * dt;
    ship.vy += Math.sin(ship.angle) * SHIP_THRUST * dt;
  }
  ship.vx *= SHIP_FRICTION;
  ship.vy *= SHIP_FRICTION;
  const sp = len({ x: ship.vx, y: ship.vy });
  if (sp > SHIP_MAX_SPEED) {
    const n = normalize({ x: ship.vx, y: ship.vy });
    ship.vx = n.x * SHIP_MAX_SPEED;
    ship.vy = n.y * SHIP_MAX_SPEED;
  }
  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;
  wrapPos(ship, WORLD_W, WORLD_H);
  if (ship.invuln > 0) ship.invuln -= dt;
}

export function fireBullet(ship: Ship): Bullet {
  const tip = SHIP_RADIUS * 1.15;
  return {
    x: ship.x + Math.cos(ship.angle) * tip,
    y: ship.y + Math.sin(ship.angle) * tip,
    vx: ship.vx + Math.cos(ship.angle) * BULLET_SPEED,
    vy: ship.vy + Math.sin(ship.angle) * BULLET_SPEED,
    life: BULLET_LIFE,
    fromSaucer: false,
  };
}

export function updateBullet(b: Bullet, dt: number): boolean {
  b.life -= dt;
  if (b.life <= 0) return false;
  b.x += b.vx * dt;
  b.y += b.vy * dt;
  wrapPos(b, WORLD_W, WORLD_H);
  return true;
}

function buildVerts(shape: number, radius: number): Vec[] {
  const base = ROCK_SHAPES[shape % ROCK_SHAPES.length];
  // Keep variant silhouette fixed so notches stay crisp across sizes.
  return base.map((v) => ({ x: v.x * radius, y: v.y * radius }));
}

export function createAsteroid(x: number, y: number, size: RockSize, inherit?: Vec): Asteroid {
  const speed = ASTEROID_SPEEDS[size] * randRange(0.75, 1.25);
  let vx: number;
  let vy: number;
  if (inherit) {
    const ang = Math.atan2(inherit.y, inherit.x) + randRange(-0.9, 0.9);
    vx = Math.cos(ang) * speed;
    vy = Math.sin(ang) * speed;
  } else {
    const ang = randRange(0, Math.PI * 2);
    vx = Math.cos(ang) * speed;
    vy = Math.sin(ang) * speed;
  }
  const shape = Math.floor(Math.random() * ROCK_SHAPES.length);
  const radius = ASTEROID_RADII[size];
  return {
    x,
    y,
    vx,
    vy,
    angle: randRange(0, Math.PI * 2),
    spin: randSign() * randRange(0.2, ASTEROID_SPIN),
    size,
    radius,
    shape,
    verts: buildVerts(shape, radius),
  };
}

export function spawnWaveAsteroids(count: number, avoid: Vec, avoidR: number): Asteroid[] {
  const rocks: Asteroid[] = [];
  let guard = 0;
  while (rocks.length < count && guard++ < 200) {
    const x = randRange(0, WORLD_W);
    const y = randRange(0, WORLD_H);
    const dx = Math.min(Math.abs(x - avoid.x), WORLD_W - Math.abs(x - avoid.x));
    const dy = Math.min(Math.abs(y - avoid.y), WORLD_H - Math.abs(y - avoid.y));
    if (Math.hypot(dx, dy) < avoidR) continue;
    rocks.push(createAsteroid(x, y, 'large'));
  }
  return rocks;
}

export function splitAsteroid(a: Asteroid): Asteroid[] {
  if (a.size === 'large') {
    return [
      createAsteroid(a.x, a.y, 'medium', { x: a.vx, y: a.vy }),
      createAsteroid(a.x, a.y, 'medium', { x: a.vx, y: a.vy }),
    ];
  }
  if (a.size === 'medium') {
    return [
      createAsteroid(a.x, a.y, 'small', { x: a.vx, y: a.vy }),
      createAsteroid(a.x, a.y, 'small', { x: a.vx, y: a.vy }),
    ];
  }
  return [];
}

export function updateAsteroid(a: Asteroid, dt: number): void {
  a.x += a.vx * dt;
  a.y += a.vy * dt;
  a.angle += a.spin * dt;
  wrapPos(a, WORLD_W, WORLD_H);
}

export function createSaucer(small: boolean): Saucer {
  const fromLeft = chance(0.5);
  const y = randRange(WORLD_H * 0.15, WORLD_H * 0.85);
  const speed = small ? SAUCER_SMALL_SPEED : SAUCER_LARGE_SPEED;
  return {
    x: fromLeft ? -20 : WORLD_W + 20,
    y,
    vx: (fromLeft ? 1 : -1) * speed * randRange(0.85, 1.1),
    vy: randRange(-30, 30),
    small,
    radius: small ? 10 : 16,
    fireTimer: randRange(0.4, 1.0),
    dirTimer: randRange(0.8, 1.8),
  };
}

export function updateSaucer(s: Saucer, dt: number): boolean {
  s.dirTimer -= dt;
  if (s.dirTimer <= 0) {
    s.dirTimer = randRange(0.7, 1.6);
    s.vy = randRange(-40, 40);
  }
  s.x += s.vx * dt;
  s.y += s.vy * dt;
  s.y = ((s.y % WORLD_H) + WORLD_H) % WORLD_H;
  s.fireTimer -= dt;
  return s.x > -40 && s.x < WORLD_W + 40;
}

export function saucerBullet(s: Saucer, target: Vec | null, accuracy: number): Bullet {
  let ang: number;
  if (s.small && target) {
    const desired = Math.atan2(target.y - s.y, target.x - s.x);
    const spread = (1 - accuracy) * 0.9;
    ang = desired + randRange(-spread, spread);
  } else {
    ang = randRange(0, Math.PI * 2);
  }
  return {
    x: s.x,
    y: s.y,
    vx: Math.cos(ang) * SAUCER_BULLET_SPEED,
    vy: Math.sin(ang) * SAUCER_BULLET_SPEED,
    life: SAUCER_BULLET_LIFE,
    fromSaucer: true,
  };
}

export function spawnShipDebris(x: number, y: number): Debris[] {
  const out: Debris[] = [];
  for (let i = 0; i < 8; i++) {
    const ang = randRange(0, Math.PI * 2);
    const sp = randRange(40, 140);
    const lenSeg = randRange(4, 14);
    const a2 = ang + randRange(-0.4, 0.4);
    out.push({
      x,
      y,
      vx: Math.cos(ang) * sp,
      vy: Math.sin(ang) * sp,
      life: randRange(0.6, 1.4),
      maxLife: 1.4,
      x2: Math.cos(a2) * lenSeg,
      y2: Math.sin(a2) * lenSeg,
      line: true,
    });
  }
  return out;
}

export function spawnRockBurst(x: number, y: number, size: RockSize): Debris[] {
  const n = size === 'large' ? 18 : size === 'medium' ? 12 : 8;
  const out: Debris[] = [];
  for (let i = 0; i < n; i++) {
    const ang = randRange(0, Math.PI * 2);
    const sp = randRange(30, 160);
    out.push({
      x,
      y,
      vx: Math.cos(ang) * sp,
      vy: Math.sin(ang) * sp,
      life: randRange(0.25, 0.7),
      maxLife: 0.7,
      x2: 0,
      y2: 0,
      line: false,
    });
  }
  return out;
}

export function updateDebris(d: Debris, dt: number): boolean {
  d.life -= dt;
  if (d.life <= 0) return false;
  d.x += d.vx * dt;
  d.y += d.vy * dt;
  return true;
}

export function circlesHit(ax: number, ay: number, ar: number, bx: number, by: number, br: number): boolean {
  const dx = ax - bx;
  const dy = ay - by;
  const r = ar + br;
  return dx * dx + dy * dy <= r * r;
}
