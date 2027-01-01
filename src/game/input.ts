import {
  FIRE_BTN_R,
  HYPER_BTN_R,
  JOYSTICK_BASE_R,
  JOYSTICK_THRUST_THRESHOLD,
  WORLD_H,
  WORLD_W,
} from './constants';
import { clamp, len } from './math';

export type InputState = {
  rotateLeft: boolean;
  rotateRight: boolean;
  thrust: boolean;
  fire: boolean;
  hyperspace: boolean;
  pause: boolean;
  mute: boolean;
  start: boolean;
  /** Desired ship heading from joystick, or null if not steering via stick. */
  aimAngle: number | null;
};

type Stick = {
  id: number;
  originX: number;
  originY: number;
  dx: number;
  dy: number;
  active: boolean;
};

type Btn = {
  id: number;
  active: boolean;
};

export class Input {
  readonly state: InputState = {
    rotateLeft: false,
    rotateRight: false,
    thrust: false,
    fire: false,
    hyperspace: false,
    pause: false,
    mute: false,
    start: false,
    aimAngle: null,
  };

  stick: Stick = {
    id: -1,
    originX: 0,
    originY: 0,
    dx: 0,
    dy: 0,
    active: false,
  };

  fireBtn: Btn = { id: -1, active: false };
  hyperBtn: Btn = { id: -1, active: false };

  /** Layout in world coords (updated each frame from canvas mapping). */
  fireCx = WORLD_W - 70;
  fireCy = WORLD_H - 90;
  hyperCx = WORLD_W - 70;
  hyperCy = WORLD_H - 170;
  leftZoneMaxX = WORLD_W * 0.45;

  private keys = new Set<string>();
  private edgePause = false;
  private edgeMute = false;
  private edgeHyper = false;
  private pointerToWorld: (clientX: number, clientY: number) => { x: number; y: number };
  private safe = { left: 0, right: 0, top: 0, bottom: 0 };
  /** Prefer pointer events when available; still handle touch for WKWebView/sim. */
  private usingPointer = false;

  constructor(canvas: HTMLCanvasElement, pointerToWorld: (x: number, y: number) => { x: number; y: number }) {
    this.pointerToWorld = pointerToWorld;

    window.addEventListener('keydown', (e) => {
      this.keys.add(e.code);
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
        e.preventDefault();
      }
      if (e.code === 'KeyP' && !e.repeat) this.edgePause = true;
      if (e.code === 'KeyM' && !e.repeat) this.edgeMute = true;
      if ((e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'KeyH') && !e.repeat) {
        this.edgeHyper = true;
      }
      if (e.code === 'Enter' || e.code === 'Space') this.state.start = true;
    });
    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });

    canvas.addEventListener('pointerdown', (e) => {
      this.usingPointer = true;
      e.preventDefault();
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch {
        /* ignore */
      }
      this.onDown(e.pointerId, e.clientX, e.clientY);
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!this.usingPointer) return;
      e.preventDefault();
      this.onMove(e.pointerId, e.clientX, e.clientY);
    });
    canvas.addEventListener('pointerup', (e) => {
      if (!this.usingPointer) return;
      e.preventDefault();
      this.onUp(e.pointerId);
    });
    canvas.addEventListener('pointercancel', (e) => {
      this.onUp(e.pointerId);
    });

    canvas.addEventListener(
      'touchstart',
      (e) => {
        if (this.usingPointer) return;
        e.preventDefault();
        for (let i = 0; i < e.changedTouches.length; i++) {
          const t = e.changedTouches[i];
          this.onDown(t.identifier, t.clientX, t.clientY);
        }
      },
      { passive: false },
    );
    canvas.addEventListener(
      'touchmove',
      (e) => {
        if (this.usingPointer) return;
        e.preventDefault();
        for (let i = 0; i < e.changedTouches.length; i++) {
          const t = e.changedTouches[i];
          this.onMove(t.identifier, t.clientX, t.clientY);
        }
      },
      { passive: false },
    );
    const endTouch = (e: TouchEvent) => {
      if (this.usingPointer) return;
      e.preventDefault();
      for (let i = 0; i < e.changedTouches.length; i++) {
        this.onUp(e.changedTouches[i].identifier);
      }
    };
    canvas.addEventListener('touchend', endTouch, { passive: false });
    canvas.addEventListener('touchcancel', endTouch, { passive: false });

    canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    // Mouse / synthetic click fallback (desktop + some automation paths).
    canvas.addEventListener('mousedown', (e) => {
      if (this.usingPointer) return;
      e.preventDefault();
      this.onDown(-2, e.clientX, e.clientY);
    });
    canvas.addEventListener('mousemove', (e) => {
      if (this.usingPointer || !this.stick.active || this.stick.id !== -2) return;
      e.preventDefault();
      this.onMove(-2, e.clientX, e.clientY);
    });
    canvas.addEventListener('mouseup', (e) => {
      if (this.usingPointer) return;
      e.preventDefault();
      this.onUp(-2);
    });
  }

  setSafeInsets(left: number, right: number, top: number, bottom: number): void {
    this.safe = { left, right, top, bottom };
  }

  getSafeInsets(): { left: number; right: number; top: number; bottom: number } {
    return { ...this.safe };
  }

  layoutControls(): void {
    const margin = 28;
    this.fireCx = WORLD_W - margin - FIRE_BTN_R - this.safe.right;
    this.fireCy = WORLD_H - margin - FIRE_BTN_R - this.safe.bottom;
    this.hyperCx = this.fireCx;
    this.hyperCy = this.fireCy - FIRE_BTN_R - HYPER_BTN_R - 28;
    this.leftZoneMaxX = WORLD_W * 0.48;
  }

  /** Consume one-frame edge triggers into state; call once per update. */
  poll(): void {
    this.state.rotateLeft = this.keys.has('ArrowLeft') || this.keys.has('KeyA');
    this.state.rotateRight = this.keys.has('ArrowRight') || this.keys.has('KeyD');
    this.state.thrust = this.keys.has('ArrowUp') || this.keys.has('KeyW');
    this.state.fire = this.keys.has('Space') || this.fireBtn.active;
    this.state.hyperspace = this.edgeHyper;
    this.state.pause = this.edgePause;
    this.state.mute = this.edgeMute;
    this.edgeHyper = false;
    this.edgePause = false;
    this.edgeMute = false;

    if (this.stick.active) {
      const mag = len({ x: this.stick.dx, y: this.stick.dy });
      if (mag > 8) {
        this.state.aimAngle = Math.atan2(this.stick.dy, this.stick.dx);
        const n = clamp(mag / JOYSTICK_BASE_R, 0, 1);
        if (n >= JOYSTICK_THRUST_THRESHOLD) this.state.thrust = true;
      } else {
        this.state.aimAngle = null;
      }
    } else {
      this.state.aimAngle = null;
    }
  }

  clearStart(): void {
    this.state.start = false;
  }

  private onDown(id: number, clientX: number, clientY: number): void {
    const p = this.pointerToWorld(clientX, clientY);
    if (this.hit(p.x, p.y, this.fireCx, this.fireCy, FIRE_BTN_R * 1.2)) {
      this.fireBtn = { id, active: true };
      this.state.start = true;
      return;
    }
    if (this.hit(p.x, p.y, this.hyperCx, this.hyperCy, HYPER_BTN_R * 1.4)) {
      this.hyperBtn = { id, active: true };
      this.edgeHyper = true;
      this.state.start = true;
      return;
    }
    if (p.y < 40 + this.safe.top && p.x > WORLD_W * 0.55) {
      this.edgePause = true;
      this.state.start = true;
      return;
    }
    if (p.y < 40 + this.safe.top && p.x < WORLD_W * 0.2) {
      this.edgeMute = true;
      return;
    }

    if (p.x < this.leftZoneMaxX && !this.stick.active) {
      this.stick = {
        id,
        originX: p.x,
        originY: p.y,
        dx: 0,
        dy: 0,
        active: true,
      };
      this.state.start = true;
      return;
    }
    this.state.start = true;
  }

  private onMove(id: number, clientX: number, clientY: number): void {
    if (!this.stick.active || this.stick.id !== id) return;
    const p = this.pointerToWorld(clientX, clientY);
    let dx = p.x - this.stick.originX;
    let dy = p.y - this.stick.originY;
    const mag = Math.hypot(dx, dy);
    const max = JOYSTICK_BASE_R;
    if (mag > max) {
      dx = (dx / mag) * max;
      dy = (dy / mag) * max;
    }
    this.stick.dx = dx;
    this.stick.dy = dy;
  }

  private onUp(id: number): void {
    if (this.stick.id === id) {
      this.stick.active = false;
      this.stick.id = -1;
      this.stick.dx = 0;
      this.stick.dy = 0;
    }
    if (this.fireBtn.id === id) {
      this.fireBtn.active = false;
      this.fireBtn.id = -1;
    }
    if (this.hyperBtn.id === id) {
      this.hyperBtn.active = false;
      this.hyperBtn.id = -1;
    }
  }

  private hit(x: number, y: number, cx: number, cy: number, r: number): boolean {
    return (x - cx) ** 2 + (y - cy) ** 2 <= r * r;
  }
}
