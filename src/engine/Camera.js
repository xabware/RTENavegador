import * as THREE from 'three';

/**
 * Camera - Cámara RTS con controles de panorámica, zoom y rotación.
 * 
 * Controles:
 * - WASD / Flechas: Mover cámara
 * - Rueda del ratón: Zoom
 * - Botón central del ratón: Rotar
 * - Borde de la pantalla: Scroll automático
 */
export class Camera {
  constructor() {
    this.camera = new THREE.PerspectiveCamera(
      50,
      window.innerWidth / window.innerHeight,
      0.5,
      500
    );

    // Posición objetivo (centro de vista)
    this.target = new THREE.Vector3(0, 0, 0);

    // Parámetros de cámara
    this.distance = 40;
    this.minDistance = 15;
    this.maxDistance = 100;
    this.angle = Math.PI / 4; // 45 grados de inclinación
    this.rotation = 0; // Rotación horizontal (radianes)

    // Velocidad de movimiento
    this.panSpeed = 30;
    this.zoomSpeed = 5;
    this.rotateSpeed = 2;
    this.edgeScrollSpeed = 25;
    this.edgeScrollMargin = 20; // Píxeles desde el borde

    // Límites del mapa
    this.bounds = {
      minX: -100, maxX: 100,
      minZ: -100, maxZ: 100,
    };

    // Estado de movimiento
    this.moveState = { forward: 0, right: 0 };
    this.isRotating = false;
    this.lastMouseX = 0;
    // Inicializar al centro para evitar edge scrolling inmediato
    this.mouseX = window.innerWidth / 2;
    this.mouseY = window.innerHeight / 2;

    // Zoom suave
    this.targetDistance = this.distance;

    this._updateCameraPosition();

    window.addEventListener('resize', () => {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
    });
  }

  /**
   * Establecer los límites del mapa.
   * @param {number} size - Tamaño del mapa (cuadrado)
   */
  setBounds(size) {
    const half = size / 2;
    this.bounds = { minX: -half, maxX: half, minZ: -half, maxZ: half };
  }

  /**
   * Mover la cámara a una posición.
   * @param {number} x
   * @param {number} z
   */
  moveTo(x, z) {
    this.target.x = x;
    this.target.z = z;
    this._clampTarget();
    this._updateCameraPosition();
  }

  /**
   * Hacer zoom.
   * @param {number} delta - Positivo = acercar, negativo = alejar
   */
  zoom(delta) {
    this.targetDistance = THREE.MathUtils.clamp(
      this.targetDistance - delta * this.zoomSpeed,
      this.minDistance,
      this.maxDistance
    );
  }

  /**
   * Establecer estado de rotación.
   */
  startRotate(mouseX) {
    this.isRotating = true;
    this.lastMouseX = mouseX;
  }

  stopRotate() {
    this.isRotating = false;
  }

  handleMouseMove(mouseX, mouseY, movementX) {
    this.mouseX = mouseX;
    this.mouseY = mouseY;

    if (this.isRotating && movementX !== undefined) {
      this.rotation += movementX * this.rotateSpeed * 0.01;
    } else if (this.isRotating) {
      const deltaX = mouseX - this.lastMouseX;
      this.rotation += deltaX * this.rotateSpeed * 0.01;
      this.lastMouseX = mouseX;
    }
  }

  /**
   * Establecer dirección de movimiento desde teclado.
   */
  setMoveDirection(forward, right) {
    this.moveState.forward = forward;
    this.moveState.right = right;
  }

  /**
   * Actualizar cámara cada frame.
   * @param {number} deltaTime
   */
  update(deltaTime) {
    // Movimiento con teclado
    let moveX = this.moveState.right;
    let moveZ = this.moveState.forward;

    // Edge scrolling
    if (this.mouseX < this.edgeScrollMargin) moveX -= 1;
    if (this.mouseX > window.innerWidth - this.edgeScrollMargin) moveX += 1;
    if (this.mouseY < this.edgeScrollMargin) moveZ -= 1;
    if (this.mouseY > window.innerHeight - this.edgeScrollMargin) moveZ += 1;

    if (moveX !== 0 || moveZ !== 0) {
      // Mover relativo a la rotación de la cámara
      const cos = Math.cos(this.rotation);
      const sin = Math.sin(this.rotation);
      const speed = this.panSpeed * deltaTime;

      this.target.x += (moveX * cos + moveZ * sin) * speed;
      this.target.z += (-moveX * sin + moveZ * cos) * speed;
    }

    // Zoom suave
    this.distance += (this.targetDistance - this.distance) * 0.1;

    this._clampTarget();
    this._updateCameraPosition();
  }

  _clampTarget() {
    this.target.x = THREE.MathUtils.clamp(this.target.x, this.bounds.minX, this.bounds.maxX);
    this.target.z = THREE.MathUtils.clamp(this.target.z, this.bounds.minZ, this.bounds.maxZ);
  }

  _updateCameraPosition() {
    const x = this.target.x + this.distance * Math.sin(this.rotation) * Math.cos(this.angle);
    const y = this.target.y + this.distance * Math.sin(this.angle);
    const z = this.target.z + this.distance * Math.cos(this.rotation) * Math.cos(this.angle);

    this.camera.position.set(x, y, z);
    this.camera.lookAt(this.target);
  }

  /**
   * Serializar estado de la cámara.
   */
  serialize() {
    return {
      target: { x: this.target.x, y: this.target.y, z: this.target.z },
      distance: this.distance,
      rotation: this.rotation,
      angle: this.angle,
    };
  }

  /**
   * Restaurar estado de la cámara.
   */
  deserialize(data) {
    this.target.set(data.target.x, data.target.y, data.target.z);
    this.distance = data.distance;
    this.targetDistance = data.distance;
    this.rotation = data.rotation;
    this.angle = data.angle;
    this._updateCameraPosition();
  }
}
