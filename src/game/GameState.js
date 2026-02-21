import { getNextEntityId } from './Entity.js';

/**
 * GameState - Contenedor de estado serializable del juego.
 * Usado para guardar y cargar partidas.
 */
export class GameState {
  constructor() {
    this.version = '0.1.0';
    this.timestamp = Date.now();
    this.gameTime = 0;
    this.mapConfig = null;
    this.players = [];
    this.entities = [];
    this.camera = null;
    this.nextEntityId = 1;
  }

  /**
   * Crear un snapshot del estado actual del juego.
   */
  static capture(engine) {
    const state = new GameState();
    state.timestamp = Date.now();
    state.gameTime = engine.gameTime;
    state.mapConfig = engine.mapConfig;
    state.players = engine.players.map(p => p.serialize());
    state.entities = engine.entityManager.serializeAll();
    state.camera = engine.camera.serialize();

    // Guardar el siguiente ID de entidad para continuidad
    state.nextEntityId = getNextEntityId();

    return state;
  }

  /**
   * Serializar a JSON.
   */
  toJSON() {
    return {
      version: this.version,
      timestamp: this.timestamp,
      gameTime: this.gameTime,
      mapConfig: this.mapConfig,
      players: this.players,
      entities: this.entities,
      camera: this.camera,
      nextEntityId: this.nextEntityId,
    };
  }

  /**
   * Deserializar desde JSON.
   */
  static fromJSON(json) {
    const state = new GameState();
    Object.assign(state, json);
    return state;
  }
}
