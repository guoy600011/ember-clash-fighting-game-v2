// input.js — keyboard state for both players, with edge detection so an
// attack fires once per key press, never once per held frame.

const PLAYER_ONE = {
  left: ['KeyA'],
  right: ['KeyD'],
  jump: ['KeyW'],
  block: ['KeyS'],
  light: ['KeyF'],
  heavy: ['KeyG'],
  special: ['KeyR'],
};

const PLAYER_TWO = {
  left: ['ArrowLeft'],
  right: ['ArrowRight'],
  jump: ['ArrowUp'],
  block: ['ArrowDown'],
  light: ['Numpad1', 'Comma'],
  heavy: ['Numpad2', 'Period'],
  special: ['Numpad3', 'Slash'],
};

// Keys the page must swallow so the browser never scrolls or jumps.
const SWALLOW = new Set([
  'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space',
  'Numpad1', 'Numpad2', 'Numpad3',
]);

export class Input {
  constructor() {
    this.down = new Set();
    this.pressed = new Set(); // keys pressed since the last frame was consumed
    this.onKeyDown = (event) => {
      if (SWALLOW.has(event.code)) event.preventDefault();
      if (!event.repeat) {
        this.down.add(event.code);
        this.pressed.add(event.code);
      }
    };
    this.onKeyUp = (event) => {
      this.down.delete(event.code);
    };
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', () => {
      this.down.clear();
      this.pressed.clear();
    });
  }

  /** Call once per frame, after the engine has read the inputs. */
  endFrame() {
    this.pressed.clear();
  }

  held(player, action) {
    const map = player === 0 ? PLAYER_ONE : PLAYER_TWO;
    return map[action].some((code) => this.down.has(code));
  }

  hit(player, action) {
    const map = player === 0 ? PLAYER_ONE : PLAYER_TWO;
    return map[action].some((code) => this.pressed.has(code));
  }

  /** -1, 0 or 1: which way the player is steering this frame. */
  steer(player) {
    const left = this.held(player, 'left');
    const right = this.held(player, 'right');
    if (left && !right) return -1;
    if (right && !left) return 1;
    return 0;
  }

  /** True when any of these codes was pressed since the last frame. */
  anyPressed(codes) {
    return codes.some((code) => this.pressed.has(code));
  }
}
