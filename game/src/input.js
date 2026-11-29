// Keyboard and pointer lock. The loop asks for one frame of intent at a time: held movement, the
// edges of a jump, a place, a kindle or a pause, and the mouse movement since the last frame.
// Clicking the canvas grabs the pointer; losing it pauses instead of silently walking blind.

const BLOCKED_KEYS = new Set(['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab']);

export function createInput(canvas, callbacks = {}) {
  const held = new Set();
  const frame = {
    forward: 0,
    strafe: 0,
    sprint: false,
    jumpPressed: false,
    jumpHeld: false,
    glideHeld: false,
    mineHeld: false,
    placePressed: false,
    kindlePressed: false,
    pausePressed: false,
    mutePressed: false,
    pickPressed: false,
    craftPressed: false,
    cycleCamPressed: false,
    confirmPressed: false,
    slotPressed: -1,
    mouseDX: 0,
    mouseDY: 0,
  };
  let locked = false;

  window.addEventListener('keydown', (event) => {
    if (BLOCKED_KEYS.has(event.code)) event.preventDefault();
    if (!event.repeat) {
      if (event.code === 'Space' || event.code === 'Enter') frame.confirmPressed = true;
      if (event.code === 'Space') frame.jumpPressed = true;
      if (event.code === 'KeyE') frame.kindlePressed = true;
      if (event.code === 'KeyC') frame.craftPressed = true;
      if (event.code === 'KeyV') frame.cycleCamPressed = true;
      if (event.code === 'KeyM') frame.mutePressed = true;
      if (event.code === 'KeyP' || event.code === 'Escape') frame.pausePressed = true;
      const digit = /^Digit([1-9])$/.exec(event.code);
      if (digit) frame.slotPressed = Number(digit[1]) - 1;
    }
    held.add(event.code);
  });
  window.addEventListener('keyup', (event) => held.delete(event.code));
  window.addEventListener('blur', () => {
    held.clear();
    frame.mineHeld = false;
  });

  canvas.addEventListener('contextmenu', (event) => event.preventDefault());
  canvas.addEventListener('mousedown', (event) => {
    if (!locked) {
      if (callbacks.onUnlockedClick) callbacks.onUnlockedClick();
      return;
    }
    if (event.button === 0) frame.mineHeld = true;
    if (event.button === 1) {
      event.preventDefault();
      frame.pickPressed = true;
    }
    if (event.button === 2) frame.placePressed = true;
  });
  canvas.addEventListener('auxclick', (event) => {
    if (event.button === 1) event.preventDefault();
  });
  window.addEventListener('mouseup', (event) => {
    if (event.button === 0) frame.mineHeld = false;
  });
  window.addEventListener('mousemove', (event) => {
    if (!locked) return;
    frame.mouseDX += event.movementX || 0;
    frame.mouseDY += event.movementY || 0;
  });
  document.addEventListener('pointerlockchange', () => {
    const now = document.pointerLockElement === canvas;
    if (locked && !now) {
      // A lost lock must not leave the pickaxe swinging: drop every held input before pausing.
      held.clear();
      frame.mineHeld = false;
      if (callbacks.onLockLost) callbacks.onLockLost();
    }
    locked = now;
  });
  window.addEventListener('wheel', (event) => {
    if (!locked) return;
    frame.slotPressed = -1;
    callbacks.onWheel?.(Math.sign(event.deltaY));
  }, { passive: true });

  /** Read and clear one frame of intent. */
  function take() {
    const left = held.has('KeyA') || held.has('ArrowLeft');
    const right = held.has('KeyD') || held.has('ArrowRight');
    const up = held.has('KeyW') || held.has('ArrowUp');
    const down = held.has('KeyS') || held.has('ArrowDown');
    const jump = held.has('Space') || held.has('KeyW') || held.has('ArrowUp');
    const out = {
      ...frame,
      strafe: (right ? 1 : 0) - (left ? 1 : 0),
      forward: (up ? 1 : 0) - (down ? 1 : 0),
      sprint: held.has('ShiftLeft') || held.has('ShiftRight'),
      jumpHeld: jump,
      glideHeld: held.has('Space'),
      flyUp: held.has('Space'),
      flyDown: held.has('KeyC'),
    };
    frame.jumpPressed = false;
    frame.placePressed = false;
    frame.kindlePressed = false;
    frame.pausePressed = false;
    frame.mutePressed = false;
    frame.pickPressed = false;
    frame.craftPressed = false;
    frame.cycleCamPressed = false;
    frame.confirmPressed = false;
    frame.slotPressed = -1;
    frame.mouseDX = 0;
    frame.mouseDY = 0;
    return out;
  }

  function lock() {
    if (document.pointerLockElement !== canvas) {
      const request = canvas.requestPointerLock?.();
      if (request?.catch) request.catch(() => {});
    }
  }

  function unlock() {
    if (document.pointerLockElement === canvas) document.exitPointerLock?.();
  }

  return { take, lock, unlock, held };
}
