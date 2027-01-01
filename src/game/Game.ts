import { GameAudio } from './audio';
import {
  ASTEROID_POINTS,
  BONUS_LIFE_SCORE,
  BOUNCE_INVULN,
  BOUNCE_MAX,
  BOUNCE_PUSH,
  FIRE_INTERVAL,
  FIXED_DT,
  HS_KEY,
  HYPERSPACE_COOLDOWN,
  HYPERSPACE_DEATH_CHANCE,
  SAUCER_LARGE_FIRE,
  SAUCER_LARGE_SCORE,
  SAUCER_SMALL_FIRE,
  SAUCER_SMALL_SCORE,
  SAUCER_SPAWN_MAX,
  SAUCER_SPAWN_MIN,
  SHIP_INVULN_TIME,
  SHIP_MAX_SPEED,
  SHIP_RESPAWN_CLEAR,
  SHIP_ROT_SPEED,
  SHIP_SCALE,
  START_LIVES,
  WAVE_DELAY,
  WAVE_INCREMENT,
  WAVE_MAX,
  WAVE_START_COUNT,
  WORLD_H,
  WORLD_SHORT,
  WORLD_W,
  BULLET_MAX,
  FIRE_BTN_R,
  HYPER_BTN_R,
  JOYSTICK_BASE_R,
  JOYSTICK_KNOB_R,
  setWorldSize,
} from './constants';
import {
  Asteroid,
  Bullet,
  Debris,
  Saucer,
  Ship,
  circlesHit,
  createShip,
  createSaucer,
  fireBullet,
  resetShip,
  saucerBullet,
  spawnRockBurst,
  spawnShipDebris,
  spawnWaveAsteroids,
  splitAsteroid,
  updateAsteroid,
  updateBullet,
  updateDebris,
  updateSaucer,
  updateShip,
} from './entities';
import { Input } from './input';
import {
  angleDiff,
  chance,
  len,
  normalize,
  randRange,
  wrapPos,
  wrappedDelta,
  wrappedDist,
} from './math';
import { drawVectorText, formatScore } from './vectorFont';

type Mode = 'attract' | 'playing' | 'paused' | 'gameover';

export class Game {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private input: Input;
  private audio = new GameAudio();

  private ship: Ship = createShip();
  private bullets: Bullet[] = [];
  private rocks: Asteroid[] = [];
  private saucer: Saucer | null = null;
  private debris: Debris[] = [];

  private mode: Mode = 'attract';
  private score = 0;
  private highScore = 0;
  private lives = START_LIVES;
  private bouncesLeft = BOUNCE_MAX;
  private wave = 0;
  private nextBonusAt = BONUS_LIFE_SCORE;
  private fireCooldown = 0;
  private hyperCooldown = 0;
  private waveTimer = 0;
  private saucerTimer = 0;
  private respawnTimer = 0;
  private waitingRespawn = false;
  private flameFlicker = 0;
  private attractBlink = 0;

  private accum = 0;
  private running = false;
  private dpr = 1;
  private view = { scale: 1, offsetX: 0, offsetY: 0, cssW: 0, cssH: 0 };

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D unavailable');
    this.ctx = ctx;

    this.highScore = this.loadHigh();
    this.ship.alive = false;
    this.input = new Input(canvas, (cx, cy) => this.clientToWorld(cx, cy));
    this.resize();
    // Dev/test hook for Simulator screenshots & automation
    (window as unknown as { __vectorRocks?: unknown }).__vectorRocks = this;
    window.addEventListener('resize', () => this.resize());
    window.addEventListener('orientationchange', () => this.resize());

    // Prevent page gestures
    document.addEventListener(
      'touchmove',
      (e) => {
        e.preventDefault();
      },
      { passive: false },
    );
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    let last = performance.now();
    const frame = (now: number) => {
      if (!this.running) return;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      this.accum += dt;
      while (this.accum >= FIXED_DT) {
        this.update(FIXED_DT);
        this.accum -= FIXED_DT;
      }
      this.render();
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }

  private resize(): void {
    const cssW = Math.max(1, window.innerWidth);
    const cssH = Math.max(1, window.innerHeight);
    this.dpr = Math.min(window.devicePixelRatio || 1, 3);
    this.canvas.style.width = `${cssW}px`;
    this.canvas.style.height = `${cssH}px`;
    this.canvas.width = Math.floor(cssW * this.dpr);
    this.canvas.height = Math.floor(cssH * this.dpr);

    // Fill the screen: logical playfield matches viewport aspect ratio.
    const aspect = cssW / cssH;
    if (aspect >= 1) {
      setWorldSize(WORLD_SHORT * aspect, WORLD_SHORT);
    } else {
      setWorldSize(WORLD_SHORT, WORLD_SHORT / aspect);
    }
    const scale = cssW / WORLD_W;
    this.view = { scale, offsetX: 0, offsetY: 0, cssW, cssH };

    const cs = getComputedStyle(document.documentElement);
    const inset = (name: string) => {
      const v = cs.getPropertyValue(name).trim();
      const n = parseFloat(v);
      return Number.isFinite(n) ? n / scale : 0;
    };
    const pad = 10;
    this.input.setSafeInsets(
      inset('--sat') || pad,
      inset('--sar') || pad,
      inset('--satt') || pad,
      inset('--sab') || pad,
    );
    this.input.layoutControls();
  }

  private clientToWorld(clientX: number, clientY: number): { x: number; y: number } {
    const rect = this.canvas.getBoundingClientRect();
    const x = (clientX - rect.left - this.view.offsetX) / this.view.scale;
    const y = (clientY - rect.top - this.view.offsetY) / this.view.scale;
    return { x, y };
  }

  private loadHigh(): number {
    try {
      return Number(localStorage.getItem(HS_KEY) || '0') || 0;
    } catch {
      return 0;
    }
  }

  private saveHigh(): void {
    if (this.score > this.highScore) {
      this.highScore = this.score;
      try {
        localStorage.setItem(HS_KEY, String(this.highScore));
      } catch {
        /* ignore */
      }
    }
  }

  private beginGame(): void {
    this.mode = 'playing';
    this.score = 0;
    this.lives = START_LIVES;
    this.bouncesLeft = BOUNCE_MAX;
    this.wave = 0;
    this.nextBonusAt = BONUS_LIFE_SCORE;
    this.bullets = [];
    this.debris = [];
    this.saucer = null;
    this.audio.setSaucer(false, false);
    resetShip(this.ship);
    this.ship.invuln = SHIP_INVULN_TIME;
    this.waitingRespawn = false;
    this.waveTimer = 0.05;
    this.rocks = [];
    this.saucerTimer = randRange(SAUCER_SPAWN_MIN, SAUCER_SPAWN_MAX);
    this.fireCooldown = 0;
    this.hyperCooldown = 0;
  }

  /** Automation helper: start a mid-wave scene with visible flame shots. */
  prepareScreenshotGameplay(): void {
    this.audio.unlock();
    this.beginGame();
    this.startWave();
    this.score = 240;
    this.ship.x = WORLD_W * 0.42;
    this.ship.y = WORLD_H * 0.58;
    this.ship.angle = -Math.PI / 2.55;
    this.ship.vx = 40;
    this.ship.vy = -20;
    this.ship.invuln = 0;
    this.bouncesLeft = BOUNCE_MAX;
    const tip = this.ship.radius * 1.15;
    const mkFlame = (angOff: number, dist: number): Bullet => {
      const ang = this.ship.angle + angOff;
      const c = Math.cos(ang);
      const s = Math.sin(ang);
      return {
        x: this.ship.x + c * (tip + dist),
        y: this.ship.y + s * (tip + dist),
        vx: this.ship.vx + c * 480,
        vy: this.ship.vy + s * 480,
        life: 1.0,
        fromSaucer: false,
      };
    };
    this.bullets = [mkFlame(0, 28), mkFlame(0.18, 62), mkFlame(-0.14, 96), mkFlame(0.05, 130)];
    this.input.stick = {
      id: 99,
      originX: 78,
      originY: WORLD_H - 110,
      dx: 28,
      dy: -36,
      active: true,
    };
    this.input.layoutControls();
  }

  /** Automation helper: pose after a bounce so the HUD bounce counter is readable. */
  prepareScreenshotBounce(): void {
    this.prepareScreenshotGameplay();
    this.bouncesLeft = BOUNCE_MAX - 1;
    this.ship.invuln = 0.15;
    this.ship.vx = -180;
    this.ship.vy = 120;
    // Keep one nearby rock for context without overlapping the ship.
    if (this.rocks.length > 0) {
      const r = this.rocks[0];
      r.x = this.ship.x + 70;
      r.y = this.ship.y - 40;
    }
  }

  private startWave(): void {
    this.wave += 1;
    const count = Math.min(WAVE_MAX, WAVE_START_COUNT + (this.wave - 1) * WAVE_INCREMENT);
    this.rocks = spawnWaveAsteroids(count, this.ship, SHIP_RESPAWN_CLEAR + 40);
    this.waveTimer = 0;
  }

  private addScore(pts: number): void {
    this.score += pts;
    if (this.score >= this.nextBonusAt) {
      this.lives += 1;
      this.nextBonusAt += BONUS_LIFE_SCORE;
      this.audio.extraLife();
    }
    this.saveHigh();
  }

  private killShip(): void {
    if (!this.ship.alive) return;
    this.ship.alive = false;
    this.ship.thrusting = false;
    this.audio.setThrusting(false);
    this.debris.push(...spawnShipDebris(this.ship.x, this.ship.y));
    this.audio.explosion('large');
    this.lives -= 1;
    if (this.lives <= 0) {
      this.mode = 'gameover';
      this.saveHigh();
      this.audio.setSaucer(false, false);
    } else {
      this.waitingRespawn = true;
      this.respawnTimer = 1.2;
    }
  }

  private tryRespawn(): void {
    const cx = WORLD_W / 2;
    const cy = WORLD_H / 2;
    const clear = this.rocks.every((r) => wrappedDist(r, { x: cx, y: cy }, WORLD_W, WORLD_H) > SHIP_RESPAWN_CLEAR + r.radius);
    const saucerOk =
      !this.saucer ||
      wrappedDist(this.saucer, { x: cx, y: cy }, WORLD_W, WORLD_H) > SHIP_RESPAWN_CLEAR + this.saucer.radius;
    if (clear && saucerOk) {
      resetShip(this.ship);
      this.ship.invuln = SHIP_INVULN_TIME;
      this.bouncesLeft = BOUNCE_MAX;
      this.waitingRespawn = false;
    }
  }

  /**
   * Bounce the ship off an object. Returns true if the ship still has bounces left
   * (contact absorbed). Returns false when bounces are exhausted — caller should kill.
   */
  private bounceShipOff(ox: number, oy: number, oradius: number): boolean {
    if (this.bouncesLeft <= 0) return false;

    const delta = wrappedDelta(this.ship, { x: ox, y: oy }, WORLD_W, WORLD_H);
    let n = normalize(delta);
    if (n.x === 0 && n.y === 0) {
      // Degenerate overlap — push along ship velocity or a default axis.
      const sp = len({ x: this.ship.vx, y: this.ship.vy });
      n =
        sp > 1e-3
          ? normalize({ x: this.ship.vx, y: this.ship.vy })
          : { x: 1, y: 0 };
    }

    const shipR = this.ship.radius * 0.7;
    const minDist = shipR + oradius + 2;
    const distNow = Math.hypot(delta.x, delta.y);
    const pushOut = Math.max(0, minDist - distNow) + 4;
    this.ship.x += n.x * pushOut;
    this.ship.y += n.y * pushOut;
    wrapPos(this.ship, WORLD_W, WORLD_H);

    // Reflect inward velocity, then add a satisfying outward knock.
    const vDotN = this.ship.vx * n.x + this.ship.vy * n.y;
    if (vDotN < 0) {
      this.ship.vx -= 2 * vDotN * n.x;
      this.ship.vy -= 2 * vDotN * n.y;
    }
    this.ship.vx += n.x * BOUNCE_PUSH;
    this.ship.vy += n.y * BOUNCE_PUSH;
    const sp = len({ x: this.ship.vx, y: this.ship.vy });
    if (sp > SHIP_MAX_SPEED) {
      const capped = normalize({ x: this.ship.vx, y: this.ship.vy });
      this.ship.vx = capped.x * SHIP_MAX_SPEED;
      this.ship.vy = capped.y * SHIP_MAX_SPEED;
    }

    this.bouncesLeft -= 1;
    this.ship.invuln = Math.max(this.ship.invuln, BOUNCE_INVULN);
    this.audio.bounce();
    return true;
  }

  /** Handle a lethal-or-bounce ship contact. Returns true if the ship died. */
  private hitShip(ox: number, oy: number, oradius: number): boolean {
    if (this.bounceShipOff(ox, oy, oradius)) return false;
    this.killShip();
    return true;
  }

  private destroyRock(index: number, byPlayer: boolean): void {
    const rock = this.rocks[index];
    this.rocks.splice(index, 1);
    this.debris.push(...spawnRockBurst(rock.x, rock.y, rock.size));
    this.audio.explosion(rock.size);
    if (byPlayer) this.addScore(ASTEROID_POINTS[rock.size]);
    this.rocks.push(...splitAsteroid(rock));
    if (this.rocks.length === 0 && this.mode === 'playing') {
      this.waveTimer = WAVE_DELAY;
    }
  }

  private destroySaucer(byPlayer: boolean): void {
    if (!this.saucer) return;
    this.debris.push(...spawnRockBurst(this.saucer.x, this.saucer.y, this.saucer.small ? 'small' : 'medium'));
    this.audio.explosion(this.saucer.small ? 'medium' : 'large');
    if (byPlayer) this.addScore(this.saucer.small ? SAUCER_SMALL_SCORE : SAUCER_LARGE_SCORE);
    this.saucer = null;
    this.audio.setSaucer(false, false);
    this.saucerTimer = randRange(SAUCER_SPAWN_MIN, SAUCER_SPAWN_MAX);
  }

  private hyperspace(): void {
    if (!this.ship.alive || this.hyperCooldown > 0) return;
    this.hyperCooldown = HYPERSPACE_COOLDOWN;
    if (chance(HYPERSPACE_DEATH_CHANCE)) {
      this.killShip();
      return;
    }
    this.ship.x = randRange(40, WORLD_W - 40);
    this.ship.y = randRange(40, WORLD_H - 40);
    this.ship.vx *= 0.2;
    this.ship.vy *= 0.2;
    this.ship.invuln = Math.max(this.ship.invuln, 0.6);
  }

  private saucerAccuracy(): number {
    // Becomes more accurate / small-saucer-biased as score rises
    return Math.min(0.95, 0.25 + this.score / 40_000);
  }

  private preferSmallSaucer(): boolean {
    return chance(Math.min(0.85, this.score / 25_000));
  }

  private update(dt: number): void {
    this.input.poll();
    this.attractBlink += dt;
    this.flameFlicker += dt;

    if (this.input.state.mute) {
      this.audio.unlock();
      this.audio.toggleMute();
      this.audio.refreshGains();
    }

    if (this.mode === 'attract' || this.mode === 'gameover') {
      this.audio.setThrusting(false);
      if (this.input.state.start || this.input.state.fire) {
        try {
          this.audio.unlock();
        } catch {
          /* ignore */
        }
        this.input.clearStart();
        this.beginGame();
      }
      // Idle attract rocks
      if (this.rocks.length === 0) {
        this.rocks = spawnWaveAsteroids(4, { x: WORLD_W / 2, y: WORLD_H / 2 }, 120);
      }
      for (const r of this.rocks) updateAsteroid(r, dt);
      this.debris = this.debris.filter((d) => updateDebris(d, dt));
      return;
    }

    if (this.input.state.pause) {
      this.audio.unlock();
      if (this.mode === 'playing') {
        this.mode = 'paused';
        this.audio.setThrusting(false);
        this.audio.setSaucer(false, false);
      } else if (this.mode === 'paused') {
        this.mode = 'playing';
        if (this.saucer) this.audio.setSaucer(true, this.saucer.small);
      }
    }

    if (this.mode === 'paused') {
      if (this.input.state.start) {
        this.mode = 'playing';
        this.input.clearStart();
        if (this.saucer) this.audio.setSaucer(true, this.saucer.small);
      }
      return;
    }

    // playing
    this.audio.unlock();
    if (this.fireCooldown > 0) this.fireCooldown -= dt;
    if (this.hyperCooldown > 0) this.hyperCooldown -= dt;

    if (this.waitingRespawn) {
      this.respawnTimer -= dt;
      if (this.respawnTimer <= 0) this.tryRespawn();
      this.audio.setThrusting(false);
    } else if (this.ship.alive) {
      // Rotation
      if (this.input.state.aimAngle !== null) {
        const diff = angleDiff(this.ship.angle, this.input.state.aimAngle);
        const maxStep = SHIP_ROT_SPEED * dt;
        if (Math.abs(diff) <= maxStep) this.ship.angle = this.input.state.aimAngle;
        else this.ship.angle += Math.sign(diff) * maxStep;
      } else {
        if (this.input.state.rotateLeft) this.ship.angle -= SHIP_ROT_SPEED * dt;
        if (this.input.state.rotateRight) this.ship.angle += SHIP_ROT_SPEED * dt;
      }

      updateShip(this.ship, dt, this.input.state.thrust);
      this.audio.setThrusting(this.input.state.thrust);

      if (this.input.state.fire && this.fireCooldown <= 0) {
        const playerBullets = this.bullets.filter((b) => !b.fromSaucer).length;
        if (playerBullets < BULLET_MAX) {
          this.bullets.push(fireBullet(this.ship));
          this.fireCooldown = FIRE_INTERVAL;
          this.audio.fire();
        }
      }

      if (this.input.state.hyperspace) this.hyperspace();
    }

    // Wave spawn
    if (this.waveTimer > 0) {
      this.waveTimer -= dt;
      if (this.waveTimer <= 0) this.startWave();
    }

    // Saucer spawn
    if (!this.saucer && this.rocks.length > 0) {
      this.saucerTimer -= dt;
      if (this.saucerTimer <= 0) {
        this.saucer = createSaucer(this.preferSmallSaucer());
        this.audio.setSaucer(true, this.saucer.small);
      }
    }

    if (this.saucer) {
      const alive = updateSaucer(this.saucer, dt);
      if (!alive) {
        this.saucer = null;
        this.audio.setSaucer(false, false);
        this.saucerTimer = randRange(SAUCER_SPAWN_MIN, SAUCER_SPAWN_MAX);
      } else if (this.saucer.fireTimer <= 0) {
        const target = this.ship.alive ? this.ship : null;
        this.bullets.push(saucerBullet(this.saucer, target, this.saucerAccuracy()));
        this.saucer.fireTimer = this.saucer.small ? SAUCER_SMALL_FIRE : SAUCER_LARGE_FIRE;
        this.audio.fire();
      }
    }

    for (const r of this.rocks) updateAsteroid(r, dt);
    this.bullets = this.bullets.filter((b) => updateBullet(b, dt));
    this.debris = this.debris.filter((d) => updateDebris(d, dt));

    this.resolveCollisions();
    this.audio.updateHeartbeat(dt, this.rocks.length, true);
  }

  private resolveCollisions(): void {
    // Player bullets vs rocks / saucer
    for (let bi = this.bullets.length - 1; bi >= 0; bi--) {
      const b = this.bullets[bi];
      let hit = false;
      for (let ri = this.rocks.length - 1; ri >= 0; ri--) {
        const r = this.rocks[ri];
        if (circlesHit(b.x, b.y, 2, r.x, r.y, r.radius)) {
          this.bullets.splice(bi, 1);
          this.destroyRock(ri, !b.fromSaucer);
          hit = true;
          break;
        }
      }
      if (hit) continue;
      if (this.saucer && circlesHit(b.x, b.y, 2, this.saucer.x, this.saucer.y, this.saucer.radius)) {
        if (!b.fromSaucer) {
          this.bullets.splice(bi, 1);
          this.destroySaucer(true);
        }
      }
    }

    // Saucer vs rocks
    if (this.saucer) {
      for (let ri = this.rocks.length - 1; ri >= 0; ri--) {
        const r = this.rocks[ri];
        if (circlesHit(this.saucer.x, this.saucer.y, this.saucer.radius, r.x, r.y, r.radius)) {
          this.destroySaucer(false);
          this.destroyRock(ri, false);
          break;
        }
      }
    }

    // Ship collisions — bounce up to BOUNCE_MAX times, then die as usual.
    if (this.ship.alive && this.ship.invuln <= 0) {
      for (let ri = this.rocks.length - 1; ri >= 0; ri--) {
        const r = this.rocks[ri];
        if (circlesHit(this.ship.x, this.ship.y, this.ship.radius * 0.7, r.x, r.y, r.radius)) {
          const died = this.hitShip(r.x, r.y, r.radius);
          // Rocks only break on a lethal hit; bounces leave them intact.
          if (died) this.destroyRock(ri, false);
          break;
        }
      }
      if (this.ship.alive && this.ship.invuln <= 0 && this.saucer) {
        if (
          circlesHit(
            this.ship.x,
            this.ship.y,
            this.ship.radius * 0.7,
            this.saucer.x,
            this.saucer.y,
            this.saucer.radius,
          )
        ) {
          const died = this.hitShip(this.saucer.x, this.saucer.y, this.saucer.radius);
          if (died) this.destroySaucer(false);
        }
      }
      if (this.ship.alive && this.ship.invuln <= 0) {
        for (let bi = this.bullets.length - 1; bi >= 0; bi--) {
          const b = this.bullets[bi];
          if (!b.fromSaucer) continue;
          if (circlesHit(this.ship.x, this.ship.y, this.ship.radius * 0.7, b.x, b.y, 2)) {
            this.bullets.splice(bi, 1);
            this.hitShip(b.x, b.y, 2);
            break;
          }
        }
      }
    }
  }

  private render(): void {
    const ctx = this.ctx;
    const { scale, offsetX, offsetY } = this.view;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, this.view.cssW, this.view.cssH);

    ctx.save();
    ctx.translate(offsetX, offsetY);
    ctx.scale(scale, scale);

    ctx.strokeStyle = '#fff';
    ctx.fillStyle = '#fff';
    ctx.lineWidth = 1.25;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.shadowColor = 'rgba(255,255,255,0.55)';
    ctx.shadowBlur = 4;

    // Entities
    for (const r of this.rocks) this.drawRock(r);
    for (const b of this.bullets) this.drawBullet(b);
    for (const d of this.debris) this.drawDebris(d);
    if (this.saucer) this.drawSaucer(this.saucer);
    if (this.ship.alive && (this.ship.invuln <= 0 || Math.floor(this.ship.invuln * 10) % 2 === 0)) {
      this.drawShip(this.ship);
    }

    // HUD — below notch / Dynamic Island
    const safe = this.input.getSafeInsets();
    const hudY = safe.top + 14;
    const scoreSize = 18;
    const hudLeft = 24 + safe.left;
    ctx.beginPath();
    drawVectorText(ctx, formatScore(this.score, 2), hudLeft, hudY, scoreSize, 'left');
    drawVectorText(ctx, formatScore(this.highScore, 2), WORLD_W / 2, hudY, 14, 'center');
    ctx.stroke();

    if (this.mode === 'playing' || this.mode === 'paused' || this.mode === 'gameover') {
      this.drawLives(hudLeft, hudY + scoreSize + 16);
    }

    if (this.mode === 'playing' || this.mode === 'paused') {
      // Bounce remaining — top-right, clear of score / lives / pause mark.
      ctx.beginPath();
      drawVectorText(
        ctx,
        'BOUNCE ' + String(this.bouncesLeft),
        WORLD_W - 56 - safe.right,
        hudY + scoreSize + 18,
        11,
        'right',
      );
      ctx.stroke();
    }

    if (this.mode === 'attract') {
      ctx.beginPath();
      drawVectorText(ctx, 'VECTOR ROCKS', WORLD_W / 2, WORLD_H * 0.32, 36, 'center');
      ctx.stroke();
      if (Math.floor(this.attractBlink * 2) % 2 === 0) {
        ctx.beginPath();
        drawVectorText(ctx, 'TAP TO START', WORLD_W / 2, WORLD_H * 0.55, 16, 'center');
        ctx.stroke();
      }
      ctx.beginPath();
      drawVectorText(ctx, 'HIGH ' + formatScore(this.highScore, 2), WORLD_W / 2, WORLD_H * 0.68, 12, 'center');
      ctx.stroke();
    }

    if (this.mode === 'paused') {
      ctx.beginPath();
      drawVectorText(ctx, 'PAUSED', WORLD_W / 2, WORLD_H * 0.45, 28, 'center');
      ctx.stroke();
    }

    if (this.mode === 'gameover') {
      ctx.beginPath();
      drawVectorText(ctx, 'GAME OVER', WORLD_W / 2, WORLD_H * 0.4, 28, 'center');
      drawVectorText(ctx, 'SCORE ' + formatScore(this.score, 2), WORLD_W / 2, WORLD_H * 0.52, 16, 'center');
      if (Math.floor(this.attractBlink * 2) % 2 === 0) {
        drawVectorText(ctx, 'TAP TO START', WORLD_W / 2, WORLD_H * 0.64, 14, 'center');
      }
      ctx.stroke();
    }

    // Mute / pause hints
    ctx.beginPath();
    drawVectorText(
      ctx,
      this.audio.isMuted() ? 'MUTE' : 'M',
      24 + safe.left,
      WORLD_H - 28 - safe.bottom,
      10,
      'left',
    );
    if (this.mode === 'playing' || this.mode === 'paused') {
      drawVectorText(ctx, 'II', WORLD_W - 36 - safe.right, hudY, 12, 'center');
    }
    ctx.stroke();

    // Touch controls (always visible on coarse pointers / touch)
    this.drawControls();

    ctx.restore();
  }

  private drawShip(ship: Ship): void {
    const ctx = this.ctx;
    const nose = 14 * SHIP_SCALE;
    const wing = 11 * SHIP_SCALE;
    const rear = 8 * SHIP_SCALE;
    const wingRoot = 6 * SHIP_SCALE;
    const c = Math.cos(ship.angle);
    const s = Math.sin(ship.angle);
    const leftA = ship.angle + Math.PI * 0.8;
    const rightA = ship.angle - Math.PI * 0.8;
    const nx = ship.x + c * nose;
    const ny = ship.y + s * nose;
    const lx = ship.x + Math.cos(leftA) * wing;
    const ly = ship.y + Math.sin(leftA) * wing;
    const rx = ship.x + Math.cos(rightA) * wing;
    const ry = ship.y + Math.sin(rightA) * wing;
    const bx = ship.x - c * rear;
    const by = ship.y - s * rear;

    ctx.beginPath();
    ctx.moveTo(nx, ny);
    ctx.lineTo(rx, ry);
    ctx.lineTo(bx, by);
    ctx.lineTo(lx, ly);
    ctx.closePath();
    ctx.stroke();

    if (ship.thrusting && Math.floor(this.flameFlicker * 20) % 2 === 0) {
      const flame = (10 + Math.random() * 6) * SHIP_SCALE;
      ctx.beginPath();
      ctx.moveTo(
        ship.x + Math.cos(leftA + 0.15) * wingRoot,
        ship.y + Math.sin(leftA + 0.15) * wingRoot,
      );
      ctx.lineTo(ship.x - c * (rear + flame), ship.y - s * (rear + flame));
      ctx.lineTo(
        ship.x + Math.cos(rightA - 0.15) * wingRoot,
        ship.y + Math.sin(rightA - 0.15) * wingRoot,
      );
      ctx.stroke();
    }
  }

  private drawRock(r: Asteroid): void {
    const ctx = this.ctx;
    const c = Math.cos(r.angle);
    const s = Math.sin(r.angle);
    ctx.save();
    ctx.lineJoin = 'miter';
    ctx.miterLimit = 3;
    ctx.beginPath();
    r.verts.forEach((v, i) => {
      const x = r.x + v.x * c - v.y * s;
      const y = r.y + v.x * s + v.y * c;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.closePath();
    ctx.stroke();
    ctx.restore();
  }

  private drawBullet(b: Bullet): void {
    const ctx = this.ctx;
    if (b.fromSaucer) {
      ctx.beginPath();
      ctx.moveTo(b.x - 1.2, b.y);
      ctx.lineTo(b.x + 1.2, b.y);
      ctx.moveTo(b.x, b.y - 1.2);
      ctx.lineTo(b.x, b.y + 1.2);
      ctx.stroke();
      return;
    }

    // Cheap flame shot: short flickering tongue along travel direction.
    const sp = Math.hypot(b.vx, b.vy) || 1;
    const fx = b.vx / sp;
    const fy = b.vy / sp;
    const px = -fy;
    const py = fx;
    const flick = 0.55 + 0.45 * Math.sin(this.flameFlicker * 42 + b.x * 0.17 + b.y * 0.13);
    const tipLen = 3.2 + flick * 2.4;
    const coreLen = 2.0 + flick * 1.2;
    const tailLen = 7 + flick * 4;
    const tipW = 1.1 + flick * 0.6;
    const midW = 1.8 + flick * 0.8;

    const tipX = b.x + fx * tipLen;
    const tipY = b.y + fy * tipLen;
    const midX = b.x + fx * coreLen;
    const midY = b.y + fy * coreLen;
    const tailX = b.x - fx * tailLen;
    const tailY = b.y - fy * tailLen;
    const wobble = Math.sin(this.flameFlicker * 55 + b.life * 20) * 0.7;

    ctx.save();
    ctx.shadowBlur = 3;
    ctx.lineWidth = 1.1;

    // Red outer tips / edges
    ctx.strokeStyle = '#ff3b1a';
    ctx.shadowColor = 'rgba(255,60,20,0.55)';
    ctx.beginPath();
    ctx.moveTo(tipX, tipY);
    ctx.lineTo(midX + px * tipW, midY + py * tipW);
    ctx.moveTo(tipX, tipY);
    ctx.lineTo(midX - px * tipW, midY - py * tipW);
    ctx.moveTo(midX + px * midW, midY + py * midW);
    ctx.lineTo(tailX + px * (0.4 + wobble * 0.15), tailY + py * (0.4 + wobble * 0.15));
    ctx.moveTo(midX - px * midW, midY - py * midW);
    ctx.lineTo(tailX - px * (0.4 - wobble * 0.15), tailY - py * (0.4 - wobble * 0.15));
    ctx.stroke();

    // Orange mid tongue
    ctx.strokeStyle = '#ff9a1f';
    ctx.shadowColor = 'rgba(255,150,30,0.5)';
    ctx.beginPath();
    ctx.moveTo(tipX - fx * 0.8, tipY - fy * 0.8);
    ctx.lineTo(midX + px * (midW * 0.55), midY + py * (midW * 0.55));
    ctx.lineTo(tailX + fx * 1.5, tailY + fy * 1.5);
    ctx.lineTo(midX - px * (midW * 0.55), midY - py * (midW * 0.55));
    ctx.closePath();
    ctx.stroke();

    // Yellow hot core
    ctx.strokeStyle = '#ffe566';
    ctx.shadowColor = 'rgba(255,230,100,0.45)';
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.moveTo(b.x + fx * 1.2, b.y + fy * 1.2);
    ctx.lineTo(b.x - fx * (tailLen * 0.55), b.y - fy * (tailLen * 0.55));
    ctx.stroke();

    ctx.restore();
    // Restore classic vector stroke for subsequent white entities.
    ctx.strokeStyle = '#fff';
    ctx.fillStyle = '#fff';
    ctx.lineWidth = 1.25;
    ctx.shadowColor = 'rgba(255,255,255,0.55)';
    ctx.shadowBlur = 4;
  }

  private drawSaucer(s: Saucer): void {
    const ctx = this.ctx;
    const w = s.small ? 14 : 22;
    const h = s.small ? 5 : 8;
    ctx.beginPath();
    ctx.moveTo(s.x - w, s.y);
    ctx.lineTo(s.x - w * 0.45, s.y - h);
    ctx.lineTo(s.x + w * 0.45, s.y - h);
    ctx.lineTo(s.x + w, s.y);
    ctx.lineTo(s.x + w * 0.45, s.y + h * 0.7);
    ctx.lineTo(s.x - w * 0.45, s.y + h * 0.7);
    ctx.closePath();
    ctx.moveTo(s.x - w, s.y);
    ctx.lineTo(s.x + w, s.y);
    ctx.stroke();
  }

  private drawDebris(d: Debris): void {
    const ctx = this.ctx;
    ctx.beginPath();
    if (d.line) {
      ctx.moveTo(d.x, d.y);
      ctx.lineTo(d.x + d.x2, d.y + d.y2);
    } else {
      ctx.moveTo(d.x, d.y);
      ctx.lineTo(d.x + 1.2, d.y);
    }
    ctx.stroke();
  }

  private drawLives(originX: number, originY: number): void {
    const ctx = this.ctx;
    const n = Math.min(this.lives, 8);
    const spacing = 18 * SHIP_SCALE;
    const nose = 8 * SHIP_SCALE;
    const wing = 6 * SHIP_SCALE;
    const rear = 4 * SHIP_SCALE;
    for (let i = 0; i < n; i++) {
      const x = originX + 4 + i * spacing;
      const y = originY + nose;
      const ang = -Math.PI / 2;
      const c = Math.cos(ang);
      const s = Math.sin(ang);
      ctx.beginPath();
      ctx.moveTo(x + c * nose, y + s * nose);
      ctx.lineTo(x + Math.cos(ang + 2.5) * wing, y + Math.sin(ang + 2.5) * wing);
      ctx.lineTo(x - c * rear, y - s * rear);
      ctx.lineTo(x + Math.cos(ang - 2.5) * wing, y + Math.sin(ang - 2.5) * wing);
      ctx.closePath();
      ctx.stroke();
    }
  }

  private drawControls(): void {
    if (this.mode === 'attract' || this.mode === 'gameover') return;
    // Only draw touch chrome when stick active or coarse pointer (phones)
    const touchy = matchMedia('(pointer: coarse)').matches || this.input.stick.active || 'ontouchstart' in window;
    if (!touchy) return;

    const ctx = this.ctx;
    ctx.save();
    ctx.globalAlpha = 0.35;
    ctx.shadowBlur = 0;

    // Joystick
    if (this.input.stick.active) {
      const { originX, originY, dx, dy } = this.input.stick;
      ctx.beginPath();
      ctx.arc(originX, originY, JOYSTICK_BASE_R, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(originX + dx, originY + dy, JOYSTICK_KNOB_R, 0, Math.PI * 2);
      ctx.stroke();
    } else if (this.mode === 'playing' || this.mode === 'paused') {
      // Ghost hint on left
      const gx = 70;
      const gy = WORLD_H - 90;
      ctx.globalAlpha = 0.18;
      ctx.beginPath();
      ctx.arc(gx, gy, JOYSTICK_BASE_R, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 0.35;
    }

    // Fire
    ctx.beginPath();
    ctx.arc(this.input.fireCx, this.input.fireCy, FIRE_BTN_R, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    drawVectorText(ctx, 'FIRE', this.input.fireCx, this.input.fireCy - 5, 9, 'center');
    ctx.stroke();

    // Hyperspace
    ctx.beginPath();
    ctx.arc(this.input.hyperCx, this.input.hyperCy, HYPER_BTN_R, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    drawVectorText(ctx, 'HYP', this.input.hyperCx, this.input.hyperCy - 4, 7, 'center');
    ctx.stroke();

    ctx.restore();
  }
}
