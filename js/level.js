/* ------------------------------------------------------------------
   Генерация катакомб: лабиринт, залы, реквизит, свет, предметы, решётка.
------------------------------------------------------------------- */
(function () {
  const C = (window.Catacombs = window.Catacombs || {});
  const CELL = 3.2;
  const WALL_H = 2.9;
  const GW = 21;
  const GH = 21;

  function mulberry32(a) {
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function shuffle(arr, rnd) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  // ------------------------------------------------------------ builder
  class Builder {
    constructor(aoMode) {
      this.pos = [];
      this.nrm = [];
      this.uv = [];
      this.col = [];
      this.glow = [];
      this.idx = [];
      this.n = 0;
      this.aoMode = aoMode || 'prop';
    }

    addQuad(p0, p1, p2, p3, uvs, color) {
      const ax = p1[0] - p0[0], ay = p1[1] - p0[1], az = p1[2] - p0[2];
      const bx = p3[0] - p0[0], by = p3[1] - p0[1], bz = p3[2] - p0[2];
      let nx = ay * bz - az * by;
      let ny = az * bx - ax * bz;
      let nz = ax * by - ay * bx;
      const len = Math.hypot(nx, ny, nz) || 1;
      nx /= len; ny /= len; nz /= len;
      const c = color || [1, 1, 1];
      const pts = [p0, p1, p2, p3];
      for (let k = 0; k < 4; k++) {
        this.pos.push(pts[k][0], pts[k][1], pts[k][2]);
        this.nrm.push(nx, ny, nz);
        this.uv.push(uvs[k][0], uvs[k][1]);
        this.col.push(c[0], c[1], c[2]);
        this.glow.push(0, 0, 0);
      }
      const b = this.n;
      this.idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
      this.n += 4;
    }

    addBox(cx, cy, cz, sx, sy, sz, opts = {}) {
      const s = opts.uvScale || 1.6;
      const c = opts.color || [1, 1, 1];
      const x0 = cx - sx / 2, x1 = cx + sx / 2;
      const y0 = cy - sy / 2, y1 = cy + sy / 2;
      const z0 = cz - sz / 2, z1 = cz + sz / 2;
      const ux = sx / s, uy = sy / s, uz = sz / s;
      if (!opts.skipX) {
        this.addQuad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1],
          [[0, 0], [uz, 0], [uz, uy], [0, uy]], c);
        this.addQuad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0],
          [[0, 0], [uz, 0], [uz, uy], [0, uy]], c);
      }
      if (!opts.skipZ) {
        this.addQuad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1],
          [[0, 0], [ux, 0], [ux, uy], [0, uy]], c);
        this.addQuad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0],
          [[0, 0], [ux, 0], [ux, uy], [0, uy]], c);
      }
      if (!opts.skipTop) {
        this.addQuad([x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0],
          [[0, 0], [0, uz], [ux, uz], [ux, 0]], c);
      }
      if (!opts.skipBottom) {
        this.addQuad([x0, y0, z1], [x0, y0, z0], [x1, y0, z0], [x1, y0, z1],
          [[0, 0], [0, uz], [ux, uz], [ux, 0]], c);
      }
    }

    addPlaneQuad(a, b, c, d, repeatX, repeatY, color) {
      this.addQuad(a, b, c, d,
        [[0, 0], [repeatX, 0], [repeatX, repeatY], [0, repeatY]], color);
    }

    toGeometry(candles) {
      const n = this.n;
      const gpos = new Float32Array(n * 3);
      const gnrm = new Float32Array(n * 3);
      const guv = new Float32Array(n * 2);
      const gcol = new Float32Array(n * 3);
      const gglow = new Float32Array(n * 3);

      for (let i = 0; i < n; i++) {
        const x = this.pos[i * 3], y = this.pos[i * 3 + 1], z = this.pos[i * 3 + 2];
        gpos[i * 3] = x; gpos[i * 3 + 1] = y; gpos[i * 3 + 2] = z;
        gnrm[i * 3] = this.nrm[i * 3];
        gnrm[i * 3 + 1] = this.nrm[i * 3 + 1];
        gnrm[i * 3 + 2] = this.nrm[i * 3 + 2];
        guv[i * 2] = this.uv[i * 2];
        guv[i * 2 + 1] = this.uv[i * 2 + 1];

        // AO
        let ao;
        if (this.aoMode === 'wall') ao = 0.5 + 0.5 * Math.min(1, y / 1.9);
        else if (this.aoMode === 'floor') ao = 0.88 + 0.12 * Math.abs(Math.sin(x * 3.7 + z * 2.3));
        else if (this.aoMode === 'ceiling') ao = 0.45;
        else ao = 0.72 + 0.28 * Math.min(1, y / 1.6);

        gcol[i * 3] = this.col[i * 3] * ao;
        gcol[i * 3 + 1] = this.col[i * 3 + 1] * ao;
        gcol[i * 3 + 2] = this.col[i * 3 + 2] * ao;

        let gr = 0, gg = 0, gb = 0;
        if (candles) {
          for (let k = 0; k < candles.length; k++) {
            const cd = candles[k];
            const dx = x - cd.x, dy = y - cd.y, dz = z - cd.z;
            const d2 = dx * dx + dy * dy + dz * dz;
            if (d2 < 45) {
              const d = Math.sqrt(d2);
              const f = 1 - d / 6.7;
              if (f > 0) {
                const k2 = f * f * cd.power * 0.55;
                gr += 1.0 * k2;
                gg += 0.56 * k2;
                gb += 0.22 * k2;
              }
            }
          }
        }
        gglow[i * 3] = Math.min(1.1, gr);
        gglow[i * 3 + 1] = Math.min(0.82, gg);
        gglow[i * 3 + 2] = Math.min(0.58, gb);
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(gpos, 3));
      geo.setAttribute('normal', new THREE.BufferAttribute(gnrm, 3));
      geo.setAttribute('uv', new THREE.BufferAttribute(guv, 2));
      geo.setAttribute('color', new THREE.BufferAttribute(gcol, 3));
      geo.setAttribute('aGlow', new THREE.BufferAttribute(gglow, 3));
      const use16 = n < 65536;
      geo.setIndex(new THREE.BufferAttribute(use16 ? new Uint16Array(this.idx) : new Uint32Array(this.idx), 1));
      geo.computeBoundingSphere();
      return geo;
    }
  }

  function ensureAttrs(geo, color, glow) {
    const count = geo.attributes.position.count;
    if (!geo.attributes.color) {
      const arr = new Float32Array(count * 3);
      const c = color || [1, 1, 1];
      for (let i = 0; i < count; i++) {
        arr[i * 3] = c[0]; arr[i * 3 + 1] = c[1]; arr[i * 3 + 2] = c[2];
      }
      geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
    }
    if (!geo.attributes.aGlow) {
      const arr = new Float32Array(count * 3);
      const g = glow || [0, 0, 0];
      for (let i = 0; i < count; i++) {
        arr[i * 3] = g[0]; arr[i * 3 + 1] = g[1]; arr[i * 3 + 2] = g[2];
      }
      geo.setAttribute('aGlow', new THREE.BufferAttribute(arr, 3));
    }
    return geo;
  }

  const NOTE_TEXTS = [
    {
      head: 'СТРАНИЦА ИЗ ДНЕВНИКА',
      text: 'Они не прячутся. Они ждут, пока ты сам придёшь.\n\nЯ слышу пение за стеной уже третий час. Оно не приближается и не удаляется. Просто поёт.',
    },
    {
      head: 'ВЫРЕЗКА ИЗ ГАЗЕТЫ',
      text: 'ПРОПАВШИЕ БЕЗ ВЕСТИ: 14 ЧЕЛОВЕК ЗА ПОЛГОДА.\n\nПолиция не спускается в катакомбы. Местные говорят, что внизу живут те, кто ушёл от света добровольно. Мой редактор считает это городской легендой. Я — нет.',
    },
    {
      head: 'НАДПИСЬ НА СТЕНЕ',
      text: 'СВЕТ — ЭТО ПРИГЛАШЕНИЕ.\n\nЧем ярче горит фонарь, тем быстрее они тебя находят. Если услышишь шаги — присядь и замри. Ступай тихо.',
    },
    {
      head: 'ЗАПИСКА, ПРИБИТАЯ ГВОЗДЁМ',
      text: 'Три печати. Без них решётка не откроется.\n\nПечати лежат там, где они поют. Если пение стихло — беги. Если пение рядом — не дыши.',
    },
    {
      head: 'ДНЕВНИК, ПОСЛЕДНЯЯ СТРАНИЦА',
      text: 'Я спрятался в шкафу. Он стоял рядом. Я слышал, как он дышит.\n\nНе включай фонарь, когда он рядом. И не смотри ему в глаза.',
    },
  ];

  class Level {
    constructor(scene, textures, seed) {
      this.scene = scene;
      this.tex = textures;
      this.seed = seed || (Date.now() % 100000);
      this.rand = mulberry32(this.seed);
      this.grid = [];
      this.candles = [];
      this.colliders = [];
      this.interactables = [];
      this.hideSpots = [];
      this.cultistSpawns = [];
      this.flames = [];
      this.tablets = [];
      this.group = new THREE.Group();
      this.scene.add(this.group);
      this.materials = {};
      this.occupied = new Set();
      this.startCell = { c: 1, r: 1 };
      this.exitCell = null;
      this.exitSide = 'e';
      this.gate = null;
      this.startYaw = 0;
      this.time = 0;
      this.build();
    }

    // ---------------------------------------------------------- helpers
    key(c, r) { return c + ',' + r; }

    cellToWorld(c, r, y) {
      return new THREE.Vector3(
        (c - (GW - 1) / 2) * CELL,
        y || 0,
        (r - (GH - 1) / 2) * CELL
      );
    }

    worldToCell(x, z) {
      return {
        c: Math.round(x / CELL + (GW - 1) / 2),
        r: Math.round(z / CELL + (GH - 1) / 2),
      };
    }

    isWall(c, r) {
      if (c < 0 || r < 0 || c >= GW || r >= GH) return true;
      return this.grid[r][c] === 1;
    }

    inBounds(c, r) {
      return c > 0 && r > 0 && c < GW - 1 && r < GH - 1;
    }

    isBlocked(x, z, radius) {
      const r = radius || 0.34;
      const pts = [[-r, -r], [r, -r], [-r, r], [r, r]];
      for (let i = 0; i < 4; i++) {
        const cell = this.worldToCell(x + pts[i][0], z + pts[i][1]);
        if (this.isWall(cell.c, cell.r)) return true;
      }
      for (let i = 0; i < this.colliders.length; i++) {
        const b = this.colliders[i];
        if (x > b.x0 - r && x < b.x1 + r && z > b.z0 - r && z < b.z1 + r) return true;
      }
      return false;
    }

    lineOfSight(x1, z1, x2, z2) {
      const dx = x2 - x1, dz = z2 - z1;
      const dist = Math.hypot(dx, dz);
      const steps = Math.ceil(dist / 0.28);
      for (let i = 1; i < steps; i++) {
        const t = i / steps;
        const cell = this.worldToCell(x1 + dx * t, z1 + dz * t);
        if (this.isWall(cell.c, cell.r)) return false;
      }
      return true;
    }

    addCollider(cx, cz, sx, sz) {
      this.colliders.push({
        x0: cx - sx / 2, x1: cx + sx / 2,
        z0: cz - sz / 2, z1: cz + sz / 2,
      });
    }

    // ---------------------------------------------------------- генерация
    generate() {
      const grid = [];
      for (let r = 0; r < GH; r++) grid.push(new Array(GW).fill(1));
      const stack = [[1, 1]];
      grid[1][1] = 0;
      const dirs = [[2, 0], [-2, 0], [0, 2], [0, -2]];
      while (stack.length) {
        const [c, r] = stack[stack.length - 1];
        const order = shuffle(dirs.slice(), this.rand);
        let moved = false;
        for (let i = 0; i < order.length; i++) {
          const nc = c + order[i][0], nr = r + order[i][1];
          if (nc > 0 && nr > 0 && nc < GW - 1 && nr < GH - 1 && grid[nr][nc] === 1) {
            grid[r + order[i][1] / 2][c + order[i][0] / 2] = 0;
            grid[nr][nc] = 0;
            stack.push([nc, nr]);
            moved = true;
            break;
          }
        }
        if (!moved) stack.pop();
      }

      // петли
      for (let r = 1; r < GH - 1; r++) {
        for (let c = 1; c < GW - 1; c++) {
          if (grid[r][c] !== 1) continue;
          const h = grid[r][c - 1] === 0 && grid[r][c + 1] === 0;
          const v = grid[r - 1][c] === 0 && grid[r + 1][c] === 0;
          if ((h || v) && this.rand() < 0.24) grid[r][c] = 0;
        }
      }

      // залы
      const rooms = [
        { c0: 8, r0: 8, c1: 12, r1: 12, type: 'ritual' },
        { c0: 2, r0: 14, c1: 6, r1: 18, type: 'crypt' },
        { c0: 14, r0: 2, c1: 18, r1: 6, type: 'crypt' },
        { c0: 14, r0: 14, c1: 18, r1: 18, type: 'crypt' },
      ];
      for (const room of rooms) {
        for (let r = room.r0; r <= room.r1; r++) {
          for (let c = room.c0; c <= room.c1; c++) {
            if (this.inBounds(c, r)) grid[r][c] = 0;
          }
        }
      }
      // стартовая площадка
      grid[1][1] = 0;
      this.rooms = rooms;
      this.grid = grid;
    }

    computeDistances() {
      const dist = [];
      for (let r = 0; r < GH; r++) dist.push(new Int32Array(GW).fill(-1));
      const q = [[this.startCell.c, this.startCell.r]];
      dist[this.startCell.r][this.startCell.c] = 0;
      let head = 0;
      const D = [[1, 0], [-1, 0], [0, 1], [0, -1]];
      while (head < q.length) {
        const [c, r] = q[head++];
        for (let i = 0; i < 4; i++) {
          const nc = c + D[i][0], nr = r + D[i][1];
          if (!this.isWall(nc, nr) && this.inBounds(nc, nr) && dist[nr][nc] === -1) {
            dist[nr][nc] = dist[r][c] + 1;
            q.push([nc, nr]);
          }
        }
      }
      this.dist = dist;
      return dist;
    }

    chooseExit() {
      let best = null, bestD = -1;
      for (let r = 1; r < GH - 1; r++) {
        for (let c = 1; c < GW - 1; c++) {
          if (this.grid[r][c] !== 0) continue;
          if (c === this.startCell.c && r === this.startCell.r) continue;
          const border = c === 1 || c === GW - 2 || r === 1 || r === GH - 2;
          if (!border) continue;
          const d = this.dist[r][c];
          if (d > bestD) { bestD = d; best = { c, r }; }
        }
      }
      this.exitCell = best || { c: GW - 2, r: GH - 2 };
      if (this.exitCell.c === 1) this.exitSide = 'w';
      else if (this.exitCell.c === GW - 2) this.exitSide = 'e';
      else if (this.exitCell.r === 1) this.exitSide = 'n';
      else this.exitSide = 's';
    }

    // ---------------------------------------------------------- материалы
    makeMaterials() {
      const t = this.tex;
      const M = C.PS1.PS1Material;
      this.materials = {
        wall: new M({ map: t.wall }),
        floor: new M({ map: t.floor }),
        ceiling: new M({ map: t.ceiling }),
        wood: new M({ map: t.wood }),
        stone: new M({ map: t.stone }),
        cloth: new M({ map: t.cloth, side: THREE.DoubleSide }),
        metal: new M({ map: t.metal }),
        bone: new M({ map: t.bone }),
        candle: new M({ map: t.stone, tint: 0xd9c58c }),
      };
    }

    // ---------------------------------------------------------- оболочка
    buildShell() {
      this.wallB = new Builder('wall');
      this.floorB = new Builder('floor');
      this.ceilB = new Builder('ceiling');

      const S = CELL;
      for (let r = 0; r < GH; r++) {
        for (let c = 0; c < GW; c++) {
          if (this.grid[r][c] !== 0) continue;
          const p = this.cellToWorld(c, r, 0);
          const x0 = p.x - S / 2, x1 = p.x + S / 2;
          const z0 = p.z - S / 2, z1 = p.z + S / 2;

          // пол (2x2 повтора)
          this.floorB.addQuad(
            [x0, 0, z0], [x0, 0, z1], [x1, 0, z1], [x1, 0, z0],
            [[0, 0], [0, 2], [2, 2], [2, 0]], [1, 1, 1]
          );
          // потолок
          this.ceilB.addQuad(
            [x0, WALL_H, z0], [x1, WALL_H, z0], [x1, WALL_H, z1], [x0, WALL_H, z1],
            [[0, 0], [2, 0], [2, 2], [0, 2]], [1, 1, 1]
          );

          // стены: где сосед — стена.
          // Порядок вершин — против часовой стрелки со стороны комнаты,
          // иначе FrontSide отсекает стены как обратные.
          const tone = 0.86 + this.rand() * 0.2;
          if (this.isWall(c + 1, r)) {
            this.wallB.addQuad(
              [x1, 0, z0], [x1, 0, z1], [x1, WALL_H, z1], [x1, WALL_H, z0],
              [[0, 0], [2, 0], [2, 1.8], [0, 1.8]], [tone, tone, tone]
            );
          }
          if (this.isWall(c - 1, r)) {
            this.wallB.addQuad(
              [x0, 0, z1], [x0, 0, z0], [x0, WALL_H, z0], [x0, WALL_H, z1],
              [[0, 0], [2, 0], [2, 1.8], [0, 1.8]], [tone, tone, tone]
            );
          }
          if (this.isWall(c, r + 1)) {
            this.wallB.addQuad(
              [x1, 0, z1], [x0, 0, z1], [x0, WALL_H, z1], [x1, WALL_H, z1],
              [[0, 0], [2, 0], [2, 1.8], [0, 1.8]], [tone, tone, tone]
            );
          }
          if (this.isWall(c, r - 1)) {
            this.wallB.addQuad(
              [x0, 0, z0], [x1, 0, z0], [x1, WALL_H, z0], [x0, WALL_H, z0],
              [[0, 0], [2, 0], [2, 1.8], [0, 1.8]], [tone, tone, tone]
            );
          }
        }
      }
    }

    wallSides(c, r) {
      const out = [];
      if (this.isWall(c + 1, r)) out.push({ dx: 1, dz: 0, side: 'e' });
      if (this.isWall(c - 1, r)) out.push({ dx: -1, dz: 0, side: 'w' });
      if (this.isWall(c, r + 1)) out.push({ dx: 0, dz: 1, side: 's' });
      if (this.isWall(c, r - 1)) out.push({ dx: 0, dz: -1, side: 'n' });
      return out;
    }

    // ---------------------------------------------------------- декор залов
    buildRooms() {
      this.stoneB = new Builder('prop');
      this.woodB = new Builder('prop');
      this.clothB = new Builder('prop');
      this.metalB = new Builder('prop');
      this.boneB = new Builder('prop');
      this.candleB = new Builder('prop');

      const ritual = this.rooms[0];
      const rp = this.cellToWorld((ritual.c0 + ritual.c1) / 2, (ritual.r0 + ritual.r1) / 2, 0);

      // алтарь
      this.stoneB.addBox(rp.x, 0.48, rp.z, 1.5, 0.96, 0.95, { uvScale: 1.1, color: [0.9, 0.88, 0.82] });
      this.stoneB.addBox(rp.x, 1.02, rp.z, 1.7, 0.12, 1.15, { uvScale: 1.1, color: [1, 0.98, 0.9] });
      this.addCollider(rp.x, rp.z, 1.7, 1.15);

      // колонны по углам зала
      for (const [dc, dr] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        const p = this.cellToWorld((ritual.c0 + ritual.c1) / 2 + dc * 1.7, (ritual.r0 + ritual.r1) / 2 + dr * 1.7, 0);
        this.stoneB.addBox(p.x, WALL_H / 2, p.z, 0.55, WALL_H, 0.55, { uvScale: 1.0, color: [0.82, 0.8, 0.74] });
        this.stoneB.addBox(p.x, WALL_H - 0.18, p.z, 0.8, 0.36, 0.8, { uvScale: 1.0, color: [0.9, 0.88, 0.8] });
        this.addCollider(p.x, p.z, 0.8, 0.8);
      }

      // свечи вокруг алтаря
      const candleRing = 6;
      for (let i = 0; i < candleRing; i++) {
        const a = (i / candleRing) * Math.PI * 2 + 0.3;
        const cx = rp.x + Math.cos(a) * 2.1;
        const cz = rp.z + Math.sin(a) * 2.1;
        this.addCandle(cx, 0.0, cz, null, 1.15);
      }

      // кости и кровь
      for (let i = 0; i < 9; i++) {
        const a = this.rand() * Math.PI * 2;
        const d = 1.2 + this.rand() * 2.8;
        this.addBonePile(rp.x + Math.cos(a) * d, rp.z + Math.sin(a) * d);
      }
      this.addBloodDecal(rp.x + 0.4, rp.z - 0.9, 1.4);
      this.addBloodDecal(rp.x - 1.1, rp.z + 0.6, 1.0);

      // цепи под потолком
      for (let i = 0; i < 5; i++) {
        const cx = rp.x + (this.rand() - 0.5) * 4.6;
        const cz = rp.z + (this.rand() - 0.5) * 4.6;
        const len = 0.7 + this.rand() * 1.1;
        this.metalB.addBox(cx, WALL_H - len / 2, cz, 0.035, len, 0.035, { uvScale: 0.6, color: [0.7, 0.7, 0.72] });
        this.metalB.addBox(cx, WALL_H - len - 0.12, cz, 0.22, 0.22, 0.22, { uvScale: 0.5, color: [0.6, 0.6, 0.62] });
      }

      // склепы: саркофаги у стен
      for (let i = 1; i < this.rooms.length; i++) {
        const room = this.rooms[i];
        const cc = Math.round((room.c0 + room.c1) / 2);
        const cr = Math.round((room.r0 + room.r1) / 2);
        const center = this.cellToWorld(cc, cr, 0);
        for (let k = 0; k < 3; k++) {
          const a = this.rand() * Math.PI * 2;
          const rad = 1.6 + this.rand() * 1.6;
          const px = center.x + Math.cos(a) * rad;
          const pz = center.z + Math.sin(a) * rad;
          const cell = this.worldToCell(px, pz);
          if (this.isWall(cell.c, cell.r)) continue;
          this.addSarcophagus(px, pz, this.rand() * Math.PI * 2);
        }
        // свеча в центре склепа
        this.addCandle(center.x, 0, center.z, null, 1.0);
      }
    }

    addSarcophagus(x, z, yaw) {
      // повёрнутый саркофаг: строим как бокс с осями вдоль и поперёк
      const along = Math.abs(Math.cos(yaw)) > 0.5;
      const sx = along ? 2.05 : 0.9;
      const sz = along ? 0.9 : 2.05;
      this.stoneB.addBox(x, 0.38, z, sx, 0.76, sz, { uvScale: 1.2, color: [0.86, 0.84, 0.78] });
      this.stoneB.addBox(x, 0.83, z, sx + 0.1, 0.14, sz + 0.1, { uvScale: 1.2, color: [0.95, 0.93, 0.84] });
      this.addCollider(x, z, sx, sz);
      // маленькая костяная кучка рядом
      if (this.rand() < 0.5) this.addBonePile(x + (sx / 2 + 0.35), z + 0.2);
    }

    addBonePile(x, z) {
      const c = this.worldToCell(x, z);
      if (this.isWall(c.c, c.r)) return;
      this.boneB.addBox(x, 0.07, z, 0.5, 0.12, 0.3, { uvScale: 0.6, color: [0.9, 0.88, 0.76] });
      this.boneB.addBox(x + 0.18, 0.08, z - 0.16, 0.05, 0.05, 0.45, { uvScale: 0.5, color: [0.95, 0.92, 0.8] });
      if (this.rand() < 0.6) {
        const skull = new THREE.Mesh(
          ensureAttrs(new THREE.IcosahedronGeometry(0.12, 0), [0.92, 0.9, 0.78]),
          this.materials.bone
        );
        skull.position.set(x - 0.22, 0.13, z + 0.2);
        skull.rotation.set(this.rand() * 2, this.rand() * 2, this.rand() * 2);
        this.group.add(skull);
      }
    }

    addCandle(x, y, z, wallNormal, power) {
      const cy = y || 0;
      const px = x, pz = z;
      let topY = cy + 0.2;
      if (wallNormal) {
        // настенная свеча-держатель
        this.stoneB.addBox(px, 1.42, pz, 0.22, 0.08, 0.22, { uvScale: 0.5, color: [0.8, 0.78, 0.72] });
        topY = 1.62;
      }
      this.candleB.addBox(px, topY - 0.1, pz, 0.055, 0.24, 0.055, { uvScale: 0.2, color: [1, 0.95, 0.8] });
      this.candles.push({ x: px, y: topY + 0.02, z: pz, power: power || 1.0 });
      this.flameDefs = this.flameDefs || [];
      this.flameDefs.push({ x: px, y: topY + 0.12, z: pz, phase: this.rand() * 100, scale: 0.32 + this.rand() * 0.1 });
    }

    // ---------------------------------------------------------- реквизит
    placeProps() {
      const cells = [];
      for (let r = 1; r < GH - 1; r++) {
        for (let c = 1; c < GW - 1; c++) {
          if (this.grid[r][c] === 0) cells.push({ c, r });
        }
      }
      shuffle(cells, this.rand);

      let crates = 0, barrels = 0, banners = 0, puddles = 0, niches = 0;
      for (const cell of cells) {
        if (this.occupied.has(this.key(cell.c, cell.r))) continue;
        const sides = this.wallSides(cell.c, cell.r);
        if (!sides.length) continue;
        const p = this.cellToWorld(cell.c, cell.r, 0);
        const nearStart = Math.abs(cell.c - this.startCell.c) + Math.abs(cell.r - this.startCell.r) < 2;
        if (nearStart) continue;

        // лужи
        if (puddles < 14 && this.rand() < 0.06) {
          this.addPuddle(p.x + (this.rand() - 0.5) * 1.6, p.z + (this.rand() - 0.5) * 1.6);
          puddles++;
        }

        const wall = sides[Math.floor(this.rand() * sides.length)];
        const wx = p.x + wall.dx * (CELL / 2);
        const wz = p.z + wall.dz * (CELL / 2);

        // знамёна на стенах
        if (banners < 12 && this.rand() < 0.09) {
          this.addBanner(wx, wz, wall, p);
          banners++;
        }
        // ниши с костями
        if (niches < 10 && this.rand() < 0.06) {
          const nx = p.x + wall.dx * (CELL / 2 - 0.22);
          const nz = p.z + wall.dz * (CELL / 2 - 0.22);
          this.stoneB.addBox(nx, 1.25, nz, 0.34, 0.7, 0.14, {
            uvScale: 0.6, color: [0.55, 0.52, 0.46], skipZ: false,
          });
          this.boneB.addBox(nx, 1.0, nz, 0.3, 0.16, 0.16, { uvScale: 0.4, color: [0.92, 0.9, 0.78] });
          niches++;
        }

        // сундуки
        if (crates < 9 && this.rand() < 0.07) {
          const cx = p.x + wall.dx * (CELL / 2 - 0.5);
          const cz = p.z + wall.dz * (CELL / 2 - 0.5);
          this.woodB.addBox(cx, 0.32, cz, 0.8, 0.64, 0.55, { uvScale: 0.7, color: [0.9, 0.85, 0.75] });
          this.woodB.addBox(cx, 0.68, cz, 0.86, 0.08, 0.6, { uvScale: 0.7, color: [1, 0.95, 0.85] });
          this.addCollider(cx, cz, 0.86, 0.6);
          crates++;
        }

        // бочки
        if (barrels < 8 && this.rand() < 0.05) {
          const bx = p.x + wall.dx * (CELL / 2 - 0.55);
          const bz = p.z + wall.dz * (CELL / 2 - 0.55);
          const barrel = new THREE.Mesh(
            ensureAttrs(new THREE.CylinderGeometry(0.3, 0.32, 0.85, 8, 1), [0.95, 0.9, 0.8]),
            this.materials.wood
          );
          barrel.position.set(bx, 0.43, bz);
          this.group.add(barrel);
          this.metalB.addBox(bx, 0.62, bz, 0.66, 0.05, 0.66, { uvScale: 0.5, color: [0.7, 0.7, 0.7] });
          this.metalB.addBox(bx, 0.24, bz, 0.66, 0.05, 0.66, { uvScale: 0.5, color: [0.7, 0.7, 0.7] });
          this.addCollider(bx, bz, 0.66, 0.66);
          barrels++;
        }
      }

      // факелы-свечи в коридорах
      let wallCandles = 0;
      for (const cell of cells) {
        if (wallCandles >= 26) break;
        if (this.occupied.has(this.key(cell.c, cell.r))) continue;
        const sides = this.wallSides(cell.c, cell.r);
        if (!sides.length) continue;
        if (this.rand() > 0.12) continue;
        const wall = sides[Math.floor(this.rand() * sides.length)];
        const p = this.cellToWorld(cell.c, cell.r, 0);
        this.addCandle(
          p.x + wall.dx * (CELL / 2 - 0.2),
          1.35,
          p.z + wall.dz * (CELL / 2 - 0.2),
          wall,
          1.0
        );
        wallCandles++;
      }
    }

    addBanner(wx, wz, wall, p) {
      const nx = wall.dx, nz = wall.dz;
      const tx = nz, tz = -nx;
      const off = 0.035;
      const w = 0.55 + this.rand() * 0.35;
      const top = 2.55, bot = 1.15 + this.rand() * 0.3;
      const cx = wx - nx * off, cz = wz - nz * off;
      const x0 = cx - tx * w, z0 = cz - tz * w;
      const x1 = cx + tx * w, z1 = cz + tz * w;
      const sag = 0.08 + this.rand() * 0.1;
      // два треугольника, чтобы низ был рваным
      this.clothB.addQuad(
        [x0, bot, z0], [x1, bot, z1], [x1, top, z1], [x0, top, z0],
        [[0, 0], [1, 0], [1, 1], [0, 1]],
        [0.9, 0.75, 0.7]
      );
      // тёмная кайма
      this.clothB.addQuad(
        [x0, bot + 0.02, z0], [x1, bot + 0.02, z1], [x1, bot + 0.12, z1], [x0, bot + 0.12, z0],
        [[0, 0], [1, 0], [1, 0.1], [0, 0.1]],
        [0.45, 0.4, 0.38]
      );
      // свисающие лоскуты
      for (let i = 0; i < 3; i++) {
        const t = (i + 0.5) / 3;
        const lx = x0 + (x1 - x0) * t;
        const lz = z0 + (z1 - z0) * t;
        this.clothB.addBox(lx, bot - sag, lz, 0.1, sag * 2, 0.02, { uvScale: 0.3, color: [0.7, 0.6, 0.55] });
      }
    }

    addPuddle(x, z) {
      const c = this.worldToCell(x, z);
      if (this.isWall(c.c, c.r)) return;
      const geo = new THREE.PlaneGeometry(1.4 + this.rand() * 1.6, 1.0 + this.rand() * 1.2);
      const mat = new THREE.MeshBasicMaterial({
        map: this.tex.puddle,
        transparent: true,
        depthWrite: false,
        opacity: 0.85,
        color: 0x8899aa,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.rotation.z = this.rand() * Math.PI;
      mesh.position.set(x, 0.012, z);
      this.group.add(mesh);
      this.decals = this.decals || [];
      this.decals.push(mesh);
    }

    addBloodDecal(x, z, scale) {
      const geo = new THREE.PlaneGeometry(scale, scale);
      const mat = new THREE.MeshBasicMaterial({
        map: this.tex.blood,
        transparent: true,
        depthWrite: false,
        opacity: 0.7,
        color: 0x8a4436,
        polygonOffset: true,
        polygonOffsetFactor: -3,
        polygonOffsetUnits: -3,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.rotation.z = this.rand() * Math.PI;
      mesh.position.set(x, 0.016, z);
      this.group.add(mesh);
    }

    addSigil(x, z) {
      const geo = new THREE.PlaneGeometry(4.4, 4.4);
      const mat = new THREE.MeshBasicMaterial({
        map: this.tex.sigil,
        transparent: true,
        depthWrite: false,
        opacity: 0.5,
        color: 0xff6a4a,
        polygonOffset: true,
        polygonOffsetFactor: -4,
        polygonOffsetUnits: -4,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set(x, 0.018, z);
      this.group.add(mesh);
    }

    // ---------------------------------------------------------- предметы
    placeItems() {
      const ritual = this.rooms[0];
      const rp = this.cellToWorld((ritual.c0 + ritual.c1) / 2, (ritual.r0 + ritual.r1) / 2, 0);
      this.addSigil(rp.x, rp.z);
      this.addTablet(rp.x, 1.45, rp.z, 'Печать на алтаре');

      // две печати в склепах
      const crypts = shuffle([1, 2, 3], this.rand).slice(0, 2);
      for (const idx of crypts) {
        const room = this.rooms[idx];
        const c = Math.round((room.c0 + room.c1) / 2);
        const r = Math.round((room.r0 + room.r1) / 2);
        const p = this.cellToWorld(c, r, 0);
        // пьедестал
        this.stoneB.addBox(p.x + 0.7, 0.5, p.z + 0.6, 0.55, 1.0, 0.55, { uvScale: 0.8, color: [0.9, 0.88, 0.8] });
        this.addCollider(p.x + 0.7, p.z + 0.6, 0.6, 0.6);
        this.addCandle(p.x + 1.25, 0, p.z + 0.6, null, 1.0);
        this.addTablet(p.x + 0.7, 1.28, p.z + 0.6, 'Печать');
        this.occupied.add(this.key(c, r));
      }

      // батарейки
      const candidates = [];
      for (let r = 1; r < GH - 1; r++) {
        for (let c = 1; c < GW - 1; c++) {
          if (this.grid[r][c] !== 0) continue;
          if (this.occupied.has(this.key(c, r))) continue;
          if (this.dist[r][c] < 5) continue;
          candidates.push({ c, r });
        }
      }
      shuffle(candidates, this.rand);
      for (let i = 0; i < 6 && i < candidates.length; i++) {
        const cell = candidates[i];
        const p = this.cellToWorld(cell.c, cell.r, 0);
        this.addBattery(p.x + (this.rand() - 0.5) * 1.2, p.z + (this.rand() - 0.5) * 1.2);
        this.occupied.add(this.key(cell.c, cell.r));
      }

      // записки
      const freeForNotes = candidates.filter((c) => !this.occupied.has(this.key(c.c, c.r)));
      shuffle(freeForNotes, this.rand);
      for (let i = 0; i < NOTE_TEXTS.length; i++) {
        const cell = freeForNotes[i % freeForNotes.length];
        if (!cell) break;
        const p = this.cellToWorld(cell.c, cell.r, 0);
        this.addNote(p.x + (this.rand() - 0.5) * 1.0, p.z + (this.rand() - 0.5) * 1.0, NOTE_TEXTS[i]);
        this.occupied.add(this.key(cell.c, cell.r));
      }
    }

    addTablet(x, y, z, label) {
      const group = new THREE.Group();
      const mat = new C.PS1.PS1Material({ map: this.tex.stone, tint: 0xd8a850 });
      const mesh = new THREE.Mesh(ensureAttrs(new THREE.BoxGeometry(0.36, 0.08, 0.48), [1, 0.9, 0.65], [0.18, 0.09, 0.02]), mat);
      group.add(mesh);
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({
        map: this.tex.glow,
        color: 0xffc46a,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        opacity: 0.6,
      }));
      glow.scale.set(1.5, 1.5, 1);
      group.add(glow);
      group.position.set(x, y, z);
      this.group.add(group);
      const item = {
        kind: 'tablet',
        pos: group.position.clone(),
        radius: 2.0,
        mesh: group,
        label: label || 'Печать',
        baseY: y,
        active: true,
        glow,
      };
      this.interactables.push(item);
      this.tablets.push(item);
      return item;
    }

    addBattery(x, z) {
      const c = this.worldToCell(x, z);
      if (this.isWall(c.c, c.r)) return;
      const group = new THREE.Group();
      const mat = new THREE.MeshBasicMaterial({ color: 0x5d6b4a });
      const mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.2, 6), mat);
      group.add(mesh);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.03, 6), new THREE.MeshBasicMaterial({ color: 0xc9b06a }));
      cap.position.y = 0.115;
      group.add(cap);
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({
        map: this.tex.glow,
        color: 0x88cc66,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        opacity: 0.35,
      }));
      glow.scale.set(0.55, 0.55, 1);
      group.add(glow);
      group.position.set(x, 0.14, z);
      this.group.add(group);
      this.interactables.push({
        kind: 'battery',
        pos: group.position.clone(),
        radius: 1.5,
        mesh: group,
        label: 'Батарея',
        active: true,
      });
    }

    addNote(x, z, data) {
      const c = this.worldToCell(x, z);
      if (this.isWall(c.c, c.r)) return;
      // ищем стену рядом, вешаем на неё
      const sides = this.wallSides(c.c, c.r);
      const group = new THREE.Group();
      const geo = new THREE.PlaneGeometry(0.34, 0.42);
      const mat = new THREE.MeshBasicMaterial({ map: this.tex.paper, color: 0xcbbd96, side: THREE.DoubleSide });
      const paper = new THREE.Mesh(geo, mat);
      group.add(paper);
      let x2 = x, z2 = z, yaw = 0, y = 1.2;
      if (sides.length) {
        const wall = sides[Math.floor(this.rand() * sides.length)];
        x2 = x + wall.dx * (CELL / 2 - 0.06);
        z2 = z + wall.dz * (CELL / 2 - 0.06);
        yaw = Math.atan2(-wall.dx, -wall.dz);
        group.position.set(x2, y, z2);
        group.rotation.y = yaw;
      } else {
        group.position.set(x, 0.05, z);
        group.rotation.x = -Math.PI / 2;
      }
      this.group.add(group);
      this.interactables.push({
        kind: 'note',
        pos: group.position.clone(),
        radius: 1.9,
        mesh: group,
        label: 'Записка',
        data,
        active: true,
      });
    }

    placeHideSpots() {
      const cells = [];
      for (let r = 1; r < GH - 1; r++) {
        for (let c = 1; c < GW - 1; c++) {
          if (this.grid[r][c] !== 0) continue;
          if (this.occupied.has(this.key(c, r))) continue;
          if (this.dist[r][c] < 4) continue;
          const sides = this.wallSides(c, r);
          if (!sides.length) continue;
          cells.push({ c, r, sides });
        }
      }
      shuffle(cells, this.rand);
      const spots = [];
      // один возле выхода, остальные по карте
      const exitAdj = cells.filter((x) => Math.abs(x.c - this.exitCell.c) + Math.abs(x.r - this.exitCell.r) < 3);
      if (exitAdj.length) spots.push(exitAdj[0]);
      for (const cell of cells) {
        if (spots.length >= 6) break;
        if (spots.includes(cell)) continue;
        if (Math.abs(cell.c - this.startCell.c) + Math.abs(cell.r - this.startCell.r) < 3) continue;
        spots.push(cell);
      }
      for (const cell of spots) this.addHideSpot(cell);
    }

    addHideSpot(cell) {
      const p = this.cellToWorld(cell.c, cell.r, 0);
      const wall = cell.sides[Math.floor(this.rand() * cell.sides.length)];
      const nx = wall.dx, nz = wall.dz;
      const cx = p.x + nx * (CELL / 2 - 0.34);
      const cz = p.z + nz * (CELL / 2 - 0.34);
      const alongX = Math.abs(nx) < 0.5; // стена север/юг -> шкаф длиной по X
      const sx = alongX ? 1.25 : 0.62;
      const sz = alongX ? 0.62 : 1.25;
      const group = new THREE.Group();

      // корпус
      this.woodB.addBox(cx, 1.1, cz, sx, 2.2, sz, { uvScale: 0.8, color: [0.9, 0.82, 0.72] });
      this.addCollider(cx, cz, sx, sz);

      // тёмная передняя панель
      const frontOffset = alongX ? { x: 0, z: nz * (sz / 2 + 0.035) } : { x: nx * (sx / 2 + 0.035), z: 0 };
      const panelW = alongX ? sx * 0.82 : 0.1;
      const panelD = alongX ? 0.06 : sz * 0.82;
      const panel = new THREE.Mesh(
        new THREE.BoxGeometry(alongX ? sx * 0.84 : 0.06, 1.75, alongX ? 0.06 : sz * 0.84),
        new THREE.MeshBasicMaterial({ color: 0x070605 })
      );
      panel.position.set(cx + frontOffset.x, 1.05, cz + frontOffset.z);
      group.add(panel);

      // створки
      const doorMat = new C.PS1.PS1Material({ map: this.tex.wood, tint: 0x8f7f6c });
      const dw = alongX ? sx * 0.4 : 0.04;
      const dd = alongX ? 0.04 : sz * 0.4;
      for (const s of [-1, 1]) {
        const door = new THREE.Mesh(
          ensureAttrs(new THREE.BoxGeometry(alongX ? sx * 0.4 : 0.06, 1.8, alongX ? 0.06 : sz * 0.4), [0.85, 0.8, 0.75]),
          doorMat
        );
        door.position.set(
          cx + frontOffset.x + (alongX ? s * sx * 0.22 : nx * 0.04),
          1.05,
          cz + frontOffset.z + (alongX ? nz * 0.04 : s * sz * 0.22)
        );
        group.add(door);
      }

      this.group.add(group);
      // точка, откуда игрок смотрит, сидя внутри
      const inward = { x: -nx, z: -nz };
      const spot = {
        pos: new THREE.Vector3(cx, 0, cz),
        peek: new THREE.Vector3(cx + inward.x * 0.52, 0, cz + inward.z * 0.52),
        stand: new THREE.Vector3(cx + inward.x * 0.95, 0, cz + inward.z * 0.95),
        yaw: Math.atan2(-inward.x, -inward.z),
      };
      const item = {
        kind: 'hide',
        pos: new THREE.Vector3(cx, 1.1, cz),
        radius: 1.9,
        mesh: group,
        label: 'Спрятаться',
        spot,
        active: true,
      };
      this.interactables.push(item);
      this.hideSpots.push(item);
    }

    placeCultists() {
      const cells = [];
      for (let r = 1; r < GH - 1; r++) {
        for (let c = 1; c < GW - 1; c++) {
          if (this.grid[r][c] !== 0) continue;
          if (this.dist[r][c] < 12) continue;
          cells.push({ c, r, d: this.dist[r][c] });
        }
      }
      shuffle(cells, this.rand);
      const picks = [];
      for (const cell of cells) {
        if (picks.length >= 3) break;
        let ok = true;
        for (const p of picks) {
          if (Math.abs(p.c - cell.c) + Math.abs(p.r - cell.r) < 5) { ok = false; break; }
        }
        if (!ok) continue;
        if (Math.abs(cell.c - this.exitCell.c) + Math.abs(cell.r - this.exitCell.r) < 2) continue;
        picks.push(cell);
      }
      this.cultistSpawns = picks.map((p) => this.cellToWorld(p.c, p.r, 0));
      // центру зала — один культист на всякий случай
      if (this.cultistSpawns.length < 3) {
        const p = this.cellToWorld(10, 10, 0);
        this.cultistSpawns.push(p);
      }
    }

    // ---------------------------------------------------------- решётка
    buildGate() {
      const cell = this.exitCell;
      const p = this.cellToWorld(cell.c, cell.r, 0);
      let gx = p.x, gz = p.z, yaw = 0;
      if (this.exitSide === 'w') { gx = p.x - CELL / 2; yaw = Math.PI / 2; }
      if (this.exitSide === 'e') { gx = p.x + CELL / 2; yaw = -Math.PI / 2; }
      if (this.exitSide === 'n') { gz = p.z - CELL / 2; yaw = 0; }
      if (this.exitSide === 's') { gz = p.z + CELL / 2; yaw = Math.PI; }

      const group = new THREE.Group();
      group.position.set(gx, 0, gz);
      group.rotation.y = yaw;
      this.group.add(group);

      const nx = Math.sin(yaw), nz = Math.cos(yaw);
      const tx = Math.cos(yaw), tz = -Math.sin(yaw);
      this.addCandle(gx + nx * 0.55 + tx * 1.5, 0, gz + nz * 0.55 + tz * 1.5, null, 1.2);
      this.addCandle(gx + nx * 0.55 - tx * 1.5, 0, gz + nz * 0.55 - tz * 1.5, null, 1.2);

      // факелы у решётки (до сборки геометрии, чтобы попали в запечённый свет)


      // тёмный проём
      const panel = new THREE.Mesh(
        new THREE.PlaneGeometry(2.0, 2.55),
        new THREE.MeshBasicMaterial({ color: 0x040303, transparent: true, opacity: 1, depthWrite: false })
      );
      panel.position.set(0, 1.28, 0.03);
      group.add(panel);

      // каменная рама
      const frameB = new Builder('prop');
      frameB.addBox(-1.16, 1.45, 0.06, 0.3, 2.9, 0.42, { uvScale: 1.0, color: [0.78, 0.76, 0.7] });
      frameB.addBox(1.16, 1.45, 0.06, 0.3, 2.9, 0.42, { uvScale: 1.0, color: [0.78, 0.76, 0.7] });
      frameB.addBox(0, 2.7, 0.06, 2.62, 0.38, 0.42, { uvScale: 1.0, color: [0.82, 0.8, 0.74] });
      frameB.addBox(0, 0.05, 0.08, 2.1, 0.1, 0.4, { uvScale: 0.8, color: [0.6, 0.58, 0.52] });
      const frame = new THREE.Mesh(frameB.toGeometry(this.candles), this.materials.stone);
      group.add(frame);

      // решётка
      const barsB = new Builder('prop');
      for (let i = -3; i <= 3; i++) {
        barsB.addBox(i * 0.28, 1.3, 0.12, 0.055, 2.5, 0.055, { uvScale: 0.6, color: [0.72, 0.72, 0.75] });
      }
      for (let i = 0; i < 3; i++) {
        barsB.addBox(0, 0.55 + i * 0.85, 0.12, 1.82, 0.06, 0.06, { uvScale: 0.6, color: [0.68, 0.68, 0.7] });
      }
      const bars = new THREE.Mesh(barsB.toGeometry(this.candles), this.materials.metal);
      group.add(bars);

      // три гнезда для печатей
      const sockets = [];
      for (let i = 0; i < 3; i++) {
        const mat = new THREE.MeshBasicMaterial({ color: 0x5a1208 });
        const s = new THREE.Mesh(new THREE.IcosahedronGeometry(0.1, 0), mat);
        s.position.set((i - 1) * 0.42, 2.32, 0.2);
        group.add(s);
        const halo = new THREE.Sprite(new THREE.SpriteMaterial({
          map: this.tex.glow,
          color: 0xff6a3a,
          transparent: true,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          opacity: 0.5,
        }));
        halo.scale.set(0.55, 0.55, 1);
        halo.position.copy(s.position);
        group.add(halo);
        sockets.push({ mesh: s, halo, mat });
      }

      // свет за решёткой
      const lightPlane = new THREE.Mesh(
        new THREE.PlaneGeometry(1.9, 2.45),
        new THREE.MeshBasicMaterial({
          color: 0xffdcae,
          transparent: true,
          opacity: 0,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      lightPlane.position.set(0, 1.28, 0.015);
      group.add(lightPlane);

      // факелы у решётки


      // триггер выхода
      const trigger = new THREE.Vector3(gx + nx * 0.9, 0, gz + nz * 0.9);
      this.gate = {
        group, bars, panel, lightPlane, sockets,
        trigger,
        opened: false,
        openT: 0,
        barsY: 0,
        baseBarsY: bars.position.y,
        world: new THREE.Vector3(gx, 1.3, gz),
      };
      this.interactables.push({
        kind: 'gate',
        pos: this.gate.world.clone(),
        radius: 2.6,
        label: 'Решётка',
        active: true,
      });
    }

    // ---------------------------------------------------------- финал
    finalizeMeshes() {
      const mk = (builder, material) => {
        const geo = builder.toGeometry(this.candles);
        const mesh = new THREE.Mesh(geo, material);
        mesh.frustumCulled = false;
        this.group.add(mesh);
        return mesh;
      };
      mk(this.wallB, this.materials.wall);
      mk(this.floorB, this.materials.floor);
      mk(this.ceilB, this.materials.ceiling);
      mk(this.stoneB, this.materials.stone);
      mk(this.woodB, this.materials.wood);
      mk(this.clothB, this.materials.cloth);
      mk(this.metalB, this.materials.metal);
      mk(this.boneB, this.materials.bone);
      mk(this.candleB, this.materials.candle);
      this.wallB = this.stoneB = this.woodB = this.clothB = this.metalB = this.boneB = this.candleB = this.floorB = this.ceilB = null;

      // пламя
      const flameMat = new THREE.SpriteMaterial({
        map: this.tex.flame,
        color: 0xffb35a,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        opacity: 0.9,
      });
      for (const f of this.flameDefs || []) {
        const s = new THREE.Sprite(flameMat);
        s.position.set(f.x, f.y, f.z);
        s.scale.set(f.scale, f.scale, 1);
        s.userData = { phase: f.phase, base: f.scale };
        this.group.add(s);
        this.flames.push(s);
      }
    }

    // ---------------------------------------------------------- старт
    computeStart() {
      const c = this.startCell.c, r = this.startCell.r;
      const p = this.cellToWorld(c, r, 0);
      this.startPos = p;
      // смотрим в сторону открытого соседа
      const dirs = [[1, 0], [0, 1], [-1, 0], [0, -1]];
      let dx = 1, dz = 0;
      for (const d of dirs) {
        if (!this.isWall(c + d[0], r + d[1])) { dx = d[0]; dz = d[1]; break; }
      }
      this.startYaw = Math.atan2(-dx, -dz);
    }

    build() {
      this.generate();
      this.computeDistances();
      this.chooseExit();
      this.makeMaterials();
      this.buildShell();
      this.buildRooms();
      this.placeItems();
      this.placeProps();
      this.placeHideSpots();
      this.placeCultists();
      this.buildGate();
      this.finalizeMeshes();
      this.computeStart();
    }

    // ---------------------------------------------------------- анимация
    update(dt, time) {
      this.time = time;
      for (const s of this.flames) {
        const u = s.userData;
        const f = 0.86 + 0.14 * Math.sin(time * 13 + u.phase) + 0.06 * Math.sin(time * 27 + u.phase * 2);
        s.scale.set(u.base * f, u.base * (0.9 + 0.1 * f), 1);
      }
      for (const t of this.tablets) {
        if (!t.active) continue;
        t.mesh.rotation.y += dt * 0.8;
        t.mesh.position.y = t.baseY + Math.sin(time * 1.7 + t.baseY) * 0.05;
        if (t.glow) t.glow.material.opacity = 0.45 + 0.15 * Math.sin(time * 3.1 + t.baseY);
        t.pos.copy(t.mesh.position);
      }
      if (this.gate) {
        const g = this.gate;
        if (g.opened && g.openT < 1) {
          g.openT = Math.min(1, g.openT + dt / 2.6);
          const e = 1 - Math.pow(1 - g.openT, 3);
          g.bars.position.y = g.baseBarsY + e * 2.45;
          g.lightPlane.material.opacity = e * 0.9;
          g.panel.material.opacity = 1 - e;
        }
      }
    }

    setSeals(n) {
      if (!this.gate) return;
      for (let i = 0; i < 3; i++) {
        const s = this.gate.sockets[i];
        const on = i < n;
        s.mat.color.setHex(on ? 0xffcf7a : 0x5a1208);
        s.halo.material.color.setHex(on ? 0xffd98a : 0xff6a3a);
        s.halo.material.opacity = on ? 0.9 : 0.45;
      }
    }

    openGate() {
      if (!this.gate || this.gate.opened) return;
      this.gate.opened = true;
      this.gate.openT = 0;
    }

    dispose() {
      this.scene.remove(this.group);
      const seen = new Set();
      this.group.traverse((obj) => {
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material) {
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          for (const m of mats) {
            if (seen.has(m)) continue;
            seen.add(m);
            m.dispose();
          }
        }
      });
    }
  }

  C.Level = Level;
  C.CELL = CELL;
  C.WALL_H = WALL_H;
})();
