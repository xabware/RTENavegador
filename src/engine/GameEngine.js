import * as THREE from 'three';
import { Renderer } from './Renderer.js';
import { Camera } from './Camera.js';
import { InputManager } from './InputManager.js';
import { SelectionManager } from './SelectionManager.js';
import { Pathfinding } from './Pathfinding.js';
import { EntityManager } from '../game/EntityManager.js';
import { Map } from '../game/Map.js';
import { MiniMap } from '../game/MiniMap.js';
import { Player } from '../game/Player.js';
import { SimpleAI } from '../game/SimpleAI.js';
import { registry } from '../registry/Registry.js';
import { eventBus } from './EventBus.js';
import { resetEntityIdCounter } from '../game/Entity.js';
import { UIManager } from '../ui/UIManager.js';
import { PathRenderer } from './PathRenderer.js';

/**
 * GameEngine - Motor principal del juego. Coordina todos los sistemas.
 * 
 * Estados:
 * - menu: En menús (principal, setup)
 * - loading: Cargando partida
 * - playing: Jugando
 * - paused: Pausa
 */
export class GameEngine {
  constructor() {
    this.state = 'menu';
    this.clock = new THREE.Clock(false);
    this.gameTime = 0;

    // Componentes (inicializados al crear partida)
    /** @type {Renderer} */
    this.renderer = null;
    /** @type {Camera} */
    this.camera = null;
    /** @type {InputManager} */
    this.inputManager = null;
    /** @type {Pathfinding} */
    this.pathfinding = null;
    /** @type {EntityManager} */
    this.entityManager = null;
    /** @type {SelectionManager} */
    this.selectionManager = null;
    /** @type {Map} */
    this.map = null;
    /** @type {MiniMap} */
    this.miniMap = null;

    /** @type {PathRenderer} */
    this.pathRenderer = null;

    /** @type {UIManager} */
    this.ui = new UIManager();

    /** @type {Player[]} */
    this.players = [];

    /** @type {SimpleAI[]} */
    this.aiControllers = [];

    /** Configuración del mapa actual */
    this.mapConfig = null;

    // Timer para minimapa
    this.miniMapTimer = 0;
    this.miniMapInterval = 0.25;

    // Timer para HUD update
    this.hudTimer = 0;
    this.hudInterval = 0.5;

    // Timer para auto-save
    this.autoSaveTimer = 0;
    this.autoSaveInterval = 60; // cada 60 segundos

    // Bind
    this._gameLoop = this._gameLoop.bind(this);
    this._animationFrameId = null;

    this._setupUI();
    this._setupEvents();
  }

  // ── Inicialización ──────────────────────────────────────

  _setupUI() {
    const menu = this.ui.getMenuManager();

    menu.onStartGame = (config) => this.startNewGame(config);
    menu.onLoadGame = () => this._loadGameFromMenu();
    menu.onResumeGame = () => this.resume();
    menu.onSaveGame = () => this._saveGame();
    menu.onLoadFromPause = () => this._loadGameFromPause();
    menu.onQuitToMenu = () => this._quitToMenu();
  }

  _setupEvents() {
    eventBus.on('input:escape', () => {
      if (this.state === 'playing') {
        this.pause();
      } else if (this.state === 'paused') {
        this.resume();
      }
    });

    eventBus.on('command:build', async (data) => {
      await this._handleBuildCommand(data);
    });

    eventBus.on('ai:build', async (data) => {
      await this._handleAIBuild(data);
    });
  }

  // ── Nueva partida ──────────────────────────────────────

  async startNewGame(config) {
    const menu = this.ui.getMenuManager();
    menu.showScreen('loading-screen');
    menu.updateLoadingProgress(0, 'Inicializando...');

    try {
      await this._initializeGame(config);
      menu.updateLoadingProgress(1, '¡Listo!');

      await new Promise(r => setTimeout(r, 500));
      menu.showScreen('game-container');
      this.state = 'playing';
      this.clock.start();
      this.inputManager.enable();
      this._startGameLoop();
    } catch (error) {
      console.error('Error al iniciar partida:', error);
      alert('Error al iniciar la partida: ' + error.message);
      menu.showScreen('main-menu');
    }
  }

  async _initializeGame(config) {
    const menu = this.ui.getMenuManager();

    // Limpiar juego anterior
    this._cleanup();
    resetEntityIdCounter(1);

    // Canvas
    const canvas = document.getElementById('game-canvas');

    // Renderer
    menu.updateLoadingProgress(0.1, 'Creando renderizador...');
    this.renderer = new Renderer(canvas);
    this.camera = new Camera();

    // Mapa
    menu.updateLoadingProgress(0.2, 'Generando mapa...');
    const mapTemplateOriginal = registry.getMapTemplate(config.mapId);
    // Aplicar tamaño de mapa seleccionado y escalar recursos
    const mapTemplate = { ...mapTemplateOriginal };
    if (config.mapSize && config.mapSize !== mapTemplateOriginal.size) {
      const sizeRatio = config.mapSize / mapTemplateOriginal.size;
      const areaRatio = sizeRatio * sizeRatio;
      mapTemplate.size = config.mapSize;
      // Escalar recursos proporcionalmente al área
      mapTemplate.resources = { ...mapTemplateOriginal.resources };
      mapTemplate.resources.treeClusters = Math.round(mapTemplateOriginal.resources.treeClusters * areaRatio);
      mapTemplate.resources.goldMines = Math.max(2, Math.round(mapTemplateOriginal.resources.goldMines * areaRatio));
      mapTemplate.resources.stoneQuarries = Math.max(2, Math.round(mapTemplateOriginal.resources.stoneQuarries * areaRatio));
      mapTemplate.resources.berryBushes = Math.max(2, Math.round(mapTemplateOriginal.resources.berryBushes * areaRatio));
    }
    this.mapConfig = { ...config, mapTemplate };

    this.map = new Map(mapTemplate, config.playerCount, config.terrainParams);
    this.camera.setBounds(mapTemplate.size);

    // Pathfinding
    const gridSize = mapTemplate.size;
    this.pathfinding = new Pathfinding(gridSize, gridSize, 1);

    // EntityManager
    this.entityManager = new EntityManager(this.renderer.scene, this.pathfinding);
    this.entityManager.getHeightAt = (x, z) => this.map.getHeightAt(x, z);

    // Generar mapa
    menu.updateLoadingProgress(0.3, 'Colocando recursos...');
    const mapData = await this.map.generate(this.renderer.scene);

    // Bloquear agua y montañas altas en pathfinding
    for (let gz = 0; gz < gridSize; gz++) {
      for (let gx = 0; gx < gridSize; gx++) {
        const world = this.pathfinding.gridToWorld(gx, gz);
        if (this.map.isWater(world.x, world.z)) {
          this.pathfinding.setBlocked(gx, gz, true);
        } else {
          const h = this.map.getHeightAt(world.x, world.z) / this.map.maxHeight;
          if (h > 0.55) {
            this.pathfinding.setBlocked(gx, gz, true);
          }
        }
      }
    }

    // Registrar recursos del mapa en EntityManager
    for (const resource of mapData.resources) {
      this.entityManager.registerResource(resource);
    }

    // Crear jugadores
    menu.updateLoadingProgress(0.5, 'Creando jugadores...');
    this._createPlayers(config, mapData.startPositions);

    // Input
    this.inputManager = new InputManager(canvas);

    // Selection
    this.selectionManager = new SelectionManager(
      this.renderer, this.camera, this.inputManager, this.entityManager
    );
    this.selectionManager.humanPlayerId = 0;

    // PathRenderer — visualización de rutas sobre el terreno
    this.pathRenderer = new PathRenderer(
      this.renderer.scene,
      (x, z) => this.map.getHeightAt(x, z)
    );
    this.selectionManager.pathRenderer = this.pathRenderer;

    // Crear entidades iniciales
    menu.updateLoadingProgress(0.6, 'Desplegando fuerzas...');
    await this._createStartingEntities();

    // IA
    menu.updateLoadingProgress(0.8, 'Preparando oponentes...');
    this._createAI();

    // MiniMap
    const miniMapCanvas = document.getElementById('minimap-canvas');
    if (miniMapCanvas) {
      this.miniMap = new MiniMap(miniMapCanvas, mapTemplate.size);
      this.miniMap.setTerrainColor(mapTemplate.terrainColor);
      this.miniMap.setMap(this.map);
      this.miniMap.onClick = (x, z) => this.camera.moveTo(x, z);
    }

    // HUD
    const hud = this.ui.getHUD();
    hud.init(this.players[0], this.entityManager, this.inputManager);

    // Mover cámara a posición del jugador
    const startPos = this.players[0].startPosition;
    this.camera.moveTo(startPos.x, startPos.z);

    menu.updateLoadingProgress(0.95, 'Finalizando...');
    this.gameTime = 0;
  }

  _createPlayers(config, startPositions) {
    this.players = [];
    const playerColors = ['#3388FF', '#CC0000', '#22CC22', '#FFCC00', '#FF6600', '#CC00CC', '#00CCCC', '#888888'];

    // Asignar civilización al jugador humano
    const humanCiv = registry.getCivilization(config.civilizationId);

    for (let i = 0; i < config.playerCount; i++) {
      const isHuman = (i === 0);
      let civ;

      if (isHuman) {
        civ = humanCiv;
      } else {
        // IA: civilización aleatoria
        const allCivs = registry.getAllCivilizations();
        civ = allCivs[i % allCivs.length];
      }

      const player = new Player(i, {
        name: isHuman ? 'Jugador' : `IA ${i}`,
        civilizationId: civ.id,
        civilization: civ,
        color: isHuman ? playerColors[0] : (civ.color || playerColors[i]),
        isHuman,
      });

      player.startPosition = { ...startPositions[i] };
      this.players.push(player);
    }

    this.entityManager.setPlayers(this.players);
  }

  async _createStartingEntities() {
    for (const player of this.players) {
      const pos = player.startPosition;

      // Centro Urbano
      await this.entityManager.createBuilding('townCenter', player.id, pos.x, pos.z, true);

      // 3 aldeanos
      const offsets = [
        { x: -3, z: 3 }, { x: 0, z: 4 }, { x: 3, z: 3 },
      ];
      for (const offset of offsets) {
        await this.entityManager.createUnit('villager', player.id, pos.x + offset.x, pos.z + offset.z);
      }
    }
  }

  _createAI() {
    this.aiControllers = [];
    for (const player of this.players) {
      if (!player.isHuman) {
        this.aiControllers.push(
          new SimpleAI(player.id, this.entityManager, this.pathfinding)
        );
      }
    }
  }

  // ── Game Loop ───────────────────────────────────────────

  _startGameLoop() {
    if (this._animationFrameId) cancelAnimationFrame(this._animationFrameId);
    this._gameLoop();
  }

  _gameLoop() {
    this._animationFrameId = requestAnimationFrame(this._gameLoop);

    if (this.state !== 'playing') {
      // Aún renderizar aunque esté pausado
      if (this.renderer && this.camera) {
        this.renderer.render(this.camera.camera);
      }
      return;
    }

    const deltaTime = Math.min(this.clock.getDelta(), 0.1);
    this.gameTime += deltaTime;

    // Actualizar cámara
    const camMove = this.inputManager.getCameraMovement();
    this.camera.setMoveDirection(camMove.forward, camMove.right);
    this.camera.update(deltaTime);

    // Actualizar sol
    this.renderer.updateSunPosition(this.camera.target);

    // Actualizar entidades
    this.entityManager.update(deltaTime);

    // Actualizar visualización de rutas
    if (this.pathRenderer) {
      this.pathRenderer.update(this.entityManager.units);
    }

    // Actualizar IA
    for (const ai of this.aiControllers) {
      const player = this.players[ai.playerId];
      ai.update(deltaTime, player);
    }

    // Actualizar minimapa (menos frecuente)
    this.miniMapTimer += deltaTime;
    if (this.miniMapTimer >= this.miniMapInterval) {
      this.miniMapTimer = 0;
      this._updateMiniMap();
    }

    // Actualizar HUD
    this.hudTimer += deltaTime;
    if (this.hudTimer >= this.hudInterval) {
      this.hudTimer = 0;
      this.ui.getHUD().updateResources();
    }
    this.ui.getHUD().updateGameTime(this.gameTime);
    this.ui.getHUD().update(deltaTime);

    // Auto-save
    this.autoSaveTimer += deltaTime;
    if (this.autoSaveTimer >= this.autoSaveInterval) {
      this.autoSaveTimer = 0;
      this._autoSave();
    }

    // Renderizar
    this.renderer.render(this.camera.camera);
  }

  _updateMiniMap() {
    if (!this.miniMap) return;

    const cameraView = {
      x: this.camera.target.x,
      z: this.camera.target.z,
      width: this.camera.distance * 1.5,
      height: this.camera.distance * 1.0,
    };

    this.miniMap.render({
      resources: this.entityManager.resources,
      units: this.entityManager.units,
      buildings: this.entityManager.buildings,
      cameraView,
      humanPlayerId: 0,
      playerColors: this.players.map(p => p.color),
    });
  }

  // ── Pausa ───────────────────────────────────────────────

  pause() {
    if (this.state !== 'playing') return;
    this.state = 'paused';
    this.clock.stop();
    this.inputManager.disable();
    this.ui.getMenuManager().showPauseMenu();
  }

  resume() {
    if (this.state !== 'paused') return;
    this.state = 'playing';
    this.clock.start();
    this.inputManager.enable();
    this.ui.getMenuManager().hidePauseMenu();
  }

  // ── Guardar/Cargar ──────────────────────────────────────

  _serializeGameState() {
    return {
      version: '0.1.0',
      timestamp: Date.now(),
      gameTime: this.gameTime,
      mapConfig: {
        mapId: this.mapConfig.mapId,
        civilizationId: this.mapConfig.civilizationId,
        playerCount: this.mapConfig.playerCount,
      },
      players: this.players.map(p => p.serialize()),
      entities: this.entityManager.serializeAll(),
      camera: this.camera.serialize(),
    };
  }

  _saveGame() {
    try {
      const state = this._serializeGameState();
      this.ui.getSaveLoadManager().saveToFile(state);
    } catch (e) {
      console.error('Error al guardar:', e);
    }
  }

  _autoSave() {
    try {
      const state = this._serializeGameState();
      this.ui.getSaveLoadManager().autoSave(state);
    } catch (e) {
      // Silencioso
    }
  }

  async _loadGameFromMenu() {
    try {
      const state = await this.ui.getSaveLoadManager().loadFromFile();
      await this._restoreGameState(state);
    } catch (e) {
      if (e.message !== 'No se seleccionó archivo') {
        alert('Error al cargar: ' + e.message);
      }
    }
  }

  async _loadGameFromPause() {
    try {
      const state = await this.ui.getSaveLoadManager().loadFromFile();
      this.ui.getMenuManager().hidePauseMenu();
      await this._restoreGameState(state);
    } catch (e) {
      if (e.message !== 'No se seleccionó archivo') {
        alert('Error al cargar: ' + e.message);
      }
    }
  }

  async _restoreGameState(state) {
    const menu = this.ui.getMenuManager();
    menu.showScreen('loading-screen');
    menu.updateLoadingProgress(0, 'Restaurando partida...');

    try {
      // Inicializar juego con la configuración guardada
      await this._initializeGame(state.mapConfig);

      // Limpiar entidades creadas por defecto
      this.entityManager.clear();

      menu.updateLoadingProgress(0.5, 'Restaurando entidades...');

      // Restaurar jugadores
      for (let i = 0; i < state.players.length; i++) {
        const pd = state.players[i];
        this.players[i].resources = { ...pd.resources };
        this.players[i].population = pd.population;
        this.players[i].maxPopulation = pd.maxPopulation;
      }

      // Restaurar entidades
      for (const eData of state.entities) {
        if (eData.entityType === 'unit') {
          const unit = await this.entityManager.createUnit(
            eData.typeId, eData.playerId, eData.position.x, eData.position.z
          );
          if (unit) {
            unit.health = eData.health;
            unit.state = eData.state || 'idle';
          }
        } else if (eData.entityType === 'building') {
          const building = await this.entityManager.createBuilding(
            eData.typeId, eData.playerId, eData.position.x, eData.position.z,
            eData.constructionProgress >= 1.0
          );
          if (building) {
            building.health = eData.health;
            building.constructionProgress = eData.constructionProgress;
            building.buildingState = eData.buildingState;
            if (eData.resourceAmount !== undefined) {
              building.resourceAmount = eData.resourceAmount;
            }
            if (eData.rallyPoint) {
              building.setRallyPoint(eData.rallyPoint.x, eData.rallyPoint.z);
            }
          }
        }
        // Los recursos del mapa ya se generaron, no los restauramos individualmente
      }

      // Restaurar cámara
      if (state.camera) {
        this.camera.deserialize(state.camera);
      }

      // Restaurar tiempo de juego
      this.gameTime = state.gameTime || 0;

      // HUD
      this.ui.getHUD().init(this.players[0], this.entityManager, this.inputManager);
      this.ui.getHUD().updateResources();

      menu.updateLoadingProgress(1, '¡Partida restaurada!');
      await new Promise(r => setTimeout(r, 500));

      menu.showScreen('game-container');
      this.state = 'playing';
      this.clock.start();
      this.inputManager.enable();
      this._startGameLoop();
    } catch (error) {
      console.error('Error al restaurar:', error);
      alert('Error al restaurar partida: ' + error.message);
      menu.showScreen('main-menu');
    }
  }

  _quitToMenu() {
    this.state = 'menu';
    this.clock.stop();
    if (this.inputManager) this.inputManager.disable();
    this.ui.getMenuManager().hidePauseMenu();
    this._cleanup();
    this.ui.getMenuManager().showScreen('main-menu');
  }

  // ── Comandos de construcción ────────────────────────────

  async _handleBuildCommand(data) {
    const player = this.players[data.playerId];
    const config = registry.getBuildingType(data.buildingType);
    if (!player || !config) return;

    if (!player.canAfford(config.cost)) {
      eventBus.emit('ui:message', { text: 'Recursos insuficientes' });
      return;
    }

    player.spend(config.cost);
    eventBus.emit('resources:changed', { playerId: data.playerId });

    const building = await this.entityManager.createBuilding(
      data.buildingType, data.playerId, data.x, data.z, false
    );

    // Enviar TODOS los constructores seleccionados a construir
    if (building) {
      const selectedUnits = this.selectionManager._getSelectedUnits();
      const builders = selectedUnits.filter(u => u.canBuild);
      for (const builder of builders) {
        const origin = (data.shift && builder.state !== 'idle')
          ? builder.getQueueEndPosition()
          : builder.position;
        const path = this.pathfinding.findPath(
          origin.x, origin.z,
          data.x, data.z
        );
        if (data.shift && builder.state !== 'idle') {
          // Encolar la construcción en vez de reemplazar la tarea actual
          builder.queueCommand({ type: 'build', target: building, path });
        } else {
          builder.commandBuild(building, path);
        }
        if (this.pathRenderer && path) {
          this.pathRenderer.showPath(builder.id, builder.position, path);
        }
      }
    }
  }

  async _handleAIBuild(data) {
    const player = this.players[data.playerId];
    const config = registry.getBuildingType(data.buildingType);
    if (!player || !config) return;

    const building = await this.entityManager.createBuilding(
      data.buildingType, data.playerId, data.x, data.z, false
    );

    if (building && data.builder) {
      const path = this.pathfinding.findPath(
        data.builder.position.x, data.builder.position.z,
        data.x, data.z
      );
      data.builder.commandBuild(building, path);
    }
  }

  // ── Limpieza ────────────────────────────────────────────

  _cleanup() {
    if (this._animationFrameId) {
      cancelAnimationFrame(this._animationFrameId);
      this._animationFrameId = null;
    }

    if (this.entityManager) {
      this.entityManager.clear();
    }

    if (this.selectionManager) {
      this.selectionManager.clearSelection();
    }

    if (this.pathRenderer) {
      this.pathRenderer.dispose();
      this.pathRenderer = null;
    }

    if (this.renderer) {
      // Limpiar escena
      while (this.renderer.scene.children.length > 0) {
        const child = this.renderer.scene.children[0];
        this.renderer.scene.remove(child);
        if (child.geometry) child.geometry.dispose();
        if (child.material) {
          if (Array.isArray(child.material)) {
            child.material.forEach(m => m.dispose());
          } else {
            child.material.dispose();
          }
        }
      }
    }

    this.players = [];
    this.aiControllers = [];
  }

  dispose() {
    this._cleanup();
    if (this.renderer) this.renderer.dispose();
    eventBus.clear();
  }
}
