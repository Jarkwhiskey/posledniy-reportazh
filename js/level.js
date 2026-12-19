/* ------------------------------------------------------------------
   Генерация катакомб: нерегулярные залы (прихожая, часовня, склепы,
   оссуарий, цистерна, кельи), извилистые галереи разной ширины,
   погребальные ниши-тупики. Реквизит, свет, предметы, решётка.
------------------------------------------------------------------- */
(function () {
  const C = (window.Catacombs = window.Catacombs || {});
  const CELL = 3.2;
  const WALL_H = 2.9;
  const GW = 21;
  const GH = 21;
  const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const SIDE_NAME = { '1,0': 'e', '-1,0': 'w', '0,1': 's', '0,-1': 'n' };

  // Тёплые/холодные оттенки пола и стен по типам помещений
  const TINTS = {
    corridor: [1.0, 1.0, 1.0],
    entry: [1.04, 0.98, 0.88],
    ritual: [1.02, 0.82, 0.74],
    crypt: [0.8, 0.87, 0.98],
    ossuary: [0.97, 0.93, 0.84],
    cistern: [0.68, 0.84, 0.9],
    cell: [0.95, 0.9, 0.82],
    shrine: [1.0, 0.9, 0.8],
  };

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

  // Формы залов: прямоугольник, «восьмиугольник» со срезанными углами,
  // крестовина с широкими рукавами, прямоугольник с вырезанным углом.
  function shapeCells(kind, w, h) {
    const set = new Set();
    const rects = [];
    const addRect = (c0, r0, c1, r1) => {
      rects.push({ c0, r0, c1, r1 });
      for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) set.add(c + ',' + r);
    };
    if (kind === 'chamfer' && w >= 3 && h >= 3) {
      addRect(1, 0, w - 2, 0);
      addRect(0, 1, w - 1, h - 2);
      addRect(1, h - 1, w - 2, h - 1);
    } else if (kind === 'plus' && w >= 4 && h >= 4) {
      const lx = Math.floor((w - 3) / 2), rx = lx + 2;
      const ty = Math.floor((h - 3) / 2), by = ty + 2;
      addRect(lx, 0, rx, h - 1);
      addRect(0, ty, w - 1, by);
    } else if (kind === 'notch' && w >= 3 && h >= 3) {
      addRect(0, 0, w - 1, h - 2);
      addRect(0, h - 1, w - 2, h - 1);
    } else {
      addRect(0, 0, w - 1, h - 1);
    }
    const cells = [];
    for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) if (set.has(c + ',' + r)) cells.push({ c, r });
    return { cells, rects };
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
      this.cellRoom = [];
      this.rooms = [];
      this.niches = [];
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
      this.decoratedWalls = new Set();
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

    isInner(c, r) {
      return c >= 1 && r >= 1 && c <= GW - 2 && r <= GH - 2;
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

    faceKey(c, r, side) { return c + ',' + r + ',' + side; }

    bfs(from) {
      const dist = [];
      for (let r = 0; r < GH; r++) dist.push(new Int16Array(GW).fill(-1));
      const q = [[from.c, from.r]];
      dist[from.r][from.c] = 0;
      let head = 0;
      while (head < q.length) {
        const c = q[head][0], r = q[head][1];
        head++;
        for (let i = 0; i < 4; i++) {
          const nc = c + DIRS[i][0], nr = r + DIRS[i][1];
          if (nc < 0 || nr < 0 || nc >= GW || nr >= GH) continue;
          if (this.grid[nr][nc] !== 0 || dist[nr][nc] !== -1) continue;
          dist[nr][nc] = dist[r][c] + 1;
          q.push([nc, nr]);
        }
      }
      return dist;
    }

    computeDistances() {
      this.dist = this.bfs(this.startCell);
      return this.dist;
    }

    roomsOfType(type) {
      return this.rooms.filter((r) => r.type === type);
    }

    // ---------------------------------------------------------- планировка
    planRoom(type, variants, opts) {
      opts = opts || {};
      const attempts = opts.attempts || 90;
      const area = opts.area || { cMin: 1, cMax: GW - 2, rMin: 1, rMax: GH - 2 };
      let best = null, bestScore = -Infinity;
      for (let i = 0; i < attempts; i++) {
        const v = variants[Math.floor(this.rand() * variants.length)];
        const cMin = area.cMin;
        const cMax = isFinite(area.cMax) ? Math.min(area.cMax, GW - 1 - v.w) : GW - 1 - v.w;
        const rMin = area.rMin;
        const rMax = isFinite(area.rMax) ? Math.min(area.rMax, GH - 1 - v.h) : GH - 1 - v.h;
        if (cMax < cMin || rMax < rMin) continue;
        const c0 = cMin + Math.floor(this.rand() * (cMax - cMin + 1));
        const r0 = rMin + Math.floor(this.rand() * (rMax - rMin + 1));

        // вокруг зала должна остаться хотя бы одна клетка стены
        let clear = true;
        for (let r = r0 - 1; r <= r0 + v.h && clear; r++) {
          for (let c = c0 - 1; c <= c0 + v.w; c++) {
            if (r < 0 || c < 0 || r >= GH || c >= GW || this.grid[r][c] !== 1) { clear = false; break; }
          }
        }
        if (!clear) continue;

        const shape = shapeCells(v.kind, v.w, v.h);
        const cx = c0 + (v.w - 1) / 2, cr = r0 + (v.h - 1) / 2;
        let score = this.rand() * 0.02;
        if (opts.spread) {
          let minD = 99;
          for (const room of this.rooms) {
            const d = Math.abs(room.cx - cx) + Math.abs(room.cr - cr);
            if (d < minD) minD = d;
          }
          score += minD;
        }
        if (score > bestScore) {
          bestScore = score;
          best = { type, shape, c0, r0, v, cx, cr };
        }
        if (!opts.spread) break;
      }
      if (!best) return null;
      return this.commitRoom(best);
    }

    commitRoom(plan) {
      const w = plan.v.w, h = plan.v.h;
      const room = {
        type: plan.type,
        index: this.rooms.length,
        cells: [],
        rects: [],
        bbox: { c0: plan.c0, r0: plan.r0, c1: plan.c0 + w - 1, r1: plan.r0 + h - 1 },
        cx: plan.c0 + (w - 1) / 2,
        cr: plan.r0 + (h - 1) / 2,
        alcoves: [],
      };
      room.id = room.type + room.index;
      for (const rc of plan.shape.rects) {
        room.rects.push({
          c0: rc.c0 + plan.c0, r0: rc.r0 + plan.r0,
          c1: rc.c1 + plan.c0, r1: rc.r1 + plan.r0,
        });
      }
      for (const cell of plan.shape.cells) {
        const c = cell.c + plan.c0, r = cell.r + plan.r0;
        this.grid[r][c] = 0;
        this.cellRoom[r][c] = room.index;
        room.cells.push({ c, r });
      }
      this.rooms.push(room);
      return room;
    }

    generate() {
      const grid = [];
      const cellRoom = [];
      for (let r = 0; r < GH; r++) {
        grid.push(new Array(GW).fill(1));
        cellRoom.push(new Array(GW).fill(-1));
      }
      this.grid = grid;
      this.cellRoom = cellRoom;
      this.rooms = [];
      this.niches = [];

      // 1. Прихожая со лестницей наверх — в случайном углу
      const corner = Math.floor(this.rand() * 4);
      const left = corner % 2 === 0, top = corner < 2;
      const entryArea = {
        cMin: left ? 1 : 16, cMax: left ? 2 : 17,
        rMin: top ? 1 : 16, rMax: top ? 2 : 17,
      };
      let entry = this.planRoom('entry',
        [{ kind: 'rect', w: 3, h: 2 }, { kind: 'rect', w: 2, h: 2 }, { kind: 'rect', w: 2, h: 3 }],
        { area: entryArea, spread: false });
      if (!entry) entry = this.planRoom('entry', [{ kind: 'rect', w: 2, h: 2 }], {});
      this.startCell = { c: Math.round(entry.cx), r: Math.round(entry.cr) };

      // 2. Часовня культа — ближе к середине
      const ritualVariants = [
        { kind: 'plus', w: 5, h: 5 }, { kind: 'chamfer', w: 5, h: 5 }, { kind: 'rect', w: 5, h: 5 },
        { kind: 'rect', w: 5, h: 4 }, { kind: 'rect', w: 4, h: 5 },
        { kind: 'chamfer', w: 4, h: 4 }, { kind: 'rect', w: 4, h: 4 },
      ];
      let ritual = this.planRoom('ritual', ritualVariants, {
        area: { cMin: 7, cMax: 10, rMin: 7, rMax: 10 }, spread: true, attempts: 120,
      });
      if (!ritual) ritual = this.planRoom('ritual', [{ kind: 'rect', w: 4, h: 4 }], { spread: true });

      // 3. Три склепа — максимально далеко друг от друга
      const cryptVariants = [
        { kind: 'rect', w: 3, h: 3 }, { kind: 'chamfer', w: 3, h: 3 },
        { kind: 'rect', w: 4, h: 3 }, { kind: 'rect', w: 3, h: 4 },
        { kind: 'notch', w: 4, h: 3 }, { kind: 'notch', w: 3, h: 4 },
        { kind: 'rect', w: 4, h: 4 },
      ];
      for (let i = 0; i < 3; i++) {
        this.planRoom('crypt', cryptVariants, { spread: true, attempts: 140 });
      }

      // 4. Хозяйственные и особые помещения
      const extraOrder = shuffle(['ossuary', 'cistern', 'cell', 'shrine'], this.rand);
      const extraVariants = {
        ossuary: [
          { kind: 'rect', w: 3, h: 2 }, { kind: 'rect', w: 2, h: 3 },
          { kind: 'chamfer', w: 3, h: 3 }, { kind: 'rect', w: 4, h: 3 }, { kind: 'notch', w: 3, h: 3 },
        ],
        cistern: [
          { kind: 'rect', w: 3, h: 3 }, { kind: 'rect', w: 4, h: 3 },
          { kind: 'rect', w: 3, h: 4 }, { kind: 'chamfer', w: 4, h: 4 },
        ],
        cell: [
          { kind: 'rect', w: 2, h: 2 }, { kind: 'rect', w: 2, h: 3 }, { kind: 'rect', w: 3, h: 2 },
        ],
        shrine: [
          { kind: 'rect', w: 2, h: 3 }, { kind: 'rect', w: 3, h: 2 },
          { kind: 'chamfer', w: 3, h: 3 }, { kind: 'notch', w: 3, h: 3 },
        ],
      };
      for (const t of extraOrder) {
        this.planRoom(t, extraVariants[t], { spread: true, attempts: 90 });
      }

      // 5. Коридоры, петли, широкие галереи, выход, приделы и ниши
      this.connectRooms();
      this.widenGalleries();
      this.carveExitPassage();
      this.carveAllAlcoves();
      this.carveNiches(12);
      this.computeDistances();
    }

    nearestCells(A, B) {
      let best = null, bd = Infinity;
      for (const a of A.cells) {
        for (const b of B.cells) {
          const d = Math.abs(a.c - b.c) + Math.abs(a.r - b.r);
          if (d < bd) { bd = d; best = { a, b }; }
          else if (d === bd && this.rand() < 0.3) best = { a, b };
        }
      }
      return best;
    }

    carvePath(a, b, spec) {
      const carveH = (c0, c1, r) => {
        const lo = Math.min(c0, c1), hi = Math.max(c0, c1);
        for (let c = lo; c <= hi; c++) if (this.isInner(c, r)) this.grid[r][c] = 0;
      };
      const carveV = (r0, r1, c) => {
        const lo = Math.min(r0, r1), hi = Math.max(r0, r1);
        for (let r = lo; r <= hi; r++) if (this.isInner(c, r)) this.grid[r][c] = 0;
      };
      if (a.c === b.c) { carveV(a.r, b.r, a.c); return; }
      if (a.r === b.r) { carveH(a.c, b.c, a.r); return; }
      if (spec && spec.kind === 'Z') {
        if (spec.axis === 'x') {
          carveH(a.c, spec.m, a.r);
          carveV(a.r, b.r, spec.m);
          carveH(spec.m, b.c, b.r);
        } else {
          carveV(a.r, spec.m, a.c);
          carveH(a.c, b.c, spec.m);
          carveV(spec.m, b.r, b.c);
        }
        return;
      }
      if (spec && spec.first === 'v') {
        carveV(a.r, b.r, a.c);
        carveH(a.c, b.c, b.r);
      } else {
        carveH(a.c, b.c, a.r);
        carveV(a.r, b.r, b.c);
      }
    }

    connectPair(A, B, allowZig) {
      const pair = this.nearestCells(A, B);
      const a = { c: pair.a.c, r: pair.a.r };
      const b = { c: pair.b.c, r: pair.b.r };
      const dc = Math.abs(a.c - b.c), dr = Math.abs(a.r - b.r);
      let spec = null;
      if (allowZig && dc >= 2 && dr >= 2 && this.rand() < 0.55) {
        if (this.rand() < 0.5) {
          const m = Math.min(a.c, b.c) + 1 + Math.floor(this.rand() * (dc - 1));
          spec = { kind: 'Z', axis: 'x', m };
        } else {
          const m = Math.min(a.r, b.r) + 1 + Math.floor(this.rand() * (dr - 1));
          spec = { kind: 'Z', axis: 'y', m };
        }
      } else if (allowZig && this.rand() < 0.35) {
        spec = { first: this.rand() < 0.5 ? 'v' : 'h' };
      }
      this.carvePath(a, b, spec);
    }

    connectRooms() {
      const n = this.rooms.length;
      if (n < 2) return;
      const inTree = new Array(n).fill(false);
      inTree[0] = true;
      const edges = new Set();
      for (let k = 1; k < n; k++) {
        let bi = -1, bj = -1, bd = Infinity;
        for (let i = 0; i < n; i++) {
          if (!inTree[i]) continue;
          for (let j = 0; j < n; j++) {
            if (inTree[j]) continue;
            const d = Math.abs(this.rooms[i].cx - this.rooms[j].cx) + Math.abs(this.rooms[i].cr - this.rooms[j].cr);
            if (d < bd) { bd = d; bi = i; bj = j; }
          }
        }
        if (bj < 0) break;
        inTree[bj] = true;
        const lo = Math.min(bi, bj), hi = Math.max(bi, bj);
        edges.add(lo + '-' + hi);
        this.connectPair(this.rooms[bi], this.rooms[bj], true);
      }
      // петли — чтобы было куда срезать и где спрятаться
      const wantLoops = n >= 7 ? 2 : 1;
      let added = 0, tries = 0;
      while (added < wantLoops && tries < 90) {
        tries++;
        const i = Math.floor(this.rand() * n), j = Math.floor(this.rand() * n);
        if (i === j) continue;
        const lo = Math.min(i, j), hi = Math.max(i, j);
        if (edges.has(lo + '-' + hi)) continue;
        const d = Math.abs(this.rooms[lo].cx - this.rooms[hi].cx) + Math.abs(this.rooms[lo].cr - this.rooms[hi].cr);
        if (d < 5 || d > 24) continue;
        edges.add(lo + '-' + hi);
        this.connectPair(this.rooms[lo], this.rooms[hi], true);
        added++;
      }
    }

    widenGalleries() {
      const runs = [];
      for (let r = 2; r < GH - 2; r++) {
        let c = 2;
        while (c < GW - 2) {
          if (this.grid[r][c] === 0 && this.cellRoom[r][c] === -1) {
            const c0 = c;
            while (c < GW - 2 && this.grid[r][c] === 0 && this.cellRoom[r][c] === -1) c++;
            if (c - c0 >= 5) runs.push({ dir: 'h', r, c0, c1: c - 1 });
          } else c++;
        }
      }
      for (let c = 2; c < GW - 2; c++) {
        let r = 2;
        while (r < GH - 2) {
          if (this.grid[r][c] === 0 && this.cellRoom[r][c] === -1) {
            const r0 = r;
            while (r < GH - 2 && this.grid[r][c] === 0 && this.cellRoom[r][c] === -1) r++;
            if (r - r0 >= 5) runs.push({ dir: 'v', c, r0, r1: r - 1 });
          } else r++;
        }
      }
      shuffle(runs, this.rand);
      let made = 0;
      for (const run of runs) {
        if (made >= 2) break;
        const len = run.dir === 'h' ? run.c1 - run.c0 + 1 : run.r1 - run.r0 + 1;
        const segLen = Math.min(len, 4 + Math.floor(this.rand() * 3));
        const off = Math.floor(this.rand() * (len - segLen + 1));
        const side = this.rand() < 0.5 ? -1 : 1;
        const cells = [];
        if (run.dir === 'h') {
          const rw = run.r + side;
          if (rw < 1 || rw > GH - 2) continue;
          for (let i = 0; i < segLen; i++) {
            const c = run.c0 + off + i;
            cells.push({ c, r: rw, src: { c, r: run.r } });
          }
        } else {
          const cw = run.c + side;
          if (cw < 1 || cw > GW - 2) continue;
          for (let i = 0; i < segLen; i++) {
            const r = run.r0 + off + i;
            cells.push({ c: cw, r, src: { c: run.c, r } });
          }
        }
        let ok = true;
        for (const t of cells) {
          if (!this.isInner(t.c, t.r) || this.grid[t.r][t.c] !== 1) { ok = false; break; }
          for (const d of DIRS) {
            const nc = t.c + d[0], nr = t.r + d[1];
            if (nc === t.src.c && nr === t.src.r) continue;
            if (this.grid[nr][nc] !== 1) { ok = false; break; }
          }
          if (!ok) break;
        }
        if (!ok) continue;
        for (const t of cells) this.grid[t.r][t.c] = 0;
        made++;
      }
    }

    carveExitPassage() {
      const dist = this.bfs(this.startCell);
      const ring = [];
      for (let c = 2; c <= GW - 3; c++) {
        ring.push({ c, r: 1, side: 'n' });
        ring.push({ c, r: GH - 2, side: 's' });
      }
      for (let r = 2; r <= GH - 3; r++) {
        ring.push({ c: 1, r, side: 'w' });
        ring.push({ c: GW - 2, r, side: 'e' });
      }
      let best = null;
      for (const b of ring) {
        if (this.grid[b.r][b.c] !== 1) continue;
        let near = null, nm = 999;
        for (let r = 1; r <= GH - 2; r++) {
          for (let c = 1; c <= GW - 2; c++) {
            if (this.grid[r][c] !== 0) continue;
            const m = Math.abs(c - b.c) + Math.abs(r - b.r);
            if (m < nm || (m === nm && this.rand() < 0.25)) { nm = m; near = { c, r }; }
          }
        }
        if (!near) continue;
        let score = dist[near.r][near.c] + nm * 0.6 + this.rand() * 1.5;
        if (nm < 2) score -= 6;
        if (dist[near.r][near.c] < 8) score -= 8;
        if (!best || score > best.score) best = { b, near, score };
      }
      if (!best) {
        this.exitCell = { c: GW - 2, r: GH - 2 };
        this.exitSide = 'e';
        return;
      }
      this.carvePath(best.near, best.b, { first: this.rand() < 0.5 ? 'v' : 'h' });
      this.exitCell = { c: best.b.c, r: best.b.r };
      this.exitSide = best.b.side;
      this.cellRoom[this.exitCell.r][this.exitCell.c] = -2;
      this.occupied.add(this.key(this.exitCell.c, this.exitCell.r));
    }

    carveAllAlcoves() {
      for (const room of this.rooms) {
        if (room.type === 'ritual') this.carveAlcoves(room, 4);
        else if (room.type === 'crypt') this.carveAlcoves(room, 2);
        else if (room.type === 'entry') this.carveAlcoves(room, 1);
        else if (room.type === 'ossuary' || room.type === 'cistern') this.carveAlcoves(room, 2);
        else this.carveAlcoves(room, 1);
      }
    }

    carveAlcoves(room, maxN) {
      const cands = [];
      for (const cell of room.cells) {
        for (const d of DIRS) {
          const t = { c: cell.c + d[0], r: cell.r + d[1] };
          if (!this.isInner(t.c, t.r)) continue;
          if (this.grid[t.r][t.c] !== 1) continue;
          let ok = true;
          for (const d2 of DIRS) {
            const nc = t.c + d2[0], nr = t.r + d2[1];
            if (nc === cell.c && nr === cell.r) continue;
            if (this.grid[nr][nc] !== 1) { ok = false; break; }
          }
          if (ok) cands.push({ src: { c: cell.c, r: cell.r }, cell: t, dx: d[0], dz: d[1] });
        }
      }
      shuffle(cands, this.rand);
      let made = 0;
      for (const cand of cands) {
        if (made >= maxN) break;
        const t = cand.cell;
        if (this.grid[t.r][t.c] !== 1) continue;
        let ok = true;
        for (const d2 of DIRS) {
          const nc = t.c + d2[0], nr = t.r + d2[1];
          if (nc === cand.src.c && nr === cand.src.r) continue;
          if (this.grid[nr][nc] !== 1) { ok = false; break; }
        }
        if (!ok) continue;
        this.grid[t.r][t.c] = 0;
        this.cellRoom[t.r][t.c] = room.index;
        room.cells.push({ c: t.c, r: t.r });
        room.rects.push({ c0: t.c, r0: t.r, c1: t.c, r1: t.r });
        room.alcoves.push(cand);
        made++;
      }
    }

    nicheTargetOk(t, src) {
      for (const d of DIRS) {
        const nc = t.c + d[0], nr = t.r + d[1];
        if (nc === src.c && nr === src.r) continue;
        if (nc < 0 || nr < 0 || nc >= GW || nr >= GH) return false;
        if (this.grid[nr][nc] !== 1) return false;
      }
      return true;
    }

    nicheSecondCell(first, dir) {
      const straight = [dir[0], dir[1]];
      const turns = DIRS.filter((d) => !(d[0] === -dir[0] && d[1] === -dir[1]) && !(d[0] === dir[0] && d[1] === dir[1]));
      const options = this.rand() < 0.6 ? [straight].concat(turns) : shuffle(turns.slice(), this.rand).concat([straight]);
      for (const d of options) {
        const t = { c: first.c + d[0], r: first.r + d[1] };
        if (!this.isInner(t.c, t.r)) continue;
        if (this.grid[t.r][t.c] !== 1) continue;
        if (this.nicheTargetOk(t, first)) return t;
      }
      return null;
    }

    carveNiches(maxN) {
      const cands = [];
      for (let r = 2; r < GH - 2; r++) {
        for (let c = 2; c < GW - 2; c++) {
          if (this.grid[r][c] !== 0 || this.cellRoom[r][c] !== -1) continue;
          if (this.exitCell && Math.abs(c - this.exitCell.c) + Math.abs(r - this.exitCell.r) <= 1) continue;
          for (const d of DIRS) {
            const t = { c: c + d[0], r: r + d[1] };
            if (!this.isInner(t.c, t.r)) continue;
            if (this.grid[t.r][t.c] !== 1) continue;
            if (this.nicheTargetOk(t, { c, r })) cands.push({ src: { c, r }, t, d });
          }
        }
      }
      shuffle(cands, this.rand);
      for (const cand of cands) {
        if (this.niches.length >= maxN) break;
        if (this.grid[cand.t.r][cand.t.c] !== 1) continue;
        if (!this.nicheTargetOk(cand.t, cand.src)) continue;
        let okNear = true;
        for (const n of this.niches) {
          for (const cell of n.cells) {
            if (Math.abs(cell.c - cand.t.c) + Math.abs(cell.r - cand.t.r) < 3) { okNear = false; break; }
          }
          if (!okNear) break;
        }
        if (!okNear) continue;
        const cells = [{ c: cand.t.c, r: cand.t.r }];
        this.grid[cand.t.r][cand.t.c] = 0;
        if (this.rand() < 0.35) {
          const second = this.nicheSecondCell(cells[0], cand.d);
          if (second) {
            this.grid[second.r][second.c] = 0;
            cells.push(second);
          }
        }
        this.niches.push({ cells, src: cand.src, dir: cand.d });
      }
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
          const ri = this.cellRoom[r][c];
          const room = ri >= 0 ? this.rooms[ri] : null;
          const tint = TINTS[room ? room.type : 'corridor'] || TINTS.corridor;

          const fShade = 0.92 + this.rand() * 0.12;
          const fc = [tint[0] * fShade, tint[1] * fShade, tint[2] * fShade];
          const cc = [tint[0] * 0.86, tint[1] * 0.86, tint[2] * 0.86];
          this.floorB.addQuad(
            [x0, 0, z0], [x0, 0, z1], [x1, 0, z1], [x1, 0, z0],
            [[0, 0], [0, 2], [2, 2], [2, 0]], fc
          );
          this.ceilB.addQuad(
            [x0, WALL_H, z0], [x1, WALL_H, z0], [x1, WALL_H, z1], [x0, WALL_H, z1],
            [[0, 0], [2, 0], [2, 2], [0, 2]], cc
          );

          // стены: где сосед — стена (порядок вершин против часовой стрелки со стороны комнаты)
          const tone = 0.86 + this.rand() * 0.2;
          const wc = [tint[0] * tone, tint[1] * tone, tint[2] * tone];
          if (this.isWall(c + 1, r)) {
            this.wallB.addQuad(
              [x1, 0, z0], [x1, 0, z1], [x1, WALL_H, z1], [x1, WALL_H, z0],
              [[0, 0], [2, 0], [2, 1.8], [0, 1.8]], wc
            );
          }
          if (this.isWall(c - 1, r)) {
            this.wallB.addQuad(
              [x0, 0, z1], [x0, 0, z0], [x0, WALL_H, z0], [x0, WALL_H, z1],
              [[0, 0], [2, 0], [2, 1.8], [0, 1.8]], wc
            );
          }
          if (this.isWall(c, r + 1)) {
            this.wallB.addQuad(
              [x1, 0, z1], [x0, 0, z1], [x0, WALL_H, z1], [x1, WALL_H, z1],
              [[0, 0], [2, 0], [2, 1.8], [0, 1.8]], wc
            );
          }
          if (this.isWall(c, r - 1)) {
            this.wallB.addQuad(
              [x0, 0, z0], [x1, 0, z0], [x1, WALL_H, z0], [x0, WALL_H, z0],
              [[0, 0], [2, 0], [2, 1.8], [0, 1.8]], wc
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

    roomCenterCell(room) {
      let best = room.cells[0], bd = Infinity;
      for (const cell of room.cells) {
        const d = Math.abs(cell.c - room.cx) + Math.abs(cell.r - room.cr);
        if (d < bd) { bd = d; best = cell; }
      }
      return best;
    }

    roomFaces(room) {
      const out = [];
      for (const cell of room.cells) {
        for (const d of DIRS) {
          if (this.isWall(cell.c + d[0], cell.r + d[1])) {
            out.push({ c: cell.c, r: cell.r, dx: d[0], dz: d[1], side: SIDE_NAME[d[0] + ',' + d[1]] });
          }
        }
      }
      return out;
    }

    // точка у стены: inset — расстояние от плоскости стены
    faceWorld(face, inset) {
      const p = this.cellToWorld(face.c, face.r, 0);
      const k = inset === undefined ? 0.2 : inset;
      return { x: p.x + face.dx * (CELL / 2 - k), z: p.z + face.dz * (CELL / 2 - k), px: p.x, pz: p.z };
    }

    nearCandle(x, z, dist) {
      for (const c of this.candles) {
        if (Math.hypot(c.x - x, c.z - z) < dist) return true;
      }
      return false;
    }

    addWallCandle(face, power) {
      const p = this.faceWorld(face, 0.2);
      this.addCandle(p.x, 0, p.z, face, power || 1.0);
      this.decoratedWalls.add(this.faceKey(face.c, face.r, face.side));
    }

    addBannerOnFace(face) {
      const p = this.cellToWorld(face.c, face.r, 0);
      const wx = p.x + face.dx * (CELL / 2), wz = p.z + face.dz * (CELL / 2);
      this.addBanner(wx, wz, face, p);
      this.decoratedWalls.add(this.faceKey(face.c, face.r, face.side));
    }

    // ---------------------------------------------------------- убранство залов
    buildDecor() {
      this.stoneB = new Builder('prop');
      this.woodB = new Builder('prop');
      this.clothB = new Builder('prop');
      this.metalB = new Builder('prop');
      this.boneB = new Builder('prop');
      this.candleB = new Builder('prop');
      this.decoratedWalls = new Set();
      for (const room of this.rooms) {
        if (room.type === 'ritual') this.decorRitual(room);
        else if (room.type === 'crypt') this.decorCrypt(room);
        else if (room.type === 'ossuary') this.decorOssuary(room);
        else if (room.type === 'cistern') this.decorCistern(room);
        else if (room.type === 'cell') this.decorCell(room);
        else if (room.type === 'shrine') this.decorShrine(room);
        else if (room.type === 'entry') this.decorEntry(room);
      }
    }

    decorRitual(room) {
      const cc = this.roomCenterCell(room);
      const c = this.cellToWorld(cc.c, cc.r, 0);
      room.center = { x: c.x, z: c.z, c: cc.c, r: cc.r };

      // алтарь
      this.stoneB.addBox(c.x, 0.48, c.z, 1.7, 0.96, 1.1, { uvScale: 1.1, color: [0.9, 0.88, 0.82] });
      this.stoneB.addBox(c.x, 1.02, c.z, 1.9, 0.12, 1.3, { uvScale: 1.1, color: [1, 0.98, 0.9] });
      this.addCollider(c.x, c.z, 1.9, 1.3);
      this.occupied.add(this.key(cc.c, cc.r));

      // колонны в углах зала
      const corners = [
        { c: room.bbox.c0, r: room.bbox.r0, sx: -1, sz: -1 },
        { c: room.bbox.c1, r: room.bbox.r0, sx: 1, sz: -1 },
        { c: room.bbox.c0, r: room.bbox.r1, sx: -1, sz: 1 },
        { c: room.bbox.c1, r: room.bbox.r1, sx: 1, sz: 1 },
      ];
      const usedPillars = new Set();
      for (const corner of corners) {
        let bestCell = null, bd = Infinity;
        for (const cell of room.cells) {
          const d = Math.abs(cell.c - corner.c) + Math.abs(cell.r - corner.r);
          if (d < bd) { bd = d; bestCell = cell; }
        }
        if (!bestCell) continue;
        const k = bestCell.c + ',' + bestCell.r;
        if (usedPillars.has(k)) continue;
        usedPillars.add(k);
        const pc = this.cellToWorld(bestCell.c, bestCell.r, 0);
        const px = pc.x + corner.sx * 0.9;
        const pz = pc.z + corner.sz * 0.9;
        this.stoneB.addBox(px, 0.15, pz, 0.72, 0.3, 0.72, { uvScale: 0.9, color: [0.8, 0.78, 0.72] });
        this.stoneB.addBox(px, WALL_H / 2, pz, 0.5, WALL_H, 0.5, { uvScale: 1.0, color: [0.82, 0.8, 0.74] });
        this.stoneB.addBox(px, WALL_H - 0.14, pz, 0.74, 0.28, 0.74, { uvScale: 0.9, color: [0.9, 0.88, 0.8] });
        this.addCollider(px, pz, 0.66, 0.66);
      }

      // свечи вокруг алтаря
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + 0.3;
        const cx = c.x + Math.cos(a) * 2.5;
        const cz = c.z + Math.sin(a) * 2.5;
        const cell = this.worldToCell(cx, cz);
        if (this.cellRoom[cell.r] && this.cellRoom[cell.r][cell.c] === room.index) this.addCandle(cx, 0, cz, null, 1.2);
      }

      // цепи под потолком
      for (let i = 0; i < 5; i++) {
        const cell = room.cells[Math.floor(this.rand() * room.cells.length)];
        if (cell.c === cc.c && cell.r === cc.r) continue;
        const p = this.cellToWorld(cell.c, cell.r, 0);
        const cx = p.x + (this.rand() - 0.5) * 1.6;
        const cz = p.z + (this.rand() - 0.5) * 1.6;
        const len = 0.7 + this.rand() * 1.0;
        this.metalB.addBox(cx, WALL_H - len / 2, cz, 0.035, len, 0.035, { uvScale: 0.6, color: [0.7, 0.7, 0.72] });
        this.metalB.addBox(cx, WALL_H - len - 0.1, cz, 0.2, 0.2, 0.2, { uvScale: 0.5, color: [0.6, 0.6, 0.62] });
      }

      // кости и кровь
      this.addBonePile(c.x + 1.8, c.z + 0.9);
      this.addBonePile(c.x - 1.7, c.z - 1.1);
      this.addBonePile(c.x - 0.4, c.z + 2.1);
      this.addBonePile(c.x + 2.2, c.z - 1.9);
      this.addBloodDecal(c.x + 0.5, c.z + 1.2, 1.5);
      this.addBloodDecal(c.x - 1.3, c.z - 0.5, 1.1);
      this.addBloodDecal(c.x + 1.2, c.z - 1.6, 0.9);

      // знамёна и настенные свечи
      const faces = shuffle(this.roomFaces(room), this.rand);
      let banners = 0, wallCandles = 0;
      for (const f of faces) {
        if (banners >= 4) break;
        if (this.decoratedWalls.has(this.faceKey(f.c, f.r, f.side))) continue;
        this.addBannerOnFace(f);
        banners++;
      }
      for (const f of faces) {
        if (wallCandles >= 4) break;
        if (this.decoratedWalls.has(this.faceKey(f.c, f.r, f.side))) continue;
        const p = this.faceWorld(f, 0.2);
        if (this.nearCandle(p.x, p.z, 4.0)) continue;
        this.addWallCandle(f, 1.1);
        wallCandles++;
      }
    }

    addSarcophagusOnFace(face) {
      const alongX = face.dz !== 0;
      const sx = alongX ? 2.05 : 0.9;
      const sz = alongX ? 0.9 : 2.05;
      const depth = alongX ? sz : sx;
      const p = this.faceWorld(face, depth / 2 + 0.04);
      const x = p.x, z = p.z;
      this.stoneB.addBox(x, 0.38, z, sx, 0.76, sz, { uvScale: 1.2, color: [0.86, 0.84, 0.78] });
      this.stoneB.addBox(x, 0.83, z, sx + 0.1, 0.14, sz + 0.1, { uvScale: 1.2, color: [0.95, 0.93, 0.84] });
      const off = (this.rand() - 0.5) * 0.12;
      this.stoneB.addBox(x + (alongX ? 0 : off), 0.93, z + (alongX ? off : 0), sx * 0.84, 0.08, sz * 0.84, { uvScale: 1.0, color: [0.8, 0.78, 0.7] });
      this.addCollider(x, z, sx, sz);
    }

    addPedestal(x, z, room) {
      this.stoneB.addBox(x, 0.06, z, 0.66, 0.12, 0.66, { uvScale: 0.8, color: [0.82, 0.8, 0.74] });
      this.stoneB.addBox(x, 0.48, z, 0.42, 0.72, 0.42, { uvScale: 0.9, color: [0.88, 0.86, 0.78] });
      this.stoneB.addBox(x, 0.94, z, 0.68, 0.12, 0.68, { uvScale: 0.8, color: [0.96, 0.94, 0.86] });
      this.addCollider(x, z, 0.68, 0.68);
      const cxp = x + 0.64, czp = z + 0.08;
      const cell = this.worldToCell(cxp, czp);
      if (this.cellRoom[cell.r] && this.cellRoom[cell.r][cell.c] === room.index) {
        this.addCandle(cxp, 0, czp, null, 1.1);
      }
    }

    decorCrypt(room) {
      const cc = this.roomCenterCell(room);
      const c = this.cellToWorld(cc.c, cc.r, 0);
      room.center = { x: c.x, z: c.z, c: cc.c, r: cc.r };
      const faces = shuffle(this.roomFaces(room), this.rand);

      // саркофаги вдоль стен
      const wantSarc = (room.bbox.c1 - room.bbox.c0 >= 3 || room.bbox.r1 - room.bbox.r0 >= 3) ? 4 : 3;
      const chosen = [];
      for (const f of faces) {
        if (chosen.length >= wantSarc) break;
        if (f.c === cc.c && f.r === cc.r) continue;
        if (this.occupied.has(this.key(f.c, f.r))) continue;
        if (chosen.some((ch) => ch.c === f.c && ch.r === f.r)) continue;
        if (chosen.some((ch) => ch.side === f.side && Math.abs(ch.c - f.c) + Math.abs(ch.r - f.r) < 2)) continue;
        chosen.push(f);
      }
      for (const f of chosen) {
        const k = this.key(f.c, f.r);
        if (this.occupied.has(k)) continue;
        this.addSarcophagusOnFace(f);
        this.occupied.add(k);
        this.decoratedWalls.add(this.faceKey(f.c, f.r, f.side));
      }

      // пьедестал под печать
      const signs = shuffle([[1, 1], [1, -1], [-1, 1], [-1, -1]], this.rand);
      for (const s of signs) {
        const px = c.x + s[0] * 0.62, pz = c.z + s[1] * 0.62;
        const cell = this.worldToCell(px, pz);
        if (this.cellRoom[cell.r] && this.cellRoom[cell.r][cell.c] === room.index && !this.isWall(cell.c, cell.r)) {
          room.pedestal = { x: px, z: pz };
          break;
        }
      }
      if (!room.pedestal) room.pedestal = { x: c.x, z: c.z };
      this.addPedestal(room.pedestal.x, room.pedestal.z, room);
      this.occupied.add(this.key(cc.c, cc.r));

      // свечи, знамя, кости
      let wc = 0, bn = 0;
      for (const f of faces) {
        if (wc >= 2) break;
        if (this.decoratedWalls.has(this.faceKey(f.c, f.r, f.side))) continue;
        const p = this.faceWorld(f, 0.2);
        if (this.nearCandle(p.x, p.z, 4.0)) continue;
        this.addWallCandle(f, 1.0);
        wc++;
      }
      for (const f of faces) {
        if (bn >= 1) break;
        if (this.decoratedWalls.has(this.faceKey(f.c, f.r, f.side))) continue;
        this.addBannerOnFace(f);
        bn++;
      }
      this.addBonePile(c.x + 1.4, c.z - 1.5);
      this.addBonePile(c.x - 1.6, c.z + 1.2);
      this.addPuddle(c.x + 0.8, c.z + 1.1, 0.7, 0x7c8ea0, 0.5);
    }

    decorOssuary(room) {
      const faces = shuffle(this.roomFaces(room), this.rand);
      let shelves = 0;
      for (const f of faces) {
        if (shelves >= 5) break;
        const k = this.faceKey(f.c, f.r, f.side);
        if (this.decoratedWalls.has(k)) continue;
        const p = this.faceWorld(f, 0.2);
        const alongX = f.dz !== 0;
        const w = 1.6, d = 0.32;
        this.stoneB.addBox(p.x, 0.78, p.z, alongX ? w : d, 0.08, alongX ? d : w, { uvScale: 0.7, color: [0.62, 0.58, 0.5] });
        this.stoneB.addBox(p.x, 1.28, p.z, alongX ? w : d, 0.08, alongX ? d : w, { uvScale: 0.7, color: [0.58, 0.54, 0.47] });
        for (let row = 0; row < 2; row++) {
          const yy = row === 0 ? 0.9 : 1.4;
          for (let i = 0; i < 3; i++) {
            const t = (i - 1) * 0.48 + (this.rand() - 0.5) * 0.1;
            const bx = p.x + (alongX ? t : 0);
            const bz = p.z + (alongX ? 0 : t);
            this.boneB.addBox(bx, yy, bz, alongX ? 0.3 : 0.16, 0.16, alongX ? 0.16 : 0.3, { uvScale: 0.4, color: [0.9, 0.88, 0.76] });
            if (this.rand() < 0.5) {
              const skull = new THREE.Mesh(
                ensureAttrs(new THREE.IcosahedronGeometry(0.11, 0), [0.92, 0.9, 0.78]),
                this.materials.bone
              );
              skull.position.set(bx + (alongX ? 0.1 : 0), yy + 0.09, bz + (alongX ? 0 : 0.1));
              skull.rotation.set(this.rand() * 2, this.rand() * 2, 0);
              this.group.add(skull);
            }
          }
        }
        this.decoratedWalls.add(k);
        this.occupied.add(this.key(f.c, f.r));
        shelves++;
      }
      const cc = this.roomCenterCell(room);
      const c = this.cellToWorld(cc.c, cc.r, 0);
      this.addBonePile(c.x + 0.5, c.z - 0.4);
      this.addBonePile(c.x - 0.9, c.z + 0.6);
      let wc = 0;
      for (const f of faces) {
        if (wc >= 2) break;
        if (this.decoratedWalls.has(this.faceKey(f.c, f.r, f.side))) continue;
        const p = this.faceWorld(f, 0.2);
        if (this.nearCandle(p.x, p.z, 4.0)) continue;
        this.addWallCandle(f, 1.0);
        wc++;
      }
      this.addBloodDecal(c.x - 0.3, c.z - 0.8, 1.0);
    }

    addWater(room) {
      const pos = [], uv = [], idx = [];
      for (const cell of room.cells) {
        const p = this.cellToWorld(cell.c, cell.r, 0);
        const x0 = p.x - CELL / 2, x1 = p.x + CELL / 2;
        const z0 = p.z - CELL / 2, z1 = p.z + CELL / 2;
        const b = pos.length / 3;
        pos.push(x0, 0.022, z0, x0, 0.022, z1, x1, 0.022, z1, x1, 0.022, z0);
        uv.push(0, 0, 0, 1, 1, 1, 1, 0);
        idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      geo.setIndex(idx);
      const mat = new THREE.MeshBasicMaterial({
        map: this.tex.puddle, color: 0x3c6a72, transparent: true, opacity: 0.46,
        depthWrite: false, side: THREE.DoubleSide,
        polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
      });
      const mesh = new THREE.Mesh(geo, mat);
      this.group.add(mesh);
    }

    decorCistern(room) {
      const cc = this.roomCenterCell(room);
      const c = this.cellToWorld(cc.c, cc.r, 0);
      room.center = { x: c.x, z: c.z, c: cc.c, r: cc.r };
      this.addWater(room);

      // подтопленные колонны по углам
      const corners = [
        { c: room.bbox.c0, r: room.bbox.r0 }, { c: room.bbox.c1, r: room.bbox.r0 },
        { c: room.bbox.c0, r: room.bbox.r1 }, { c: room.bbox.c1, r: room.bbox.r1 },
      ];
      const used = new Set();
      for (const corner of corners) {
        let bestCell = null, bd = Infinity;
        for (const cell of room.cells) {
          const d = Math.abs(cell.c - corner.c) + Math.abs(cell.r - corner.r);
          if (d < bd) { bd = d; bestCell = cell; }
        }
        if (!bestCell) continue;
        const k = bestCell.c + ',' + bestCell.r;
        if (used.has(k)) continue;
        used.add(k);
        const p = this.cellToWorld(bestCell.c, bestCell.r, 0);
        const h = 1.0 + this.rand() * 1.1;
        const ox = bestCell.c < room.cx ? -0.8 : 0.8;
        const oz = bestCell.r < room.cr ? -0.8 : 0.8;
        this.stoneB.addBox(p.x + ox, h / 2, p.z + oz, 0.6, h, 0.6, { uvScale: 0.9, color: [0.7, 0.76, 0.78] });
        this.stoneB.addBox(p.x + ox, h + 0.08, p.z + oz, 0.74, 0.16, 0.74, { uvScale: 0.8, color: [0.76, 0.8, 0.8] });
        this.addCollider(p.x + ox, p.z + oz, 0.66, 0.66);
      }

      for (let i = 0; i < 3; i++) {
        const cell = room.cells[Math.floor(this.rand() * room.cells.length)];
        const p = this.cellToWorld(cell.c, cell.r, 0);
        this.addPuddle(p.x + (this.rand() - 0.5) * 1.2, p.z + (this.rand() - 0.5) * 1.2, 1.0, 0x4d7c84, 0.5);
      }
      const faces = shuffle(this.roomFaces(room), this.rand);
      let wc = 0, bn = 0;
      for (const f of faces) {
        if (wc >= 2) break;
        if (this.decoratedWalls.has(this.faceKey(f.c, f.r, f.side))) continue;
        const p = this.faceWorld(f, 0.2);
        if (this.nearCandle(p.x, p.z, 4.0)) continue;
        this.addWallCandle(f, 1.0);
        wc++;
      }
      for (const f of faces) {
        if (bn >= 1) break;
        if (this.decoratedWalls.has(this.faceKey(f.c, f.r, f.side))) continue;
        this.addBannerOnFace(f);
        bn++;
      }
    }

    decorCell(room) {
      const faces = shuffle(this.roomFaces(room), this.rand);
      let placed = 0;
      for (const f of faces) {
        if (placed >= 3) break;
        const k = this.key(f.c, f.r);
        if (this.occupied.has(k)) continue;
        const alongX = f.dz !== 0;
        const p = this.faceWorld(f, 0.36);
        if (this.rand() < 0.55) {
          const sx = alongX ? 1.0 : 0.62, sz = alongX ? 0.62 : 1.0;
          this.woodB.addBox(p.x, 0.32, p.z, sx, 0.64, sz, { uvScale: 0.7, color: [0.9, 0.85, 0.75] });
          this.woodB.addBox(p.x, 0.68, p.z, sx + 0.06, 0.08, sz + 0.06, { uvScale: 0.7, color: [1, 0.95, 0.85] });
          this.addCollider(p.x, p.z, sx + 0.06, sz + 0.06);
        } else {
          const barrel = new THREE.Mesh(
            ensureAttrs(new THREE.CylinderGeometry(0.3, 0.32, 0.85, 8, 1), [0.95, 0.9, 0.8]),
            this.materials.wood
          );
          barrel.position.set(p.x, 0.43, p.z);
          this.group.add(barrel);
          this.addCollider(p.x, p.z, 0.62, 0.62);
        }
        this.occupied.add(k);
        this.decoratedWalls.add(this.faceKey(f.c, f.r, f.side));
        placed++;
      }
      for (const f of faces) {
        if (this.decoratedWalls.has(this.faceKey(f.c, f.r, f.side))) continue;
        const p = this.faceWorld(f, 0.2);
        if (this.nearCandle(p.x, p.z, 4.0)) continue;
        this.addWallCandle(f, 0.9);
        break;
      }
    }

    decorShrine(room) {
      const cc = this.roomCenterCell(room);
      const c = this.cellToWorld(cc.c, cc.r, 0);
      const faces = shuffle(this.roomFaces(room), this.rand);
      const f = faces[0];
      if (f) {
        const p = this.faceWorld(f, 0.62);
        const alongX = f.dz !== 0;
        const sx = alongX ? 1.5 : 0.8, sz = alongX ? 0.8 : 1.5;
        this.stoneB.addBox(p.x, 0.45, p.z, sx, 0.9, sz, { uvScale: 1.0, color: [0.86, 0.84, 0.78] });
        this.stoneB.addBox(p.x, 0.96, p.z, sx + 0.12, 0.1, sz + 0.12, { uvScale: 1.0, color: [0.96, 0.94, 0.86] });
        this.addCollider(p.x, p.z, sx + 0.12, sz + 0.12);
        this.decoratedWalls.add(this.faceKey(f.c, f.r, f.side));
        const ox = alongX ? 0.86 : 0, oz = alongX ? 0 : 0.86;
        this.addCandle(p.x + ox, 0, p.z + oz, null, 1.1);
        this.addCandle(p.x - ox, 0, p.z - oz, null, 1.1);
      }
      this.addSigil(c.x, c.z, 2.8);
      this.addBonePile(c.x + 1.2, c.z + 1.0);
      let wc = 0;
      for (const ff of faces) {
        if (wc >= 2) break;
        if (this.decoratedWalls.has(this.faceKey(ff.c, ff.r, ff.side))) continue;
        const p = this.faceWorld(ff, 0.2);
        if (this.nearCandle(p.x, p.z, 3.6)) continue;
        this.addWallCandle(ff, 0.9);
        wc++;
      }
    }

    decorEntry(room) {
      const cc = this.roomCenterCell(room);
      const c = this.cellToWorld(cc.c, cc.r, 0);
      room.center = { x: c.x, z: c.z, c: cc.c, r: cc.r };
      if (room.alcoves.length) {
        const al = room.alcoves[0];
        this.addEntryStairs(room, al);
        this.occupied.add(this.key(al.cell.c, al.cell.r));
        for (const d of DIRS) {
          if (this.isWall(al.cell.c + d[0], al.cell.r + d[1])) {
            this.decoratedWalls.add(this.faceKey(al.cell.c, al.cell.r, SIDE_NAME[d[0] + ',' + d[1]]));
          }
        }
      } else {
        const faces0 = shuffle(this.roomFaces(room), this.rand);
        if (faces0.length) this.addWallDoor(faces0[0]);
      }
      const faces = shuffle(this.roomFaces(room), this.rand);
      let wc = 0, bn = 0;
      for (const f of faces) {
        if (wc >= 1) break;
        if (this.decoratedWalls.has(this.faceKey(f.c, f.r, f.side))) continue;
        const p = this.faceWorld(f, 0.2);
        if (this.nearCandle(p.x, p.z, 3.5)) continue;
        this.addWallCandle(f, 1.0);
        wc++;
      }
      for (const f of faces) {
        if (bn >= 1) break;
        if (this.decoratedWalls.has(this.faceKey(f.c, f.r, f.side))) continue;
        this.addBannerOnFace(f);
        bn++;
      }
    }

    addWallDoor(face) {
      const p = this.faceWorld(face, 0.03);
      const alongX = face.dz !== 0;
      const door = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 1.9), new THREE.MeshBasicMaterial({ color: 0x050404 }));
      door.position.set(p.x, 1.0, p.z);
      door.rotation.y = Math.atan2(-face.dx, -face.dz);
      this.group.add(door);
      this.stoneB.addBox(p.x, 2.04, p.z, alongX ? 1.75 : 0.26, 0.24, alongX ? 0.26 : 1.75, { uvScale: 0.8, color: [0.8, 0.78, 0.72] });
      this.decoratedWalls.add(this.faceKey(face.c, face.r, face.side));
    }

    // Лестница наверх в приделе прихожей: туда, откуда я пришёл.
    addEntryStairs(room, alcove) {
      const t = alcove.cell, dx = alcove.dx, dz = alcove.dz;
      const q = this.cellToWorld(t.c, t.r, 0);
      const wallX = q.x + dx * (CELL / 2), wallZ = q.z + dz * (CELL / 2);
      const alongX = dz !== 0;
      const steps = [
        { top: 1.05, d0: 0.06, d1: 0.5 },
        { top: 0.7, d0: 0.5, d1: 0.94 },
        { top: 0.35, d0: 0.94, d1: 1.38 },
      ];
      for (const s of steps) {
        const mid = (s.d0 + s.d1) / 2;
        const cx = wallX - dx * mid, cz = wallZ - dz * mid;
        const sx = alongX ? 2.0 : (s.d1 - s.d0);
        const sz = alongX ? (s.d1 - s.d0) : 2.0;
        this.stoneB.addBox(cx, s.top / 2, cz, sx, s.top, sz, { uvScale: 0.9, color: [0.74, 0.7, 0.62] });
      }
      const doorY = 1.05, doorH = 1.6;
      const door = new THREE.Mesh(
        new THREE.PlaneGeometry(1.5, doorH),
        new THREE.MeshBasicMaterial({ color: 0x050404 })
      );
      door.position.set(wallX - dx * 0.03, doorY + doorH / 2, wallZ - dz * 0.03);
      door.rotation.y = Math.atan2(-dx, -dz);
      this.group.add(door);
      // каменная рама на стене
      const frameC = [0.8, 0.78, 0.72];
      const fx = wallX - dx * 0.14, fz = wallZ - dz * 0.14;
      const postH = doorH + 0.3;
      const postY = doorY + postH / 2;
      const lintelY = doorY + doorH + 0.1;
      if (alongX) {
        this.stoneB.addBox(fx - 0.84, postY, fz, 0.24, postH, 0.28, { uvScale: 0.8, color: frameC });
        this.stoneB.addBox(fx + 0.84, postY, fz, 0.24, postH, 0.28, { uvScale: 0.8, color: frameC });
        this.stoneB.addBox(fx, lintelY, fz, 1.92, 0.26, 0.32, { uvScale: 0.8, color: frameC });
      } else {
        this.stoneB.addBox(fx, postY, fz - 0.84, 0.28, postH, 0.24, { uvScale: 0.8, color: frameC });
        this.stoneB.addBox(fx, postY, fz + 0.84, 0.28, postH, 0.24, { uvScale: 0.8, color: frameC });
        this.stoneB.addBox(fx, lintelY, fz, 0.32, 0.26, 1.92, { uvScale: 0.8, color: frameC });
      }
      // ступени не дают пройти сквозь себя
      const cx = wallX - dx * 0.72, cz = wallZ - dz * 0.72;
      this.addCollider(cx, cz, alongX ? 2.0 : 1.45, alongX ? 1.45 : 2.0);
    }

    // ---------------------------------------------------------- реквизит-примитивы
    addSarcophagus(x, z, yaw) {
      const along = Math.abs(Math.cos(yaw)) > 0.5;
      const sx = along ? 2.05 : 0.9;
      const sz = along ? 0.9 : 2.05;
      this.stoneB.addBox(x, 0.38, z, sx, 0.76, sz, { uvScale: 1.2, color: [0.86, 0.84, 0.78] });
      this.stoneB.addBox(x, 0.83, z, sx + 0.1, 0.14, sz + 0.1, { uvScale: 1.2, color: [0.95, 0.93, 0.84] });
      this.addCollider(x, z, sx, sz);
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
        this.stoneB.addBox(px, 1.42, pz, 0.22, 0.08, 0.22, { uvScale: 0.5, color: [0.8, 0.78, 0.72] });
        topY = 1.62;
      }
      this.candleB.addBox(px, topY - 0.1, pz, 0.055, 0.24, 0.055, { uvScale: 0.2, color: [1, 0.95, 0.8] });
      this.candles.push({ x: px, y: topY + 0.02, z: pz, power: power || 1.0 });
      this.flameDefs = this.flameDefs || [];
      this.flameDefs.push({ x: px, y: topY + 0.12, z: pz, phase: this.rand() * 100, scale: 0.32 + this.rand() * 0.1 });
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
      this.clothB.addQuad(
        [x0, bot, z0], [x1, bot, z1], [x1, top, z1], [x0, top, z0],
        [[0, 0], [1, 0], [1, 1], [0, 1]],
        [0.9, 0.75, 0.7]
      );
      this.clothB.addQuad(
        [x0, bot + 0.02, z0], [x1, bot + 0.02, z1], [x1, bot + 0.12, z1], [x0, bot + 0.12, z0],
        [[0, 0], [1, 0], [1, 0.1], [0, 0.1]],
        [0.45, 0.4, 0.38]
      );
      for (let i = 0; i < 3; i++) {
        const t = (i + 0.5) / 3;
        const lx = x0 + (x1 - x0) * t;
        const lz = z0 + (z1 - z0) * t;
        this.clothB.addBox(lx, bot - sag, lz, 0.1, sag * 2, 0.02, { uvScale: 0.3, color: [0.7, 0.6, 0.55] });
      }
    }

    addPuddle(x, z, scale, color, opacity) {
      const c = this.worldToCell(x, z);
      if (this.isWall(c.c, c.r)) return;
      const k = scale || 1;
      const geo = new THREE.PlaneGeometry((1.4 + this.rand() * 1.6) * k, (1.0 + this.rand() * 1.2) * k);
      const mat = new THREE.MeshBasicMaterial({
        map: this.tex.puddle,
        transparent: true,
        depthWrite: false,
        opacity: opacity || 0.85,
        color: color || 0x8899aa,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.rotation.z = this.rand() * Math.PI;
      mesh.position.set(x, 0.012, z);
      this.group.add(mesh);
    }

    addBloodDecal(x, z, scale) {
      const c = this.worldToCell(x, z);
      if (this.isWall(c.c, c.r)) return;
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

    addSigil(x, z, size) {
      const s = size || 4.4;
      const geo = new THREE.PlaneGeometry(s, s);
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
      // печать на алтаре часовни
      const ritual = this.rooms.find((r) => r.type === 'ritual');
      if (ritual) {
        const cc = this.roomCenterCell(ritual);
        const rp = this.cellToWorld(cc.c, cc.r, 0);
        this.addSigil(rp.x, rp.z);
        this.addTablet(rp.x, 1.24, rp.z, 'Печать на алтаре');
        this.occupied.add(this.key(cc.c, cc.r));
      }

      // две печати в склепах — на пьедесталах
      const crypts = shuffle(this.rooms.filter((r) => r.type === 'crypt'), this.rand).slice(0, 2);
      for (const room of crypts) {
        const pd = room.pedestal;
        if (!pd) continue;
        this.addTablet(pd.x, 1.12, pd.z, 'Печать');
      }

      // батареи: сначала в погребальных нишах
      let batteries = 0;
      for (const niche of shuffle(this.niches.slice(), this.rand)) {
        if (batteries >= 6) break;
        for (const cell of niche.cells) {
          if (batteries >= 6) break;
          if (this.occupied.has(this.key(cell.c, cell.r))) continue;
          const p = this.cellToWorld(cell.c, cell.r, 0);
          this.addBattery(p.x + (this.rand() - 0.5) * 0.8, p.z + (this.rand() - 0.5) * 0.8);
          this.occupied.add(this.key(cell.c, cell.r));
          batteries++;
        }
      }
      // остальные — в хозяйственных залах и коридорах
      const extra = [];
      for (let r = 1; r < GH - 1; r++) {
        for (let c = 1; c < GW - 1; c++) {
          if (this.grid[r][c] !== 0) continue;
          if (this.occupied.has(this.key(c, r))) continue;
          if (this.dist[r][c] < 6) continue;
          const ri = this.cellRoom[r][c];
          const room = ri >= 0 ? this.rooms[ri] : null;
          const isExtra = !room || ['ossuary', 'cistern', 'cell', 'shrine'].includes(room.type);
          if (!isExtra) continue;
          extra.push({ c, r });
        }
      }
      shuffle(extra, this.rand);
      for (const cell of extra) {
        if (batteries >= 6) break;
        if (this.occupied.has(this.key(cell.c, cell.r))) continue;
        const p = this.cellToWorld(cell.c, cell.r, 0);
        this.addBattery(p.x + (this.rand() - 0.5) * 1.2, p.z + (this.rand() - 0.5) * 1.2);
        this.occupied.add(this.key(cell.c, cell.r));
        batteries++;
      }
      if (batteries < 6) {
        const free = [];
        for (let r = 1; r < GH - 1; r++) {
          for (let c = 1; c < GW - 1; c++) {
            if (this.grid[r][c] !== 0 || this.occupied.has(this.key(c, r))) continue;
            if (this.dist[r][c] < 3) continue;
            free.push({ c, r });
          }
        }
        shuffle(free, this.rand);
        for (const cell of free) {
          if (batteries >= 6) break;
          const p = this.cellToWorld(cell.c, cell.r, 0);
          this.addBattery(p.x + (this.rand() - 0.5) * 1.2, p.z + (this.rand() - 0.5) * 1.2);
          this.occupied.add(this.key(cell.c, cell.r));
          batteries++;
        }
      }

      // записки на свободных стенах
      const noteCells = [];
      for (let r = 1; r < GH - 1; r++) {
        for (let c = 1; c < GW - 1; c++) {
          if (this.grid[r][c] !== 0) continue;
          if (this.occupied.has(this.key(c, r))) continue;
          if (this.exitCell && c === this.exitCell.c && r === this.exitCell.r) continue;
          if (this.dist[r][c] < 3) continue;
          const walls = this.wallSides(c, r).filter((w) => !this.decoratedWalls.has(this.faceKey(c, r, w.side)));
          if (walls.length) noteCells.push({ c, r });
        }
      }
      shuffle(noteCells, this.rand);
      let notes = 0;
      for (const cell of noteCells) {
        if (notes >= NOTE_TEXTS.length) break;
        const p = this.cellToWorld(cell.c, cell.r, 0);
        this.addNote(p.x + (this.rand() - 0.5) * 1.0, p.z + (this.rand() - 0.5) * 1.0, NOTE_TEXTS[notes]);
        this.occupied.add(this.key(cell.c, cell.r));
        notes++;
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
      // ищем свободную стену рядом, вешаем на неё
      let sides = this.wallSides(c.c, c.r).filter((w) => !this.decoratedWalls.has(this.faceKey(c.c, c.r, w.side)));
      if (!sides.length) sides = this.wallSides(c.c, c.r);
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
        this.decoratedWalls.add(this.faceKey(c.c, c.r, wall.side));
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
      const corridor = [], any = [];
      for (let r = 1; r < GH - 1; r++) {
        for (let c = 1; c < GW - 1; c++) {
          if (this.grid[r][c] !== 0) continue;
          if (this.occupied.has(this.key(c, r))) continue;
          if (this.dist[r][c] < 4) continue;
          if (Math.abs(c - this.startCell.c) + Math.abs(r - this.startCell.r) < 3) continue;
          if (this.exitCell && Math.abs(c - this.exitCell.c) + Math.abs(r - this.exitCell.r) < 2) continue;
          const sides = this.wallSides(c, r).filter((w) => !this.decoratedWalls.has(this.faceKey(c, r, w.side)));
          if (!sides.length) continue;
          const item = { c, r, sides };
          if (this.cellRoom[r][c] === -1) corridor.push(item);
          else any.push(item);
        }
      }
      shuffle(corridor, this.rand);
      shuffle(any, this.rand);
      const spots = [];
      // сначала в галереях, потом в залах
      for (const cell of corridor.concat(any)) {
        if (spots.length >= 6) break;
        if (spots.some((s) => Math.abs(s.c - cell.c) + Math.abs(s.r - cell.r) < 2)) continue;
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
      this.occupied.add(this.key(cell.c, cell.r));
      this.decoratedWalls.add(this.faceKey(cell.c, cell.r, wall.side));

      // тёмная передняя панель
      const frontOffset = alongX ? { x: 0, z: nz * (sz / 2 + 0.035) } : { x: nx * (sx / 2 + 0.035), z: 0 };
      const panel = new THREE.Mesh(
        new THREE.BoxGeometry(alongX ? sx * 0.84 : 0.06, 1.75, alongX ? 0.06 : sz * 0.84),
        new THREE.MeshBasicMaterial({ color: 0x070605 })
      );
      panel.position.set(cx + frontOffset.x, 1.05, cz + frontOffset.z);
      group.add(panel);

      // створки
      const doorMat = new C.PS1.PS1Material({ map: this.tex.wood, tint: 0x8f7f6c });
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

    // Коридорный реквизит: знамёна, ниши с костями, сундуки, бочки, свечи, лужи.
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
        const inCistern = (() => {
          const ri = this.cellRoom[cell.r][cell.c];
          return ri >= 0 && this.rooms[ri] && this.rooms[ri].type === 'cistern';
        })();

        // лужи
        if (!inCistern && puddles < 10 && this.rand() < 0.06) {
          this.addPuddle(p.x + (this.rand() - 0.5) * 1.6, p.z + (this.rand() - 0.5) * 1.6, 1, 0x7c8ea0, 0.55);
          puddles++;
        }

        const wall = sides[Math.floor(this.rand() * sides.length)];

        // знамёна на свободных стенах
        if (banners < 11 && this.rand() < 0.1 &&
          !this.decoratedWalls.has(this.faceKey(cell.c, cell.r, wall.side))) {
          this.addBannerOnFace({ c: cell.c, r: cell.r, dx: wall.dx, dz: wall.dz, side: wall.side });
          banners++;
        }
        // ниши с костями
        if (niches < 9 && this.rand() < 0.06 &&
          !this.decoratedWalls.has(this.faceKey(cell.c, cell.r, wall.side))) {
          const nx = p.x + wall.dx * (CELL / 2 - 0.22);
          const nz = p.z + wall.dz * (CELL / 2 - 0.22);
          this.stoneB.addBox(nx, 1.25, nz, 0.34, 0.7, 0.14, { uvScale: 0.6, color: [0.55, 0.52, 0.46] });
          this.boneB.addBox(nx, 1.0, nz, 0.3, 0.16, 0.16, { uvScale: 0.4, color: [0.92, 0.9, 0.78] });
          this.decoratedWalls.add(this.faceKey(cell.c, cell.r, wall.side));
          niches++;
        }

        // сундуки
        if (crates < 8 && this.rand() < 0.07 && !this.occupied.has(this.key(cell.c, cell.r))) {
          const cx = p.x + wall.dx * (CELL / 2 - 0.5);
          const cz = p.z + wall.dz * (CELL / 2 - 0.5);
          this.woodB.addBox(cx, 0.32, cz, 0.8, 0.64, 0.55, { uvScale: 0.7, color: [0.9, 0.85, 0.75] });
          this.woodB.addBox(cx, 0.68, cz, 0.86, 0.08, 0.6, { uvScale: 0.7, color: [1, 0.95, 0.85] });
          this.addCollider(cx, cz, 0.86, 0.6);
          this.decoratedWalls.add(this.faceKey(cell.c, cell.r, wall.side));
          this.occupied.add(this.key(cell.c, cell.r));
          crates++;
        }

        // бочки
        if (barrels < 7 && this.rand() < 0.05 && !this.occupied.has(this.key(cell.c, cell.r))) {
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
          this.decoratedWalls.add(this.faceKey(cell.c, cell.r, wall.side));
          this.occupied.add(this.key(cell.c, cell.r));
          barrels++;
        }
      }

      // факелы-свечи на стенах галерей
      let wallCandles = 0;
      for (const cell of cells) {
        if (wallCandles >= 22) break;
        if (this.occupied.has(this.key(cell.c, cell.r))) continue;
        const sides = this.wallSides(cell.c, cell.r).filter((w) => !this.decoratedWalls.has(this.faceKey(cell.c, cell.r, w.side)));
        if (!sides.length) continue;
        if (this.rand() > 0.14) continue;
        const wall = sides[Math.floor(this.rand() * sides.length)];
        const p = this.cellToWorld(cell.c, cell.r, 0);
        const wx = p.x + wall.dx * (CELL / 2 - 0.2);
        const wz = p.z + wall.dz * (CELL / 2 - 0.2);
        if (this.nearCandle(wx, wz, 4.2)) continue;
        this.addWallCandle({ c: cell.c, r: cell.r, dx: wall.dx, dz: wall.dz, side: wall.side }, 1.0);
        wallCandles++;
      }
    }

    placeCultists() {
      const manhattan = (a, b) => Math.abs(a.c - b.c) + Math.abs(a.r - b.r);
      const pickWith = (minDist, minSep) => {
        const cells = [];
        for (let r = 1; r < GH - 1; r++) {
          for (let c = 1; c < GW - 1; c++) {
            if (this.grid[r][c] !== 0) continue;
            if (this.occupied.has(this.key(c, r))) continue;
            if (this.dist[r][c] < minDist) continue;
            if (this.exitCell && Math.abs(c - this.exitCell.c) + Math.abs(r - this.exitCell.r) < 2) continue;
            cells.push({ c, r });
          }
        }
        shuffle(cells, this.rand);
        const picks = [];
        for (const cell of cells) {
          if (picks.length >= 3) break;
          if (picks.some((p) => manhattan(p, cell) < minSep)) continue;
          picks.push(cell);
        }
        return picks;
      };
      let picks = pickWith(12, 5);
      if (picks.length < 3) picks = pickWith(8, 4);
      if (picks.length < 3) picks = pickWith(5, 3);
      if (picks.length < 3) {
        // самые дальние свободные клетки
        const rest = [];
        for (let r = 1; r < GH - 1; r++) {
          for (let c = 1; c < GW - 1; c++) {
            if (this.grid[r][c] !== 0) continue;
            if (picks.some((p) => p.c === c && p.r === r)) continue;
            if (this.occupied.has(this.key(c, r))) continue;
            if (this.exitCell && Math.abs(c - this.exitCell.c) + Math.abs(r - this.exitCell.r) < 2) continue;
            rest.push({ c, r, d: this.dist[r][c] });
          }
        }
        rest.sort((a, b) => b.d - a.d);
        for (const cell of rest) {
          if (picks.length >= 3) break;
          picks.push(cell);
        }
      }
      this.cultistSpawns = picks.map((p) => this.cellToWorld(p.c, p.r, 0));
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
      for (const sgn of [1, -1]) {
        const cx = gx + nx * 0.55 + tx * 1.5 * sgn;
        const cz = gz + nz * 0.55 + tz * 1.5 * sgn;
        const cc = this.worldToCell(cx, cz);
        if (!this.isWall(cc.c, cc.r)) this.addCandle(cx, 0, cz, null, 1.2);
      }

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
      this.makeMaterials();
      this.buildShell();
      this.buildDecor();
      this.placeItems();
      this.placeHideSpots();
      this.placeProps();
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
