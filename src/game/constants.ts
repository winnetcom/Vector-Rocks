/** Logical playfield size — updated on resize to match the viewport aspect (fills the screen). */
export let WORLD_W = 800;
export let WORLD_H = 600;

/** Reference short-side length in world units. */
export const WORLD_SHORT = 600;

export function setWorldSize(width: number, height: number): void {
  WORLD_W = Math.max(320, Math.round(width));
  WORLD_H = Math.max(320, Math.round(height));
}

export const FIXED_DT = 1 / 60;

export const SHIP_ROT_SPEED = (210 * Math.PI) / 180; // rad/s
export const SHIP_THRUST = 220;
export const SHIP_FRICTION = 0.992;
export const SHIP_MAX_SPEED = 320;
/** Visual + collision scale vs original arcade proportions (phone readability). */
export const SHIP_SCALE = 1.6;
export const SHIP_RADIUS = 12 * SHIP_SCALE;
export const SHIP_INVULN_TIME = 2.0;
export const SHIP_RESPAWN_CLEAR = 90;

/** Survives this many contact bounces; the next hit kills. */
export const BOUNCE_MAX = 5;
/** Brief post-bounce invulnerability so one contact counts once. */
export const BOUNCE_INVULN = 0.3;
/** Outward knock impulse applied on bounce (world units / sec). */
export const BOUNCE_PUSH = 260;

export const BULLET_SPEED = 480;
export const BULLET_LIFE = 1.15;
export const BULLET_MAX = 4;
export const FIRE_INTERVAL = 0.18;

export const ASTEROID_SPEEDS = { large: 45, medium: 70, small: 100 } as const;
export const ASTEROID_RADII = { large: 42, medium: 22, small: 11 } as const;
export const ASTEROID_POINTS = { large: 20, medium: 50, small: 100 } as const;
export const ASTEROID_SPIN = 0.6;

export const WAVE_START_COUNT = 4;
export const WAVE_INCREMENT = 2;
export const WAVE_MAX = 11;
export const WAVE_DELAY = 2.0;

export const SAUCER_LARGE_SCORE = 200;
export const SAUCER_SMALL_SCORE = 1000;
export const SAUCER_LARGE_SPEED = 90;
export const SAUCER_SMALL_SPEED = 120;
export const SAUCER_SPAWN_MIN = 12;
export const SAUCER_SPAWN_MAX = 28;
export const SAUCER_LARGE_FIRE = 1.1;
export const SAUCER_SMALL_FIRE = 0.75;
export const SAUCER_BULLET_SPEED = 280;
export const SAUCER_BULLET_LIFE = 1.6;

export const HYPERSPACE_DEATH_CHANCE = 0.18;
export const HYPERSPACE_COOLDOWN = 0.35;

export const START_LIVES = 3;
export const BONUS_LIFE_SCORE = 10_000;

export const JOYSTICK_THRUST_THRESHOLD = 0.6;
export const JOYSTICK_BASE_R = 56;
export const JOYSTICK_KNOB_R = 22;
export const FIRE_BTN_R = 42;
export const HYPER_BTN_R = 24;

export const HS_KEY = 'vector-rocks-highscore';
