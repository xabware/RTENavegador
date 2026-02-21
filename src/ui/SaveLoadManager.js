/**
 * SaveLoadManager - Gestiona guardar y cargar partidas como archivos JSON.
 * 
 * Guardar: Serializa el estado del juego y lo descarga como archivo .json
 * Cargar: Lee un archivo .json y restaura el estado del juego
 */
export class SaveLoadManager {
  constructor() {
    /** @type {HTMLInputElement} */
    this.fileInput = document.getElementById('file-load-input');

    if (!this.fileInput) {
      this.fileInput = document.createElement('input');
      this.fileInput.type = 'file';
      this.fileInput.accept = '.json';
      this.fileInput.id = 'file-load-input';
      this.fileInput.style.display = 'none';
      document.body.appendChild(this.fileInput);
    }
  }

  /**
   * Guardar el estado del juego como archivo descargable.
   * @param {Object} gameState - Estado serializado del juego
   * @param {string} filename - Nombre del archivo (sin extensión)
   */
  saveToFile(gameState, filename = null) {
    try {
      const now = new Date();
      const defaultName = `rts-save-${now.getFullYear()}${(now.getMonth()+1).toString().padStart(2,'0')}${now.getDate().toString().padStart(2,'0')}-${now.getHours().toString().padStart(2,'0')}${now.getMinutes().toString().padStart(2,'0')}`;
      const name = filename || defaultName;

      const json = JSON.stringify(gameState, null, 2);
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);

      const a = document.createElement('a');
      a.href = url;
      a.download = `${name}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      console.log(`✅ Partida guardada como ${name}.json`);
      return true;
    } catch (error) {
      console.error('❌ Error al guardar:', error);
      return false;
    }
  }

  /**
   * Abrir diálogo de carga de archivo.
   * @returns {Promise<Object>} Estado del juego cargado
   */
  loadFromFile() {
    return new Promise((resolve, reject) => {
      this.fileInput.value = '';

      const handler = (e) => {
        this.fileInput.removeEventListener('change', handler);
        const file = e.target.files[0];
        if (!file) {
          reject(new Error('No se seleccionó archivo'));
          return;
        }

        const reader = new FileReader();
        reader.onload = (event) => {
          try {
            const gameState = JSON.parse(event.target.result);

            // Validación básica
            if (!gameState.version || !gameState.players || !gameState.entities) {
              reject(new Error('Archivo de guardado inválido'));
              return;
            }

            console.log(`✅ Partida cargada (v${gameState.version})`);
            resolve(gameState);
          } catch (error) {
            reject(new Error('Error al parsear el archivo: ' + error.message));
          }
        };

        reader.onerror = () => reject(new Error('Error al leer el archivo'));
        reader.readAsText(file);
      };

      this.fileInput.addEventListener('change', handler);
      this.fileInput.click();
    });
  }

  /**
   * Guardar en localStorage (auto-save).
   * @param {Object} gameState
   */
  autoSave(gameState) {
    try {
      const json = JSON.stringify(gameState);
      localStorage.setItem('rts-autosave', json);
      return true;
    } catch (e) {
      console.warn('Auto-save falló:', e.message);
      return false;
    }
  }

  /**
   * Cargar desde localStorage.
   * @returns {Object|null}
   */
  loadAutoSave() {
    try {
      const json = localStorage.getItem('rts-autosave');
      if (!json) return null;
      return JSON.parse(json);
    } catch (e) {
      return null;
    }
  }

  /**
   * Eliminar auto-save.
   */
  clearAutoSave() {
    localStorage.removeItem('rts-autosave');
  }
}
