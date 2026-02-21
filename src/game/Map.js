import * as THREE from 'three';
import { Resource } from './Resource.js';

// ── Noise simple (Value noise con interpolación suave) ─────
class SimpleNoise {
  constructor(seed = 42) {
    this.perm = new Uint8Array(512);
    const p = new Uint8Array(256);
    for (let i = 0; i < 256; i++) p[i] = i;
    let s = seed;
    for (let i = 255; i > 0; i--) {
      s = (s * 16807 + 0) % 2147483647;
      const j = s % (i + 1);
      [p[i], p[j]] = [p[j], p[i]];
    }
    for (let i = 0; i < 512; i++) this.perm[i] = p[i & 255];
  }
  _fade(t) { return t * t * t * (t * (t * 6 - 15) + 10); }
  _lerp(a, b, t) { return a + t * (b - a); }
  _grad(hash, x, y) {
    const h = hash & 3;
    const u = h < 2 ? x : y;
    const v = h < 2 ? y : x;
    return ((h & 1) ? -u : u) + ((h & 2) ? -v : v);
  }
  noise2D(x, y) {
    const X = Math.floor(x) & 255;
    const Y = Math.floor(y) & 255;
    const xf = x - Math.floor(x);
    const yf = y - Math.floor(y);
    const u = this._fade(xf);
    const v = this._fade(yf);
    const aa = this.perm[this.perm[X] + Y];
    const ab = this.perm[this.perm[X] + Y + 1];
    const ba = this.perm[this.perm[X + 1] + Y];
    const bb = this.perm[this.perm[X + 1] + Y + 1];
    return this._lerp(
      this._lerp(this._grad(aa, xf, yf), this._grad(ba, xf - 1, yf), u),
      this._lerp(this._grad(ab, xf, yf - 1), this._grad(bb, xf - 1, yf - 1), u),
      v
    );
  }
  fbm(x, y, octaves = 6, lacunarity = 2.0, gain = 0.5) {
    let value = 0, amplitude = 1, frequency = 1, max = 0;
    for (let i = 0; i < octaves; i++) {
      value += this.noise2D(x * frequency, y * frequency) * amplitude;
      max += amplitude;
      amplitude *= gain;
      frequency *= lacunarity;
    }
    return value / max;
  }
}

const WATER_LEVEL = -0.15;
const SHORE_LEVEL = -0.05;
const MOUNTAIN_LEVEL = 0.45;
const SNOW_LEVEL = 0.65;

/**
 * Map - Terreno procedural con heightmap, biomas, agua y bosques densos.
 */
export class Map {
  constructor(template, numPlayers, terrainParams = {}) {
    this.template = template;
    this.size = template.size;
    this.numPlayers = numPlayers;
    this.terrainMesh = null;
    this.resolution = 128;
    this.heightData = null;
    this.maxHeight = 18;
    /** @type {Resource[]} */
    this.resources = [];
    this.startPositions = [];
    this.noise = new SimpleNoise(Math.floor(Math.random() * 100000));
    this.noise2 = new SimpleNoise(Math.floor(Math.random() * 100000) + 77777);

    // Parámetros del terreno (0-100, default 50)
    this.tp = {
      elevation: terrainParams.elevation ?? 50,
      water: terrainParams.water ?? 40,
      forest: terrainParams.forest ?? 50,
      minerals: terrainParams.minerals ?? 50,
      berries: terrainParams.berries ?? 50,
    };
  }

  async generate(scene) {
    this._generateHeightmap();
    this._calculateStartPositions();
    this._createTerrain(scene);
    this._createWater(scene);
    this._generateResources();

    for (const resource of this.resources) {
      await resource.createMesh();
      const h = this.getHeightAt(resource.position.x, resource.position.z);
      resource.position.y = Math.max(0, h);
      if (resource.mesh) resource.mesh.position.copy(resource.position);
      scene.add(resource.mesh);
    }

    return {
      resources: this.resources,
      startPositions: this.startPositions,
    };
  }

  // ── Heightmap ───────────────────────────────────────────

  _generateHeightmap() {
    const res = this.resolution;
    this.heightData = new Float32Array(res * res);
    const scale = 0.012;

    // Factores derivados de los parámetros de terreno
    const elevationFactor = this.tp.elevation / 50;   // 0..2 (1 = normal)
    const waterShift = (this.tp.water - 40) / 100;    // –0.4..+0.6 extra bajada

    for (let z = 0; z < res; z++) {
      for (let x = 0; x < res; x++) {
        const wx = (x / res - 0.5) * this.size;
        const wz = (z / res - 0.5) * this.size;

        let h = this.noise.fbm(wx * scale, wz * scale, 6, 2.0, 0.5);

        // Montañas (ridged noise) — escaladas por desnivel
        const ridged = 1.0 - Math.abs(this.noise2.fbm(wx * scale * 0.8, wz * scale * 0.8, 4, 2.2, 0.55));
        h += ridged * ridged * 0.6 * elevationFactor;

        // Amplificar desnivel general
        h *= (0.4 + 0.6 * elevationFactor);

        // Ríos
        const riverNoise = this.noise.fbm(wx * 0.006 + 100, wz * 0.006 + 100, 3, 2.0, 0.5);
        const riverWidth = 0.08;
        const riverFactor = Math.max(0, 1.0 - Math.abs(riverNoise) / riverWidth);
        h -= riverFactor * 0.5;

        // Bordes del mapa descienden
        const distFromCenter = Math.sqrt(wx * wx + wz * wz) / (this.size * 0.5);
        const edgeFalloff = Math.max(0, 1.0 - Math.pow(distFromCenter, 2.5) * 0.8);
        h *= edgeFalloff;

        // Lago — más grande con más agua
        const lakeMul = 0.5 + (this.tp.water / 100) * 1.0;
        const lakeX = this.size * 0.1;
        const lakeZ = this.size * 0.05;
        const lakeDist = Math.sqrt((wx - lakeX) ** 2 + (wz - lakeZ) ** 2);
        const lakeRadius = this.size * 0.08 * lakeMul;
        if (lakeDist < lakeRadius) {
          const t = 1.0 - lakeDist / lakeRadius;
          h -= t * t * 0.6;
        }

        // Desplazamiento global por agua
        h -= waterShift * 0.15;

        this.heightData[z * res + x] = h;
      }
    }
  }

  getHeightAt(worldX, worldZ) {
    const res = this.resolution;
    const u = (worldX / this.size + 0.5) * (res - 1);
    const v = (worldZ / this.size + 0.5) * (res - 1);
    const x0 = Math.max(0, Math.min(res - 2, Math.floor(u)));
    const z0 = Math.max(0, Math.min(res - 2, Math.floor(v)));
    const x1 = x0 + 1;
    const z1 = z0 + 1;
    const fx = u - x0;
    const fz = v - z0;
    const h00 = this.heightData[z0 * res + x0];
    const h10 = this.heightData[z0 * res + x1];
    const h01 = this.heightData[z1 * res + x0];
    const h11 = this.heightData[z1 * res + x1];
    const h = (h00 * (1 - fx) * (1 - fz) +
               h10 * fx * (1 - fz) +
               h01 * (1 - fx) * fz +
               h11 * fx * fz);
    return h * this.maxHeight;
  }

  isWater(worldX, worldZ) {
    const h = this.getHeightAt(worldX, worldZ) / this.maxHeight;
    return h < WATER_LEVEL;
  }

  // ── Terreno visual ──────────────────────────────────────

  _getColorForHeight(h) {
    const color = new THREE.Color();
    if (h < WATER_LEVEL) {
      color.setHex(0x1a5276);
    } else if (h < SHORE_LEVEL) {
      color.setHex(0xc2b280);
    } else if (h < 0.15) {
      const t = (h - SHORE_LEVEL) / (0.15 - SHORE_LEVEL);
      color.lerpColors(new THREE.Color(0x6b8e23), new THREE.Color(0x3a7d44), t);
    } else if (h < MOUNTAIN_LEVEL) {
      const t = (h - 0.15) / (MOUNTAIN_LEVEL - 0.15);
      color.lerpColors(new THREE.Color(0x3a7d44), new THREE.Color(0x6b5b3a), t);
    } else if (h < SNOW_LEVEL) {
      const t = (h - MOUNTAIN_LEVEL) / (SNOW_LEVEL - MOUNTAIN_LEVEL);
      color.lerpColors(new THREE.Color(0x6b5b3a), new THREE.Color(0x9e9e9e), t);
    } else {
      color.lerpColors(new THREE.Color(0x9e9e9e), new THREE.Color(0xffffff),
        Math.min(1, (h - SNOW_LEVEL) / 0.2));
    }
    return color;
  }

  _createTerrain(scene) {
    const res = this.resolution;
    const geo = new THREE.PlaneGeometry(this.size, this.size, res - 1, res - 1);
    geo.rotateX(-Math.PI / 2);

    const positions = geo.attributes.position.array;
    const colors = new Float32Array(positions.length);

    for (let i = 0; i < positions.length; i += 3) {
      const vx = positions[i];
      const vz = positions[i + 2];
      const u = Math.round((vx / this.size + 0.5) * (res - 1));
      const v = Math.round((vz / this.size + 0.5) * (res - 1));
      const idx = Math.max(0, Math.min(res * res - 1, v * res + u));
      const h = this.heightData[idx];

      positions[i + 1] = h * this.maxHeight;

      const color = this._getColorForHeight(h);
      colors[i] = color.r;
      colors[i + 1] = color.g;
      colors[i + 2] = color.b;
    }

    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();

    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.85,
      metalness: 0,
      flatShading: false,
    });

    this.terrainMesh = new THREE.Mesh(geo, mat);
    this.terrainMesh.receiveShadow = true;
    this.terrainMesh.castShadow = false;
    this.terrainMesh.userData.isTerrain = true;
    scene.add(this.terrainMesh);

    // Borde
    const borderGeo = new THREE.EdgesGeometry(new THREE.PlaneGeometry(this.size, this.size));
    const borderMat = new THREE.LineBasicMaterial({ color: '#333333', transparent: true, opacity: 0.3 });
    const border = new THREE.LineSegments(borderGeo, borderMat);
    border.rotation.x = -Math.PI / 2;
    border.position.y = 0.02;
    scene.add(border);
  }

  _createWater(scene) {
    const waterGeo = new THREE.PlaneGeometry(this.size * 1.2, this.size * 1.2);
    const waterMat = new THREE.MeshStandardMaterial({
      color: 0x2980b9,
      transparent: true,
      opacity: 0.65,
      roughness: 0.1,
      metalness: 0.3,
      side: THREE.DoubleSide,
    });
    const water = new THREE.Mesh(waterGeo, waterMat);
    water.rotation.x = -Math.PI / 2;
    water.position.y = WATER_LEVEL * this.maxHeight;
    water.receiveShadow = true;
    water.userData.isWater = true;
    scene.add(water);
  }

  // ── Posiciones de inicio ────────────────────────────────

  _calculateStartPositions() {
    const dist = this.size * (this.template.startingDistance || 0.35);
    this.startPositions = [];

    for (let i = 0; i < this.numPlayers; i++) {
      const angle = (i / this.numPlayers) * Math.PI * 2 - Math.PI / 2;
      let sx = Math.cos(angle) * dist;
      let sz = Math.sin(angle) * dist;
      const pos = this._findHabitableNear(sx, sz);
      this.startPositions.push(pos);
      this._flattenArea(pos.x, pos.z, 14);
    }
  }

  _findHabitableNear(x, z) {
    for (let r = 0; r < 40; r += 2) {
      for (let a = 0; a < 8; a++) {
        const angle = (a / 8) * Math.PI * 2;
        const px = x + Math.cos(angle) * r;
        const pz = z + Math.sin(angle) * r;
        const h = this.getHeightAt(px, pz) / this.maxHeight;
        if (h >= SHORE_LEVEL && h < MOUNTAIN_LEVEL) {
          return { x: px, z: pz };
        }
      }
    }
    return { x, z };
  }

  _flattenArea(worldX, worldZ, radius) {
    const res = this.resolution;
    const targetH = Math.max(SHORE_LEVEL + 0.05, Math.min(0.15,
      this.getHeightAt(worldX, worldZ) / this.maxHeight));

    for (let z = 0; z < res; z++) {
      for (let x = 0; x < res; x++) {
        const wx = (x / (res - 1) - 0.5) * this.size;
        const wz = (z / (res - 1) - 0.5) * this.size;
        const dx = wx - worldX;
        const dz = wz - worldZ;
        const dist = Math.sqrt(dx * dx + dz * dz);
        if (dist < radius) {
          const t = dist / radius;
          const blend = t * t;
          const idx = z * res + x;
          this.heightData[idx] = this.heightData[idx] * blend + targetH * (1 - blend);
        }
      }
    }
  }

  // ── Recursos ────────────────────────────────────────────

  _generateResources() {
    const rc = this.template.resources;
    this._generateForests(rc);
    this._generateMinerals(rc);
    this._generateBerries(rc);
    for (const start of this.startPositions) {
      this._generateNearbyResources(start);
    }
  }

  _generateForests(rc) {
    const half = this.size / 2;
    const margin = 8;
    const forestScale = this.tp.forest / 50;  // 0..2
    const numClusters = Math.round((rc.treeClusters || 15) * 3 * forestScale);
    const minPerCluster = (rc.treesPerCluster?.min || 5) * 3;
    const maxPerCluster = Math.round((rc.treesPerCluster?.max || 12) * 4 * Math.max(0.5, forestScale));

    for (let c = 0; c < numClusters; c++) {
      const cx = (Math.random() - 0.5) * (this.size - margin * 2);
      const cz = (Math.random() - 0.5) * (this.size - margin * 2);
      if (this._tooCloseToStart(cx, cz, 16)) continue;
      const h = this.getHeightAt(cx, cz) / this.maxHeight;
      if (h < SHORE_LEVEL || h > MOUNTAIN_LEVEL - 0.05) continue;

      const count = minPerCluster + Math.floor(Math.random() * (maxPerCluster - minPerCluster));
      const clusterRadius = 6 + Math.random() * 10;

      for (let t = 0; t < count; t++) {
        const angle = Math.random() * Math.PI * 2;
        const r = Math.pow(Math.random(), 0.5) * clusterRadius;
        const x = cx + Math.cos(angle) * r;
        const z = cz + Math.sin(angle) * r;
        if (Math.abs(x) > half - margin || Math.abs(z) > half - margin) continue;
        const th = this.getHeightAt(x, z) / this.maxHeight;
        if (th < SHORE_LEVEL || th > MOUNTAIN_LEVEL) continue;

        const tree = new Resource({ resourceType: 'wood', amount: 100, maxHealth: 1 });
        tree.setPosition(x, 0, z);
        this.resources.push(tree);
      }
    }
  }

  _generateMinerals(rc) {
    const mineralScale = this.tp.minerals / 50;  // 0..2
    const goldCount = Math.max(1, Math.round((rc.goldMines || 8) * mineralScale));
    const stoneCount = Math.max(1, Math.round((rc.stoneQuarries || 6) * mineralScale));
    for (let i = 0; i < goldCount; i++) {
      const pos = this._findResourcePosition(20, 0.1, MOUNTAIN_LEVEL);
      if (!pos) continue;
      const gold = new Resource({ resourceType: 'gold', amount: rc.goldPerMine || 800, maxHealth: 1 });
      gold.setPosition(pos.x, 0, pos.z);
      this.resources.push(gold);
    }
    for (let i = 0; i < stoneCount; i++) {
      const pos = this._findResourcePosition(20, 0.15, MOUNTAIN_LEVEL + 0.1);
      if (!pos) continue;
      const stone = new Resource({ resourceType: 'stone', amount: rc.stonePerQuarry || 600, maxHealth: 1 });
      stone.setPosition(pos.x, 0, pos.z);
      this.resources.push(stone);
    }
  }

  _generateBerries(rc) {
    const berryScale = this.tp.berries / 50;  // 0..2
    const berryCount = Math.max(1, Math.round((rc.berryBushes || 6) * berryScale));
    for (let i = 0; i < berryCount; i++) {
      const pos = this._findResourcePosition(12, SHORE_LEVEL, 0.25);
      if (!pos) continue;
      const berries = new Resource({ resourceType: 'food', amount: 200, maxHealth: 1 });
      berries.setPosition(pos.x, 0, pos.z);
      this.resources.push(berries);
    }
  }

  _generateNearbyResources(startPos) {
    // ── Bosques cercanos (2-3 grupos) ─────────────────────
    const baseAngle = Math.random() * Math.PI * 2;
    const treeGroupCount = 2 + Math.floor(Math.random() * 2); // 2-3 grupos

    for (let g = 0; g < treeGroupCount; g++) {
      const angle = baseAngle + (g / treeGroupCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.6;
      const dist = 10 + Math.random() * 8;
      const cx = startPos.x + Math.cos(angle) * dist;
      const cz = startPos.z + Math.sin(angle) * dist;
      const treesInGroup = 12 + Math.floor(Math.random() * 10);

      for (let i = 0; i < treesInGroup; i++) {
        const ta = Math.random() * Math.PI * 2;
        const tr = Math.pow(Math.random(), 0.5) * 5;
        const x = cx + Math.cos(ta) * tr;
        const z = cz + Math.sin(ta) * tr;
        const h = this.getHeightAt(x, z) / this.maxHeight;
        if (h < SHORE_LEVEL || h > MOUNTAIN_LEVEL) continue;
        const tree = new Resource({ resourceType: 'wood', amount: 100, maxHealth: 1 });
        tree.setPosition(x, 0, z);
        this.resources.push(tree);
      }
    }

    // ── Oro cercano (2-3 minas agrupadas en 1-2 zonas) ────
    const goldZones = 1 + Math.floor(Math.random() * 2); // 1-2 zonas
    for (let gz = 0; gz < goldZones; gz++) {
      const angle = baseAngle + Math.PI * 0.5 + gz * Math.PI * 0.4 + (Math.random() - 0.5) * 0.4;
      const dist = 14 + Math.random() * 6;
      const cx = startPos.x + Math.cos(angle) * dist;
      const cz = startPos.z + Math.sin(angle) * dist;
      const minesInZone = 2 + Math.floor(Math.random() * 2); // 2-3 minas por zona

      for (let i = 0; i < minesInZone; i++) {
        const ox = (Math.random() - 0.5) * 3;
        const oz = (Math.random() - 0.5) * 3;
        const gold = new Resource({ resourceType: 'gold', amount: 800, maxHealth: 1 });
        gold.setPosition(cx + ox, 0, cz + oz);
        this.resources.push(gold);
      }
    }

    // ── Piedra cercana (2-3 canteras agrupadas) ───────────
    const stoneAngle = baseAngle - Math.PI * 0.5 + (Math.random() - 0.5) * 0.5;
    const stoneDist = 16 + Math.random() * 6;
    const stoneCX = startPos.x + Math.cos(stoneAngle) * stoneDist;
    const stoneCZ = startPos.z + Math.sin(stoneAngle) * stoneDist;
    const stoneCount = 2 + Math.floor(Math.random() * 2); // 2-3 canteras

    for (let i = 0; i < stoneCount; i++) {
      const ox = (Math.random() - 0.5) * 3;
      const oz = (Math.random() - 0.5) * 3;
      const stone = new Resource({ resourceType: 'stone', amount: 600, maxHealth: 1 });
      stone.setPosition(stoneCX + ox, 0, stoneCZ + oz);
      this.resources.push(stone);
    }

    // ── Bayas cercanas (2 grupos de arbustos) ─────────────
    for (let b = 0; b < 2; b++) {
      const angle = baseAngle + Math.PI + (b - 0.5) * Math.PI * 0.5 + (Math.random() - 0.5) * 0.4;
      const dist = 9 + Math.random() * 5;
      const cx = startPos.x + Math.cos(angle) * dist;
      const cz = startPos.z + Math.sin(angle) * dist;
      const bushCount = 3 + Math.floor(Math.random() * 2); // 3-4 arbustos por grupo

      for (let i = 0; i < bushCount; i++) {
        const ox = (Math.random() - 0.5) * 3;
        const oz = (Math.random() - 0.5) * 3;
        const berries = new Resource({ resourceType: 'food', amount: 200, maxHealth: 1 });
        berries.setPosition(cx + ox, 0, cz + oz);
        this.resources.push(berries);
      }
    }
  }

  _findResourcePosition(minStartDist, minHeight = SHORE_LEVEL, maxHeight = MOUNTAIN_LEVEL) {
    const margin = 10;
    for (let attempt = 0; attempt < 80; attempt++) {
      const x = (Math.random() - 0.5) * (this.size - margin * 2);
      const z = (Math.random() - 0.5) * (this.size - margin * 2);
      if (this._tooCloseToStart(x, z, minStartDist)) continue;
      const h = this.getHeightAt(x, z) / this.maxHeight;
      if (h < minHeight || h > maxHeight) continue;
      return { x, z };
    }
    return { x: (Math.random() - 0.5) * this.size * 0.5, z: (Math.random() - 0.5) * this.size * 0.5 };
  }

  _tooCloseToStart(x, z, minDist) {
    for (const start of this.startPositions) {
      const dx = x - start.x;
      const dz = z - start.z;
      if (Math.sqrt(dx * dx + dz * dz) < minDist) return true;
    }
    return false;
  }

  serialize() {
    return {
      templateId: this.template.id,
      numPlayers: this.numPlayers,
      resources: this.resources.map(r => r.serialize()),
      startPositions: this.startPositions,
    };
  }
}
