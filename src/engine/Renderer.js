import * as THREE from 'three';

/**
 * Renderer - Gestiona la escena de Three.js, luces y renderizado.
 */
export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;

    // Renderer
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.2;

    // Escena
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#87CEEB');
    this.scene.fog = new THREE.Fog('#87CEEB', 150, 300);

    // Luces
    this._setupLights();

    // Raycaster
    this.raycaster = new THREE.Raycaster();
    this.mouse = new THREE.Vector2();

    // Plano invisible para raycasting al suelo
    this.groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

    // Resize handler
    this._onResize = this._onResize.bind(this);
    window.addEventListener('resize', this._onResize);
  }

  _setupLights() {
    // Luz ambiental
    const ambient = new THREE.AmbientLight(0xffffff, 0.5);
    this.scene.add(ambient);

    // Luz hemisférica
    const hemi = new THREE.HemisphereLight(0x87CEEB, 0x556B2F, 0.4);
    this.scene.add(hemi);

    // Luz direccional (sol)
    this.sunLight = new THREE.DirectionalLight(0xfff4e0, 1.2);
    this.sunLight.position.set(50, 80, 50);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.width = 2048;
    this.sunLight.shadow.mapSize.height = 2048;
    this.sunLight.shadow.camera.left = -80;
    this.sunLight.shadow.camera.right = 80;
    this.sunLight.shadow.camera.top = 80;
    this.sunLight.shadow.camera.bottom = -80;
    this.sunLight.shadow.camera.near = 0.5;
    this.sunLight.shadow.camera.far = 200;
    this.sunLight.shadow.bias = -0.001;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);
  }

  /**
   * Actualizar posición del sol relativa a la cámara.
   */
  updateSunPosition(cameraTarget) {
    if (cameraTarget) {
      this.sunLight.position.set(
        cameraTarget.x + 50,
        80,
        cameraTarget.z + 50
      );
      this.sunLight.target.position.copy(cameraTarget);
    }
  }

  /**
   * Hacer raycast desde la posición del ratón.
   * @param {THREE.Camera} camera
   * @param {number} screenX - Posición X del ratón (0-1)
   * @param {number} screenY - Posición Y del ratón (0-1)
   * @param {THREE.Object3D[]} objects - Objetos contra los que hacer raycast
   * @returns {THREE.Intersection[]}
   */
  raycast(camera, screenX, screenY, objects) {
    this.mouse.set(screenX * 2 - 1, -(screenY * 2 - 1));
    this.raycaster.setFromCamera(this.mouse, camera);
    return this.raycaster.intersectObjects(objects, true);
  }

  /**
   * Obtener punto de intersección con el plano del suelo.
   * @param {THREE.Camera} camera
   * @param {number} screenX
   * @param {number} screenY
   * @returns {THREE.Vector3|null}
   */
  raycastGround(camera, screenX, screenY) {
    this.mouse.set(screenX * 2 - 1, -(screenY * 2 - 1));
    this.raycaster.setFromCamera(this.mouse, camera);

    // Intentar intersectar con el terreno 3D
    const terrainMeshes = [];
    this.scene.traverse((obj) => {
      if (obj.userData?.isTerrain) terrainMeshes.push(obj);
    });
    if (terrainMeshes.length > 0) {
      const hits = this.raycaster.intersectObjects(terrainMeshes, false);
      if (hits.length > 0) return hits[0].point;
    }

    // Fallback al plano y=0
    const target = new THREE.Vector3();
    const result = this.raycaster.ray.intersectPlane(this.groundPlane, target);
    return result;
  }

  /**
   * Renderizar la escena.
   * @param {THREE.Camera} camera
   */
  render(camera) {
    this.renderer.render(this.scene, camera);
  }

  /**
   * Añadir un objeto a la escena.
   * @param {THREE.Object3D} object
   */
  add(object) {
    this.scene.add(object);
  }

  /**
   * Eliminar un objeto de la escena.
   * @param {THREE.Object3D} object
   */
  remove(object) {
    this.scene.remove(object);
  }

  _onResize() {
    this.renderer.setSize(window.innerWidth, window.innerHeight);
  }

  dispose() {
    window.removeEventListener('resize', this._onResize);
    this.renderer.dispose();
  }
}
