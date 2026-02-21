import { registry } from '../registry/Registry.js';
import { eventBus } from '../engine/EventBus.js';

/**
 * SimpleAI - IA básica basada en reglas para jugadores controlados por el ordenador.
 * 
 * Comportamiento:
 * 1. Entrenar aldeanos hasta un límite
 * 2. Enviar aldeanos a recolectar
 * 3. Construir casas cuando se necesite población
 * 4. Construir cuartel
 * 5. Entrenar unidades militares
 * 6. Atacar con grupos de unidades
 * 
 * Para mejorar la IA: extender esta clase o crear una nueva implementación.
 */
export class SimpleAI {
  /**
   * @param {number} playerId
   * @param {Object} entityManager
   * @param {Object} pathfinding
   */
  constructor(playerId, entityManager, pathfinding) {
    this.playerId = playerId;
    this.entityManager = entityManager;
    this.pathfinding = pathfinding;

    // Temporizadores
    this.decisionTimer = 0;
    this.decisionInterval = 3; // Decidir cada 3 segundos
    this.attackTimer = 0;
    this.attackInterval = 120; // Primer ataque a los 2 minutos

    // Configuración
    this.maxVillagers = 15;
    this.maxMilitary = 20;
    this.attackGroupSize = 5;

    // Estado
    this.hasBarracks = false;
    this.hasStable = false;
    this.attacksSent = 0;
  }

  /**
   * Actualizar la IA.
   * @param {number} deltaTime
   * @param {Object} player - Datos del jugador
   */
  update(deltaTime, player) {
    if (!player || !player.alive) return;

    this.decisionTimer += deltaTime;
    this.attackTimer += deltaTime;

    if (this.decisionTimer < this.decisionInterval) return;
    this.decisionTimer = 0;

    const units = this.entityManager.getPlayerUnits(this.playerId);
    const buildings = this.entityManager.getPlayerBuildings(this.playerId);

    const villagers = units.filter(u => u.typeId === 'villager');
    const military = units.filter(u => u.config.category === 'military');

    const townCenter = buildings.find(b => b.typeId === 'townCenter');
    if (!townCenter) return; // Sin TC, no hacer nada

    // 1. Entrenar aldeanos
    if (villagers.length < this.maxVillagers && player.canAfford({ food: 50 })) {
      if (player.hasPopulationSpace() && townCenter.trainQueue.length < 3) {
        const unitConfig = registry.getUnitType('villager');
        if (player.spend(unitConfig.cost)) {
          townCenter.enqueueUnit('villager', unitConfig);
        }
      } else if (!player.hasPopulationSpace()) {
        // Construir casa
        this._tryBuildHouse(player, villagers);
      }
    }

    // 2. Enviar aldeanos ociosos a recolectar
    this._assignIdleVillagers(villagers);

    // 3. Construir cuartel
    if (!this.hasBarracks && villagers.length >= 5 && player.canAfford({ wood: 175 })) {
      this.hasBarracks = this._tryBuild('barracks', player, villagers);
    }

    // 4. Entrenar unidades militares
    const barracks = buildings.find(b => b.typeId === 'barracks' && b.buildingState === 'complete');
    if (barracks && military.length < this.maxMilitary) {
      if (player.canAfford({ food: 60, gold: 20 }) && barracks.trainQueue.length < 3) {
        const unitConfig = registry.getUnitType('warrior');
        if (player.spend(unitConfig.cost)) {
          barracks.enqueueUnit('warrior', unitConfig);
        }
      }
    }

    // 5. Atacar periódicamente
    if (this.attackTimer >= this.attackInterval && military.length >= this.attackGroupSize) {
      this._sendAttack(military);
      this.attackTimer = 0;
      this.attackInterval = Math.max(60, this.attackInterval - 10); // Ataques más frecuentes
    }
  }

  _assignIdleVillagers(villagers) {
    const idle = villagers.filter(v => v.state === 'idle');

    for (const villager of idle) {
      // Prioridad: comida > madera > oro > piedra
      const priorities = ['food', 'wood', 'gold', 'stone'];

      for (const resType of priorities) {
        const resource = this.entityManager.findNearestResource(
          villager.position, resType
        );
        if (resource) {
          const path = this.pathfinding.findPath(
            villager.position.x, villager.position.z,
            resource.position.x, resource.position.z
          );
          if (path) {
            villager.commandGather(resource, path);
            break;
          }
        }
      }
    }
  }

  _tryBuildHouse(player, villagers) {
    return this._tryBuild('house', player, villagers);
  }

  _tryBuild(buildingTypeId, player, villagers) {
    const config = registry.getBuildingType(buildingTypeId);
    if (!config || !player.canAfford(config.cost)) return false;

    // Encontrar aldeano disponible
    const builder = villagers.find(v => v.state === 'idle' || v.state === 'gathering');
    if (!builder) return false;

    // Encontrar posición cerca del TC
    const buildings = this.entityManager.getPlayerBuildings(this.playerId);
    const tc = buildings.find(b => b.typeId === 'townCenter');
    if (!tc) return false;

    const angle = Math.random() * Math.PI * 2;
    const dist = 8 + Math.random() * 10;
    const x = tc.position.x + Math.cos(angle) * dist;
    const z = tc.position.z + Math.sin(angle) * dist;

    if (player.spend(config.cost)) {
      // Crear edificio y enviar aldeano a construir
      eventBus.emit('ai:build', {
        buildingType: buildingTypeId,
        x: Math.round(x),
        z: Math.round(z),
        playerId: this.playerId,
        builder,
      });
      return true;
    }
    return false;
  }

  _sendAttack(military) {
    // Encontrar enemigos
    const enemyBuildings = this.entityManager.buildings.filter(
      b => b.playerId !== this.playerId && b.playerId !== -1 && b.alive
    );

    if (enemyBuildings.length === 0) return;

    // Atacar el edificio más cercano
    const target = enemyBuildings[0];
    const attackGroup = military.slice(0, this.attackGroupSize);

    for (const unit of attackGroup) {
      const path = this.pathfinding.findPath(
        unit.position.x, unit.position.z,
        target.position.x, target.position.z
      );
      unit.commandAttack(target, path);
    }

    this.attacksSent++;
  }
}
