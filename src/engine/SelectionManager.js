import * as THREE from 'three';
import { eventBus } from './EventBus.js';
import { registry } from '../registry/Registry.js';

/**
 * SelectionManager - Gestiona la selección de entidades con click y box select.
 */
export class SelectionManager {
  constructor(renderer, camera, inputManager, entityManager) {
    this.renderer = renderer;
    this.camera = camera;
    this.input = inputManager;
    this.entityManager = entityManager;

    /** @type {Set<number>} IDs de entidades seleccionadas */
    this.selectedIds = new Set();

    /** ID del jugador humano */
    this.humanPlayerId = 0;

    /** Div del box select visual */
    this.selectionBox = document.getElementById('selection-box');

    /** Ghost de edificio para modo construcción */
    this.buildGhost = null;
    this.buildGhostType = null;

    /** @type {import('./PathRenderer.js').PathRenderer|null} */
    this.pathRenderer = null;

    this._setupEventListeners();
  }

  _setupEventListeners() {
    // Click izquierdo: seleccionar
    eventBus.on('input:leftclick', (data) => {
      this._handleLeftClick(data);
    });

    // Click derecho: comandar
    eventBus.on('input:rightclick', (data) => {
      this._handleRightClick(data);
    });

    // Box select
    eventBus.on('input:box-select-move', (data) => {
      this._updateSelectionBox(data);
    });

    eventBus.on('input:box-select-end', (data) => {
      this._handleBoxSelect(data);
      this._hideSelectionBox();
    });

    // Zoom
    eventBus.on('input:zoom', (data) => {
      this.camera.zoom(data.delta);
    });

    // Rotación
    eventBus.on('input:rotate-start', (data) => {
      this.camera.startRotate(data.x);
    });

    eventBus.on('input:rotate-end', () => {
      this.camera.stopRotate();
    });

    // Movimiento del ratón
    eventBus.on('input:mousemove', (data) => {
      this.camera.handleMouseMove(data.x, data.y, data.movementX);
      this._updateBuildGhost(data);
      this._updateHoverCursor(data);
    });

    // Modo construcción
    eventBus.on('input:build-confirm', (data) => {
      this._confirmBuild(data);
    });

    eventBus.on('input:build-mode', (data) => {
      this._createBuildGhost(data.buildingType);
    });

    eventBus.on('input:build-cancel', () => {
      this._removeBuildGhost();
    });

    // Teclas de acceso rápido
    eventBus.on('input:keydown', (data) => {
      if (data.code === 'Delete') {
        // Eliminar unidades seleccionadas (para testing)
        this._deleteSelected();
      }
    });
  }

  // ── Selección por click ─────────────────────────────────

  _handleLeftClick(data) {
    const meshes = this.entityManager.getSelectableMeshes();
    const hits = this.renderer.raycast(
      this.camera.camera,
      data.screenX, data.screenY,
      meshes
    );

    if (hits.length > 0) {
      const entity = this.entityManager.findEntityByMesh(hits[0].object);
      if (entity) {
        if (data.shift) {
          // Añadir/quitar de la selección
          if (this.selectedIds.has(entity.id)) {
            this._deselect(entity);
          } else if (entity.playerId === this.humanPlayerId) {
            this._select(entity);
          }
        } else {
          // Selección única
          this.clearSelection();
          if (entity.playerId === this.humanPlayerId || entity.entityType === 'resource') {
            this._select(entity);
          }
        }
      }
    } else {
      if (!data.shift) {
        this.clearSelection();
      }
    }

    eventBus.emit('selection:changed', { selectedIds: [...this.selectedIds] });
  }

  // ── Click derecho: comandar ─────────────────────────────

  _handleRightClick(data) {
    if (this.selectedIds.size === 0) return;

    const selectedUnits = this._getSelectedUnits();

    // Si no hay unidades seleccionadas, comprobar rally point de edificios
    if (selectedUnits.length === 0) {
      this._handleBuildingRightClick(data);
      return;
    }

    const shift = data.shift || false;

    // Raycast contra entidades
    const meshes = this.entityManager.getSelectableMeshes();
    const hits = this.renderer.raycast(
      this.camera.camera,
      data.screenX, data.screenY,
      meshes
    );

    let targetEntity = null;
    if (hits.length > 0) {
      targetEntity = this.entityManager.findEntityByMesh(hits[0].object);
    }

    if (targetEntity) {
      if (targetEntity.entityType === 'resource') {
        // Recolectar — distribuir aldeanos alrededor del recurso
        const gatherers = selectedUnits.filter(u => u.canGather);
        const positions = this._getSurroundPositions(targetEntity, gatherers.length, 2.0);
        for (let i = 0; i < gatherers.length; i++) {
          const pos = positions[i];
          const origin = (shift && gatherers[i].state !== 'idle')
            ? gatherers[i].getQueueEndPosition()
            : gatherers[i].position;
          const path = this.entityManager.pathfinding.findPath(
            origin.x, origin.z,
            pos.x, pos.z
          );
          if (shift && gatherers[i].state !== 'idle') {
            gatherers[i].queueCommand({ type: 'gather', target: targetEntity, path });
          } else {
            gatherers[i].commandGather(targetEntity, path);
          }
          if (this.pathRenderer && path) {
            this.pathRenderer.showPath(gatherers[i].id, gatherers[i].position, path);
          }
        }
      } else if (targetEntity.playerId !== this.humanPlayerId && targetEntity.playerId !== -1) {
        // Atacar enemigo — distribuir alrededor
        const positions = this._getSurroundPositions(targetEntity, selectedUnits.length, 1.8);
        for (let i = 0; i < selectedUnits.length; i++) {
          const pos = positions[i];
          const origin = (shift && selectedUnits[i].state !== 'idle')
            ? selectedUnits[i].getQueueEndPosition()
            : selectedUnits[i].position;
          const path = this.entityManager.pathfinding.findPath(
            origin.x, origin.z,
            pos.x, pos.z
          );
          if (shift && selectedUnits[i].state !== 'idle') {
            selectedUnits[i].queueCommand({ type: 'attack', target: targetEntity, path });
          } else {
            selectedUnits[i].commandAttack(targetEntity, path);
          }
          if (this.pathRenderer && path) {
            this.pathRenderer.showPath(selectedUnits[i].id, selectedUnits[i].position, path);
          }
        }
      } else if (targetEntity.entityType === 'building' &&
                 targetEntity.playerId === this.humanPlayerId &&
                 targetEntity.buildingState === 'constructing') {
        // Ayudar a construir — distribuir alrededor del edificio
        const builders = selectedUnits.filter(u => u.canBuild);
        const positions = this._getSurroundPositions(targetEntity, builders.length, 1.5);
        for (let i = 0; i < builders.length; i++) {
          const pos = positions[i];
          const origin = (shift && builders[i].state !== 'idle')
            ? builders[i].getQueueEndPosition()
            : builders[i].position;
          const path = this.entityManager.pathfinding.findPath(
            origin.x, origin.z,
            pos.x, pos.z
          );
          if (shift && builders[i].state !== 'idle') {
            builders[i].queueCommand({ type: 'build', target: targetEntity, path });
          } else {
            builders[i].commandBuild(targetEntity, path);
          }
          if (this.pathRenderer && path) {
            this.pathRenderer.showPath(builders[i].id, builders[i].position, path);
          }
        }
      }
    } else {
      // Mover al punto del terreno
      const groundPoint = this.renderer.raycastGround(
        this.camera.camera,
        data.screenX, data.screenY
      );

      if (groundPoint) {
        this._moveUnitsTo(selectedUnits, groundPoint.x, groundPoint.z, shift);
      }
    }
  }

  /**
   * Click derecho con edificios seleccionados: establecer rally point.
   */
  _handleBuildingRightClick(data) {
    const selectedBuildings = this._getSelectedBuildings();
    if (selectedBuildings.length === 0) return;

    const groundPoint = this.renderer.raycastGround(
      this.camera.camera,
      data.screenX, data.screenY
    );

    if (groundPoint) {
      let set = false;
      for (const building of selectedBuildings) {
        if (building.playerId === this.humanPlayerId &&
            building.trains && building.trains.length > 0) {
          building.setRallyPoint(groundPoint.x, groundPoint.z, groundPoint.y);
          set = true;
        }
      }
      if (set) {
        eventBus.emit('ui:message', { text: 'Punto de reunión establecido' });
      }
    }
  }

  /**
   * Mover unidades a una posición con formación simple.
   * @param {boolean} queue - Si true, encolar en vez de reemplazar
   */
  _moveUnitsTo(units, targetX, targetZ, queue = false) {
    const count = units.length;
    const spacing = 2;
    const cols = Math.ceil(Math.sqrt(count));

    for (let i = 0; i < count; i++) {
      const row = Math.floor(i / cols);
      const col = i % cols;
      const offsetX = (col - cols / 2 + 0.5) * spacing;
      const offsetZ = (row - Math.floor(count / cols) / 2 + 0.5) * spacing;

      const origin = (queue && units[i].state !== 'idle')
        ? units[i].getQueueEndPosition()
        : units[i].position;

      const path = this.entityManager.pathfinding.findPath(
        origin.x, origin.z,
        targetX + offsetX, targetZ + offsetZ
      );

      if (path) {
        if (queue && units[i].state !== 'idle') {
          units[i].queueCommand({ type: 'move', path });
        } else {
          units[i].commandMove(path);
        }
        if (this.pathRenderer) {
          this.pathRenderer.showPath(units[i].id, units[i].position, path);
        }
      }
    }
  }

  /**
   * Calcular posiciones alrededor de una entidad para que múltiples unidades
   * puedan interactuar con ella sin solaparse.
   * @param {Entity} target - Entidad objetivo 
   * @param {number} count - Número de posiciones
   * @param {number} extraDist - Distancia adicional al borde del objetivo
   * @returns {Array<{x: number, z: number}>}
   */
  _getSurroundPositions(target, count, extraDist = 1.5) {
    const positions = [];
    if (count === 0) return positions;

    // Radio base: tamaño del objetivo + distancia extra
    const targetSize = target.config?.size 
      ? Math.max(target.config.size.x, target.config.size.z) / 2
      : 0.5;
    const radius = targetSize + extraDist;

    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2;
      positions.push({
        x: target.position.x + Math.cos(angle) * radius,
        z: target.position.z + Math.sin(angle) * radius,
      });
    }
    return positions;
  }

  // ── Box select ──────────────────────────────────────────

  _handleBoxSelect(data) {
    if (!data.shift) {
      this.clearSelection();
    }

    const cam = this.camera.camera;
    const frustum = new THREE.Frustum();

    // Normalizar coordenadas de la caja de selección
    const x1 = Math.min(data.startX, data.endX) / window.innerWidth * 2 - 1;
    const x2 = Math.max(data.startX, data.endX) / window.innerWidth * 2 - 1;
    const y1 = -(Math.min(data.startY, data.endY) / window.innerHeight * 2 - 1);
    const y2 = -(Math.max(data.startY, data.endY) / window.innerHeight * 2 - 1);

    // Seleccionar unidades propias dentro de la caja
    for (const unit of this.entityManager.units) {
      if (unit.playerId !== this.humanPlayerId || !unit.alive) continue;

      const screenPos = unit.position.clone().project(cam);
      if (screenPos.x >= x1 && screenPos.x <= x2 &&
          screenPos.y >= y2 && screenPos.y <= y1 &&
          screenPos.z > 0 && screenPos.z < 1) {
        this._select(unit);
      }
    }

    eventBus.emit('selection:changed', { selectedIds: [...this.selectedIds] });
  }

  _updateSelectionBox(data) {
    if (!this.selectionBox) return;
    const x = Math.min(data.startX, data.currentX);
    const y = Math.min(data.startY, data.currentY);
    const w = Math.abs(data.currentX - data.startX);
    const h = Math.abs(data.currentY - data.startY);

    this.selectionBox.style.display = 'block';
    this.selectionBox.style.left = x + 'px';
    this.selectionBox.style.top = y + 'px';
    this.selectionBox.style.width = w + 'px';
    this.selectionBox.style.height = h + 'px';
  }

  _hideSelectionBox() {
    if (this.selectionBox) {
      this.selectionBox.style.display = 'none';
    }
  }

  // ── Helpers de selección ────────────────────────────────

  _select(entity) {
    this.selectedIds.add(entity.id);
    entity.setSelected(true);
  }

  _deselect(entity) {
    this.selectedIds.delete(entity.id);
    entity.setSelected(false);
  }

  clearSelection() {
    for (const id of this.selectedIds) {
      const entity = this.entityManager.getEntity(id);
      if (entity) entity.setSelected(false);
    }
    this.selectedIds.clear();
    eventBus.emit('selection:changed', { selectedIds: [] });
  }

  _getSelectedUnits() {
    const units = [];
    for (const id of this.selectedIds) {
      const entity = this.entityManager.getEntity(id);
      if (entity && entity.entityType === 'unit' && entity.alive) {
        units.push(entity);
      }
    }
    return units;
  }

  _getSelectedBuildings() {
    const buildings = [];
    for (const id of this.selectedIds) {
      const entity = this.entityManager.getEntity(id);
      if (entity && entity.entityType === 'building' && entity.alive) {
        buildings.push(entity);
      }
    }
    return buildings;
  }

  getSelectedEntities() {
    const entities = [];
    for (const id of this.selectedIds) {
      const entity = this.entityManager.getEntity(id);
      if (entity && entity.alive) {
        entities.push(entity);
      }
    }
    return entities;
  }

  _deleteSelected() {
    for (const id of this.selectedIds) {
      const entity = this.entityManager.getEntity(id);
      if (entity) {
        entity.alive = false;
        this.entityManager.removeEntity(entity);
      }
    }
    this.clearSelection();
  }

  // ── Modo construcción ───────────────────────────────────

  _createBuildGhost(buildingTypeId) {
    this._removeBuildGhost();

    // Crear ghost simple
    const bConfig = registry.getBuildingType(buildingTypeId);
    if (!bConfig) return;

    const size = bConfig.size || { x: 2, z: 2 };
    const height = bConfig.meshConfig?.height || 3;
    const geo = new THREE.BoxGeometry(size.x, height, size.z);
    const mat = new THREE.MeshBasicMaterial({
      color: 0x44ff44,
      transparent: true,
      opacity: 0.4,
      wireframe: false,
    });
    this.buildGhost = new THREE.Mesh(geo, mat);
    this.buildGhost.position.y = height / 2;
    this.buildGhostType = buildingTypeId;
    this.renderer.scene.add(this.buildGhost);
  }

  _updateBuildGhost(data) {
    if (!this.buildGhost) return;

    const groundPoint = this.renderer.raycastGround(
      this.camera.camera,
      data.screenX, data.screenY
    );

    if (groundPoint) {
      // Snap a la cuadrícula
      const snap = 1;
      const gx = Math.round(groundPoint.x / snap) * snap;
      const gz = Math.round(groundPoint.z / snap) * snap;
      this.buildGhost.position.x = gx;
      this.buildGhost.position.z = gz;

      // Ajustar Y al terreno
      const bConfig = registry.getBuildingType(this.buildGhostType);
      const bHeight = bConfig?.meshConfig?.height || 3;
      const terrainY = groundPoint.y || 0;
      this.buildGhost.position.y = Math.max(0, terrainY) + bHeight / 2;

      // Verificar si la posición es válida
      const config = registry.getBuildingType(this.buildGhostType);
      if (config) {
        const gx = Math.round(groundPoint.x);
        const gz = Math.round(groundPoint.z);
        const blocked = this.entityManager.pathfinding.isBlocked(
          ...Object.values(this.entityManager.pathfinding.worldToGrid(gx, gz))
        );
        this.buildGhost.material.color.setHex(blocked ? 0xff4444 : 0x44ff44);
      }
    }
  }

  _confirmBuild(data) {
    if (!this.buildGhost || !this.buildGhostType) return;

    const x = this.buildGhost.position.x;
    const z = this.buildGhost.position.z;
    const shift = data.shift || false;

    eventBus.emit('command:build', {
      buildingType: this.buildGhostType,
      x, z,
      playerId: this.humanPlayerId,
      shift,
    });

    if (shift) {
      // Mantener modo construcción activo para colocar más edificios
    } else {
      this._removeBuildGhost();
      this.input.cancelBuildMode();
    }
  }

  _removeBuildGhost() {
    if (this.buildGhost) {
      this.renderer.scene.remove(this.buildGhost);
      this.buildGhost.geometry.dispose();
      this.buildGhost.material.dispose();
      this.buildGhost = null;
      this.buildGhostType = null;
    }
  }

  // ── Cursor contextual al pasar por encima ───────────────

  _updateHoverCursor(data) {
    // No cambiar cursor si no hay unidades seleccionadas o estamos en modo construcción
    if (this.selectedIds.size === 0 || this.buildGhost) {
      this.input.setCursorType('default');
      return;
    }

    const selectedUnits = this._getSelectedUnits();
    if (selectedUnits.length === 0) {
      this.input.setCursorType('default');
      return;
    }

    // Throttle: solo actualizar cada ~60ms
    const now = performance.now();
    if (this._lastHoverCheck && now - this._lastHoverCheck < 60) return;
    this._lastHoverCheck = now;

    // Raycast contra entidades
    const meshes = this.entityManager.getSelectableMeshes();
    const hits = this.renderer.raycast(
      this.camera.camera,
      data.screenX, data.screenY,
      meshes
    );

    if (hits.length > 0) {
      const entity = this.entityManager.findEntityByMesh(hits[0].object);
      if (entity) {
        if (entity.entityType === 'resource') {
          // ¿Tiene aldeanos seleccionados que puedan recoger?
          if (selectedUnits.some(u => u.canGather)) {
            this.input.setCursorType('gather');
            return;
          }
        } else if (entity.playerId !== this.humanPlayerId && entity.playerId !== -1) {
          this.input.setCursorType('attack');
          return;
        } else if (entity.entityType === 'building' &&
                   entity.playerId === this.humanPlayerId &&
                   entity.buildingState === 'constructing') {
          if (selectedUnits.some(u => u.canBuild)) {
            this.input.setCursorType('build');
            return;
          }
        }
      }
    }

    // Si hay terreno debajo y tenemos unidades, cursor de movimiento
    this.input.setCursorType('move');
  }
}
