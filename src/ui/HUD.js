import { eventBus } from '../engine/EventBus.js';
import { registry } from '../registry/Registry.js';
import { BuildingState } from '../game/Building.js';

/**
 * HUD - Interfaz de juego: barra de recursos, panel de selección y comandos.
 */
export class HUD {
  constructor() {
    // Elementos del DOM
    this.resFood = document.getElementById('res-food');
    this.resWood = document.getElementById('res-wood');
    this.resGold = document.getElementById('res-gold');
    this.resStone = document.getElementById('res-stone');
    this.resPop = document.getElementById('res-pop');
    this.gameTimeEl = document.getElementById('game-time');
    this.selectedInfo = document.getElementById('selected-info');
    this.commandButtons = document.getElementById('command-buttons');

    /** @type {Object} Referencia al jugador humano */
    this.player = null;

    /** @type {Array} Entidades seleccionadas */
    this.selectedEntities = [];

    /** @type {Object} EntityManager reference */
    this.entityManager = null;

    /** @type {Object} InputManager reference */
    this.inputManager = null;

    /** @type {HTMLElement} Tooltip element */
    this.tooltip = null;

    /** Track last queue length to detect changes */
    this._lastQueueSnapshot = '';

    /** Currently hovered tooltip button (for delegation) */
    this._currentTipBtn = null;

    this._setupEventListeners();
  }

  _setupEventListeners() {
    eventBus.on('resources:changed', () => {
      this.updateResources();
    });

    eventBus.on('selection:changed', (data) => {
      this._onSelectionChanged(data.selectedIds);
    });

    eventBus.on('ui:message', (data) => {
      this._showMessage(data.text);
    });
  }

  /**
   * Inicializar con referencias del juego.
   */
  init(player, entityManager, inputManager) {
    this.player = player;
    this.entityManager = entityManager;
    this.inputManager = inputManager;
    this.updateResources();
    this._createTooltip();
    this._setupResourceTooltips();
    this._setupTooltipDelegation();
  }

  /**
   * Actualizar barra de recursos.
   */
  updateResources() {
    if (!this.player) return;
    const r = this.player.resources;
    if (this.resFood) this.resFood.textContent = Math.floor(r.food || 0);
    if (this.resWood) this.resWood.textContent = Math.floor(r.wood || 0);
    if (this.resGold) this.resGold.textContent = Math.floor(r.gold || 0);
    if (this.resStone) this.resStone.textContent = Math.floor(r.stone || 0);
    if (this.resPop) this.resPop.textContent = `${this.player.population}/${this.player.maxPopulation}`;
  }

  /**
   * Actualizar tiempo de juego.
   * @param {number} seconds
   */
  updateGameTime(seconds) {
    if (!this.gameTimeEl) return;
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    this.gameTimeEl.textContent = `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  }

  /**
   * Callback cuando cambia la selección.
   */
  _onSelectionChanged(selectedIds) {
    this.selectedEntities = [];
    if (!this.entityManager) return;

    for (const id of selectedIds) {
      const entity = this.entityManager.getEntity(id);
      if (entity && entity.alive) {
        this.selectedEntities.push(entity);
      }
    }

    this._updateSelectionPanel();
    this._updateCommandPanel();
  }

  /**
   * Actualizar panel de información de selección.
   */
  _updateSelectionPanel() {
    if (!this.selectedInfo) return;
    this.selectedInfo.innerHTML = '';

    if (this.selectedEntities.length === 0) {
      return;
    }

    if (this.selectedEntities.length === 1) {
      this._showSingleEntityInfo(this.selectedEntities[0]);
    } else {
      this._showMultiEntityInfo(this.selectedEntities);
    }
  }

  _showSingleEntityInfo(entity) {
    const div = document.createElement('div');
    div.className = 'single-entity-info';

    // Icon
    const icon = document.createElement('div');
    icon.className = 'entity-icon';
    icon.textContent = this._getEntityEmoji(entity);
    div.appendChild(icon);

    // Details container
    const details = document.createElement('div');
    details.className = 'entity-details';

    // Name
    const name = document.createElement('div');
    name.className = 'entity-name';
    name.textContent = entity.config.name || entity.typeId;
    details.appendChild(name);

    // Health bar (compact row: bar + text)
    const healthRow = document.createElement('div');
    healthRow.className = 'entity-health-row';
    const healthBarContainer = document.createElement('div');
    healthBarContainer.className = 'entity-health-bar';
    const healthFill = document.createElement('div');
    healthFill.className = 'entity-health-fill';
    healthFill.setAttribute('data-dynamic', 'health-bar');
    const healthPct = entity.health / entity.maxHealth * 100;
    healthFill.style.width = healthPct + '%';
    healthFill.style.background = healthPct > 60 ? 'var(--success)' : healthPct > 30 ? '#f0c040' : 'var(--danger)';
    healthBarContainer.appendChild(healthFill);
    healthRow.appendChild(healthBarContainer);
    const healthText = document.createElement('span');
    healthText.className = 'entity-health-text';
    healthText.setAttribute('data-dynamic', 'health-text');
    healthText.textContent = `${Math.ceil(entity.health)}/${entity.maxHealth}`;
    healthRow.appendChild(healthText);
    this._attachTooltip(healthRow, () => `Vida: ${Math.ceil(entity.health)} de ${entity.maxHealth}`);
    details.appendChild(healthRow);

    // Stats grid
    const stats = document.createElement('div');
    stats.className = 'entity-stats';

    if (entity.attack) {
      const el = document.createElement('span');
      el.textContent = `⚔️ ${entity.attack}`;
      this._attachTooltip(el, `Daño de ataque: ${entity.attack}\nVelocidad: cada ${entity.attackSpeed || entity.config.attackSpeed}s`);
      stats.appendChild(el);
    }
    if (entity.config.armor) {
      const el = document.createElement('span');
      el.textContent = `🛡️ ${entity.config.armor}`;
      this._attachTooltip(el, `Armadura: reduce ${entity.config.armor} de daño recibido`);
      stats.appendChild(el);
    }
    if (entity.speed) {
      const el = document.createElement('span');
      el.textContent = `👟 ${entity.speed}`;
      this._attachTooltip(el, `Velocidad de movimiento: ${entity.speed} u/s`);
      stats.appendChild(el);
    }
    if (entity.attackRange && entity.attackRange > 2) {
      const el = document.createElement('span');
      el.textContent = `🎯 ${entity.attackRange}`;
      this._attachTooltip(el, `Rango de ataque: ${entity.attackRange} unidades`);
      stats.appendChild(el);
    }
    if (entity.config.lineOfSight) {
      const el = document.createElement('span');
      el.textContent = `👁️ ${entity.config.lineOfSight}`;
      this._attachTooltip(el, `Línea de visión: ${entity.config.lineOfSight}`);
      stats.appendChild(el);
    }

    // Recursos transportados
    if (entity.carrying) {
      const resIcon = { food: '🌾', wood: '🪵', gold: '🪙', stone: '🪨' };
      const el = document.createElement('span');
      el.setAttribute('data-dynamic', 'carrying');
      if (entity.carrying.amount > 0) {
        el.textContent = `${resIcon[entity.carrying.type] || '📦'} ${Math.floor(entity.carrying.amount)}`;
      } else {
        el.style.display = 'none';
      }
      const resNames = { food: 'Comida', wood: 'Madera', gold: 'Oro', stone: 'Piedra' };
      this._attachTooltip(el, () => `Transportando ${resNames[entity.carrying.type] || ''}: ${Math.floor(entity.carrying.amount)}/${entity.carryCapacity}`);
      stats.appendChild(el);
    }

    // Estado
    if (entity.state) {
      const stateNames = {
        idle: 'En espera', moving: 'Moviendo', gathering: 'Recolectando',
        returning: 'Volviendo', attacking: 'Atacando', building: 'Construyendo',
      };
      const el = document.createElement('span');
      el.setAttribute('data-dynamic', 'state');
      el.textContent = `📋 ${stateNames[entity.state] || entity.state}`;
      stats.appendChild(el);
    }

    details.appendChild(stats);

    // Building construction progress
    if (entity.entityType === 'building' && entity.buildingState === 'constructing') {
      const constructDiv = document.createElement('div');
      constructDiv.className = 'construction-progress';
      constructDiv.setAttribute('data-dynamic', 'construction-container');

      const label = document.createElement('div');
      label.className = 'construction-label';
      label.textContent = '🔨 Construyendo...';
      constructDiv.appendChild(label);

      const barContainer = document.createElement('div');
      barContainer.className = 'production-bar-container';
      const bar = document.createElement('div');
      bar.className = 'production-bar-fill';
      bar.setAttribute('data-dynamic', 'construction-bar');
      bar.style.width = (entity.constructionProgress * 100) + '%';
      barContainer.appendChild(bar);

      const pctText = document.createElement('span');
      pctText.className = 'production-bar-text';
      pctText.setAttribute('data-dynamic', 'construction-text');
      pctText.textContent = Math.floor(entity.constructionProgress * 100) + '%';
      barContainer.appendChild(pctText);

      constructDiv.appendChild(barContainer);
      details.appendChild(constructDiv);
    }

    // Training queue (buildings)
    if (entity.trainQueue && entity.trainQueue.length > 0) {
      this._buildTrainQueueUI(entity, details);
    }

    // Building info (complete building properties)
    if (entity.entityType === 'building' && entity.buildingState === 'complete') {
      const infoDiv = document.createElement('div');
      infoDiv.className = 'building-info';

      if (entity.providesPopulation > 0) {
        const el = document.createElement('span');
        el.textContent = `👥 +${entity.providesPopulation} pob.`;
        this._attachTooltip(el, `Aumenta la población máxima en ${entity.providesPopulation}`);
        infoDiv.appendChild(el);
      }
      if (entity.isDropOff) {
        const el = document.createElement('span');
        const ri = entity.dropOffResources.map(r => this._getResIcon(r)).join('');
        el.textContent = `📥 ${ri}`;
        this._attachTooltip(el, `Punto de entrega de: ${entity.dropOffResources.join(', ')}`);
        infoDiv.appendChild(el);
      }
      if (entity.isResourceSource) {
        const el = document.createElement('span');
        el.setAttribute('data-dynamic', 'resource-amount');
        el.textContent = `${this._getResIcon(entity.resourceType)} ${Math.floor(entity.resourceAmount)}`;
        this._attachTooltip(el, () => `Recurso disponible: ${Math.floor(entity.resourceAmount)}`);
        infoDiv.appendChild(el);
      }
      if (infoDiv.children.length > 0) details.appendChild(infoDiv);
    }

    // Resource entity info
    if (entity.entityType === 'resource') {
      const resDiv = document.createElement('div');
      resDiv.className = 'resource-info';
      const resNames = { food: 'Comida', wood: 'Madera', gold: 'Oro', stone: 'Piedra' };
      const resName = document.createElement('span');
      resName.textContent = `${this._getResIcon(entity.resourceType)} ${resNames[entity.resourceType] || entity.resourceType}`;
      resDiv.appendChild(resName);

      const resAmount = document.createElement('span');
      resAmount.setAttribute('data-dynamic', 'res-entity-amount');
      resAmount.textContent = `📦 ${Math.floor(entity.amount)}/${entity.maxAmount}`;
      this._attachTooltip(resAmount, () => `Cantidad restante: ${Math.floor(entity.amount)} de ${entity.maxAmount}`);
      resDiv.appendChild(resAmount);
      details.appendChild(resDiv);
    }

    div.appendChild(details);
    this.selectedInfo.appendChild(div);
  }

  /**
   * Build the training queue UI section.
   */
  _buildTrainQueueUI(entity, container) {
    const queueContainer = document.createElement('div');
    queueContainer.className = 'train-queue-container';
    queueContainer.setAttribute('data-dynamic', 'queue-container');

    // Current training item with large progress bar
    const current = entity.trainQueue[0];
    const progress = 1 - (current.timeLeft / current.totalTime);

    const currentDiv = document.createElement('div');
    currentDiv.className = 'train-current';

    const currentIcon = document.createElement('span');
    currentIcon.className = 'train-current-icon';
    currentIcon.textContent = this._getUnitEmoji(current.typeId);
    currentDiv.appendChild(currentIcon);

    const currentName = document.createElement('span');
    currentName.className = 'train-current-name';
    const unitCfg = registry.getUnitType(current.typeId);
    currentName.textContent = unitCfg ? unitCfg.name : current.typeId;
    currentDiv.appendChild(currentName);

    const barContainer = document.createElement('div');
    barContainer.className = 'production-bar-container';
    const bar = document.createElement('div');
    bar.className = 'production-bar-fill';
    bar.setAttribute('data-dynamic', 'train-bar');
    bar.style.width = (progress * 100) + '%';
    barContainer.appendChild(bar);

    const timeText = document.createElement('span');
    timeText.className = 'production-bar-text';
    timeText.setAttribute('data-dynamic', 'train-text');
    timeText.textContent = `${Math.ceil(current.timeLeft)}s`;
    barContainer.appendChild(timeText);

    currentDiv.appendChild(barContainer);
    queueContainer.appendChild(currentDiv);

    // Remaining queue items
    if (entity.trainQueue.length > 1) {
      const queueDiv = document.createElement('div');
      queueDiv.className = 'train-queue';
      queueDiv.setAttribute('data-dynamic', 'queue-items');

      for (let i = 1; i < entity.trainQueue.length; i++) {
        const item = entity.trainQueue[i];
        const qItem = document.createElement('div');
        qItem.className = 'train-queue-item';
        qItem.textContent = this._getUnitEmoji(item.typeId);
        const qUnitCfg = registry.getUnitType(item.typeId);
        this._attachTooltip(qItem, qUnitCfg ? `${qUnitCfg.name} (en cola)` : item.typeId);
        queueDiv.appendChild(qItem);
      }
      queueContainer.appendChild(queueDiv);
    }

    container.appendChild(queueContainer);
  }

  _showMultiEntityInfo(entities) {
    for (const entity of entities) {
      const portrait = document.createElement('div');
      portrait.className = 'entity-portrait';
      portrait.textContent = this._getEntityEmoji(entity);

      const healthBar = document.createElement('div');
      healthBar.className = 'health-mini';
      const healthFill = document.createElement('div');
      healthFill.className = 'health-mini-fill';
      healthFill.style.width = (entity.health / entity.maxHealth * 100) + '%';
      healthBar.appendChild(healthFill);
      portrait.appendChild(healthBar);

      // Tooltip for each portrait
      this._attachTooltip(portrait, () => {
        const entityName = entity.config.name || entity.typeId;
        return `<div class="tip-title">${entityName}</div><div>❤️ ${Math.ceil(entity.health)}/${entity.maxHealth}</div>${entity.state ? `<div>📋 ${entity.state}</div>` : ''}`;
      });

      portrait.addEventListener('click', () => {
        eventBus.emit('selection:changed', { selectedIds: [entity.id] });
      });

      this.selectedInfo.appendChild(portrait);
    }
  }

  /**
   * Actualizar panel de comandos.
   */
  _updateCommandPanel() {
    if (!this.commandButtons) return;
    this.commandButtons.innerHTML = '';
    // Clear delegated tooltip state when panel is rebuilt
    this._currentTipBtn = null;
    if (this.tooltip) this.tooltip.style.display = 'none';

    if (this.selectedEntities.length === 0) return;

    const entity = this.selectedEntities[0];

    // Comandos de unidades
    if (entity.entityType === 'unit') {
      // Si es aldeano, mostrar edificios construibles con pestañas
      if (entity.canBuild) {
        const buildings = registry.getAllBuildingTypes().filter(b => !b.isStartingBuilding);

        const categories = {
          economic: { name: '🏠 Económ.', items: [] },
          military: { name: '⚔️ Militar', items: [] },
          defensive: { name: '🛡️ Defensa', items: [] },
        };

        for (const bConfig of buildings) {
          const cat = bConfig.category || 'economic';
          if (categories[cat]) {
            categories[cat].items.push(bConfig);
          } else {
            categories.economic.items.push(bConfig);
          }
        }

        // Filter out empty categories
        const activeCats = Object.entries(categories).filter(([, v]) => v.items.length > 0);

        // Tab bar
        const tabBar = document.createElement('div');
        tabBar.className = 'cmd-tabs';

        // Tab contents
        const tabContents = [];

        activeCats.forEach(([catKey, catData], idx) => {
          // Tab button
          const tab = document.createElement('button');
          tab.className = 'cmd-tab' + (idx === 0 ? ' active' : '');
          tab.textContent = catData.name;
          tab.addEventListener('mousedown', (e) => e.stopPropagation());
          tab.addEventListener('click', (e) => {
            e.stopPropagation();
            // Deactivate all tabs and content
            tabBar.querySelectorAll('.cmd-tab').forEach(t => t.classList.remove('active'));
            tabContents.forEach(tc => tc.classList.remove('active'));
            // Activate this one
            tab.classList.add('active');
            tabContents[idx].classList.add('active');
          });
          tabBar.appendChild(tab);

          // Tab content div
          const content = document.createElement('div');
          content.className = 'cmd-tab-content' + (idx === 0 ? ' active' : '');

          // Stop button only in first tab
          if (idx === 0) {
            this._addCommandTo(content, '⏹️', 'Detener', () => {
              for (const e of this.selectedEntities) {
                if (e.commandStop) e.commandStop();
              }
            }, false, '', 'Detener la acción actual de las unidades seleccionadas');
          }

          for (const bConfig of catData.items) {
            const canAfford = this.player.canAfford(bConfig.cost);
            const tooltipContent = this._buildBuildingTooltip(bConfig);

            this._addCommandTo(content, this._getEntityEmoji({ typeId: bConfig.id }), bConfig.name, () => {
              if (this.player.canAfford(bConfig.cost)) {
                this.inputManager.enterBuildMode(bConfig.id);
              }
            }, !canAfford, '', tooltipContent);
          }

          tabContents.push(content);
        });

        this.commandButtons.appendChild(tabBar);
        tabContents.forEach(tc => this.commandButtons.appendChild(tc));

      } else {
        // Non-builder unit: simple grid, no tabs
        const grid = document.createElement('div');
        grid.className = 'cmd-no-tabs';
        this._addCommandTo(grid, '⏹️', 'Detener', () => {
          for (const e of this.selectedEntities) {
            if (e.commandStop) e.commandStop();
          }
        }, false, '', 'Detener la acción actual de las unidades seleccionadas');
        this.commandButtons.appendChild(grid);
      }
    }

    // Comandos de edificios (entrenamiento)
    if (entity.entityType === 'building' && entity.buildingState === BuildingState.COMPLETE) {
      const trainable = entity.trains || [];
      const grid = document.createElement('div');
      grid.className = 'cmd-no-tabs';

      for (const unitTypeId of trainable) {
        const unitConfig = registry.getUnitType(unitTypeId);
        if (!unitConfig) continue;
        if (unitConfig.onlyCivs && !unitConfig.onlyCivs.includes(this.player.civilizationId)) continue;

        const canAfford = this.player.canAfford(unitConfig.cost);
        const hasPop = this.player.hasPopulationSpace(unitConfig.populationCost);
        const tooltipContent = this._buildUnitTooltip(unitConfig);

        this._addCommandTo(
          grid,
          this._getUnitEmoji(unitTypeId),
          unitConfig.name,
          () => {
            if (!this.player.canAfford(unitConfig.cost)) {
              this._showMessage('Recursos insuficientes');
              return;
            }
            if (!this.player.hasPopulationSpace(unitConfig.populationCost)) {
              this._showMessage('¡Necesitas más casas!');
              return;
            }
            if (entity.enqueueUnit(unitTypeId, unitConfig)) {
              this.player.spend(unitConfig.cost);
              eventBus.emit('resources:changed', { playerId: this.player.id });
              this._updateSelectionPanel();
            }
          },
          !canAfford || !hasPop,
          '',
          tooltipContent
        );
      }
      this.commandButtons.appendChild(grid);
    }
  }

  /**
   * Add a command button to a target container.
   */
  _addCommandTo(container, icon, label, onClick, disabled = false, costText = '', tooltipHtml = '') {
    const btn = document.createElement('button');
    btn.className = 'cmd-btn' + (disabled ? ' disabled' : '');

    const iconSpan = document.createElement('span');
    iconSpan.className = 'cmd-icon';
    iconSpan.textContent = icon;
    btn.appendChild(iconSpan);

    const labelSpan = document.createElement('span');
    labelSpan.className = 'cmd-label';
    labelSpan.textContent = label;
    btn.appendChild(labelSpan);

    btn.addEventListener('mousedown', (e) => e.stopPropagation());
    btn.addEventListener('mouseup', (e) => e.stopPropagation());

    if (!disabled) {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        onClick();
      });
    }

    if (tooltipHtml) {
      btn.dataset.tip = '1';
      btn._tooltipContent = tooltipHtml;
    } else if (costText) {
      btn.title = costText;
    }

    container.appendChild(btn);
  }

  _showMessage(text) {
    // Mostrar mensaje temporal en pantalla
    const msg = document.createElement('div');
    msg.style.cssText = `
      position: fixed; top: 60px; left: 50%; transform: translateX(-50%);
      background: rgba(239, 68, 68, 0.9); color: white; padding: 0.5rem 1.5rem;
      border-radius: 6px; font-weight: 600; z-index: 200; font-size: 0.9rem;
    `;
    msg.textContent = text;
    document.body.appendChild(msg);
    setTimeout(() => msg.remove(), 2000);
  }

  _getEntityEmoji(entity) {
    const map = {
      villager: '👷', warrior: '⚔️', archer: '🏹', horseman: '🐴',
      centurion: '🗡️', berserker: '🪓', cataphract: '🏇',
      townCenter: '🏛️', house: '🏠', barracks: '⚔️', stable: '🐎',
      farm: '🌾', lumberCamp: '🪵', miningCamp: '⛏️', tower: '🗼',
    };
    return map[entity.typeId] || '❓';
  }

  _getUnitEmoji(typeId) {
    const map = {
      villager: '👷', warrior: '⚔️', archer: '🏹', horseman: '🐴',
      centurion: '🗡️', berserker: '🪓', cataphract: '🏇',
    };
    return map[typeId] || '❓';
  }

  _getResIcon(type) {
    const map = { food: '🌾', wood: '🪵', gold: '🪙', stone: '🪨' };
    return map[type] || '📦';
  }

  // ── Tooltip System ──────────────────────────────────────
  /**
   * Event delegation for command-button tooltips.
   * Survives DOM rebuilds unlike per-element mouseenter/mouseleave.
   */
  _setupTooltipDelegation() {
    if (!this.commandButtons) return;

    this.commandButtons.addEventListener('mouseover', (e) => {
      const btn = e.target.closest('[data-tip]');
      if (!btn || !this.tooltip) {
        // Moved to non-tooltip area inside panel
        if (this._currentTipBtn) {
          this._currentTipBtn = null;
          this.tooltip.style.display = 'none';
        }
        return;
      }
      if (btn === this._currentTipBtn) return; // same button, nothing to do
      this._currentTipBtn = btn;
      this.tooltip.innerHTML = btn._tooltipContent || '';
      this.tooltip.style.display = 'block';
      this._positionTooltip(e.clientX, e.clientY);
    });

    this.commandButtons.addEventListener('mousemove', (e) => {
      if (this._currentTipBtn && this.tooltip && this.tooltip.style.display !== 'none') {
        this._positionTooltip(e.clientX, e.clientY);
      }
    });

    this.commandButtons.addEventListener('mouseleave', () => {
      this._currentTipBtn = null;
      if (this.tooltip) this.tooltip.style.display = 'none';
    });
  }
  _createTooltip() {
    if (this.tooltip) return; // already created
    this.tooltip = document.createElement('div');
    this.tooltip.className = 'game-tooltip';
    this.tooltip.style.display = 'none';
    document.body.appendChild(this.tooltip);
  }

  _attachTooltip(element, content) {
    // Tag for pointer-lock frame-based tooltip detection
    element.dataset.tip = '1';
    element._tooltipContent = content;

    element.addEventListener('mouseenter', (e) => {
      if (!this.tooltip) return;
      const html = typeof content === 'function' ? content() : content;
      this.tooltip.innerHTML = html;
      this.tooltip.style.display = 'block';
      this._positionTooltip(e.clientX, e.clientY);
    });
    element.addEventListener('mousemove', (e) => {
      if (!this.tooltip) return;
      this._positionTooltip(e.clientX, e.clientY);
    });
    element.addEventListener('mouseleave', () => {
      if (!this.tooltip) return;
      this.tooltip.style.display = 'none';
    });
  }

  _positionTooltip(x, y) {
    if (!this.tooltip) return;
    this.tooltip.style.left = (x + 14) + 'px';
    this.tooltip.style.top = (y - 10) + 'px';
    requestAnimationFrame(() => {
      if (!this.tooltip || this.tooltip.style.display === 'none') return;
      const rect = this.tooltip.getBoundingClientRect();
      if (rect.right > window.innerWidth - 8) {
        this.tooltip.style.left = (x - rect.width - 14) + 'px';
      }
      if (rect.bottom > window.innerHeight - 8) {
        this.tooltip.style.top = (y - rect.height - 10) + 'px';
      }
    });
  }

  _buildBuildingTooltip(config) {
    const costHtml = Object.entries(config.cost)
      .map(([r, a]) => `<span class="tip-cost-item">${this._getResIcon(r)} ${a}</span>`)
      .join('');

    let statsHtml = '';
    if (config.maxHealth) statsHtml += `<div>❤️ Vida: ${config.maxHealth}</div>`;
    if (config.attack) statsHtml += `<div>⚔️ Ataque: ${config.attack} (rango: ${config.attackRange})</div>`;
    if (config.armor) statsHtml += `<div>🛡️ Armadura: ${config.armor}</div>`;
    if (config.providesPopulation) statsHtml += `<div>👥 Población: +${config.providesPopulation}</div>`;
    if (config.isDropOff) statsHtml += `<div>📥 Entrega: ${config.dropOffResources.join(', ')}</div>`;
    if (config.isResourceSource) statsHtml += `<div>${this._getResIcon(config.resourceType)} Produce: ${config.resourceType}</div>`;

    return `
      <div class="tip-title">${config.name}</div>
      <div class="tip-cost">${costHtml}</div>
      <div class="tip-stats">${statsHtml}</div>
      <div class="tip-time">⏱️ Construcción: ${config.buildTime}s</div>
    `;
  }

  _buildUnitTooltip(config) {
    const costHtml = Object.entries(config.cost)
      .map(([r, a]) => `<span class="tip-cost-item">${this._getResIcon(r)} ${a}</span>`)
      .join('');

    let statsHtml = '';
    statsHtml += `<div>❤️ Vida: ${config.maxHealth}</div>`;
    statsHtml += `<div>⚔️ Ataque: ${config.attack}</div>`;
    if (config.armor) statsHtml += `<div>🛡️ Armadura: ${config.armor}</div>`;
    statsHtml += `<div>👟 Velocidad: ${config.speed}</div>`;
    if (config.attackRange > 2) statsHtml += `<div>🎯 Rango: ${config.attackRange}</div>`;
    if (config.canGather) statsHtml += `<div>⛏️ Puede recolectar</div>`;
    if (config.canBuild) statsHtml += `<div>🔨 Puede construir</div>`;
    statsHtml += `<div>👥 Población: ${config.populationCost}</div>`;

    return `
      <div class="tip-title">${config.name}</div>
      <div class="tip-cost">${costHtml}</div>
      <div class="tip-stats">${statsHtml}</div>
      <div class="tip-time">⏱️ Entrenamiento: ${config.trainTime}s</div>
    `;
  }

  _setupResourceTooltips() {
    const descriptions = {
      food: { name: 'Comida', desc: 'Necesaria para entrenar unidades' },
      wood: { name: 'Madera', desc: 'Usada para construir edificios y algunas unidades' },
      gold: { name: 'Oro', desc: 'Recurso valioso para unidades avanzadas' },
      stone: { name: 'Piedra', desc: 'Necesaria para torres y el Centro Urbano' },
      pop: { name: 'Población', desc: 'Unidades actuales / máximo. Construye casas para aumentar' },
    };

    const mapping = [
      ['res-food', 'food'], ['res-wood', 'wood'], ['res-gold', 'gold'],
      ['res-stone', 'stone'], ['res-pop', 'pop'],
    ];

    for (const [id, type] of mapping) {
      const el = document.getElementById(id);
      if (el) {
        const parent = el.closest('.resource');
        if (parent) {
          const info = descriptions[type];
          this._attachTooltip(parent, `<div class="tip-title">${info.name}</div><div class="tip-desc">${info.desc}</div>`);
        }
      }
    }
  }

  // ── Real-time dynamic refresh ───────────────────────────

  _refreshDynamicData() {
    if (!this.selectedInfo || this.selectedEntities.length === 0) return;

    // Remove dead entities from selection
    this.selectedEntities = this.selectedEntities.filter(e => e.alive);
    if (this.selectedEntities.length === 0) {
      this._updateSelectionPanel();
      return;
    }

    if (this.selectedEntities.length === 1) {
      const entity = this.selectedEntities[0];

      // Health bar
      const healthBar = this.selectedInfo.querySelector('[data-dynamic="health-bar"]');
      const healthText = this.selectedInfo.querySelector('[data-dynamic="health-text"]');
      if (healthBar && healthText) {
        const pct = entity.health / entity.maxHealth * 100;
        healthBar.style.width = pct + '%';
        healthBar.style.background = pct > 60 ? 'var(--success)' : pct > 30 ? '#f0c040' : 'var(--danger)';
        healthText.textContent = `${Math.ceil(entity.health)}/${entity.maxHealth}`;
      }

      // Carrying resources
      const carryEl = this.selectedInfo.querySelector('[data-dynamic="carrying"]');
      if (carryEl && entity.carrying) {
        if (entity.carrying.amount > 0) {
          const resIcon = { food: '🌾', wood: '🪵', gold: '🪙', stone: '🪨' };
          carryEl.textContent = `${resIcon[entity.carrying.type] || '📦'} ${Math.floor(entity.carrying.amount)}`;
          carryEl.style.display = '';
        } else {
          carryEl.style.display = 'none';
        }
      }

      // State
      const stateEl = this.selectedInfo.querySelector('[data-dynamic="state"]');
      if (stateEl && entity.state) {
        const stateNames = {
          idle: 'En espera', moving: 'Moviendo', gathering: 'Recolectando',
          returning: 'Volviendo', attacking: 'Atacando', building: 'Construyendo',
        };
        stateEl.textContent = `📋 ${stateNames[entity.state] || entity.state}`;
      }

      // Construction progress
      const constructBar = this.selectedInfo.querySelector('[data-dynamic="construction-bar"]');
      const constructText = this.selectedInfo.querySelector('[data-dynamic="construction-text"]');
      if (constructBar && constructText && entity.buildingState === 'constructing') {
        constructBar.style.width = (entity.constructionProgress * 100) + '%';
        constructText.textContent = Math.floor(entity.constructionProgress * 100) + '%';
      }

      // Building just completed → full rebuild
      const constructContainer = this.selectedInfo.querySelector('[data-dynamic="construction-container"]');
      if (constructContainer && entity.buildingState === 'complete') {
        this._updateSelectionPanel();
        this._updateCommandPanel();
        return;
      }

      // Training queue
      this._refreshTrainingQueue(entity);

      // Resource entity amount
      const resAmount = this.selectedInfo.querySelector('[data-dynamic="res-entity-amount"]');
      if (resAmount && entity.amount !== undefined) {
        resAmount.textContent = `📦 ${Math.floor(entity.amount)}/${entity.maxAmount}`;
      }

      // Building resource (farms)
      const bResAmount = this.selectedInfo.querySelector('[data-dynamic="resource-amount"]');
      if (bResAmount && entity.resourceAmount !== undefined) {
        bResAmount.textContent = `${this._getResIcon(entity.resourceType)} ${Math.floor(entity.resourceAmount)}`;
      }
    } else {
      // Multi-select: update health bars
      const portraits = this.selectedInfo.querySelectorAll('.entity-portrait');
      portraits.forEach((portrait, i) => {
        if (i < this.selectedEntities.length) {
          const entity = this.selectedEntities[i];
          const fill = portrait.querySelector('.health-mini-fill');
          if (fill) {
            fill.style.width = (entity.health / entity.maxHealth * 100) + '%';
          }
        }
      });
    }
  }

  _refreshTrainingQueue(entity) {
    const queueContainer = this.selectedInfo.querySelector('[data-dynamic="queue-container"]');

    // Build a simple snapshot to detect structural changes
    const snapshot = entity.trainQueue ? entity.trainQueue.map(q => q.typeId).join(',') : '';

    if (entity.trainQueue && entity.trainQueue.length > 0) {
      if (!queueContainer || snapshot !== this._lastQueueSnapshot) {
        // Queue structure changed, rebuild panel
        this._lastQueueSnapshot = snapshot;
        this._updateSelectionPanel();
        return;
      }

      // Update progress bar of current item
      const trainBar = this.selectedInfo.querySelector('[data-dynamic="train-bar"]');
      const trainText = this.selectedInfo.querySelector('[data-dynamic="train-text"]');
      if (trainBar && trainText) {
        const current = entity.trainQueue[0];
        const progress = 1 - (current.timeLeft / current.totalTime);
        trainBar.style.width = (progress * 100) + '%';
        trainText.textContent = `${Math.ceil(current.timeLeft)}s`;
      }
    } else if (queueContainer) {
      // Queue emptied → rebuild
      this._lastQueueSnapshot = '';
      this._updateSelectionPanel();
    }
  }

  /**
   * Actualización periódica del HUD (llamada cada frame).
   */
  update(deltaTime) {
    this._refreshDynamicData();
    this._updatePointerLockTooltip();
  }

  /**
   * During pointer lock, native mouse events don't fire on DOM elements.
   * Poll each frame to detect [data-tip] elements under the virtual cursor.
   */
  _updatePointerLockTooltip() {
    if (!this.inputManager || !this.inputManager.pointerLocked || !this.tooltip) return;

    const x = this.inputManager.mouse.x;
    const y = this.inputManager.mouse.y;
    const el = document.elementFromPoint(x, y);
    const btn = el ? el.closest('[data-tip]') : null;

    if (btn !== this._currentTipBtn) {
      if (btn && btn._tooltipContent) {
        this._currentTipBtn = btn;
        const html = typeof btn._tooltipContent === 'function' ? btn._tooltipContent() : btn._tooltipContent;
        this.tooltip.innerHTML = html;
        this.tooltip.style.display = 'block';
        this._positionTooltip(x, y);
      } else {
        this._currentTipBtn = null;
        this.tooltip.style.display = 'none';
      }
    } else if (btn) {
      // Same button, just update position
      this._positionTooltip(x, y);
    }
  }
}
