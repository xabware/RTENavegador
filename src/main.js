/**
 * ═══════════════════════════════════════════════════════════
 * RTS Navegador - Punto de entrada principal
 * ═══════════════════════════════════════════════════════════
 * 
 * Este archivo inicializa el juego:
 * 1. Registra todo el contenido en el Registry
 * 2. Crea el GameEngine
 * 3. Muestra el menú principal
 * 
 * Para añadir nuevo contenido al juego, simplemente importa
 * los datos y regístralos aquí, o crea un "mod" que llame a
 * registry.registerXXX() antes de iniciar el juego.
 */

import { registry } from './registry/Registry.js';
import { GameEngine } from './engine/GameEngine.js';

// ── Importar datos ──────────────────────────────────────
import { CIVILIZATIONS } from './data/civilizations.js';
import { UNIT_TYPES } from './data/units.js';
import { BUILDING_TYPES } from './data/buildings.js';
import { MAP_TEMPLATES } from './data/maps.js';

// ── Registrar contenido ─────────────────────────────────

console.log('🎮 Registrando contenido del juego...');

// Civilizaciones
for (const [id, config] of Object.entries(CIVILIZATIONS)) {
  registry.registerCivilization(id, config);
}

// Tipos de unidades
for (const [id, config] of Object.entries(UNIT_TYPES)) {
  registry.registerUnitType(id, config);
}

// Tipos de edificios
for (const [id, config] of Object.entries(BUILDING_TYPES)) {
  registry.registerBuildingType(id, config);
}

// Plantillas de mapas
for (const [id, config] of Object.entries(MAP_TEMPLATES)) {
  registry.registerMapTemplate(id, config);
}

console.log(`✅ Registrado: ${registry.getAllCivilizations().length} civilizaciones`);
console.log(`✅ Registrado: ${registry.getAllUnitTypes().length} tipos de unidades`);
console.log(`✅ Registrado: ${registry.getAllBuildingTypes().length} tipos de edificios`);
console.log(`✅ Registrado: ${registry.getAllMapTemplates().length} mapas`);

// ═══════════════════════════════════════════════════════════
// EJEMPLO: Cómo añadir contenido nuevo (modding)
// ═══════════════════════════════════════════════════════════
//
// --- Añadir una nueva civilización ---
// registry.registerCivilization('aztecas', {
//   name: 'Aztecas',
//   description: 'Guerreros jaguar con bonificaciones en combate.',
//   bonuses: { infantryAttackMultiplier: 1.2 },
//   uniqueUnit: 'guerrero_jaguar',
//   startingResources: { food: 250, wood: 200, gold: 100, stone: 150 },
//   color: '#FF4500',
//   emblem: '🌮',
// });
//
// --- Añadir un nuevo tipo de unidad ---
// registry.registerUnitType('guerrero_jaguar', {
//   name: 'Guerrero Jaguar',
//   category: 'military',
//   cost: { food: 70, gold: 40 },
//   trainTime: 20,
//   maxHealth: 50,
//   attack: 10,
//   attackRange: 1.5,
//   attackSpeed: 1.2,
//   armor: 1,
//   speed: 6,
//   lineOfSight: 6,
//   canGather: false,
//   canBuild: false,
//   populationCost: 1,
//   trainedAt: 'barracks',
//   onlyCivs: ['aztecas'],
//   meshConfig: {
//     bodyColor: '#FF4500',
//     bodyHeight: 1.2,
//     bodyRadius: 0.35,
//     headRadius: 0.2,
//   },
// });
//
// --- Usar un modelo 3D personalizado ---
// registry.registerModel('warrior', {
//   path: '/assets/models/warrior.glb',
//   scale: 1.0,
//   rotation: 0,
// });
//
// ═══════════════════════════════════════════════════════════

// ── Iniciar el juego ────────────────────────────────────

const engine = new GameEngine();
console.log('🎮 RTS Navegador listo. ¡Buena suerte, comandante!');

// Exponer para debug en consola del navegador
if (import.meta.env.DEV) {
  window.__RTS = { engine, registry };
}
