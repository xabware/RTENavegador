/**
 * Definiciones de civilizaciones.
 * 
 * Para añadir una nueva civilización, simplemente agrega una entrada aquí
 * o usa registry.registerCivilization() en tiempo de ejecución.
 * 
 * Estructura:
 * - id: Identificador único
 * - name: Nombre para mostrar
 * - description: Descripción de la civilización
 * - bonuses: Multiplicadores que afectan a la jugabilidad
 * - uniqueUnit: ID de la unidad única (definida en units.js)
 * - color: Color principal del jugador (por defecto)
 * - emblem: Emoji/icono representativo
 */
export const CIVILIZATIONS = {
  romans: {
    id: 'romans',
    name: 'Romanos',
    description: 'Un imperio poderoso con bonificaciones en construcción e infantería. Sus edificios se construyen más rápido y sus guerreros son más fuertes.',
    bonuses: {
      buildSpeedMultiplier: 1.25,
      infantryAttackMultiplier: 1.15,
      infantryArmorBonus: 1,
    },
    uniqueUnit: 'centurion',
    startingResources: { food: 200, wood: 200, gold: 100, stone: 200 },
    color: '#CC0000',
    emblem: '🏛️',
  },

  vikings: {
    id: 'vikings',
    name: 'Vikingos',
    description: 'Guerreros del norte con bonificaciones en recolección y combate cuerpo a cuerpo. Sus aldeanos recolectan más rápido.',
    bonuses: {
      gatherSpeedMultiplier: 1.20,
      infantryHPMultiplier: 1.15,
      buildSpeedMultiplier: 1.0,
    },
    uniqueUnit: 'berserker',
    startingResources: { food: 200, wood: 200, gold: 100, stone: 200 },
    color: '#0066CC',
    emblem: '⚔️',
  },

  byzantines: {
    id: 'byzantines',
    name: 'Bizantinos',
    description: 'Una civilización defensiva con edificios más resistentes y unidades versátiles. Ideales para jugadores que prefieren una estrategia defensiva.',
    bonuses: {
      buildingHPMultiplier: 1.20,
      buildSpeedMultiplier: 1.0,
      archerAttackMultiplier: 1.10,
    },
    uniqueUnit: 'cataphract',
    startingResources: { food: 200, wood: 200, gold: 150, stone: 250 },
    color: '#9B30FF',
    emblem: '🛡️',
  },
};
