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

const ROCK_SHAPES: Vec[][] = [
  [
    { x: 0.0, y: -1.0 },
    { x: 0.7, y: -0.75 },
    { x: 1.0, y: -0.15 },
    { x: 0.65, y: 0.55 },
    { x: 0.15, y: 1.0 },
    { x: -0.55, y: 0.7 },
    { x: -1.0, y: 0.1 },
    { x: -0.7, y: -0.55 },
  ],
  [
    { x: 0.2, y: -1.0 },
    { x: 0.95, y: -0.45 },
    { x: 0.8, y: 0.35 },
    { x: 0.25, y: 0.95 },
    { x: -0.5, y: 0.85 },
    { x: -1.0, y: 0.2 },
    { x: -0.85, y: -0.5 },
    { x: -0.2, y: -0.85 },
  ],
  [
    { x: 0.0, y: -0.9 },
    { x: 0.55, y: -1.0 },
    { x: 1.0, y: -0.3 },
    { x: 0.75, y: 0.5 },
    { x: 0.0, y: 0.85 },
    { x: -0.7, y: 0.95 },
    { x: -1.0, y: 0.0 },
    { x: -0.45, y: -0.7 },
  ],
  [
    { x: -0.15, y: -1.0 },
    { x: 0.5, y: -0.8 },
    { x: 1.0, y: -0.05 },
    { x: 0.55, y: 0.7 },
    { x: -0.1, y: 1.0 },
    { x: -0.8, y: 0.55 },
    { x: -0.95, y: -0.25 },
    { x: -0.55, y: -0.75 },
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
  const tip = 14;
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
  return base.map((v) => {
    const jitter = 0.85 + Math.random() * 0.3;
    return { x: v.x * radius * jitter, y: v.y * radius * jitter };
  });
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
