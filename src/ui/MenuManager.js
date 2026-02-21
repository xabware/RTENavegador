import { registry } from '../registry/Registry.js';

/**
 * MenuManager - Gestiona las pantallas de menú (principal, configuración, pausa).
 */
export class MenuManager {
  constructor() {
    // Pantallas
    this.mainMenu = document.getElementById('main-menu');
    this.gameSetup = document.getElementById('game-setup');
    this.loadingScreen = document.getElementById('loading-screen');
    this.gameContainer = document.getElementById('game-container');
    this.pauseMenu = document.getElementById('pause-menu');

    // Configuración seleccionada
    this.selectedMap = null;
    this.selectedCiv = null;
    this.selectedPlayerCount = 2;
    this.selectedMapSize = 240;

    // Parámetros del terreno (0-100)
    this.terrainParams = {
      elevation: 50,
      water: 40,
      forest: 50,
      minerals: 50,
      berries: 50,
    };

    // Callbacks
    this.onStartGame = null;
    this.onLoadGame = null;
    this.onResumeGame = null;
    this.onSaveGame = null;
    this.onLoadFromPause = null;
    this.onQuitToMenu = null;

    this._setupMainMenu();
    this._setupGameSetup();
    this._setupPauseMenu();
    this._setupTerrainParams();
  }

  // ── Main Menu ───────────────────────────────────────────

  _setupMainMenu() {
    const btnNew = document.getElementById('btn-new-game');
    const btnLoad = document.getElementById('btn-load-game');

    if (btnNew) {
      btnNew.addEventListener('click', () => {
        this._populateGameSetup();
        this.showScreen('game-setup');
      });
    }

    if (btnLoad) {
      btnLoad.addEventListener('click', () => {
        if (this.onLoadGame) this.onLoadGame();
      });
    }
  }

  // ── Game Setup ──────────────────────────────────────────

  _setupGameSetup() {
    const btnBack = document.getElementById('btn-back-to-menu');
    const btnStart = document.getElementById('btn-start-game');

    if (btnBack) {
      btnBack.addEventListener('click', () => {
        this.showScreen('main-menu');
      });
    }

    if (btnStart) {
      btnStart.addEventListener('click', () => {
        if (!this.selectedMap || !this.selectedCiv) {
          alert('Selecciona un mapa y una civilización');
          return;
        }
        if (this.onStartGame) {
          this.onStartGame({
            mapId: this.selectedMap,
            civilizationId: this.selectedCiv,
            playerCount: this.selectedPlayerCount,
            mapSize: this.selectedMapSize,
            terrainParams: { ...this.terrainParams },
          });
        }
      });
    }

    // Selector de tamaño de mapa
    const sizeBtns = document.querySelectorAll('.size-btn');
    sizeBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        sizeBtns.forEach(b => b.classList.remove('selected'));
        btn.classList.add('selected');
        this.selectedMapSize = parseInt(btn.dataset.size);
      });
    });

    // Selector de número de jugadores
    const countBtns = document.querySelectorAll('.count-btn');
    countBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        countBtns.forEach(b => b.classList.remove('selected'));
        btn.classList.add('selected');
        this.selectedPlayerCount = parseInt(btn.dataset.count);
      });
    });

    // Seleccionar 2 por defecto
    const defaultBtn = document.querySelector('.count-btn[data-count="2"]');
    if (defaultBtn) defaultBtn.classList.add('selected');
  }

  /**
   * Poblar la pantalla de setup con datos del Registry.
   */
  _populateGameSetup() {
    // Mapas
    const mapGrid = document.getElementById('map-selection');
    if (mapGrid) {
      mapGrid.innerHTML = '';
      const maps = registry.getAllMapTemplates();

      for (const map of maps) {
        const card = this._createCard(map.id, map.thumbnail, map.name, map.description);
        card.addEventListener('click', () => {
          mapGrid.querySelectorAll('.selection-card').forEach(c => c.classList.remove('selected'));
          card.classList.add('selected');
          this.selectedMap = map.id;
        });
        mapGrid.appendChild(card);
      }

      // Seleccionar el primero
      if (maps.length > 0) {
        mapGrid.children[0]?.classList.add('selected');
        this.selectedMap = maps[0].id;
      }
    }

    // Civilizaciones
    const civGrid = document.getElementById('civ-selection');
    if (civGrid) {
      civGrid.innerHTML = '';
      const civs = registry.getAllCivilizations();

      for (const civ of civs) {
        const card = this._createCard(civ.id, civ.emblem, civ.name, civ.description);
        // Añadir color de civilización
        card.style.borderLeft = `4px solid ${civ.color}`;

        card.addEventListener('click', () => {
          civGrid.querySelectorAll('.selection-card').forEach(c => c.classList.remove('selected'));
          card.classList.add('selected');
          this.selectedCiv = civ.id;
        });
        civGrid.appendChild(card);
      }

      // Seleccionar el primero
      if (civs.length > 0) {
        civGrid.children[0]?.classList.add('selected');
        this.selectedCiv = civs[0].id;
      }
    }
  }

  _createCard(id, icon, title, description) {
    const card = document.createElement('div');
    card.className = 'selection-card';
    card.dataset.id = id;

    card.innerHTML = `
      <div class="card-icon">${icon}</div>
      <div class="card-title">${title}</div>
      <div class="card-desc">${description}</div>
    `;

    return card;
  }

  // ── Parámetros del terreno ───────────────────────────────

  _setupTerrainParams() {
    const paramMap = {
      'param-elevation': 'elevation',
      'param-water': 'water',
      'param-forest': 'forest',
      'param-minerals': 'minerals',
      'param-berries': 'berries',
    };

    for (const [inputId, key] of Object.entries(paramMap)) {
      const input = document.getElementById(inputId);
      const valueEl = document.querySelector(`.param-value[data-for="${inputId}"]`);
      if (input) {
        input.addEventListener('input', () => {
          this.terrainParams[key] = parseInt(input.value);
          if (valueEl) valueEl.textContent = input.value + '%';
        });
      }
    }
  }

  // ── Pause Menu ──────────────────────────────────────────

  _setupPauseMenu() {
    const btnResume = document.getElementById('btn-resume');
    const btnSave = document.getElementById('btn-save');
    const btnLoad = document.getElementById('btn-load');
    const btnQuit = document.getElementById('btn-quit');

    if (btnResume) {
      btnResume.addEventListener('click', () => {
        if (this.onResumeGame) this.onResumeGame();
      });
    }

    if (btnSave) {
      btnSave.addEventListener('click', () => {
        if (this.onSaveGame) this.onSaveGame();
      });
    }

    if (btnLoad) {
      btnLoad.addEventListener('click', () => {
        if (this.onLoadFromPause) this.onLoadFromPause();
      });
    }

    if (btnQuit) {
      btnQuit.addEventListener('click', () => {
        if (this.onQuitToMenu) this.onQuitToMenu();
      });
    }
  }

  // ── Pantalla de carga ───────────────────────────────────

  /**
   * Actualizar progreso de carga.
   * @param {number} progress - 0 a 1
   * @param {string} text - Texto descriptivo
   */
  updateLoadingProgress(progress, text) {
    const fill = document.querySelector('.progress-fill');
    const textEl = document.getElementById('loading-text');
    if (fill) fill.style.width = (progress * 100) + '%';
    if (textEl) textEl.textContent = text;
  }

  // ── Navegación ──────────────────────────────────────────

  /**
   * Mostrar una pantalla específica.
   * @param {string} screenId - ID de la pantalla sin #
   */
  showScreen(screenId) {
    document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
    const screen = document.getElementById(screenId);
    if (screen) screen.classList.add('active');
  }

  /**
   * Mostrar menú de pausa (overlay sobre el juego).
   */
  showPauseMenu() {
    if (this.pauseMenu) this.pauseMenu.classList.add('active');
  }

  /**
   * Ocultar menú de pausa.
   */
  hidePauseMenu() {
    if (this.pauseMenu) this.pauseMenu.classList.remove('active');
  }

  /**
   * Comprobar si el menú de pausa está visible.
   */
  isPauseMenuVisible() {
    return this.pauseMenu?.classList.contains('active') || false;
  }
}
