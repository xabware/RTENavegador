import * as THREE from 'three';
import { registry } from '../registry/Registry.js';

let nextEntityId = 1;

/** Loader compartido para modelos GLTF (lazy-loaded) */
let gltfLoader = null;

async function getGLTFLoader() {
  if (gltfLoader) return gltfLoader;
  try {
    const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
    gltfLoader = new GLTFLoader();
  } catch (e) {
    console.warn('GLTFLoader no disponible, usando meshes procedurales');
    gltfLoader = null;
  }
  return gltfLoader;
}

/**
 * Entity - Clase base para todas las entidades del juego (unidades, edificios, recursos).
 * 
 * Todas las entidades tienen:
 * - ID único
 * - Posición en el mundo
 * - Puntos de vida
 * - Un mesh de Three.js para representación visual
 * - Pertenencia a un jugador
 * 
 * Para extender: crear una subclase (Unit, Building, Resource).
 */
export class Entity {
  /**
   * @param {Object} config - Configuración del tipo de entidad (de Registry)
   * @param {number} playerId - ID del jugador propietario (-1 para neutral)
   * @param {string} playerColor - Color hexadecimal del jugador
   */
  constructor(config, playerId = -1, playerColor = '#FFFFFF') {
    this.id = nextEntityId++;
    this.entityType = 'entity'; // Sobrescrito por subclases
    this.typeId = config.id;
    this.config = config;
    this.playerId = playerId;
    this.playerColor = playerColor;

    // Posición
    this.position = new THREE.Vector3();

    // Vida
    this.maxHealth = config.maxHealth || 100;
    this.health = this.maxHealth;
    this.alive = true;

    // Visuals
    /** @type {THREE.Group} */
    this.mesh = null;
    /** @type {THREE.Mesh} Indicador de selección */
    this.selectionIndicator = null;
    /** @type {THREE.Sprite} Barra de vida */
    this.healthBar = null;

    this.selected = false;
    this.visible = true;
  }

  /**
   * Crear el mesh visual de la entidad.
   * Busca primero en el Registry por modelos personalizados.
   */
  async createMesh() {
    this.mesh = new THREE.Group();
    this.mesh.userData.entityId = this.id;
    this.mesh.userData.entityType = this.entityType;

    // Intentar cargar modelo personalizado del registry
    const customFactory = registry.getMeshFactory(this.typeId);
    if (customFactory) {
      const customMesh = customFactory(this.config, this.playerColor);
      this.mesh.add(customMesh);
      this.mesh.position.copy(this.position);
      return this.mesh;
    }

    const modelConfig = registry.getModel(this.typeId);
    if (modelConfig && modelConfig.path) {
      try {
        const loader = await getGLTFLoader();
        if (loader) {
          const gltf = await new Promise((resolve, reject) => {
            loader.load(modelConfig.path, resolve, undefined, reject);
          });
          const model = gltf.scene;
          if (modelConfig.scale) model.scale.setScalar(modelConfig.scale);
          if (modelConfig.rotation) model.rotation.y = modelConfig.rotation;
          this.mesh.add(model);
          this.mesh.position.copy(this.position);
          return this.mesh;
        }
      } catch (e) {
        console.warn(`No se pudo cargar modelo para ${this.typeId}, usando procedural`);
      }
    }

    // Crear mesh procedural (sobrescrito por subclases)
    const procedural = this._createProceduralMesh();
    if (procedural) this.mesh.add(procedural);

    // Crear indicador de selección
    this._createSelectionIndicator();

    // Crear barra de vida
    this._createHealthBar();

    // Sincronizar posición del mesh con la posición de la entidad.
    // setPosition() pudo haberse llamado ANTES de createMesh(),
    // así que debemos copiar la posición almacenada al mesh.
    this.mesh.position.copy(this.position);

    return this.mesh;
  }

  /**
   * Crear mesh procedural. Sobrescribir en subclases.
   * @returns {THREE.Object3D}
   */
  _createProceduralMesh() {
    const geo = new THREE.BoxGeometry(1, 1, 1);
    const mat = new THREE.MeshStandardMaterial({ color: this.playerColor });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }

  /**
   * Crear indicador de selección (círculo bajo la entidad).
   */
  _createSelectionIndicator() {
    const radius = this.config.size
      ? Math.max(this.config.size.x, this.config.size.z) * 0.7
      : 0.8;

    const geo = new THREE.RingGeometry(radius - 0.1, radius, 32);
    const mat = new THREE.MeshBasicMaterial({
      color: 0x44ff44,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.7,
    });
    this.selectionIndicator = new THREE.Mesh(geo, mat);
    this.selectionIndicator.rotation.x = -Math.PI / 2;
    this.selectionIndicator.position.y = 0.05;
    this.selectionIndicator.visible = false;
    this.mesh.add(this.selectionIndicator);
  }

  /**
   * Crear barra de vida (sprite sobre la entidad).
   */
  _createHealthBar() {
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 8;
    this._healthCanvas = canvas;
    this._healthCtx = canvas.getContext('2d');

    const texture = new THREE.CanvasTexture(canvas);
    const mat = new THREE.SpriteMaterial({ map: texture, transparent: true });
    this.healthBar = new THREE.Sprite(mat);

    const meshHeight = this.config.meshConfig?.height || this.config.meshConfig?.bodyHeight || 2;
    this.healthBar.position.y = meshHeight + 0.8;
    this.healthBar.scale.set(2, 0.25, 1);
    this.healthBar.visible = false;
    this.mesh.add(this.healthBar);
  }

  /**
   * Actualizar la barra de vida visual.
   */
  updateHealthBar() {
    if (!this._healthCtx) return;
    const ctx = this._healthCtx;
    const w = 64, h = 8;
    const ratio = this.health / this.maxHealth;

    ctx.clearRect(0, 0, w, h);

    // Fondo
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillRect(0, 0, w, h);

    // Vida
    const color = ratio > 0.6 ? '#22c55e' : ratio > 0.3 ? '#eab308' : '#ef4444';
    ctx.fillStyle = color;
    ctx.fillRect(1, 1, (w - 2) * ratio, h - 2);

    if (this.healthBar) {
      this.healthBar.material.map.needsUpdate = true;
    }
  }

  /**
   * Seleccionar/deseleccionar la entidad.
   */
  setSelected(selected) {
    this.selected = selected;
    if (this.selectionIndicator) {
      this.selectionIndicator.visible = selected;
    }
    if (this.healthBar) {
      this.healthBar.visible = selected || this.health < this.maxHealth;
      if (selected) this.updateHealthBar();
    }
  }

  /**
   * Recibir daño.
   * @param {number} amount
   * @param {Entity} attacker
   */
  takeDamage(amount, attacker = null) {
    const armor = this.config.armor || 0;
    const actualDamage = Math.max(1, amount - armor);
    this.health -= actualDamage;

    if (this.healthBar) {
      this.healthBar.visible = true;
      this.updateHealthBar();
    }

    if (this.health <= 0) {
      this.health = 0;
      this.alive = false;
    }

    return actualDamage;
  }

  /**
   * Establecer posición en el mundo.
   */
  setPosition(x, y, z) {
    this.position.set(x, y ?? 0, z);
    if (this.mesh) {
      this.mesh.position.copy(this.position);
    }
  }

  /**
   * Distancia horizontal (XZ) a otra entidad.
   */
  distanceTo(other) {
    const dx = this.position.x - other.position.x;
    const dz = this.position.z - other.position.z;
    return Math.sqrt(dx * dx + dz * dz);
  }

  /**
   * Actualizar (llamado cada frame). Sobrescribir en subclases.
   * @param {number} deltaTime
   */
  update(deltaTime) {
    // Override en subclases
  }

  /**
   * Serializar para guardar partida.
   */
  serialize() {
    return {
      id: this.id,
      entityType: this.entityType,
      typeId: this.typeId,
      playerId: this.playerId,
      position: { x: this.position.x, y: this.position.y, z: this.position.z },
      health: this.health,
      maxHealth: this.maxHealth,
    };
  }

  /**
   * Limpiar recursos.
   */
  dispose() {
    if (this.mesh) {
      this.mesh.traverse(child => {
        if (child.geometry) child.geometry.dispose();
        if (child.material) {
          if (child.material.map) child.material.map.dispose();
          child.material.dispose();
        }
      });
    }
  }
}

/**
 * Resetear el contador de IDs (para cargar partidas).
 */
export function resetEntityIdCounter(value = 1) {
  nextEntityId = value;
}

export function getNextEntityId() {
  return nextEntityId;
}
