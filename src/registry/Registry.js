/**
 * Registry - Sistema central de registro para todo el contenido del juego.
 * 
 * Este es el corazón de la extensibilidad del juego. Para añadir nuevo contenido:
 * 
 * 1. Nueva civilización:
 *    registry.registerCivilization('aztecas', { name: 'Aztecas', ... });
 * 
 * 2. Nuevo tipo de unidad:
 *    registry.registerUnitType('samurai', { name: 'Samurái', ... });
 * 
 * 3. Nuevo edificio:
 *    registry.registerBuildingType('templo', { name: 'Templo', ... });
 * 
 * 4. Nuevo mapa:
 *    registry.registerMapTemplate('islas', { name: 'Islas', ... });
 * 
 * 5. Modelo 3D personalizado (reemplaza geometría procedural):
 *    registry.registerModel('warrior', { path: '/assets/models/warrior.glb' });
 */
export class Registry {
  constructor() {
    /** @type {Map<string, Object>} */
    this.civilizations = new Map();
    /** @type {Map<string, Object>} */
    this.unitTypes = new Map();
    /** @type {Map<string, Object>} */
    this.buildingTypes = new Map();
    /** @type {Map<string, Object>} */
    this.mapTemplates = new Map();
    /** @type {Map<string, Object>} */
    this.technologies = new Map();
    /** @type {Map<string, Object>} Modelo 3D override por tipo de entidad */
    this.modelOverrides = new Map();
    /** @type {Map<string, Function>} Funciones de creación de mesh personalizadas */
    this.meshFactories = new Map();
  }

  // ── Registro ──────────────────────────────────────────────

  registerCivilization(id, config) {
    this.civilizations.set(id, { id, ...config });
    console.log(`✅ Civilización registrada: ${config.name || id}`);
  }

  registerUnitType(id, config) {
    this.unitTypes.set(id, { id, ...config });
  }

  registerBuildingType(id, config) {
    this.buildingTypes.set(id, { id, ...config });
  }

  registerMapTemplate(id, config) {
    this.mapTemplates.set(id, { id, ...config });
  }

  registerTechnology(id, config) {
    this.technologies.set(id, { id, ...config });
  }

  /**
   * Registrar un modelo 3D personalizado para un tipo de entidad.
   * @param {string} entityTypeId - ID del tipo de unidad o edificio
   * @param {Object} modelConfig - { path: string, scale?: number, rotation?: number }
   */
  registerModel(entityTypeId, modelConfig) {
    this.modelOverrides.set(entityTypeId, modelConfig);
    console.log(`🎨 Modelo registrado para: ${entityTypeId}`);
  }

  /**
   * Registrar una función personalizada para crear el mesh de un tipo de entidad.
   * @param {string} entityTypeId 
   * @param {Function} factory - (config, playerColor) => THREE.Object3D
   */
  registerMeshFactory(entityTypeId, factory) {
    this.meshFactories.set(entityTypeId, factory);
  }

  // ── Consultas ─────────────────────────────────────────────

  getCivilization(id) { return this.civilizations.get(id); }
  getUnitType(id) { return this.unitTypes.get(id); }
  getBuildingType(id) { return this.buildingTypes.get(id); }
  getMapTemplate(id) { return this.mapTemplates.get(id); }
  getTechnology(id) { return this.technologies.get(id); }
  getModel(entityTypeId) { return this.modelOverrides.get(entityTypeId); }
  getMeshFactory(entityTypeId) { return this.meshFactories.get(entityTypeId); }

  getAllCivilizations() { return Array.from(this.civilizations.values()); }
  getAllUnitTypes() { return Array.from(this.unitTypes.values()); }
  getAllBuildingTypes() { return Array.from(this.buildingTypes.values()); }
  getAllMapTemplates() { return Array.from(this.mapTemplates.values()); }
  getAllTechnologies() { return Array.from(this.technologies.values()); }

  /**
   * Obtener unidades que se entrenan en un edificio específico.
   * @param {string} buildingTypeId 
   */
  getTrainableUnits(buildingTypeId) {
    return this.getAllUnitTypes().filter(u => u.trainedAt === buildingTypeId);
  }

  /**
   * Obtener edificios disponibles para una civilización.
   * @param {string} civId 
   */
  getBuildingsForCiv(civId) {
    const civ = this.getCivilization(civId);
    return this.getAllBuildingTypes().filter(b => {
      if (b.excludeCivs && b.excludeCivs.includes(civId)) return false;
      if (b.onlyCivs && !b.onlyCivs.includes(civId)) return false;
      return true;
    });
  }
}

/** Instancia global del Registry */
export const registry = new Registry();
