import * as THREE from 'three';
import { Entity } from './Entity.js';

/**
 * Resource - Recurso recolectable del mapa (árboles, oro, piedra, bayas).
 * Los recursos son entidades neutrales que los aldeanos pueden recolectar.
 */
export class Resource extends Entity {
  /**
   * @param {Object} config
   * @param {string} config.resourceType - 'food' | 'wood' | 'gold' | 'stone'
   * @param {number} config.amount - Cantidad total del recurso
   */
  constructor(config) {
    super({ id: config.resourceType + '_resource', maxHealth: 1, ...config }, -1, '#FFFFFF');
    this.entityType = 'resource';
    this.resourceType = config.resourceType;
    this.amount = config.amount || 100;
    this.maxAmount = this.amount;
    this.gatherersCount = 0;
  }

  /**
   * Extraer recurso.
   * @param {number} amount - Cantidad a extraer
   * @returns {number} Cantidad realmente extraída
   */
  extract(amount) {
    const extracted = Math.min(amount, this.amount);
    this.amount -= extracted;
    if (this.amount <= 0) {
      this.amount = 0;
      this.alive = false;
    }
    return extracted;
  }

  _createProceduralMesh() {
    switch (this.resourceType) {
      case 'wood': return this._createTree();
      case 'gold': return this._createGoldMine();
      case 'stone': return this._createStoneQuarry();
      case 'food': return this._createBerryBush();
      default: {
        const geo = new THREE.BoxGeometry(1, 1, 1);
        const mat = new THREE.MeshStandardMaterial({ color: '#FFFFFF' });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.position.y = 0.5;
        const group = new THREE.Group();
        group.add(mesh);
        return group;
      }
    }
  }

  _createTree() {
    const group = new THREE.Group();

    // Tronco
    const trunkGeo = new THREE.CylinderGeometry(0.15, 0.2, 1.5, 6);
    const trunkMat = new THREE.MeshStandardMaterial({ color: '#8B4513' });
    const trunk = new THREE.Mesh(trunkGeo, trunkMat);
    trunk.position.y = 0.75;
    trunk.castShadow = true;
    group.add(trunk);

    // Copa
    const leafGeo = new THREE.ConeGeometry(1.0, 2.0, 6);
    const leafMat = new THREE.MeshStandardMaterial({ color: '#228B22' });
    const leaves = new THREE.Mesh(leafGeo, leafMat);
    leaves.position.y = 2.2;
    leaves.castShadow = true;
    group.add(leaves);

    // Variación aleatoria
    const scale = 0.7 + Math.random() * 0.6;
    group.scale.setScalar(scale);
    group.rotation.y = Math.random() * Math.PI * 2;

    return group;
  }

  _createGoldMine() {
    const group = new THREE.Group();

    // Roca base
    const rockGeo = new THREE.DodecahedronGeometry(1.0, 0);
    const rockMat = new THREE.MeshStandardMaterial({ color: '#8B7355', roughness: 0.9 });
    const rock = new THREE.Mesh(rockGeo, rockMat);
    rock.position.y = 0.5;
    rock.scale.y = 0.6;
    rock.castShadow = true;
    group.add(rock);

    // Vetas doradas
    for (let i = 0; i < 3; i++) {
      const veinGeo = new THREE.BoxGeometry(0.3, 0.15, 0.15);
      const veinMat = new THREE.MeshStandardMaterial({
        color: '#FFD700',
        metalness: 0.8,
        roughness: 0.2,
      });
      const vein = new THREE.Mesh(veinGeo, veinMat);
      const angle = (i / 3) * Math.PI * 2 + Math.random() * 0.5;
      vein.position.set(
        Math.cos(angle) * 0.6,
        0.3 + Math.random() * 0.4,
        Math.sin(angle) * 0.6
      );
      vein.rotation.set(Math.random(), Math.random(), Math.random());
      group.add(vein);
    }

    return group;
  }

  _createStoneQuarry() {
    const group = new THREE.Group();

    for (let i = 0; i < 3; i++) {
      const size = 0.5 + Math.random() * 0.5;
      const geo = new THREE.DodecahedronGeometry(size, 0);
      const mat = new THREE.MeshStandardMaterial({
        color: '#808080',
        roughness: 0.9,
      });
      const rock = new THREE.Mesh(geo, mat);
      rock.position.set(
        (Math.random() - 0.5) * 1.2,
        size * 0.4,
        (Math.random() - 0.5) * 1.2
      );
      rock.rotation.set(Math.random(), Math.random(), Math.random());
      rock.scale.y = 0.6 + Math.random() * 0.3;
      rock.castShadow = true;
      group.add(rock);
    }

    return group;
  }

  _createBerryBush() {
    const group = new THREE.Group();

    // Arbusto
    const bushGeo = new THREE.SphereGeometry(0.6, 8, 8);
    const bushMat = new THREE.MeshStandardMaterial({ color: '#2E8B57' });
    const bush = new THREE.Mesh(bushGeo, bushMat);
    bush.position.y = 0.4;
    bush.scale.y = 0.7;
    bush.castShadow = true;
    group.add(bush);

    // Bayas
    for (let i = 0; i < 6; i++) {
      const berryGeo = new THREE.SphereGeometry(0.08, 6, 6);
      const berryMat = new THREE.MeshStandardMaterial({ color: '#8B0000' });
      const berry = new THREE.Mesh(berryGeo, berryMat);
      const angle = (i / 6) * Math.PI * 2;
      berry.position.set(
        Math.cos(angle) * 0.4,
        0.3 + Math.random() * 0.3,
        Math.sin(angle) * 0.4
      );
      group.add(berry);
    }

    return group;
  }

  serialize() {
    return {
      ...super.serialize(),
      resourceType: this.resourceType,
      amount: this.amount,
      maxAmount: this.maxAmount,
    };
  }
}
