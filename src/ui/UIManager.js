import { MenuManager } from './MenuManager.js';
import { HUD } from './HUD.js';
import { SaveLoadManager } from './SaveLoadManager.js';

/**
 * UIManager - Coordina todos los componentes de la interfaz de usuario.
 */
export class UIManager {
  constructor() {
    this.menuManager = new MenuManager();
    this.hud = new HUD();
    this.saveLoadManager = new SaveLoadManager();
  }

  /**
   * Obtener los sub-managers.
   */
  getMenuManager() { return this.menuManager; }
  getHUD() { return this.hud; }
  getSaveLoadManager() { return this.saveLoadManager; }
}
