import * as THREE from 'three';
import { Unit, UnitState } from './Unit.js';
import { Building, BuildingState } from './Building.js';
import { Resource } from './Resource.js';
import { registry } from '../registry/Registry.js';
import { eventBus } from '../engine/EventBus.js';

/**
 * EntityManager - Gestiona el ciclo de vida de todas las entidades del juego.
 * Crear, actualizar, eliminar y consultar entidades.
 */
export class EntityManager {
  constructor(scene, pathfinding) {
    this.scene = scene;
    this.pathfinding = pathfinding;
    /** Función para obtener la altura del terreno: (x, z) => y */
    this.getHeightAt = null;

    /** @type {Map<number, Entity>} Todas las entidades por ID */
    this.entities = new Map();

    /** @type {Unit[]} Solo unidades */
    this.units = [];

    /** @type {Building[]} Solo edificios */
    this.buildings = [];

    /** @type {Resource[]} Solo recursos */
    this.resources = [];

    /** @type {Entity[]} Entidades a eliminar al final del frame */
    this.pendingRemoval = [];

    /** Referencia a los jugadores */
    this.players = [];

    this._setupEventListeners();
  }

  _setupEventListeners() {
    eventBus.on('building:unit-trained', (data) => {
      this._onUnitTrained(data);
    });

    eventBus.on('unit:deposit', (data) => {
      const player = this.players[data.unit.playerId];
      if (player) {
        player.addResource(data.resourceType, data.amount);
        eventBus.emit('resources:changed', { playerId: data.unit.playerId });
      }
    });

    eventBus.on('unit:needs-dropoff', (data) => {
      this._sendToDropoff(data.unit);
    });

    eventBus.on('unit:resume-gather', (data) => {
      const unit = data.unit;
      if (unit.gatherTarget && unit.gatherTarget.alive) {
        const path = this.pathfinding.findPath(
          unit.position.x, unit.position.z,
          unit.gatherTarget.position.x, unit.gatherTarget.position.z
        );
        if (path) {
          unit.path = path;
          unit.pathIndex = 0;
        }
      } else {
        // Recurso agotado mientras volvía, buscar otro cercano
        const resType = unit.gatherTarget
          ? unit.gatherTarget.resourceType
          : unit.carrying.type;
        this._sendToNearestResource(unit, resType);
      }
    });

    eventBus.on('unit:resource-depleted', (data) => {
      this._sendToNearestResource(data.unit, data.resourceType);
    });

    eventBus.on('building:complete', (data) => {
      const player = this.players[data.building.playerId];
      if (player && data.building.providesPopulation) {
        player.maxPopulation += data.building.providesPopulation;
        eventBus.emit('resources:changed', { playerId: data.building.playerId });
      }
    });

    eventBus.on('unit:build-complete', (data) => {
      this._onBuildComplete(data);
    });

    eventBus.on('entity:killed', (data) => {
      this.removeEntity(data.entity);
    });
  }

  /**
   * Establecer referencia a los jugadores.
   */
  setPlayers(players) {
    this.players = players;
  }

  // ── Creación de entidades ───────────────────────────────

  /**
   * Crear una unidad.
   * @param {string} typeId - ID del tipo de unidad
   * @param {number} playerId
   * @param {number} x
   * @param {number} z
   * @returns {Unit}
   */
  async createUnit(typeId, playerId, x, z) {
    const config = registry.getUnitType(typeId);
    if (!config) {
      console.error(`Tipo de unidad no encontrado: ${typeId}`);
      return null;
    }

    const player = this.players[playerId];
    const unit = new Unit(config, playerId, player?.color || '#FFFFFF');
    const unitY = this.getHeightAt ? Math.max(0, this.getHeightAt(x, z)) : 0;
    unit.setPosition(x, unitY, z);

    await unit.createMesh();
    this.scene.add(unit.mesh);

    this.entities.set(unit.id, unit);
    this.units.push(unit);

    if (player) {
      player.population += unit.populationCost;
      eventBus.emit('resources:changed', { playerId });
    }

    eventBus.emit('entity:created', { entity: unit });
    return unit;
  }

  /**
   * Crear un edificio.
   * @param {string} typeId - ID del tipo de edificio
   * @param {number} playerId
   * @param {number} x
   * @param {number} z
   * @param {boolean} complete - Si el edificio empieza completado
   * @returns {Building}
   */
  async createBuilding(typeId, playerId, x, z, complete = false) {
    const config = registry.getBuildingType(typeId);
    if (!config) {
      console.error(`Tipo de edificio no encontrado: ${typeId}`);
      return null;
    }

    const player = this.players[playerId];
    const building = new Building(config, playerId, player?.color || '#FFFFFF');
    const buildingY = this.getHeightAt ? Math.max(0, this.getHeightAt(x, z)) : 0;
    building.setPosition(x, buildingY, z);

    if (complete) {
      building.setComplete();
      if (player && building.providesPopulation) {
        player.maxPopulation += building.providesPopulation;
      }
    }

    await building.createMesh();
    this.scene.add(building.mesh);

    this.entities.set(building.id, building);
    this.buildings.push(building);

    // Bloquear área en el pathfinding
    if (this.pathfinding) {
      this.pathfinding.blockArea(x, z, config.size.x, config.size.z);
    }

    eventBus.emit('entity:created', { entity: building });
    return building;
  }

  /**
   * Registrar un recurso existente (creado por el Map).
   */
  registerResource(resource) {
    this.entities.set(resource.id, resource);
    this.resources.push(resource);
  }

  // ── Eliminación ─────────────────────────────────────────

  /**
   * Marcar una entidad para eliminación.
   */
  removeEntity(entity) {
    this.pendingRemoval.push(entity);
  }

  /**
   * Procesar eliminaciones pendientes.
   */
  processPendingRemovals() {
    for (const entity of this.pendingRemoval) {
      this.entities.delete(entity.id);

      if (entity.entityType === 'unit') {
        const idx = this.units.indexOf(entity);
        if (idx !== -1) this.units.splice(idx, 1);

        const player = this.players[entity.playerId];
        if (player) {
          player.population -= entity.populationCost;
          eventBus.emit('resources:changed', { playerId: entity.playerId });
        }
      } else if (entity.entityType === 'building') {
        const idx = this.buildings.indexOf(entity);
        if (idx !== -1) this.buildings.splice(idx, 1);

        if (entity.providesPopulation) {
          const player = this.players[entity.playerId];
          if (player) {
            player.maxPopulation -= entity.providesPopulation;
            eventBus.emit('resources:changed', { playerId: entity.playerId });
          }
        }

        // Desbloquear pathfinding
        if (this.pathfinding) {
          this.pathfinding.unblockArea(
            entity.position.x, entity.position.z,
            entity.size.x, entity.size.z
          );
        }
      } else if (entity.entityType === 'resource') {
        const idx = this.resources.indexOf(entity);
        if (idx !== -1) this.resources.splice(idx, 1);
      }

      if (entity.mesh) {
        this.scene.remove(entity.mesh);
      }
      entity.dispose();
    }
    this.pendingRemoval = [];
  }

  // ── Update ──────────────────────────────────────────────

  /**
   * Actualizar todas las entidades.
   * @param {number} deltaTime
   */
  update(deltaTime) {
    for (const unit of this.units) {
      unit.update(deltaTime);
      // Ajustar Y al terreno
      if (this.getHeightAt) {
        const h = this.getHeightAt(unit.position.x, unit.position.z);
        unit.position.y = Math.max(0, h);
        if (unit.mesh) unit.mesh.position.y = unit.position.y;
      }
    }
    for (const building of this.buildings) {
      building.update(deltaTime);
    }

    // Auto-ataque de edificios defensivos
    this._updateBuildingAutoAttack();

    // Limpiar edificios destruidos
    for (const building of this.buildings) {
      if (!building.alive) {
        this.removeEntity(building);
      }
    }

    // Limpiar recursos agotados
    for (const resource of this.resources) {
      if (!resource.alive) {
        this.removeEntity(resource);
      }
    }

    this.processPendingRemovals();
  }

  /**
   * Buscar enemigos cercanos para edificios defensivos.
   */
  _updateBuildingAutoAttack() {
    for (const building of this.buildings) {
      if (building.buildingState !== BuildingState.COMPLETE) continue;
      if (!building.attack || building.attackTarget) continue;

      // Buscar enemigo más cercano en rango
      for (const unit of this.units) {
        if (unit.playerId === building.playerId) continue;
        if (!unit.alive) continue;
        const dist = building.distanceTo(unit);
        if (dist <= building.attackRange) {
          building.attackTarget = unit;
          break;
        }
      }
    }
  }

  // ── Consultas ───────────────────────────────────────────

  /**
   * Obtener entidad por ID.
   */
  getEntity(id) {
    return this.entities.get(id);
  }

  /**
   * Obtener todas las unidades de un jugador.
   */
  getPlayerUnits(playerId) {
    return this.units.filter(u => u.playerId === playerId && u.alive);
  }

  /**
   * Obtener todos los edificios de un jugador.
   */
  getPlayerBuildings(playerId) {
    return this.buildings.filter(b => b.playerId === playerId && b.alive);
  }

  /**
   * Obtener edificios de entrega para un tipo de recurso.
   */
  getDropoffBuildings(playerId, resourceType) {
    return this.buildings.filter(b =>
      b.playerId === playerId &&
      b.alive &&
      b.buildingState === BuildingState.COMPLETE &&
      b.isDropOff &&
      b.dropOffResources.includes(resourceType)
    );
  }

  /**
   * Encontrar el edificio de entrega más cercano.
   */
  findNearestDropoff(unit, resourceType) {
    const dropoffs = this.getDropoffBuildings(unit.playerId, resourceType);
    let nearest = null;
    let nearestDist = Infinity;

    for (const dropoff of dropoffs) {
      const dist = unit.distanceTo(dropoff);
      if (dist < nearestDist) {
        nearestDist = dist;
        nearest = dropoff;
      }
    }

    return nearest;
  }

  /**
   * Encontrar recurso más cercano de un tipo.
   */
  findNearestResource(position, resourceType) {
    let nearest = null;
    let nearestDist = Infinity;

    for (const resource of this.resources) {
      if (!resource.alive) continue;
      if (resource.resourceType !== resourceType) continue;

      const dx = resource.position.x - position.x;
      const dz = resource.position.z - position.z;
      const dist = Math.sqrt(dx * dx + dz * dz);

      if (dist < nearestDist) {
        nearestDist = dist;
        nearest = resource;
      }
    }

    return nearest;
  }

  /**
   * Obtener todas las entidades enemigas en un rango.
   */
  getEnemiesInRange(position, range, playerId) {
    const enemies = [];
    for (const entity of this.entities.values()) {
      if (entity.playerId === playerId || entity.playerId === -1) continue;
      if (!entity.alive) continue;
      if (entity.distanceTo({ position }) <= range) {
        enemies.push(entity);
      }
    }
    return enemies;
  }

  /**
   * Obtener todos los meshes de entidades seleccionables.
   */
  getSelectableMeshes() {
    const meshes = [];
    for (const entity of this.entities.values()) {
      if (entity.mesh && entity.alive) {
        meshes.push(entity.mesh);
      }
    }
    return meshes;
  }

  /**
   * Buscar entidad por mesh (para raycasting).
   */
  findEntityByMesh(mesh) {
    let obj = mesh;
    while (obj) {
      if (obj.userData.entityId) {
        return this.entities.get(obj.userData.entityId);
      }
      obj = obj.parent;
    }
    return null;
  }

  // ── Enviar a dropoff ────────────────────────────────────

  _sendToDropoff(unit) {
    const dropoff = this.findNearestDropoff(unit, unit.carrying.type);
    if (dropoff) {
      const path = this.pathfinding.findPath(
        unit.position.x, unit.position.z,
        dropoff.position.x, dropoff.position.z
      );
      unit.commandReturn(dropoff, path);
    }
  }

  /**
   * Enviar unidad al recurso más cercano del tipo indicado.
   */
  _sendToNearestResource(unit, resourceType) {
    if (!resourceType) {
      unit.state = 'idle';
      return;
    }
    const nearest = this.findNearestResource(unit.position, resourceType);
    if (nearest) {
      const path = this.pathfinding.findPath(
        unit.position.x, unit.position.z,
        nearest.position.x, nearest.position.z
      );
      unit.commandGather(nearest, path);
    } else {
      unit.state = 'idle';
    }
  }

  // ── Callback para unidad entrenada ──────────────────────

  async _onUnitTrained(data) {
    const { building, unitTypeId } = data;
    const player = this.players[building.playerId];

    // Verificar espacio de población
    const config = registry.getUnitType(unitTypeId);
    if (!config) return;

    if (player && !player.hasPopulationSpace(config.populationCost)) {
      eventBus.emit('ui:message', { text: '¡Necesitas más casas!' });
      // Re-encolar
      building.enqueueUnit(unitTypeId, config);
      return;
    }

    const spawn = building.getSpawnPosition();
    const unit = await this.createUnit(unitTypeId, building.playerId, spawn.x, spawn.z);

    // Rally point: mover unidad al punto de reunión
    if (unit && building.rallyPoint) {
      const path = this.pathfinding.findPath(
        unit.position.x, unit.position.z,
        building.rallyPoint.x, building.rallyPoint.z
      );
      if (path) {
        unit.commandMove(path);
      }
    }
  }

  // ── Auto-recolectar tras construir edificio de recursos ────

  _onBuildComplete(data) {
    const { unit, building } = data;
    if (!unit || !unit.alive || !unit.canGather) return;

    // Si el edificio es una granja (fuente de recurso), recolectar de ella
    if (building.isResourceSource && building.alive) {
      const path = this.pathfinding.findPath(
        unit.position.x, unit.position.z,
        building.position.x, building.position.z
      );
      unit.commandGather(building, path);
      return;
    }

    // Si el edificio es punto de entrega, buscar recurso cercano
    if (building.isDropOff && building.dropOffResources && building.dropOffResources.length > 0) {
      let nearestResource = null;
      let nearestDist = Infinity;

      for (const resType of building.dropOffResources) {
        const resource = this.findNearestResource(building.position, resType);
        if (resource) {
          const dx = resource.position.x - building.position.x;
          const dz = resource.position.z - building.position.z;
          const dist = Math.sqrt(dx * dx + dz * dz);
          if (dist < nearestDist) {
            nearestDist = dist;
            nearestResource = resource;
          }
        }
      }

      if (nearestResource) {
        const path = this.pathfinding.findPath(
          unit.position.x, unit.position.z,
          nearestResource.position.x, nearestResource.position.z
        );
        unit.commandGather(nearestResource, path);
      }
    }
  }

  // ── Serialización ───────────────────────────────────────

  serializeAll() {
    const result = [];
    for (const entity of this.entities.values()) {
      result.push(entity.serialize());
    }
    return result;
  }

  /**
   * Limpiar todas las entidades.
   */
  clear() {
    for (const entity of this.entities.values()) {
      if (entity.mesh) {
        this.scene.remove(entity.mesh);
      }
      entity.dispose();
    }
    this.entities.clear();
    this.units = [];
    this.buildings = [];
    this.resources = [];
    this.pendingRemoval = [];
  }
}
