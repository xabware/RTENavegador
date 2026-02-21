/**
 * Player - Representa un jugador en la partida.
 * Almacena recursos, población, civilización y configuración.
 */
export class Player {
  /**
   * @param {number} id - ID del jugador (0 = humano, 1+ = IA)
   * @param {Object} config
   * @param {string} config.name - Nombre del jugador
   * @param {string} config.civilizationId - ID de la civilización
   * @param {Object} config.civilization - Datos de la civilización
   * @param {string} config.color - Color del jugador
   * @param {boolean} config.isHuman - Si es jugador humano
   */
  constructor(id, config) {
    this.id = id;
    this.name = config.name || `Jugador ${id + 1}`;
    this.civilizationId = config.civilizationId;
    this.civilization = config.civilization;
    this.color = config.color;
    this.isHuman = config.isHuman ?? false;

    // Recursos iniciales
    const startRes = config.civilization?.startingResources || {
      food: 200, wood: 200, gold: 100, stone: 200,
    };
    this.resources = { ...startRes };

    // Población
    this.population = 0;
    this.maxPopulation = 0;

    // Estado
    this.alive = true;
    this.defeated = false;

    // Posición de inicio
    this.startPosition = { x: 0, z: 0 };
  }

  /**
   * Verificar si el jugador puede pagar un coste.
   * @param {Object} cost - { food?, wood?, gold?, stone? }
   */
  canAfford(cost) {
    for (const [resource, amount] of Object.entries(cost)) {
      if ((this.resources[resource] || 0) < amount) return false;
    }
    return true;
  }

  /**
   * Deducir recursos.
   * @param {Object} cost
   * @returns {boolean} true si se pudo pagar
   */
  spend(cost) {
    if (!this.canAfford(cost)) return false;
    for (const [resource, amount] of Object.entries(cost)) {
      this.resources[resource] -= amount;
    }
    return true;
  }

  /**
   * Añadir recursos.
   * @param {string} type - Tipo de recurso
   * @param {number} amount
   */
  addResource(type, amount) {
    this.resources[type] = (this.resources[type] || 0) + amount;
  }

  /**
   * Verificar si hay espacio de población.
   * @param {number} cost - Coste de población de la unidad
   */
  hasPopulationSpace(cost = 1) {
    return this.population + cost <= this.maxPopulation;
  }

  /**
   * Obtener multiplicador de bonus de civilización.
   * @param {string} bonusName
   * @param {number} defaultValue
   */
  getBonus(bonusName, defaultValue = 1.0) {
    return this.civilization?.bonuses?.[bonusName] ?? defaultValue;
  }

  /**
   * Serializar.
   */
  serialize() {
    return {
      id: this.id,
      name: this.name,
      civilizationId: this.civilizationId,
      color: this.color,
      isHuman: this.isHuman,
      resources: { ...this.resources },
      population: this.population,
      maxPopulation: this.maxPopulation,
      alive: this.alive,
      startPosition: { ...this.startPosition },
    };
  }

  /**
   * Deserializar.
   */
  static deserialize(data, civilization) {
    const player = new Player(data.id, {
      name: data.name,
      civilizationId: data.civilizationId,
      civilization,
      color: data.color,
      isHuman: data.isHuman,
    });
    player.resources = { ...data.resources };
    player.population = data.population;
    player.maxPopulation = data.maxPopulation;
    player.alive = data.alive;
    player.startPosition = { ...data.startPosition };
    return player;
  }
}
