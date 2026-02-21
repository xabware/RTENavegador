/**
 * Pathfinding - Implementación de A* sobre una cuadrícula para navegación de unidades.
 * 
 * El mapa se divide en celdas. Cada celda puede estar libre o bloqueada.
 * Las unidades usan este sistema para encontrar rutas alrededor de obstáculos.
 */
export class Pathfinding {
  /**
   * @param {number} gridWidth - Ancho de la cuadrícula en celdas
   * @param {number} gridHeight - Alto de la cuadrícula en celdas
   * @param {number} cellSize - Tamaño de cada celda en unidades del mundo
   */
  constructor(gridWidth, gridHeight, cellSize = 1) {
    this.gridWidth = gridWidth;
    this.gridHeight = gridHeight;
    this.cellSize = cellSize;
    /** 0 = transitable, 1 = bloqueado */
    this.grid = new Uint8Array(gridWidth * gridHeight);
    this.halfWidth = (gridWidth * cellSize) / 2;
    this.halfHeight = (gridHeight * cellSize) / 2;
  }

  /**
   * Convertir coordenadas del mundo a coordenadas de cuadrícula.
   */
  worldToGrid(x, z) {
    const gx = Math.floor((x + this.halfWidth) / this.cellSize);
    const gz = Math.floor((z + this.halfHeight) / this.cellSize);
    return {
      x: Math.max(0, Math.min(this.gridWidth - 1, gx)),
      z: Math.max(0, Math.min(this.gridHeight - 1, gz)),
    };
  }

  /**
   * Convertir coordenadas de cuadrícula a coordenadas del mundo (centro de la celda).
   */
  gridToWorld(gx, gz) {
    return {
      x: gx * this.cellSize - this.halfWidth + this.cellSize / 2,
      z: gz * this.cellSize - this.halfHeight + this.cellSize / 2,
    };
  }

  /**
   * Establecer una celda como bloqueada o libre.
   */
  setBlocked(gx, gz, blocked = true) {
    if (gx >= 0 && gx < this.gridWidth && gz >= 0 && gz < this.gridHeight) {
      this.grid[gz * this.gridWidth + gx] = blocked ? 1 : 0;
    }
  }

  /**
   * Comprobar si una celda está bloqueada.
   */
  isBlocked(gx, gz) {
    if (gx < 0 || gx >= this.gridWidth || gz < 0 || gz >= this.gridHeight) return true;
    return this.grid[gz * this.gridWidth + gx] === 1;
  }

  /**
   * Bloquear un área rectangular (para edificios).
   * @param {number} worldX - Centro X en coordenadas del mundo
   * @param {number} worldZ - Centro Z en coordenadas del mundo
   * @param {number} sizeX - Ancho en unidades del mundo
   * @param {number} sizeZ - Alto en unidades del mundo
   */
  blockArea(worldX, worldZ, sizeX, sizeZ) {
    const corner = this.worldToGrid(worldX - sizeX / 2, worldZ - sizeZ / 2);
    const gridSizeX = Math.ceil(sizeX / this.cellSize);
    const gridSizeZ = Math.ceil(sizeZ / this.cellSize);
    for (let x = corner.x; x < corner.x + gridSizeX && x < this.gridWidth; x++) {
      for (let z = corner.z; z < corner.z + gridSizeZ && z < this.gridHeight; z++) {
        this.setBlocked(x, z, true);
      }
    }
  }

  /**
   * Liberar un área rectangular.
   */
  unblockArea(worldX, worldZ, sizeX, sizeZ) {
    const corner = this.worldToGrid(worldX - sizeX / 2, worldZ - sizeZ / 2);
    const gridSizeX = Math.ceil(sizeX / this.cellSize);
    const gridSizeZ = Math.ceil(sizeZ / this.cellSize);
    for (let x = corner.x; x < corner.x + gridSizeX && x < this.gridWidth; x++) {
      for (let z = corner.z; z < corner.z + gridSizeZ && z < this.gridHeight; z++) {
        this.setBlocked(x, z, false);
      }
    }
  }

  /**
   * Encontrar una ruta entre dos puntos usando A*.
   * @param {number} startX - X inicio (mundo)
   * @param {number} startZ - Z inicio (mundo)
   * @param {number} endX - X destino (mundo)
   * @param {number} endZ - Z destino (mundo)
   * @returns {Array<{x: number, z: number}>|null} Ruta en coordenadas del mundo, o null si no hay ruta
   */
  findPath(startX, startZ, endX, endZ) {
    const start = this.worldToGrid(startX, startZ);
    const end = this.worldToGrid(endX, endZ);

    // Si el inicio está bloqueado, buscar celda libre más cercana
    if (this.isBlocked(start.x, start.z)) {
      const free = this._findNearestFree(start.x, start.z);
      if (!free) return null;
      start.x = free.x;
      start.z = free.z;
    }

    // Si el destino está bloqueado, buscar celda libre más cercana
    if (this.isBlocked(end.x, end.z)) {
      const free = this._findNearestFree(end.x, end.z);
      if (!free) return null;
      end.x = free.x;
      end.z = free.z;
    }

    const key = (x, z) => (z << 16) | x; // Clave numérica rápida
    const heuristic = (x1, z1, x2, z2) => {
      const dx = Math.abs(x1 - x2);
      const dz = Math.abs(z1 - z2);
      return dx + dz + (Math.SQRT2 - 2) * Math.min(dx, dz);
    };

    const openHeap = new MinHeap();
    const cameFrom = new Map();
    const gScore = new Map();

    const startKey = key(start.x, start.z);
    const endKey = key(end.x, end.z);

    gScore.set(startKey, 0);
    openHeap.push({ x: start.x, z: start.z, f: heuristic(start.x, start.z, end.x, end.z), key: startKey });

    const closedSet = new Set();

    const neighbors = [
      [-1, 0, 1], [1, 0, 1], [0, -1, 1], [0, 1, 1],
      [-1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [1, 1, Math.SQRT2],
    ];

    let iterations = 0;
    const maxIterations = this.gridWidth * this.gridHeight;

    while (openHeap.size > 0 && iterations < maxIterations) {
      iterations++;
      const current = openHeap.pop();

      if (current.key === endKey) {
        return this._reconstructPath(cameFrom, current.key);
      }

      closedSet.add(current.key);

      for (const [dx, dz, cost] of neighbors) {
        const nx = current.x + dx;
        const nz = current.z + dz;
        const nKey = key(nx, nz);

        if (closedSet.has(nKey) || this.isBlocked(nx, nz)) continue;

        // Evitar cortar esquinas en diagonales
        if (dx !== 0 && dz !== 0) {
          if (this.isBlocked(current.x + dx, current.z) || this.isBlocked(current.x, current.z + dz)) {
            continue;
          }
        }

        const tentativeG = (gScore.get(current.key) || 0) + cost;

        if (tentativeG < (gScore.get(nKey) ?? Infinity)) {
          cameFrom.set(nKey, current.key);
          gScore.set(nKey, tentativeG);
          const f = tentativeG + heuristic(nx, nz, end.x, end.z);
          openHeap.push({ x: nx, z: nz, f, key: nKey });
        }
      }
    }

    return null; // No se encontró ruta
  }

  /**
   * Reconstruir ruta desde el mapa cameFrom.
   */
  _reconstructPath(cameFrom, endKey) {
    const path = [];
    let current = endKey;
    while (current !== undefined) {
      const x = current & 0xFFFF;
      const z = (current >> 16) & 0xFFFF;
      const world = this.gridToWorld(x, z);
      path.unshift(world);
      current = cameFrom.get(current);
    }
    return path;
  }

  /**
   * Encontrar la celda libre más cercana a una posición.
   */
  _findNearestFree(gx, gz) {
    for (let radius = 1; radius < 20; radius++) {
      for (let dx = -radius; dx <= radius; dx++) {
        for (let dz = -radius; dz <= radius; dz++) {
          if (Math.abs(dx) !== radius && Math.abs(dz) !== radius) continue;
          const nx = gx + dx;
          const nz = gz + dz;
          if (!this.isBlocked(nx, nz)) {
            return { x: nx, z: nz };
          }
        }
      }
    }
    return null;
  }

  /**
   * Simplificar una ruta eliminando puntos intermedios innecesarios.
   */
  simplifyPath(path) {
    if (!path || path.length <= 2) return path;
    const simplified = [path[0]];
    for (let i = 1; i < path.length - 1; i++) {
      const prev = path[i - 1];
      const curr = path[i];
      const next = path[i + 1];
      const dx1 = curr.x - prev.x;
      const dz1 = curr.z - prev.z;
      const dx2 = next.x - curr.x;
      const dz2 = next.z - curr.z;
      if (Math.abs(dx1 - dx2) > 0.01 || Math.abs(dz1 - dz2) > 0.01) {
        simplified.push(curr);
      }
    }
    simplified.push(path[path.length - 1]);
    return simplified;
  }
}

/**
 * MinHeap para el algoritmo A* - ordena por valor f.
 */
class MinHeap {
  constructor() {
    this.data = [];
  }

  get size() { return this.data.length; }

  push(item) {
    this.data.push(item);
    this._bubbleUp(this.data.length - 1);
  }

  pop() {
    const top = this.data[0];
    const last = this.data.pop();
    if (this.data.length > 0) {
      this.data[0] = last;
      this._sinkDown(0);
    }
    return top;
  }

  _bubbleUp(i) {
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (this.data[i].f < this.data[parent].f) {
        [this.data[i], this.data[parent]] = [this.data[parent], this.data[i]];
        i = parent;
      } else break;
    }
  }

  _sinkDown(i) {
    const n = this.data.length;
    while (true) {
      let smallest = i;
      const left = 2 * i + 1;
      const right = 2 * i + 2;
      if (left < n && this.data[left].f < this.data[smallest].f) smallest = left;
      if (right < n && this.data[right].f < this.data[smallest].f) smallest = right;
      if (smallest !== i) {
        [this.data[i], this.data[smallest]] = [this.data[smallest], this.data[i]];
        i = smallest;
      } else break;
    }
  }
}
