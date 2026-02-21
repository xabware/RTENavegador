/**
 * Plantillas de mapas.
 * 
 * Para añadir un nuevo mapa:
 * 1. Añade una entrada aquí
 * 2. O usa registry.registerMapTemplate() en tiempo de ejecución
 * 
 * La generación procedural de recursos se basa en los parámetros del mapa.
 * Los jugadores se distribuyen equitativamente alrededor del mapa.
 * 
 * Campos:
 * - id: Identificador único
 * - name: Nombre para mostrar
 * - description: Descripción del mapa
 * - size: Tamaño del mapa (ancho = alto) en unidades del mundo
 * - terrainColor: Color base del terreno
 * - resources: Configuración de generación de recursos
 *   - treeClusters: Número de grupos de árboles
 *   - treesPerCluster: Árboles por grupo
 *   - goldMines: Minas de oro
 *   - stoneQuarries: Canteras de piedra
 *   - berryBushes: Grupos de arbustos de bayas
 * - startingDistance: Distancia del centro a la que empiezan los jugadores (fracción del tamaño)
 * - thumbnail: Emoji/icono representativo
 */
export const MAP_TEMPLATES = {
  plains: {
    id: 'plains',
    name: 'Llanuras',
    description: 'Un mapa abierto y plano, ideal para batallas rápidas. Abundantes recursos dispersos por todo el terreno.',
    size: 200,
    terrainColor: '#4A7C3F',
    terrainColorAlt: '#3D6B34',
    resources: {
      treeClusters: 15,
      treesPerCluster: { min: 5, max: 12 },
      goldMines: 8,
      goldPerMine: 800,
      stoneQuarries: 6,
      stonePerQuarry: 600,
      berryBushes: 6,
      berriesPerBush: 200,
    },
    startingDistance: 0.35,
    thumbnail: '🌾',
  },

  highland: {
    id: 'highland',
    name: 'Tierras Altas',
    description: 'Un terreno montañoso con recursos concentrados en los valles. Las posiciones elevadas ofrecen ventaja estratégica.',
    size: 200,
    terrainColor: '#5A8C4A',
    terrainColorAlt: '#4A7C3A',
    resources: {
      treeClusters: 20,
      treesPerCluster: { min: 4, max: 8 },
      goldMines: 6,
      goldPerMine: 1000,
      stoneQuarries: 8,
      stonePerQuarry: 800,
      berryBushes: 4,
      berriesPerBush: 250,
    },
    startingDistance: 0.30,
    thumbnail: '⛰️',
  },

  oasis: {
    id: 'oasis',
    name: 'Oasis',
    description: 'Un mapa desértico con un oasis central rico en recursos. Controlar el centro es clave para la victoria.',
    size: 180,
    terrainColor: '#C2B280',
    terrainColorAlt: '#B8A870',
    resources: {
      treeClusters: 10,
      treesPerCluster: { min: 6, max: 15 },
      goldMines: 10,
      goldPerMine: 600,
      stoneQuarries: 6,
      stonePerQuarry: 500,
      berryBushes: 8,
      berriesPerBush: 150,
    },
    startingDistance: 0.40,
    thumbnail: '🏜️',
  },

  fortress: {
    id: 'fortress',
    name: 'Fortaleza',
    description: 'Cada jugador empieza con recursos cercanos y posición defensiva. Perfecto para partidas largas y estratégicas.',
    size: 220,
    terrainColor: '#3D6B34',
    terrainColorAlt: '#2D5B24',
    resources: {
      treeClusters: 25,
      treesPerCluster: { min: 8, max: 15 },
      goldMines: 10,
      goldPerMine: 1200,
      stoneQuarries: 8,
      stonePerQuarry: 1000,
      berryBushes: 8,
      berriesPerBush: 300,
    },
    startingDistance: 0.38,
    thumbnail: '🏰',
  },
};
