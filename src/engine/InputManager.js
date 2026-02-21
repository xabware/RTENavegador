import { eventBus } from './EventBus.js';

/**
 * InputManager - Gestiona toda la entrada del usuario (teclado, ratón).
 * Emite eventos a través del EventBus para mantener el desacoplamiento.
 * 
 * Usa Pointer Lock API para confinar el ratón dentro del juego.
 * Mantiene un cursor virtual para edge scrolling y raycasting.
 */
export class InputManager {
  constructor(canvas) {
    this.canvas = canvas;

    /** Teclas actualmente presionadas */
    this.keys = new Set();

    /** Cursor virtual (posición simulada dentro de la ventana) */
    this.virtualCursor = {
      x: window.innerWidth / 2,
      y: window.innerHeight / 2,
    };

    /** Estado del ratón */
    this.mouse = {
      x: 0, y: 0,
      screenX: 0.5, screenY: 0.5,
      leftDown: false,
      rightDown: false,
      middleDown: false,
      dragStart: null,
      isDragging: false,
    };

    /** Modo de construcción */
    this.buildMode = null;

    /** Si el input está activo (desactivar durante menús) */
    this.enabled = false;

    /** Si el pointer lock está activo */
    this.pointerLocked = false;

    /** Elemento del cursor virtual visible */
    this.cursorElement = null;

    /** Elemento UI que recibió mousedown durante pointer lock */
    this._uiClickTarget = null;

    /** Último elemento UI con hover durante pointer lock */
    this._lastHoveredUI = null;

    this._createVirtualCursor();
    this._bindEvents();
  }

  /**
   * Crear el elemento DOM del cursor virtual.
   */
  _createVirtualCursor() {
    this.cursorElement = document.createElement('div');
    this.cursorElement.id = 'virtual-cursor';
    this.cursorElement.style.cssText = `
      position: fixed;
      width: 20px;
      height: 20px;
      pointer-events: none;
      z-index: 99999;
      display: none;
      transform: translate(-2px, -2px);
    `;
    // SVGs de cursor por tipo
    this._cursorSVGs = {
      default: `<svg width="20" height="20" viewBox="0 0 20 20" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M2 2L8 18L10 10L18 8L2 2Z" fill="white" stroke="black" stroke-width="1.5"/></svg>`,
      gather: `<svg width="22" height="22" viewBox="0 0 22 22" fill="none" xmlns="http://www.w3.org/2000/svg">
        <circle cx="11" cy="11" r="8" stroke="#FFD700" stroke-width="2" fill="none"/>
        <path d="M11 5V17M5 11H17" stroke="#FFD700" stroke-width="2"/></svg>`,
      attack: `<svg width="22" height="22" viewBox="0 0 22 22" fill="none" xmlns="http://www.w3.org/2000/svg">
        <circle cx="11" cy="11" r="9" stroke="#FF4444" stroke-width="2" fill="none"/>
        <line x1="4" y1="4" x2="18" y2="18" stroke="#FF4444" stroke-width="2"/>
        <line x1="18" y1="4" x2="4" y2="18" stroke="#FF4444" stroke-width="2"/></svg>`,
      build: `<svg width="22" height="22" viewBox="0 0 22 22" fill="none" xmlns="http://www.w3.org/2000/svg">
        <rect x="4" y="8" width="14" height="10" rx="1" stroke="#44AAFF" stroke-width="2" fill="none"/>
        <path d="M8 8V5L11 3L14 5V8" stroke="#44AAFF" stroke-width="2" fill="none"/></svg>`,
      move: `<svg width="22" height="22" viewBox="0 0 22 22" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M11 2L15 7H7L11 2Z" fill="#44FF88"/>
        <path d="M11 20L7 15H15L11 20Z" fill="#44FF88"/>
        <path d="M2 11L7 7V15L2 11Z" fill="#44FF88"/>
        <path d="M20 11L15 15V7L20 11Z" fill="#44FF88"/></svg>`,
    };
    /** Tipo de cursor actual */
    this._cursorType = 'default';
    this.cursorElement.innerHTML = this._cursorSVGs.default;
    document.body.appendChild(this.cursorElement);
  }

  /**
   * Cambiar el tipo de cursor virtual.
   * @param {'default'|'gather'|'attack'|'build'|'move'} type
   */
  setCursorType(type) {
    if (type === this._cursorType) return;
    this._cursorType = type;
    if (this.cursorElement) {
      this.cursorElement.innerHTML = this._cursorSVGs[type] || this._cursorSVGs.default;
      // Ajustar transform según el tipo
      if (type === 'default') {
        this.cursorElement.style.transform = 'translate(-2px, -2px)';
      } else {
        this.cursorElement.style.transform = 'translate(-11px, -11px)';
      }
    }
    // También cambiar el cursor CSS para cuando no hay pointer lock
    if (!this.pointerLocked && !this.buildMode) {
      const cssMap = { default: 'default', gather: 'pointer', attack: 'crosshair', build: 'pointer', move: 'move' };
      this.canvas.style.cursor = cssMap[type] || 'default';
    }
  }

  enable() {
    this.enabled = true;
  }

  disable() {
    this.enabled = false;
    this.releasePointerLock();
    // Ocultar cursor virtual
    if (this.cursorElement) this.cursorElement.style.display = 'none';
    this.canvas.style.cursor = 'default';
    this.keys.clear();
    // Limpiar estado de hover UI
    if (this._lastHoveredUI) {
      this._lastHoveredUI.classList.remove('pl-hover');
      this._lastHoveredUI = null;
    }
    this._uiClickTarget = null;
    // Resetear estado del ratón para evitar drags fantasma al reanudar
    this.mouse.leftDown = false;
    this.mouse.rightDown = false;
    this.mouse.middleDown = false;
    this.mouse.isDragging = false;
    this.mouse.dragStart = null;
  }

  /**
   * Solicitar Pointer Lock para confinar el ratón.
   */
  requestPointerLock() {
    if (!this.pointerLocked && document.pointerLockElement !== this.canvas) {
      this.canvas.requestPointerLock().catch(e => {
        console.warn('Pointer Lock no disponible:', e);
      });
    }
  }

  /**
   * Liberar Pointer Lock.
   */
  releasePointerLock() {
    if (document.pointerLockElement === this.canvas) {
      document.exitPointerLock();
    }
  }

  _bindEvents() {
    // Teclado
    window.addEventListener('keydown', (e) => this._onKeyDown(e));
    window.addEventListener('keyup', (e) => this._onKeyUp(e));

    // Ratón
    this.canvas.addEventListener('mousedown', (e) => this._onMouseDown(e));
    window.addEventListener('mouseup', (e) => this._onMouseUp(e));
    window.addEventListener('mousemove', (e) => this._onMouseMove(e));
    this.canvas.addEventListener('wheel', (e) => this._onWheel(e));
    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    // Evitar selección de texto durante drag
    this.canvas.addEventListener('selectstart', (e) => e.preventDefault());

    // Pointer Lock estado
    document.addEventListener('pointerlockchange', () => this._onPointerLockChange());
    document.addEventListener('pointerlockerror', () => {
      console.warn('Error al activar Pointer Lock');
    });
  }

  _onKeyDown(e) {
    this.keys.add(e.code);

    // ESC siempre funciona (para pausar)
    if (e.code === 'Escape') {
      if (this.buildMode) {
        this.cancelBuildMode();
      } else if (!this.pointerLocked) {
        // Only emit escape if pointer is not locked.
        // When pointer IS locked, the browser will exit pointer lock first,
        // and _onPointerLockChange will emit escape for us.
        eventBus.emit('input:escape');
      }
      // If pointer is locked, ESC will trigger pointerlockchange which handles pause
      return;
    }

    if (!this.enabled) return;

    // Teclas de acceso rápido para construcción
    eventBus.emit('input:keydown', { code: e.code, key: e.key, shift: e.shiftKey, ctrl: e.ctrlKey });
  }

  _onKeyUp(e) {
    this.keys.delete(e.code);
    if (!this.enabled) return;
    eventBus.emit('input:keyup', { code: e.code, key: e.key });
  }

  _onPointerLockChange() {
    const wasLocked = this.pointerLocked;
    this.pointerLocked = (document.pointerLockElement === this.canvas);

    if (this.pointerLocked) {
      // Cursor del canvas oculto — usamos cursor virtual
      this.canvas.style.cursor = 'none';
      this.cursorElement.style.display = 'block';
      // Centrar cursor virtual
      this.virtualCursor.x = window.innerWidth / 2;
      this.virtualCursor.y = window.innerHeight / 2;
      this._updateCursorElement();
    } else {
      this.canvas.style.cursor = this.buildMode ? 'crosshair' : 'default';
      this.cursorElement.style.display = 'none';

      // Si se desbloqueó mientras el juego estaba activo (el usuario pulsó ESC
      // en el navegador o perdimos el foco), emitimos escape para pausar.
      if (wasLocked && this.enabled) {
        eventBus.emit('input:escape');
      }
    }
  }

  _onMouseDown(e) {
    if (!this.enabled) return;

    // Reactivar pointer lock en el primer clic sobre el canvas
    if (!this.pointerLocked) {
      this.requestPointerLock();
    }

    this._updateMousePosition(e);

    // Con pointer lock activo, comprobar si el cursor virtual está sobre un elemento UI
    if (this.pointerLocked) {
      const uiTarget = this._getUIElementAtCursor();
      if (uiTarget) {
        this._uiClickTarget = uiTarget;
        return; // No procesar como input de juego
      }
    }

    if (e.button === 0) {
      this.mouse.leftDown = true;
      this.mouse.dragStart = { x: this.mouse.x, y: this.mouse.y };
      this.mouse.isDragging = false;

      if (this.buildMode) {
        eventBus.emit('input:build-confirm', {
          screenX: this.mouse.screenX,
          screenY: this.mouse.screenY,
          buildingType: this.buildMode,
          shift: e.shiftKey,
        });
        return;
      }
    } else if (e.button === 1) {
      this.mouse.middleDown = true;
      eventBus.emit('input:rotate-start', { x: this.mouse.x });
    } else if (e.button === 2) {
      this.mouse.rightDown = true;

      if (this.buildMode) {
        this.cancelBuildMode();
        return;
      }

      eventBus.emit('input:rightclick', {
        screenX: this.mouse.screenX,
        screenY: this.mouse.screenY,
        shift: e.shiftKey,
      });
    }
  }

  _onMouseUp(e) {
    if (!this.enabled) return;

    this._updateMousePosition(e);

    // Si el clic empezó sobre un elemento UI (pointer lock), reenviar click
    if (this._uiClickTarget) {
      const target = this._uiClickTarget;
      this._uiClickTarget = null;
      if (e.button === 0) {
        const clickTarget = target.closest('button') || target;
        clickTarget.dispatchEvent(new MouseEvent('click', {
          bubbles: true, cancelable: true,
          clientX: this.mouse.x, clientY: this.mouse.y,
        }));
      }
      return;
    }

    if (e.button === 0) {
      // Solo procesar si el mousedown fue en el canvas
      if (this.mouse.leftDown) {
        if (this.mouse.isDragging) {
          // Usar las coordenadas del cursor virtual para box select
          eventBus.emit('input:box-select-end', {
            startX: this.mouse.dragStart.x,
            startY: this.mouse.dragStart.y,
            endX: this.mouse.x,
            endY: this.mouse.y,
            shift: e.shiftKey,
          });
        } else if (!this.buildMode) {
          eventBus.emit('input:leftclick', {
            screenX: this.mouse.screenX,
            screenY: this.mouse.screenY,
            shift: e.shiftKey,
          });
        }
      }
      this.mouse.leftDown = false;
      this.mouse.isDragging = false;
      this.mouse.dragStart = null;
    } else if (e.button === 1) {
      if (this.mouse.middleDown) {
        eventBus.emit('input:rotate-end');
      }
      this.mouse.middleDown = false;
    } else if (e.button === 2) {
      this.mouse.rightDown = false;
    }
  }

  _onMouseMove(e) {
    this._updateMousePosition(e);

    // Actualizar hover de UI cuando pointer lock está activo
    if (this.pointerLocked && this.enabled) {
      this._updateUIHover();
    }

    // Detectar drag (más de 5px de movimiento)
    if (this.mouse.leftDown && this.mouse.dragStart && !this.buildMode) {
      const dx = this.mouse.x - this.mouse.dragStart.x;
      const dy = this.mouse.y - this.mouse.dragStart.y;
      if (Math.abs(dx) > 5 || Math.abs(dy) > 5) {
        this.mouse.isDragging = true;
      }
    }

    if (this.mouse.isDragging) {
      eventBus.emit('input:box-select-move', {
        startX: this.mouse.dragStart.x,
        startY: this.mouse.dragStart.y,
        currentX: this.mouse.x,
        currentY: this.mouse.y,
      });
    }

    eventBus.emit('input:mousemove', {
      x: this.mouse.x,
      y: this.mouse.y,
      screenX: this.mouse.screenX,
      screenY: this.mouse.screenY,
      movementX: e.movementX || 0,
    });
  }

  _onWheel(e) {
    if (!this.enabled) return;
    e.preventDefault();
    const delta = -Math.sign(e.deltaY);
    eventBus.emit('input:zoom', { delta });
  }

  /**
   * Actualizar posición del ratón.
   * Con Pointer Lock: usa movementX/Y para mover el cursor virtual.
   * Sin Pointer Lock: usa clientX/Y directamente.
   */
  _updateMousePosition(e) {
    if (this.pointerLocked) {
      // Pointer Lock: acumular movimiento en cursor virtual
      this.virtualCursor.x += e.movementX;
      this.virtualCursor.y += e.movementY;

      // Clampar a los bordes de la ventana
      this.virtualCursor.x = Math.max(0, Math.min(window.innerWidth, this.virtualCursor.x));
      this.virtualCursor.y = Math.max(0, Math.min(window.innerHeight, this.virtualCursor.y));

      this.mouse.x = this.virtualCursor.x;
      this.mouse.y = this.virtualCursor.y;
      this._updateCursorElement();
    } else {
      this.mouse.x = e.clientX;
      this.mouse.y = e.clientY;
    }

    this.mouse.screenX = this.mouse.x / window.innerWidth;
    this.mouse.screenY = this.mouse.y / window.innerHeight;
  }

  /**
   * Actualizar la posición visual del cursor virtual.
   */
  _updateCursorElement() {
    if (this.cursorElement) {
      this.cursorElement.style.left = this.virtualCursor.x + 'px';
      this.cursorElement.style.top = this.virtualCursor.y + 'px';
    }
  }

  /**
   * Entrar en modo de construcción.
   * @param {string} buildingTypeId 
   */
  enterBuildMode(buildingTypeId) {
    this.buildMode = buildingTypeId;
    this.canvas.style.cursor = 'crosshair';
    eventBus.emit('input:build-mode', { buildingType: buildingTypeId });
    const indicator = document.getElementById('build-mode-indicator');
    if (indicator) {
      indicator.textContent = `Colocando edificio — Clic izquierdo: Colocar | Mayús+Clic: Colocar varios | Clic derecho/Esc: Cancelar`;
      indicator.style.display = 'block';
    }
  }

  /**
   * Cancelar modo de construcción.
   */
  cancelBuildMode() {
    this.buildMode = null;
    this.canvas.style.cursor = 'default';
    eventBus.emit('input:build-cancel');
    const indicator = document.getElementById('build-mode-indicator');
    if (indicator) indicator.style.display = 'none';
  }

  // ── Interacción UI durante Pointer Lock ──────────────────

  /**
   * Obtener el elemento UI bajo el cursor virtual.
   * Devuelve null si el cursor está sobre el canvas (zona de juego).
   * @returns {HTMLElement|null}
   */
  _getUIElementAtCursor() {
    const el = document.elementFromPoint(this.mouse.x, this.mouse.y);
    if (!el || el === this.canvas || el === document.body || el === document.documentElement) {
      return null;
    }
    if (el.closest('#hud, #pause-menu, .screen, #minimap-container')) {
      return el;
    }
    return null;
  }

  /**
   * Actualizar el estado visual de hover de elementos UI durante pointer lock.
   * CSS :hover no funciona con pointer lock, así que usamos clase .pl-hover.
   */
  _updateUIHover() {
    const el = this._getUIElementAtCursor();
    const btn = el ? (el.closest('button, .cmd-btn') || null) : null;
    if (btn !== this._lastHoveredUI) {
      if (this._lastHoveredUI) this._lastHoveredUI.classList.remove('pl-hover');
      this._lastHoveredUI = btn;
      if (btn) btn.classList.add('pl-hover');
    }
  }

  /**
   * Obtener dirección de movimiento de cámara desde teclado.
   * @returns {{ forward: number, right: number }}
   */
  getCameraMovement() {
    let forward = 0;
    let right = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) forward -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) forward += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) right -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) right += 1;
    return { forward, right };
  }

  /**
   * Comprobar si una tecla está presionada.
   */
  isKeyDown(code) {
    return this.keys.has(code);
  }
}
