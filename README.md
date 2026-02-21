# ⚔️ RTS Navegador

Juego de **Estrategia en Tiempo Real** (RTS) en el navegador, al estilo de Age of Empires o StarCraft.
Construido con **Three.js** para gráficos 3D y **Vite** como herramienta de desarrollo.

## 🚀 Inicio rápido

```bash
# Instalar dependencias
npm install

# Iniciar servidor de desarrollo
npm run dev

# Construir para producción
npm run build
```

## 🎮 Controles

| Acción | Control |
|---|---|
| Mover cámara | WASD / Flechas / Borde de pantalla |
| Zoom | Rueda del ratón |
| Rotar cámara | Botón central del ratón |
| Seleccionar unidad | Clic izquierdo |
| Selección múltiple | Clic izquierdo + arrastrar |
| Añadir a selección | Shift + clic |
| Mover unidad | Clic derecho en terreno |
| Atacar | Clic derecho en enemigo |
| Recolectar | Clic derecho en recurso (con aldeano) |
| Pausar | Escape |

## 📁 Estructura del proyecto

```
src/
├── main.js              # Punto de entrada, registra contenido
├── styles/
│   └── main.css         # Estilos de la interfaz
├── engine/              # Motor del juego
│   ├── GameEngine.js    # Coordinador principal y game loop
│   ├── Renderer.js      # Renderizado Three.js
│   ├── Camera.js        # Cámara RTS con controles
│   ├── InputManager.js  # Gestión de teclado y ratón
│   ├── SelectionManager.js # Selección de entidades
│   ├── Pathfinding.js   # A* sobre cuadrícula
│   └── EventBus.js      # Sistema de eventos pub/sub
├── game/                # Lógica del juego
│   ├── Entity.js        # Clase base de entidades
│   ├── Unit.js          # Unidades (movimiento, combate, recolección)
│   ├── Building.js      # Edificios (construcción, producción)
│   ├── Resource.js      # Recursos del mapa
│   ├── Player.js        # Datos del jugador
│   ├── Map.js           # Generación de terreno y recursos
│   ├── EntityManager.js # Ciclo de vida de entidades
│   ├── MiniMap.js       # Minimapa 2D
│   ├── GameState.js     # Estado serializable
│   └── SimpleAI.js      # IA básica para oponentes
├── ui/                  # Interfaz de usuario
│   ├── UIManager.js     # Coordinador de UI
│   ├── MenuManager.js   # Menús (principal, setup, pausa)
│   ├── HUD.js           # HUD del juego (recursos, selección, comandos)
│   └── SaveLoadManager.js # Guardar/cargar partidas
├── data/                # Definiciones de contenido
│   ├── civilizations.js # Civilizaciones
│   ├── units.js         # Tipos de unidades
│   ├── buildings.js     # Tipos de edificios
│   └── maps.js          # Plantillas de mapas
└── registry/
    └── Registry.js      # Registro central de contenido
```

## 🧩 Cómo extender el juego

### Añadir una nueva civilización

Edita `src/data/civilizations.js` o regístrala en `src/main.js`:

```javascript
registry.registerCivilization('aztecas', {
  name: 'Aztecas',
  description: 'Guerreros feroces con bonificaciones en combate.',
  bonuses: { infantryAttackMultiplier: 1.2 },
  uniqueUnit: 'guerrero_jaguar',
  startingResources: { food: 250, wood: 200, gold: 100, stone: 150 },
  color: '#FF4500',
  emblem: '🌮',
});
```

### Añadir un nuevo tipo de unidad

```javascript
registry.registerUnitType('guerrero_jaguar', {
  name: 'Guerrero Jaguar',
  category: 'military',
  cost: { food: 70, gold: 40 },
  trainTime: 20,
  maxHealth: 50,
  attack: 10,
  attackRange: 1.5,
  attackSpeed: 1.2,
  armor: 1,
  speed: 6,
  lineOfSight: 6,
  populationCost: 1,
  trainedAt: 'barracks',
  onlyCivs: ['aztecas'],
  meshConfig: {
    bodyColor: '#FF4500',
    bodyHeight: 1.2,
    bodyRadius: 0.35,
    headRadius: 0.2,
  },
});
```

### Usar modelos 3D personalizados

Coloca archivos `.glb` o `.gltf` en `public/assets/models/` y regístralos:

```javascript
registry.registerModel('warrior', {
  path: '/assets/models/warrior.glb',
  scale: 1.0,
  rotation: 0,
});
```

### Añadir un nuevo mapa

```javascript
registry.registerMapTemplate('islas', {
  name: 'Archipiélago',
  description: 'Islas separadas por agua.',
  size: 200,
  terrainColor: '#2E8B57',
  resources: { treeClusters: 12, treesPerCluster: { min: 4, max: 8 }, ... },
  startingDistance: 0.35,
  thumbnail: '🏝️',
});
```

## 🔧 Tecnologías

- **Three.js** - Motor de renderizado 3D
- **Vite** - Herramienta de desarrollo y build
- **JavaScript ES Modules** - Sin frameworks, máxima simplicidad
- **A\* Pathfinding** - Navegación de unidades
- **EventBus** - Comunicación entre sistemas desacoplados

## 📋 Funcionalidades

- [x] Menús de configuración (mapa, civilización, jugadores)
- [x] Renderizado 3D con Three.js
- [x] Cámara RTS (pan, zoom, rotación)
- [x] Selección de unidades (click + box select)
- [x] Movimiento con A* pathfinding
- [x] Recolección de recursos (comida, madera, oro, piedra)
- [x] Construcción de edificios
- [x] Entrenamiento de unidades
- [x] Combate básico
- [x] IA simple para oponentes
- [x] Minimapa
- [x] Sistema de pausa (Escape)
- [x] Guardar/cargar partida (archivo JSON)
- [x] Auto-guardado
- [x] Sistema de Registry para extensibilidad

## 🗺️ Roadmap

- [ ] Niebla de guerra
- [ ] Formaciones de unidades
- [ ] Árbol de tecnologías
- [ ] Sonidos y música
- [ ] Multijugador (WebRTC/WebSocket)
- [ ] Editor de mapas
- [ ] Más civilizaciones y unidades
- [ ] Modelos 3D detallados
