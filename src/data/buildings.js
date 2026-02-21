/**
 * Definiciones de tipos de edificios.
 * 
 * Para añadir un nuevo tipo de edificio:
 * 1. Añade una entrada aquí
 * 2. O usa registry.registerBuildingType() en tiempo de ejecución
 * 
 * Campos:
 * - id: Identificador único
 * - name: Nombre para mostrar
 * - category: 'economic' | 'military' | 'defensive'
 * - cost: { food?, wood?, gold?, stone? }
 * - buildTime: Tiempo de construcción en segundos
 * - maxHealth: Puntos de vida máximos
 * - attack: Daño (si tiene ataque, como torres)
 * - attackRange: Rango de ataque
 * - armor: Reducción de daño
 * - lineOfSight: Rango de visión
 * - providesPopulation: Cuánta población aporta
 * - isDropOff: Si es punto de entrega de recursos
 * - dropOffResources: Qué recursos acepta como entrega
 * - trains: Array de IDs de unidades que puede entrenar
 * - size: { x, z } tamaño en celdas del mapa
 * - meshConfig: Configuración visual
 * - isStartingBuilding: Si se coloca al inicio de partida
 */
export const BUILDING_TYPES = {
  townCenter: {
    id: 'townCenter',
    name: 'Centro Urbano',
    category: 'economic',
    cost: { wood: 275, stone: 100 },
    buildTime: 120,
    maxHealth: 600,
    attack: 5,
    attackRange: 6,
    attackSpeed: 2.0,
    armor: 3,
    lineOfSight: 10,
    providesPopulation: 5,
    isDropOff: true,
    dropOffResources: ['food', 'wood', 'gold', 'stone'],
    trains: ['villager'],
    size: { x: 4, z: 4 },
    isStartingBuilding: true,
    meshConfig: {
      color: '#8B8682',
      height: 4,
      roofColor: '#654321',
    },
  },

  house: {
    id: 'house',
    name: 'Casa',
    category: 'economic',
    cost: { wood: 25 },
    buildTime: 25,
    maxHealth: 100,
    armor: 0,
    lineOfSight: 4,
    providesPopulation: 5,
    size: { x: 2, z: 2 },
    meshConfig: {
      color: '#D2B48C',
      height: 2.5,
      roofColor: '#8B4513',
    },
  },

  barracks: {
    id: 'barracks',
    name: 'Cuartel',
    category: 'military',
    cost: { wood: 175 },
    buildTime: 50,
    maxHealth: 350,
    armor: 1,
    lineOfSight: 6,
    trains: ['warrior', 'archer'],
    size: { x: 3, z: 3 },
    meshConfig: {
      color: '#8B4513',
      height: 3,
      roofColor: '#5C3317',
    },
  },

  stable: {
    id: 'stable',
    name: 'Establo',
    category: 'military',
    cost: { wood: 175, gold: 50 },
    buildTime: 50,
    maxHealth: 350,
    armor: 1,
    lineOfSight: 6,
    trains: ['horseman'],
    size: { x: 3, z: 3 },
    meshConfig: {
      color: '#654321',
      height: 3,
      roofColor: '#3E2723',
    },
  },

  farm: {
    id: 'farm',
    name: 'Granja',
    category: 'economic',
    cost: { wood: 60 },
    buildTime: 15,
    maxHealth: 50,
    armor: 0,
    lineOfSight: 2,
    isResourceSource: true,
    resourceType: 'food',
    resourceAmount: 300,
    size: { x: 2, z: 2 },
    meshConfig: {
      color: '#7CFC00',
      height: 0.2,
      roofColor: null,
    },
  },

  lumberCamp: {
    id: 'lumberCamp',
    name: 'Camp. Maderero',
    category: 'economic',
    cost: { wood: 100 },
    buildTime: 35,
    maxHealth: 100,
    armor: 0,
    lineOfSight: 6,
    isDropOff: true,
    dropOffResources: ['wood'],
    size: { x: 2, z: 2 },
    meshConfig: {
      color: '#B8860B',
      height: 2,
      roofColor: '#8B6914',
    },
  },

  miningCamp: {
    id: 'miningCamp',
    name: 'Camp. Minero',
    category: 'economic',
    cost: { wood: 100 },
    buildTime: 35,
    maxHealth: 100,
    armor: 0,
    lineOfSight: 6,
    isDropOff: true,
    dropOffResources: ['gold', 'stone'],
    size: { x: 2, z: 2 },
    meshConfig: {
      color: '#696969',
      height: 2,
      roofColor: '#4A4A4A',
    },
  },

  tower: {
    id: 'tower',
    name: 'Torre',
    category: 'defensive',
    cost: { wood: 50, stone: 125 },
    buildTime: 80,
    maxHealth: 250,
    attack: 6,
    attackRange: 8,
    attackSpeed: 1.5,
    armor: 4,
    lineOfSight: 10,
    size: { x: 1, z: 1 },
    meshConfig: {
      color: '#A0A0A0',
      height: 5,
      roofColor: '#606060',
    },
  },
};
