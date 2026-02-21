import * as THREE from 'three';
import { Entity } from './Entity.js';
import { eventBus } from '../engine/EventBus.js';

/**
 * Estados de un edificio.
 */
export const BuildingState = {
  PLACING: 'placing',
  CONSTRUCTING: 'constructing',
  COMPLETE: 'complete',
  DESTROYED: 'destroyed',
};

/**
 * Building - Edificio del juego con construcción, producción de unidades y defensa.
 */
export class Building extends Entity {
  constructor(config, playerId, playerColor) {
    super(config, playerId, playerColor);
    this.entityType = 'building';

    // Estado de construcción
    this.buildingState = BuildingState.CONSTRUCTING;
    this.constructionProgress = 0; // 0 a 1
    this.buildTime = config.buildTime || 60;

    // Producción
    this.trainQueue = []; // [{ typeId, timeLeft, totalTime }]
    this.maxQueueSize = 5;

    // Ataque (para torres y centros urbanos)
    this.attack = config.attack || 0;
    this.attackRange = config.attackRange || 0;
    this.attackSpeed = config.attackSpeed || 2;
    this.attackCooldown = 0;
    this.attackTarget = null;

    // Tamaño
    this.size = config.size || { x: 2, z: 2 };

    // Recursos (para granjas)
    this.isResourceSource = config.isResourceSource || false;
    this.resourceType = config.resourceType || null;
    this.resourceAmount = config.resourceAmount || 0;

    // Población
    this.providesPopulation = config.providesPopulation || 0;

    // Drop-off
    this.isDropOff = config.isDropOff || false;
    this.dropOffResources = config.dropOffResources || [];

    // Entrenamiento
    this.trains = config.trains || [];

    // Rally point (punto de reunión para unidades producidas)
    this.rallyPoint = null;
    this._rallyMesh = null;
  }

  // ── Mesh procedural ─────────────────────────────────────

  _createProceduralMesh() {
    const mc = this.config.meshConfig || {};
    const group = new THREE.Group();
    const sizeX = this.size.x;
    const sizeZ = this.size.z;
    const height = mc.height || 3;

    if (this.config.id === 'farm') {
      // Granja: plano con textura
      const farmGeo = new THREE.PlaneGeometry(sizeX, sizeZ);
      const farmMat = new THREE.MeshStandardMaterial({
        color: mc.color || '#7CFC00',
        roughness: 0.9,
      });
      const farm = new THREE.Mesh(farmGeo, farmMat);
      farm.rotation.x = -Math.PI / 2;
      farm.position.y = 0.02;
      farm.receiveShadow = true;
      group.add(farm);

      // Líneas de cultivo
      for (let i = -sizeX / 2 + 0.3; i < sizeX / 2; i += 0.5) {
        const lineGeo = new THREE.BoxGeometry(0.05, 0.1, sizeZ * 0.8);
        const lineMat = new THREE.MeshStandardMaterial({ color: '#5A8C3A' });
        const line = new THREE.Mesh(lineGeo, lineMat);
        line.position.set(i, 0.05, 0);
        group.add(line);
      }
      return group;
    }

    // Edificio normal: caja con techo
    // Base
    const baseGeo = new THREE.BoxGeometry(sizeX * 0.95, height, sizeZ * 0.95);
    const baseMat = new THREE.MeshStandardMaterial({ color: mc.color || '#8B8682' });
    const base = new THREE.Mesh(baseGeo, baseMat);
    base.position.y = height / 2;
    base.castShadow = true;
    base.receiveShadow = true;
    group.add(base);

    // Techo (pirámide)
    if (mc.roofColor) {
      const roofHeight = height * 0.4;
      const roofGeo = new THREE.ConeGeometry(
        Math.max(sizeX, sizeZ) * 0.75,
        roofHeight,
        4
      );
      const roofMat = new THREE.MeshStandardMaterial({ color: mc.roofColor });
      const roof = new THREE.Mesh(roofGeo, roofMat);
      roof.position.y = height + roofHeight / 2;
      roof.rotation.y = Math.PI / 4;
      roof.castShadow = true;
      group.add(roof);
    }

    // Color del jugador (banda)
    const bandGeo = new THREE.BoxGeometry(sizeX * 0.96, 0.3, sizeZ * 0.96);
    const bandMat = new THREE.MeshStandardMaterial({ color: this.playerColor });
    const band = new THREE.Mesh(bandGeo, bandMat);
    band.position.y = height * 0.8;
    group.add(band);

    return group;
  }

  /**
   * Establecer el edificio como completado (para edificios iniciales).
   */
  setComplete() {
    this.buildingState = BuildingState.COMPLETE;
    this.constructionProgress = 1.0;
    this.health = this.maxHealth;
    this._updateConstructionVisual();
  }

  // ── Construcción ────────────────────────────────────────

  /**
   * Añadir progreso de construcción.
   * @param {number} deltaTime
   * @param {Unit} builder - Aldeano que construye
   */
  addConstructionProgress(deltaTime, builder) {
    if (this.buildingState !== BuildingState.CONSTRUCTING) return;

    const buildSpeedMultiplier = builder ? 1.0 : 1.0;
    const progressPerSecond = 1.0 / this.buildTime;
    this.constructionProgress += progressPerSecond * deltaTime * buildSpeedMultiplier;

    // Vida proporcional al progreso
    this.health = Math.floor(this.maxHealth * this.constructionProgress);

    if (this.constructionProgress >= 1.0) {
      this.constructionProgress = 1.0;
      this.health = this.maxHealth;
      this.buildingState = BuildingState.COMPLETE;
      eventBus.emit('building:complete', { building: this });
    }

    this._updateConstructionVisual();
  }

  _updateConstructionVisual() {
    if (!this.mesh) return;

    // Opacidad según progreso de construcción
    this.mesh.traverse(child => {
      if (child.material) {
        if (this.buildingState === BuildingState.CONSTRUCTING) {
          child.material.transparent = true;
          child.material.opacity = 0.4 + this.constructionProgress * 0.6;
        } else {
          child.material.transparent = false;
          child.material.opacity = 1;
        }
      }
    });
  }

  // ── Daño y destrucción ───────────────────────────────────

  /**
   * Recibir daño. Al morir, marcar como destruido.
   */
  takeDamage(amount, attacker = null) {
    const actualDamage = super.takeDamage(amount, attacker);
    if (!this.alive) {
      this.buildingState = BuildingState.DESTROYED;
    }
    return actualDamage;
  }

  // ── Producción de unidades ──────────────────────────────

  /**
   * Encolar una unidad para entrenamiento.
   * @param {string} unitTypeId
   * @param {Object} unitConfig
   * @returns {boolean}
   */
  enqueueUnit(unitTypeId, unitConfig) {
    if (this.buildingState !== BuildingState.COMPLETE) return false;
    if (this.trainQueue.length >= this.maxQueueSize) return false;

    this.trainQueue.push({
      typeId: unitTypeId,
      timeLeft: unitConfig.trainTime,
      totalTime: unitConfig.trainTime,
    });

    return true;
  }

  /**
   * Cancelar el último elemento de la cola.
   * @returns {Object|null} Configuración del elemento cancelado
   */
  cancelLastQueued() {
    if (this.trainQueue.length === 0) return null;
    return this.trainQueue.pop();
  }

  // ── Update ──────────────────────────────────────────────

  update(deltaTime) {
    if (!this.alive) return;

    // Actualizar producción
    if (this.buildingState === BuildingState.COMPLETE && this.trainQueue.length > 0) {
      this.trainQueue[0].timeLeft -= deltaTime;
      if (this.trainQueue[0].timeLeft <= 0) {
        const completed = this.trainQueue.shift();
        eventBus.emit('building:unit-trained', {
          building: this,
          unitTypeId: completed.typeId,
        });
      }
    }

    // Actualizar combate automático (torres, TC)
    if (this.buildingState === BuildingState.COMPLETE && this.attack > 0) {
      this.attackCooldown = Math.max(0, this.attackCooldown - deltaTime);
      this._updateAutoAttack(deltaTime);
    }

    // Actualizar barra de vida si está dañado
    if (this.health < this.maxHealth && this.healthBar) {
      this.healthBar.visible = true;
      this.updateHealthBar();
    }
  }

  _updateAutoAttack(deltaTime) {
    // Auto-atacar enemigos cercanos
    if (this.attackTarget) {
      if (!this.attackTarget.alive) {
        this.attackTarget = null;
        return;
      }
      const dist = this.distanceTo(this.attackTarget);
      if (dist <= this.attackRange && this.attackCooldown <= 0) {
        this.attackTarget.takeDamage(this.attack, this);
        this.attackCooldown = this.attackSpeed;
        if (!this.attackTarget.alive) {
          eventBus.emit('entity:killed', { entity: this.attackTarget, killer: this });
          this.attackTarget = null;
        }
      } else if (dist > this.attackRange) {
        this.attackTarget = null;
      }
    }
  }

  /**
   * Obtener posición de spawn de unidades (frente al edificio).
   */
  getSpawnPosition() {
    return {
      x: this.position.x + this.size.x / 2 + 1.5,
      z: this.position.z + this.size.z / 2 + 1.5,
    };
  }

  // ── Rally Point ───────────────────────────────────────

  /**
   * Establecer punto de reunión para unidades producidas.
   * @param {number} x
   * @param {number} z
   */
  setRallyPoint(x, z, y = 0) {
    this.rallyPoint = { x, z, y };
    this._updateRallyPointVisual();
  }

  _updateRallyPointVisual() {
    if (!this.mesh || !this.rallyPoint) return;
    const scene = this.mesh.parent;
    if (!scene) return;

    if (!this._rallyMesh) {
      const group = new THREE.Group();
      // Poste
      const poleGeo = new THREE.CylinderGeometry(0.04, 0.04, 1.5, 4);
      const poleMat = new THREE.MeshStandardMaterial({ color: '#FFD700' });
      const pole = new THREE.Mesh(poleGeo, poleMat);
      pole.position.y = 0.75;
      group.add(pole);
      // Bandera
      const flagGeo = new THREE.PlaneGeometry(0.5, 0.3);
      const flagMat = new THREE.MeshStandardMaterial({
        color: this.playerColor,
        side: THREE.DoubleSide,
      });
      const flag = new THREE.Mesh(flagGeo, flagMat);
      flag.position.set(0.25, 1.3, 0);
      group.add(flag);
      this._rallyMesh = group;
      scene.add(this._rallyMesh);
    }

    const ry = this.rallyPoint.y || 0;
    this._rallyMesh.position.set(this.rallyPoint.x, ry, this.rallyPoint.z);
  }

  // ── Serialización ───────────────────────────────────────

  dispose() {
    if (this._rallyMesh) {
      if (this._rallyMesh.parent) {
        this._rallyMesh.parent.remove(this._rallyMesh);
      }
      this._rallyMesh.traverse(child => {
        if (child.geometry) child.geometry.dispose();
        if (child.material) child.material.dispose();
      });
      this._rallyMesh = null;
    }
    super.dispose();
  }

  serialize() {
    return {
      ...super.serialize(),
      buildingState: this.buildingState,
      constructionProgress: this.constructionProgress,
      trainQueue: this.trainQueue.map(q => ({ ...q })),
      resourceAmount: this.resourceAmount,
      rallyPoint: this.rallyPoint ? { ...this.rallyPoint } : null,
    };
  }
}
