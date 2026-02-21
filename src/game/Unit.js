import * as THREE from 'three';
import { Entity } from './Entity.js';
import { eventBus } from '../engine/EventBus.js';

/**
 * Estados posibles de una unidad.
 */
export const UnitState = {
  IDLE: 'idle',
  MOVING: 'moving',
  GATHERING: 'gathering',
  RETURNING: 'returning',
  ATTACKING: 'attacking',
  BUILDING: 'building',
  DEAD: 'dead',
};

/**
 * Unit - Unidad del juego con movimiento, combate y recolección.
 */
export class Unit extends Entity {
  constructor(config, playerId, playerColor) {
    super(config, playerId, playerColor);
    this.entityType = 'unit';

    // Movimiento
    this.speed = config.speed || 4;
    this.path = [];
    this.pathIndex = 0;
    this.moveTarget = null;

    // Combate
    this.attack = config.attack || 0;
    this.attackRange = config.attackRange || 1.5;
    this.attackSpeed = config.attackSpeed || 1.5;
    this.attackCooldown = 0;
    this.attackTarget = null;

    // Recolección
    this.canGather = config.canGather || false;
    this.canBuild = config.canBuild || false;
    this.gatherRates = config.gatherRates || {};
    this.carryCapacity = config.carryCapacity || 0;
    this.carrying = { type: null, amount: 0 };
    this.gatherTarget = null;
    this.gatherTimer = 0;

    // Construcción
    this.buildTarget = null;

    // Cola de comandos (para shift-queue)
    this.commandQueue = [];

    // Estado
    this.state = UnitState.IDLE;

    // Población
    this.populationCost = config.populationCost || 1;
  }

  // ── Mesh procedural ─────────────────────────────────────

  _createProceduralMesh() {
    const mc = this.config.meshConfig || {};
    const group = new THREE.Group();

    // Cuerpo (cápsula simplificada)
    const bodyHeight = mc.bodyHeight || 0.8;
    const bodyRadius = mc.bodyRadius || 0.25;
    const bodyGeo = new THREE.CylinderGeometry(bodyRadius * 0.8, bodyRadius, bodyHeight, 8);
    const bodyMat = new THREE.MeshStandardMaterial({ color: this.playerColor });
    const body = new THREE.Mesh(bodyGeo, bodyMat);
    body.position.y = bodyHeight / 2;
    body.castShadow = true;
    group.add(body);

    // Cabeza
    const headRadius = mc.headRadius || 0.18;
    const headGeo = new THREE.SphereGeometry(headRadius, 8, 8);
    const headMat = new THREE.MeshStandardMaterial({ color: mc.bodyColor || '#C4A882' });
    const head = new THREE.Mesh(headGeo, headMat);
    head.position.y = bodyHeight + headRadius * 0.7;
    head.castShadow = true;
    group.add(head);

    // Indicador de carga de recursos
    if (this.canGather) {
      const carryGeo = new THREE.BoxGeometry(0.2, 0.2, 0.2);
      const carryMat = new THREE.MeshStandardMaterial({
        color: '#FFD700',
      });
      this.carryIndicator = new THREE.Mesh(carryGeo, carryMat);
      this.carryIndicator.position.set(0.3, bodyHeight * 0.6, 0);
      this.carryIndicator.visible = false;
      group.add(this.carryIndicator);

      // Barra de progreso de recolección (sprite canvas)
      this._createGatherBar(bodyHeight);
      if (this._gatherBar) group.add(this._gatherBar);
    }

    return group;
  }

  // ── Barra de progreso de recolección ────────────────────

  _createGatherBar(bodyHeight) {
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 12;
    this._gatherCanvas = canvas;
    this._gatherCtx = canvas.getContext('2d');

    const texture = new THREE.CanvasTexture(canvas);
    texture.minFilter = THREE.LinearFilter;
    const mat = new THREE.SpriteMaterial({ map: texture, transparent: true });
    this._gatherBar = new THREE.Sprite(mat);
    this._gatherBar.position.y = bodyHeight + 0.45;
    this._gatherBar.scale.set(1.6, 0.3, 1);
    this._gatherBar.visible = false;
  }

  /**
   * Colores por tipo de recurso.
   */
  _getResourceColor(type) {
    switch (type) {
      case 'wood':  return { bar: '#8B4513', bg: '#5C2D0A', icon: '🪵', carry: '#8B4513' };
      case 'gold':  return { bar: '#FFD700', bg: '#8B6914', icon: '🪙', carry: '#FFD700' };
      case 'stone': return { bar: '#A0A0A0', bg: '#505050', icon: '🪨', carry: '#808080' };
      case 'food':  return { bar: '#FF6347', bg: '#8B2500', icon: '🌾', carry: '#FF6347' };
      default:      return { bar: '#FFFFFF', bg: '#444444', icon: '📦', carry: '#FFFFFF' };
    }
  }

  /**
   * Actualizar la barra de recolección.
   * @param {number} progress - 0 a 1 (progreso del ciclo actual)
   * @param {string} resourceType - Tipo de recurso
   * @param {number} carryRatio - 0 a 1 (cantidad transportada / capacidad)
   */
  _updateGatherBar(progress, resourceType, carryRatio) {
    if (!this._gatherCtx) return;
    const ctx = this._gatherCtx;
    const w = 64, h = 12;
    const colors = this._getResourceColor(resourceType);

    ctx.clearRect(0, 0, w, h);

    // Fondo oscuro con borde
    ctx.fillStyle = 'rgba(0,0,0,0.7)';
    ctx.beginPath();
    ctx.roundRect(0, 0, w, h, 3);
    ctx.fill();

    // Barra de progreso de recolección (ciclo) — mitad superior
    const barH = 4;
    const barY = 1;
    const barW = w - 2;
    ctx.fillStyle = colors.bg;
    ctx.fillRect(1, barY, barW, barH);
    ctx.fillStyle = colors.bar;
    ctx.fillRect(1, barY, barW * progress, barH);

    // Barra de carga transportada — mitad inferior
    const carryY = barY + barH + 1;
    const carryH = 4;
    ctx.fillStyle = 'rgba(255,255,255,0.15)';
    ctx.fillRect(1, carryY, barW, carryH);
    ctx.fillStyle = colors.bar;
    ctx.globalAlpha = 0.8;
    ctx.fillRect(1, carryY, barW * carryRatio, carryH);
    ctx.globalAlpha = 1.0;

    // Pequeños ticks para indicar segmentos de carga
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    for (let i = 1; i < 5; i++) {
      const tx = 1 + (barW / 5) * i;
      ctx.fillRect(Math.floor(tx), carryY, 1, carryH);
    }

    if (this._gatherBar) {
      this._gatherBar.material.map.needsUpdate = true;
      this._gatherBar.visible = true;
    }
  }

  _hideGatherBar() {
    if (this._gatherBar) this._gatherBar.visible = false;
  }

  // ── Comandos ────────────────────────────────────────────

  /**
   * Ordenar moverse a una posición.
   * @param {Array<{x, z}>} path - Ruta calculada por Pathfinding
   */
  commandMove(path) {
    if (!path || path.length === 0) return;
    this.path = path;
    this.pathIndex = 0;
    this.moveTarget = path[path.length - 1];
    this.state = UnitState.MOVING;
    this.attackTarget = null;
    this.gatherTarget = null;
    this.buildTarget = null;
    this.commandQueue = [];
    this._hideGatherBar();
  }

  /**
   * Ordenar atacar a una entidad.
   * @param {Entity} target
   * @param {Array} path - Ruta hacia el objetivo
   */
  commandAttack(target, path) {
    this.attackTarget = target;
    this.path = path || [];
    this.pathIndex = 0;
    this.state = UnitState.ATTACKING;
    this.gatherTarget = null;
    this.buildTarget = null;
    this.commandQueue = [];
    this._hideGatherBar();
  }

  /**
   * Ordenar recolectar un recurso.
   * @param {Entity} resource
   * @param {Array} path
   */
  commandGather(resource, path) {
    if (!this.canGather) return;
    this.gatherTarget = resource;
    this.path = path || [];
    this.pathIndex = 0;
    this.state = UnitState.GATHERING;
    this.attackTarget = null;
    this.buildTarget = null;
    this.commandQueue = [];
  }

  /**
   * Ordenar construir un edificio.
   * @param {Entity} building
   * @param {Array} path
   */
  commandBuild(building, path) {
    if (!this.canBuild) return;
    this.buildTarget = building;
    this.path = path || [];
    this.pathIndex = 0;
    this.state = UnitState.BUILDING;
    this.attackTarget = null;
    this.gatherTarget = null;
    this.commandQueue = [];
    this._hideGatherBar();
  }

  /**
   * Ordenar devolver recursos al edificio más cercano.
   * @param {Entity} dropOff - Edificio de entrega
   * @param {Array} path
   */
  commandReturn(dropOff, path) {
    this.returnTarget = dropOff;
    this.path = path || [];
    this.pathIndex = 0;
    this.state = UnitState.RETURNING;
    this._hideGatherBar();
  }

  /**
   * Detener la unidad.
   */
  commandStop() {
    this.state = UnitState.IDLE;
    this.path = [];
    this.pathIndex = 0;
    this.attackTarget = null;
    this.gatherTarget = null;
    this.buildTarget = null;
    this.moveTarget = null;
    this.commandQueue = [];
    this._hideGatherBar();
  }

  // ── Cola de comandos (shift-queue) ──────────────────────

  /**
   * Encolar un comando para ejecutar cuando el actual termine.
   * Si la unidad está ociosa, se ejecuta inmediatamente.
   * @param {{ type: string, path?: Array, target?: Entity }} command
   */
  queueCommand(command) {
    if (this.state === UnitState.IDLE) {
      this._executeQueuedCommand(command);
    } else {
      this.commandQueue.push(command);
    }
  }

  /**
   * Ejecutar un comando de la cola sin limpiar la cola.
   */
  _executeQueuedCommand(cmd) {
    switch (cmd.type) {
      case 'move':
        this.path = cmd.path || [];
        this.pathIndex = 0;
        this.moveTarget = this.path.length > 0 ? this.path[this.path.length - 1] : null;
        this.state = UnitState.MOVING;
        this.attackTarget = null;
        this.gatherTarget = null;
        this.buildTarget = null;
        this._hideGatherBar();
        break;
      case 'build':
        if (!this.canBuild) return;
        this.buildTarget = cmd.target;
        this.path = cmd.path || [];
        this.pathIndex = 0;
        this.state = UnitState.BUILDING;
        this.attackTarget = null;
        this.gatherTarget = null;
        this._hideGatherBar();
        break;
      case 'gather':
        if (!this.canGather) return;
        this.gatherTarget = cmd.target;
        this.path = cmd.path || [];
        this.pathIndex = 0;
        this.state = UnitState.GATHERING;
        this.attackTarget = null;
        this.buildTarget = null;
        break;
      case 'attack':
        this.attackTarget = cmd.target;
        this.path = cmd.path || [];
        this.pathIndex = 0;
        this.state = UnitState.ATTACKING;
        this.gatherTarget = null;
        this.buildTarget = null;
        this._hideGatherBar();
        break;
    }
  }

  /**
   * Obtener la posición final prevista tras ejecutar todos los comandos encolados.
   * Se usa para calcular rutas shift-queue desde el destino correcto.
   * @returns {{ x: number, z: number }}
   */
  getQueueEndPosition() {
    // Recorrer la cola de atrás hacia adelante buscando la última posición
    for (let i = this.commandQueue.length - 1; i >= 0; i--) {
      const cmd = this.commandQueue[i];
      if (cmd.path && cmd.path.length > 0) {
        const last = cmd.path[cmd.path.length - 1];
        return { x: last.x, z: last.z };
      }
      if (cmd.target && cmd.target.position) {
        return { x: cmd.target.position.x, z: cmd.target.position.z };
      }
    }
    // Sin cola: usar destino actual
    if (this.moveTarget) {
      return { x: this.moveTarget.x, z: this.moveTarget.z };
    }
    if (this.path && this.path.length > 0) {
      const last = this.path[this.path.length - 1];
      return { x: last.x, z: last.z };
    }
    if (this.buildTarget && this.buildTarget.position) {
      return { x: this.buildTarget.position.x, z: this.buildTarget.position.z };
    }
    if (this.gatherTarget && this.gatherTarget.position) {
      return { x: this.gatherTarget.position.x, z: this.gatherTarget.position.z };
    }
    if (this.attackTarget && this.attackTarget.position) {
      return { x: this.attackTarget.position.x, z: this.attackTarget.position.z };
    }
    return { x: this.position.x, z: this.position.z };
  }

  /**
   * Procesar el siguiente comando en la cola.
   * @returns {boolean} true si había un comando para ejecutar
   */
  _processNextCommand() {
    if (this.commandQueue.length === 0) return false;
    const cmd = this.commandQueue.shift();
    this._executeQueuedCommand(cmd);
    return true;
  }

  // ── Update ──────────────────────────────────────────────

  update(deltaTime) {
    if (!this.alive) return;

    this.attackCooldown = Math.max(0, this.attackCooldown - deltaTime);

    switch (this.state) {
      case UnitState.MOVING:
        this._updateMoving(deltaTime);
        break;
      case UnitState.ATTACKING:
        this._updateAttacking(deltaTime);
        break;
      case UnitState.GATHERING:
        this._updateGathering(deltaTime);
        break;
      case UnitState.RETURNING:
        this._updateReturning(deltaTime);
        break;
      case UnitState.BUILDING:
        this._updateBuilding(deltaTime);
        break;
      case UnitState.IDLE:
        // Nada que hacer
        break;
    }
  }

  _updateMoving(deltaTime) {
    if (this._followPath(deltaTime)) {
      if (!this._processNextCommand()) {
        this.state = UnitState.IDLE;
        eventBus.emit('unit:arrived', { unit: this });
      }
    }
  }

  _updateAttacking(deltaTime) {
    if (!this.attackTarget || !this.attackTarget.alive) {
      this.attackTarget = null;
      this.state = UnitState.IDLE;
      return;
    }

    const dist = this.distanceTo(this.attackTarget);

    // Para edificios, sumar medio tamaño del edificio al rango efectivo
    let effectiveRange = this.attackRange;
    if (this.attackTarget.entityType === 'building' && this.attackTarget.size) {
      effectiveRange += Math.max(this.attackTarget.size.x, this.attackTarget.size.z) / 2;
    }

    if (dist <= effectiveRange) {
      // En rango, atacar
      this.path = [];
      this._lookAt(this.attackTarget.position);

      if (this.attackCooldown <= 0) {
        const damage = this.attackTarget.takeDamage(this.attack, this);
        this.attackCooldown = this.attackSpeed;
        eventBus.emit('unit:attack', { attacker: this, target: this.attackTarget, damage });

        if (!this.attackTarget.alive) {
          eventBus.emit('entity:killed', { entity: this.attackTarget, killer: this });
          this.attackTarget = null;
          this.state = UnitState.IDLE;
        }
      }
    } else {
      // Seguir la ruta A* hasta el objetivo, luego movimiento directo
      if (this._followPath(deltaTime)) {
        this._moveTowards(this.attackTarget.position, deltaTime);
      }
    }
  }

  _updateGathering(deltaTime) {
    if (!this.gatherTarget || !this.gatherTarget.alive) {
      // Recurso agotado, buscar otro cercano o volver con lo que tenga
      const resourceType = this.gatherTarget
        ? this.gatherTarget.resourceType
        : this.carrying.type;
      this._hideGatherBar();
      this.gatherTarget = null;
      if (this.carrying.amount > 0) {
        eventBus.emit('unit:needs-dropoff', { unit: this, resourceType });
      } else {
        // Buscar recurso cercano del mismo tipo
        eventBus.emit('unit:resource-depleted', { unit: this, resourceType });
      }
      return;
    }

    const dist = this.distanceTo(this.gatherTarget);

    if (dist <= 2.0) {
      // En rango de recolección
      this.path = [];
      this._lookAt(this.gatherTarget.position);

      const rate = this.gatherRates[this.gatherTarget.resourceType] || 0.3;
      this.gatherTimer += deltaTime;

      // Actualizar barra de progreso visual
      const gatherProgress = Math.min(1, this.gatherTimer / 1.0);
      const carryRatio = this.carryCapacity > 0
        ? Math.min(1, this.carrying.amount / this.carryCapacity)
        : 0;
      this._updateGatherBar(gatherProgress, this.gatherTarget.resourceType, carryRatio);

      // Actualizar color del indicador de carga según recurso
      if (this.carryIndicator && this.carrying.type) {
        const rc = this._getResourceColor(this.carrying.type);
        this.carryIndicator.material.color.set(rc.carry);
      }

      if (this.gatherTimer >= 1.0) {
        this.gatherTimer = 0;
        const gathered = this.gatherTarget.extract(rate);
        this.carrying.type = this.gatherTarget.resourceType;
        this.carrying.amount += gathered;

        // Actualizar indicador visual de carga
        if (this.carryIndicator) {
          this.carryIndicator.visible = this.carrying.amount > 0;
          // Escalar según la carga transportada
          const scale = 0.8 + (this.carrying.amount / this.carryCapacity) * 0.7;
          this.carryIndicator.scale.setScalar(scale);
        }

        // Si está lleno, volver al punto de entrega
        if (this.carrying.amount >= this.carryCapacity) {
          this._hideGatherBar();
          eventBus.emit('unit:needs-dropoff', { unit: this });
        }
      }
    } else {
      // Seguir la ruta A* hasta el recurso, luego movimiento directo
      if (this._followPath(deltaTime)) {
        this._moveTowards(this.gatherTarget.position, deltaTime);
      }
    }
  }

  _updateReturning(deltaTime) {
    if (!this.returnTarget || !this.returnTarget.alive) {
      this.state = UnitState.IDLE;
      return;
    }

    const dist = this.distanceTo(this.returnTarget);
    const dropDist = this.returnTarget.config.size
      ? Math.max(this.returnTarget.config.size.x, this.returnTarget.config.size.z) + 1
      : 2.0;

    if (dist <= dropDist) {
      // Entregar recursos
      eventBus.emit('unit:deposit', {
        unit: this,
        resourceType: this.carrying.type,
        amount: this.carrying.amount,
        building: this.returnTarget,
      });
      const lastResourceType = this.carrying.type;
      this.carrying = { type: null, amount: 0 };
      if (this.carryIndicator) this.carryIndicator.visible = false;

      // Volver a recolectar
      if (this.gatherTarget && this.gatherTarget.alive) {
        this.state = UnitState.GATHERING;
        eventBus.emit('unit:resume-gather', { unit: this });
      } else {
        // Recurso agotado, buscar otro cercano del mismo tipo
        eventBus.emit('unit:resource-depleted', { unit: this, resourceType: lastResourceType });
      }
    } else {
      if (this._followPath(deltaTime)) {
        this._moveTowards(this.returnTarget.position, deltaTime);
      }
    }
  }

  _updateBuilding(deltaTime) {
    if (!this.buildTarget || !this.buildTarget.alive) {
      this.buildTarget = null;
      if (!this._processNextCommand()) {
        this.state = UnitState.IDLE;
      }
      return;
    }

    if (this.buildTarget.constructionProgress >= 1.0) {
      const completedBuilding = this.buildTarget;
      this.buildTarget = null;
      if (!this._processNextCommand()) {
        this.state = UnitState.IDLE;
        // Auto-recolectar tras construir edificio de recursos
        eventBus.emit('unit:build-complete', { unit: this, building: completedBuilding });
      }
      return;
    }

    const dist = this.distanceTo(this.buildTarget);
    const buildDist = this.buildTarget.config.size
      ? Math.max(this.buildTarget.config.size.x, this.buildTarget.config.size.z) + 1.5
      : 2.5;

    if (dist <= buildDist) {
      this.path = [];
      this._lookAt(this.buildTarget.position);
      this.buildTarget.addConstructionProgress(deltaTime, this);
    } else {
      if (this._followPath(deltaTime)) {
        this._moveTowards(this.buildTarget.position, deltaTime);
      }
    }
  }

  // ── Movimiento ──────────────────────────────────────────

  /**
   * Seguir la ruta actual.
   * @returns {boolean} true si ha llegado al final de la ruta
   */
  _followPath(deltaTime) {
    if (!this.path || this.path.length === 0 || this.pathIndex >= this.path.length) return true;

    // Avanzar por todos los waypoints cercanos (no solo uno)
    while (this.pathIndex < this.path.length) {
      const wp = this.path[this.pathIndex];
      const dx = this.position.x - wp.x;
      const dz = this.position.z - wp.z;
      const dist = Math.sqrt(dx * dx + dz * dz);
      if (dist >= 0.5) break;
      this.pathIndex++;
    }

    if (this.pathIndex >= this.path.length) return true;

    const target = this.path[this.pathIndex];
    const targetPos = new THREE.Vector3(target.x, this.position.y, target.z);
    this._moveTowards(targetPos, deltaTime);
    return false;
  }

  /**
   * Moverse hacia una posición.
   */
  _moveTowards(targetPos, deltaTime) {
    const direction = new THREE.Vector3()
      .subVectors(targetPos, this.position)
      .setY(0);

    const dist = direction.length();
    if (dist < 0.1) return;

    direction.normalize();
    const moveAmount = this.speed * deltaTime;
    const actualMove = Math.min(moveAmount, dist);

    this.position.add(direction.multiplyScalar(actualMove));
    if (this.mesh) {
      this.mesh.position.copy(this.position);
    }

    this._lookAt(targetPos);
  }

  /**
   * Orientar la unidad hacia una posición.
   */
  _lookAt(targetPos) {
    if (!this.mesh) return;
    const dx = targetPos.x - this.position.x;
    const dz = targetPos.z - this.position.z;
    if (Math.abs(dx) > 0.01 || Math.abs(dz) > 0.01) {
      this.mesh.rotation.y = Math.atan2(dx, dz);
    }
  }

  // ── Serialización ───────────────────────────────────────

  serialize() {
    return {
      ...super.serialize(),
      state: this.state,
      carrying: { ...this.carrying },
      attackTargetId: this.attackTarget?.id ?? null,
      gatherTargetId: this.gatherTarget?.id ?? null,
      buildTargetId: this.buildTarget?.id ?? null,
      path: this.path.map(p => ({ x: p.x, z: p.z })),
      pathIndex: this.pathIndex,
    };
  }
}
