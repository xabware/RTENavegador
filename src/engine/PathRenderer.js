import * as THREE from 'three';

/**
 * PathRenderer - Dibuja las rutas de las unidades sobre el terreno.
 * Muestra líneas que se van desvaneciendo conforme la unidad avanza,
 * y un marcador en el destino.
 */
export class PathRenderer {
  /**
   * @param {THREE.Scene} scene
   * @param {Function} getHeightAt - (x,z) => y
   */
  constructor(scene, getHeightAt) {
    this.scene = scene;
    this.getHeightAt = getHeightAt;

    /** @type {Map<number, {line: THREE.Line, marker: THREE.Mesh, unitId: number}>} */
    this.activePaths = new Map();

    // Material para la línea de ruta
    this._lineMaterial = new THREE.LineBasicMaterial({
      color: 0x44ff88,
      transparent: true,
      opacity: 0.7,
      depthTest: true,
      linewidth: 1,
    });

    // Geometría del marcador de destino (anillo)
    this._markerGeo = new THREE.RingGeometry(0.4, 0.7, 16);
    this._markerGeo.rotateX(-Math.PI / 2);
    this._markerMat = new THREE.MeshBasicMaterial({
      color: 0x44ff88,
      transparent: true,
      opacity: 0.8,
      side: THREE.DoubleSide,
      depthTest: true,
    });
  }

  /**
   * Mostrar ruta para una unidad.
   * @param {number} unitId
   * @param {THREE.Vector3} startPos - Posición actual de la unidad
   * @param {Array<{x: number, z: number}>} path - Waypoints
   */
  showPath(unitId, startPos, path) {
    // Eliminar ruta previa de esta unidad
    this.removePath(unitId);

    if (!path || path.length === 0) return;

    // Construir puntos de la línea: posición actual + waypoints,
    // subdividiendo segmentos largos para seguir el terreno
    const heightOffset = 0.3;
    const rawPoints = [];

    // Inicio desde la unidad
    rawPoints.push({ x: startPos.x, z: startPos.z });

    // Omitir el primer waypoint si es muy cercano a la posición actual
    // (es el centro de la celda de origen)
    let startIdx = 0;
    if (path.length > 1) {
      const dx = path[0].x - startPos.x;
      const dz = path[0].z - startPos.z;
      if (Math.sqrt(dx * dx + dz * dz) < 0.8) {
        startIdx = 1;
      }
    }

    for (let i = startIdx; i < path.length; i++) {
      rawPoints.push(path[i]);
    }

    // Subdividir para que la línea siga el terreno
    const points = this._subdivideAndProject(rawPoints, heightOffset);

    // Crear línea
    const geo = new THREE.BufferGeometry().setFromPoints(points);
    const line = new THREE.Line(geo, this._lineMaterial.clone());
    this.scene.add(line);

    // Marcador en el destino
    const lastWp = path[path.length - 1];
    const destY = this.getHeightAt
      ? Math.max(0, this.getHeightAt(lastWp.x, lastWp.z))
      : 0;
    const marker = new THREE.Mesh(this._markerGeo, this._markerMat.clone());
    marker.position.set(lastWp.x, destY + 0.15, lastWp.z);
    this.scene.add(marker);

    this.activePaths.set(unitId, {
      line,
      marker,
      fullPath: path,
      startTime: performance.now(),
    });
  }

  /**
   * Actualizar rutas activas — retirar segmentos completados.
   * @param {import('../game/Unit.js').Unit[]} units
   */
  update(units) {
    for (const [unitId, data] of this.activePaths) {
      const unit = units.find(u => u.id === unitId);
      if (!unit || !unit.alive) {
        this.removePath(unitId);
        continue;
      }

      // Si la unidad ya no se está moviendo, desvanecer y retirar
      const isMoving = unit.state === 'moving' || unit.state === 'gathering' ||
                       unit.state === 'attacking' || unit.state === 'returning' ||
                       unit.state === 'building';
      const hasPath = unit.path && unit.path.length > 0 && unit.pathIndex < unit.path.length;

      if (!isMoving || !hasPath) {
        this._fadeOutAndRemove(unitId, data);
        continue;
      }

      // Reconstruir la línea desde la posición actual hasta los waypoints restantes
      const heightOffset = 0.3;
      const rawPoints = [];

      // Posición actual de la unidad
      rawPoints.push({ x: unit.position.x, z: unit.position.z });

      // Waypoints restantes
      for (let i = unit.pathIndex; i < unit.path.length; i++) {
        rawPoints.push(unit.path[i]);
      }

      // Subdividir para seguir el terreno
      const points = this._subdivideAndProject(rawPoints, heightOffset);

      // Actualizar geometría
      data.line.geometry.dispose();
      data.line.geometry = new THREE.BufferGeometry().setFromPoints(points);

      // Desvanecer con el tiempo (máx 8 segundos)
      const elapsed = (performance.now() - data.startTime) / 1000;
      const fade = Math.max(0.1, 0.7 - elapsed * 0.05);
      data.line.material.opacity = fade;

      // Pulsar el marcador de destino
      const pulse = 0.6 + Math.sin(elapsed * 3) * 0.2;
      data.marker.material.opacity = pulse;
      const scale = 0.9 + Math.sin(elapsed * 3) * 0.15;
      data.marker.scale.setScalar(scale);
    }
  }

  /**
   * Desvanecer y eliminar una ruta.
   */
  _fadeOutAndRemove(unitId, data) {
    // Reducir opacidad rápidamente
    data.line.material.opacity -= 0.05;
    data.marker.material.opacity -= 0.05;

    if (data.line.material.opacity <= 0) {
      this.removePath(unitId);
    }
  }

  /**
   * Subdividir segmentos largos y proyectar sobre el terreno.
   * Esto evita que la línea corte a través de colinas.
   * @param {Array<{x: number, z: number}>} rawPoints
   * @param {number} heightOffset
   * @returns {THREE.Vector3[]}
   */
  _subdivideAndProject(rawPoints, heightOffset) {
    if (rawPoints.length === 0) return [];

    const maxSegLen = 0.5; // Subdividir cada 0.5 unidades
    const projected = [];

    for (let i = 0; i < rawPoints.length; i++) {
      if (i === 0) {
        const y = this.getHeightAt
          ? Math.max(0, this.getHeightAt(rawPoints[0].x, rawPoints[0].z))
          : 0;
        projected.push(new THREE.Vector3(rawPoints[0].x, y + heightOffset, rawPoints[0].z));
        continue;
      }

      const prev = rawPoints[i - 1];
      const curr = rawPoints[i];
      const dx = curr.x - prev.x;
      const dz = curr.z - prev.z;
      const segLen = Math.sqrt(dx * dx + dz * dz);
      const subdivisions = Math.max(1, Math.ceil(segLen / maxSegLen));

      for (let s = 1; s <= subdivisions; s++) {
        const t = s / subdivisions;
        const px = prev.x + dx * t;
        const pz = prev.z + dz * t;
        const py = this.getHeightAt
          ? Math.max(0, this.getHeightAt(px, pz))
          : 0;
        projected.push(new THREE.Vector3(px, py + heightOffset, pz));
      }
    }

    return projected;
  }

  /**
   * Eliminar ruta de una unidad.
   */
  removePath(unitId) {
    const data = this.activePaths.get(unitId);
    if (!data) return;

    this.scene.remove(data.line);
    data.line.geometry.dispose();
    data.line.material.dispose();

    this.scene.remove(data.marker);
    data.marker.material.dispose();

    this.activePaths.delete(unitId);
  }

  /**
   * Eliminar todas las rutas.
   */
  clear() {
    for (const unitId of [...this.activePaths.keys()]) {
      this.removePath(unitId);
    }
  }

  dispose() {
    this.clear();
    this._lineMaterial.dispose();
    this._markerGeo.dispose();
    this._markerMat.dispose();
  }
}
