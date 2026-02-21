/**
 * MiniMap - Renderiza un minimapa 2D en un canvas.
 * Muestra terreno, recursos, unidades, edificios y viewport de la cámara.
 */
export class MiniMap {
  /**
   * @param {HTMLCanvasElement} canvas - Canvas del minimapa
   * @param {number} mapSize - Tamaño del mapa del juego
   */
  constructor(canvas, mapSize) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.mapSize = mapSize;
    this.canvasSize = canvas.width;
    this.scale = this.canvasSize / mapSize;

    // Color del terreno
    this.terrainColor = '#4A7C3F';

    // Callback para click en minimapa
    this.onClick = null;

    this.canvas.addEventListener('click', (e) => this._handleClick(e));
    this.canvas.addEventListener('mousedown', (e) => {
      this._dragging = true;
    });
    this.canvas.addEventListener('mousemove', (e) => {
      if (this._dragging) this._handleClick(e);
    });
    this.canvas.addEventListener('mouseup', () => {
      this._dragging = false;
    });
    this.canvas.addEventListener('mouseleave', () => {
      this._dragging = false;
    });

    this._dragging = false;
  }

  /**
   * Establecer color del terreno.
   */
  setTerrainColor(color) {
    this.terrainColor = color;
  }

  /**
   * Asignar referencia al mapa para pintar terreno basado en altura.
   * @param {import('./Map').Map} map
   */
  setMap(map) {
    this._map = map;
    this._terrainImage = null;
    this._renderTerrainImage();
  }

  _renderTerrainImage() {
    if (!this._map) return;
    const cs = this.canvasSize;
    const imgData = this.ctx.createImageData(cs, cs);
    const half = this.mapSize / 2;
    const WATER = -0.15;
    const SHORE = -0.05;
    const MOUNT = 0.45;
    const SNOW = 0.65;

    for (let py = 0; py < cs; py++) {
      for (let px = 0; px < cs; px++) {
        const wx = (px / cs) * this.mapSize - half;
        const wz = (py / cs) * this.mapSize - half;
        const h = this._map.getHeightAt(wx, wz) / this._map.maxHeight;
        let r, g, b;
        if (h < WATER) {
          r = 26; g = 82; b = 118;
        } else if (h < SHORE) {
          r = 194; g = 178; b = 128;
        } else if (h < 0.15) {
          const t = (h - SHORE) / (0.15 - SHORE);
          r = Math.round(107 * (1 - t) + 58 * t);
          g = Math.round(142 * (1 - t) + 125 * t);
          b = Math.round(35 * (1 - t) + 68 * t);
        } else if (h < MOUNT) {
          const t = (h - 0.15) / (MOUNT - 0.15);
          r = Math.round(58 * (1 - t) + 107 * t);
          g = Math.round(125 * (1 - t) + 91 * t);
          b = Math.round(68 * (1 - t) + 58 * t);
        } else if (h < SNOW) {
          r = 158; g = 158; b = 158;
        } else {
          r = 240; g = 240; b = 240;
        }
        const idx = (py * cs + px) * 4;
        imgData.data[idx] = r;
        imgData.data[idx + 1] = g;
        imgData.data[idx + 2] = b;
        imgData.data[idx + 3] = 255;
      }
    }
    this._terrainImage = imgData;
  }

  /**
   * Renderizar el minimapa.
   * @param {Object} data
   * @param {Array} data.resources - Recursos del mapa
   * @param {Array} data.units - Unidades
   * @param {Array} data.buildings - Edificios
   * @param {Object} data.cameraView - { x, z, width, height } del viewport
   * @param {number} data.humanPlayerId - ID del jugador humano
   * @param {Array} data.playerColors - Colores de los jugadores
   */
  render(data) {
    const ctx = this.ctx;
    const s = this.scale;
    const cs = this.canvasSize;
    const half = this.mapSize / 2;

    // Fondo (terreno)
    if (this._terrainImage) {
      ctx.putImageData(this._terrainImage, 0, 0);
    } else {
      ctx.fillStyle = this.terrainColor;
      ctx.fillRect(0, 0, cs, cs);
    }

    // Recursos
    if (data.resources) {
      for (const res of data.resources) {
        if (!res.alive) continue;
        const x = (res.position.x + half) * s;
        const y = (res.position.z + half) * s;

        switch (res.resourceType) {
          case 'wood': ctx.fillStyle = '#228B22'; break;
          case 'gold': ctx.fillStyle = '#FFD700'; break;
          case 'stone': ctx.fillStyle = '#808080'; break;
          case 'food': ctx.fillStyle = '#FF6347'; break;
          default: ctx.fillStyle = '#FFFFFF';
        }

        ctx.fillRect(x - 1, y - 1, 2, 2);
      }
    }

    // Edificios
    if (data.buildings) {
      for (const building of data.buildings) {
        if (!building.alive) continue;
        const x = (building.position.x + half) * s;
        const y = (building.position.z + half) * s;
        const w = (building.size?.x || 2) * s;
        const h = (building.size?.z || 2) * s;

        ctx.fillStyle = data.playerColors?.[building.playerId] || '#FFFFFF';
        ctx.fillRect(x - w / 2, y - h / 2, w, h);
      }
    }

    // Unidades
    if (data.units) {
      for (const unit of data.units) {
        if (!unit.alive) continue;
        const x = (unit.position.x + half) * s;
        const y = (unit.position.z + half) * s;

        ctx.fillStyle = data.playerColors?.[unit.playerId] || '#FFFFFF';
        ctx.beginPath();
        ctx.arc(x, y, 2, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Viewport de la cámara
    if (data.cameraView) {
      const cv = data.cameraView;
      const vx = (cv.x + half) * s;
      const vy = (cv.z + half) * s;
      const vw = cv.width * s;
      const vh = cv.height * s;

      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(vx - vw / 2, vy - vh / 2, vw, vh);
    }

    // Borde
    ctx.strokeStyle = '#333333';
    ctx.lineWidth = 1;
    ctx.strokeRect(0, 0, cs, cs);
  }

  _handleClick(e) {
    const rect = this.canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    // Convertir a coordenadas del mundo
    const worldX = (x / this.canvasSize) * this.mapSize - this.mapSize / 2;
    const worldZ = (y / this.canvasSize) * this.mapSize - this.mapSize / 2;

    if (this.onClick) {
      this.onClick(worldX, worldZ);
    }
  }
}
