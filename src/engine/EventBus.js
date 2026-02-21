/**
 * EventBus - Sistema de eventos pub/sub para comunicación desacoplada entre sistemas.
 * Permite que los módulos se comuniquen sin dependencias directas.
 */
export class EventBus {
  constructor() {
    /** @type {Map<string, Function[]>} */
    this.listeners = new Map();
  }

  /**
   * Suscribirse a un evento.
   * @param {string} event - Nombre del evento
   * @param {Function} callback - Función a ejecutar
   * @returns {Function} Función para desuscribirse
   */
  on(event, callback) {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, []);
    }
    this.listeners.get(event).push(callback);
    return () => this.off(event, callback);
  }

  /**
   * Suscribirse a un evento una sola vez.
   * @param {string} event
   * @param {Function} callback
   */
  once(event, callback) {
    const wrapper = (data) => {
      this.off(event, wrapper);
      callback(data);
    };
    this.on(event, wrapper);
  }

  /**
   * Desuscribirse de un evento.
   * @param {string} event
   * @param {Function} callback
   */
  off(event, callback) {
    const callbacks = this.listeners.get(event);
    if (callbacks) {
      const index = callbacks.indexOf(callback);
      if (index !== -1) callbacks.splice(index, 1);
    }
  }

  /**
   * Emitir un evento.
   * @param {string} event
   * @param {*} data
   */
  emit(event, data) {
    const callbacks = this.listeners.get(event);
    if (callbacks) {
      callbacks.forEach(cb => {
        try {
          cb(data);
        } catch (e) {
          console.error(`Error en evento '${event}':`, e);
        }
      });
    }
  }

  /** Eliminar todos los listeners. */
  clear() {
    this.listeners.clear();
  }
}

/** Instancia global del EventBus */
export const eventBus = new EventBus();
