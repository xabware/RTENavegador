/**
 * Definiciones de tipos de unidades.
 * 
 * Para añadir un nuevo tipo de unidad:
 * 1. Añade una entrada aquí con todos los campos necesarios
 * 2. O usa registry.registerUnitType() en tiempo de ejecución
 * 3. Para modelo 3D personalizado: registry.registerModel('miUnidad', { path: '/models/mi_unidad.glb' })
 * 
 * Campos:
 * - id: Identificador único
 * - name: Nombre para mostrar
 * - category: 'economic' | 'military'
 * - cost: { food?, wood?, gold?, stone? } - Coste de producción
 * - trainTime: Tiempo de entrenamiento en segundos
 * - maxHealth: Puntos de vida máximos
 * - attack: Daño por ataque
 * - attackRange: Rango de ataque en unidades
 * - attackSpeed: Segundos entre ataques
 * - armor: Reducción de daño
 * - speed: Velocidad de movimiento (unidades/segundo)
 * - lineOfSight: Rango de visión
 * - canGather: Puede recolectar recursos
 * - canBuild: Puede construir edificios
 * - gatherRates: Velocidad de recolección por tipo de recurso
 * - carryCapacity: Capacidad de carga de recursos
 * - populationCost: Coste de población
 * - trainedAt: ID del edificio donde se entrena
 * - meshConfig: Configuración visual (para geometría procedural)
 */
export const UNIT_TYPES = {
  villager: {
    id: 'villager',
    name: 'Aldeano',
    category: 'economic',
    cost: { food: 50 },
    trainTime: 25,
    maxHealth: 25,
    attack: 3,
    attackRange: 1.5,
    attackSpeed: 2.0,
    armor: 0,
    speed: 3.5,
    lineOfSight: 8,
    canGather: true,
    canBuild: true,
    gatherRates: { food: 0.5, wood: 0.4, gold: 0.35, stone: 0.3 },
    carryCapacity: 10,
    populationCost: 1,
    trainedAt: 'townCenter',
    meshConfig: {
      bodyColor: '#C4A882',
      bodyHeight: 0.8,
      bodyRadius: 0.25,
      headRadius: 0.18,
    },
  },

  warrior: {
    id: 'warrior',
    name: 'Guerrero',
    category: 'military',
    cost: { food: 60, gold: 20 },
    trainTime: 15,
    maxHealth: 45,
    attack: 6,
    attackRange: 1.5,
    attackSpeed: 1.5,
    armor: 1,
    speed: 4.5,
    lineOfSight: 6,
    canGather: false,
    canBuild: false,
    populationCost: 1,
    trainedAt: 'barracks',
    meshConfig: {
      bodyColor: '#CC4444',
      bodyHeight: 1.0,
      bodyRadius: 0.3,
      headRadius: 0.2,
    },
  },

  archer: {
    id: 'archer',
    name: 'Arquero',
    category: 'military',
    cost: { food: 25, wood: 45 },
    trainTime: 20,
    maxHealth: 30,
    attack: 5,
    attackRange: 6,
    attackSpeed: 2.0,
    armor: 0,
    speed: 4.0,
    lineOfSight: 9,
    canGather: false,
    canBuild: false,
    populationCost: 1,
    trainedAt: 'barracks',
    meshConfig: {
      bodyColor: '#44AA44',
      bodyHeight: 0.9,
      bodyRadius: 0.25,
      headRadius: 0.18,
    },
  },

  horseman: {
    id: 'horseman',
    name: 'Jinete',
    category: 'military',
    cost: { food: 80, gold: 60 },
    trainTime: 25,
    maxHealth: 75,
    attack: 9,
    attackRange: 1.5,
    attackSpeed: 1.8,
    armor: 1,
    speed: 7.0,
    lineOfSight: 7,
    canGather: false,
    canBuild: false,
    populationCost: 2,
    trainedAt: 'stable',
    meshConfig: {
      bodyColor: '#AA8844',
      bodyHeight: 1.3,
      bodyRadius: 0.4,
      headRadius: 0.22,
    },
  },

  // ── Unidades únicas ──────────────────────────────────────

  centurion: {
    id: 'centurion',
    name: 'Centurión',
    category: 'military',
    cost: { food: 100, gold: 80 },
    trainTime: 30,
    maxHealth: 80,
    attack: 12,
    attackRange: 1.5,
    attackSpeed: 1.5,
    armor: 3,
    speed: 4.0,
    lineOfSight: 6,
    canGather: false,
    canBuild: false,
    populationCost: 2,
    trainedAt: 'barracks',
    onlyCivs: ['romans'],
    meshConfig: {
      bodyColor: '#DD2222',
      bodyHeight: 1.2,
      bodyRadius: 0.35,
      headRadius: 0.22,
    },
  },

  berserker: {
    id: 'berserker',
    name: 'Berserker',
    category: 'military',
    cost: { food: 80, gold: 60 },
    trainTime: 25,
    maxHealth: 70,
    attack: 14,
    attackRange: 1.5,
    attackSpeed: 1.2,
    armor: 0,
    speed: 5.5,
    lineOfSight: 5,
    canGather: false,
    canBuild: false,
    populationCost: 2,
    trainedAt: 'barracks',
    onlyCivs: ['vikings'],
    meshConfig: {
      bodyColor: '#2266CC',
      bodyHeight: 1.3,
      bodyRadius: 0.35,
      headRadius: 0.22,
    },
  },

  cataphract: {
    id: 'cataphract',
    name: 'Catafracto',
    category: 'military',
    cost: { food: 90, gold: 90 },
    trainTime: 30,
    maxHealth: 100,
    attack: 10,
    attackRange: 1.5,
    attackSpeed: 2.0,
    armor: 4,
    speed: 6.0,
    lineOfSight: 6,
    canGather: false,
    canBuild: false,
    populationCost: 2,
    trainedAt: 'stable',
    onlyCivs: ['byzantines'],
    meshConfig: {
      bodyColor: '#8B00FF',
      bodyHeight: 1.4,
      bodyRadius: 0.45,
      headRadius: 0.25,
    },
  },
};
