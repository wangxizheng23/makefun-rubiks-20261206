import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

// ---------------------------------------------------------------------------
// Cubie-level 3x3x3 Cube Model (Kociemba facelet order: U, R, F, D, L, B)
// ---------------------------------------------------------------------------

const FACES = 'URFDLB';

const CORNER_FACELETS: readonly [number, number, number][] = [
  [8, 9, 20],   // URF: U9, R1, F3
  [6, 18, 38],  // UFL: U7, F1, L3
  [0, 36, 47],  // ULB: U1, L1, B3
  [2, 45, 11],  // UBR: U3, B1, R3
  [29, 26, 15], // DFR: D3, F9, R7
  [27, 44, 24], // DLF: D1, L9, F7
  [33, 53, 42], // DBL: D7, B9, L7
  [35, 17, 51], // DRB: D9, R9, B7
];

const EDGE_FACELETS: readonly [number, number][] = [
  [5, 10],  // UR: U6, R2
  [7, 19],  // UF: U8, F2
  [3, 37],  // UL: U4, L2
  [1, 46],  // UB: U2, B2
  [32, 16], // DR: D6, R8
  [28, 25], // DF: D2, F8
  [30, 43], // DL: D4, L8
  [34, 52], // DB: D8, B8
  [23, 12], // FR: F6, R4
  [21, 41], // FL: F4, L6
  [50, 39], // BL: B6, L4
  [48, 14], // BR: B4, R6
];

const CORNER_COLORS = ['URF', 'UFL', 'ULB', 'UBR', 'DFR', 'DLF', 'DBL', 'DRB'];
const EDGE_COLORS = ['UR', 'UF', 'UL', 'UB', 'DR', 'DF', 'DL', 'DB', 'FR', 'FL', 'BL', 'BR'];

interface Cubie {
  cp: Uint8Array;
  co: Uint8Array;
  ep: Uint8Array;
  eo: Uint8Array;
}

function makeCubie(
  cp?: readonly number[],
  co?: readonly number[],
  ep?: readonly number[],
  eo?: readonly number[],
): Cubie {
  return {
    cp: cp ? Uint8Array.from(cp) : Uint8Array.from([0, 1, 2, 3, 4, 5, 6, 7]),
    co: co ? Uint8Array.from(co) : new Uint8Array(8),
    ep: ep ? Uint8Array.from(ep) : Uint8Array.from([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]),
    eo: eo ? Uint8Array.from(eo) : new Uint8Array(12),
  };
}

function cloneCubie(c: Cubie): Cubie {
  return { cp: c.cp.slice(), co: c.co.slice(), ep: c.ep.slice(), eo: c.eo.slice() };
}

function multiplyCorners(a: Cubie, b: Cubie, out: Cubie): void {
  for (let i = 0; i < 8; i++) {
    const from = b.cp[i];
    out.cp[i] = a.cp[from];
    out.co[i] = (a.co[from] + b.co[i]) % 3;
  }
}

function multiplyEdges(a: Cubie, b: Cubie, out: Cubie): void {
  for (let i = 0; i < 12; i++) {
    const from = b.ep[i];
    out.ep[i] = a.ep[from];
    out.eo[i] = (a.eo[from] + b.eo[i]) & 1;
  }
}

function multiplyCubie(a: Cubie, b: Cubie): Cubie {
  const out = makeCubie();
  multiplyCorners(a, b, out);
  multiplyEdges(a, b, out);
  return out;
}

function inverseCubie(a: Cubie): Cubie {
  const out = makeCubie();
  for (let i = 0; i < 8; i++) out.cp[a.cp[i]] = i;
  for (let i = 0; i < 8; i++) out.co[i] = (3 - a.co[out.cp[i]]) % 3;
  for (let i = 0; i < 12; i++) out.ep[a.ep[i]] = i;
  for (let i = 0; i < 12; i++) out.eo[i] = a.eo[out.ep[i]];
  return out;
}

function cubieEquals(a: Cubie, b: Cubie): boolean {
  for (let i = 0; i < 8; i++) if (a.cp[i] !== b.cp[i] || a.co[i] !== b.co[i]) return false;
  for (let i = 0; i < 12; i++) if (a.ep[i] !== b.ep[i] || a.eo[i] !== b.eo[i]) return false;
  return true;
}

function isSolved(c: Cubie): boolean {
  for (let i = 0; i < 8; i++) if (c.cp[i] !== i || c.co[i] !== 0) return false;
  for (let i = 0; i < 12; i++) if (c.ep[i] !== i || c.eo[i] !== 0) return false;
  return true;
}

function fromFacelets(s: string): Cubie {
  if (s.length !== 54) throw new Error('Invalid facelet length');
  const c = makeCubie();
  for (let i = 0; i < 8; i++) {
    let ori = 0;
    const f = CORNER_FACELETS[i];
    while (ori < 3 && s[f[ori]] !== 'U' && s[f[ori]] !== 'D') ori++;
    if (ori === 3) throw new Error('Invalid corner orientation');
    const c0 = s[f[ori]];
    const c1 = s[f[(ori + 1) % 3]];
    const c2 = s[f[(ori + 2) % 3]];
    let idx = -1;
    for (let j = 0; j < 8; j++) {
      const col = CORNER_COLORS[j];
      if (col[0] === c0 && col[1] === c1 && col[2] === c2) {
        idx = j;
        break;
      }
    }
    if (idx < 0) throw new Error('Invalid corner colors');
    c.cp[i] = idx;
    c.co[i] = ori;
  }
  for (let i = 0; i < 12; i++) {
    const f = EDGE_FACELETS[i];
    const a = s[f[0]];
    const b = s[f[1]];
    let idx = -1;
    let ori = 0;
    for (let j = 0; j < 12; j++) {
      const col = EDGE_COLORS[j];
      if (col[0] === a && col[1] === b) {
        idx = j;
        ori = 0;
        break;
      }
      if (col[0] === b && col[1] === a) {
        idx = j;
        ori = 1;
        break;
      }
    }
    if (idx < 0) throw new Error('Invalid edge colors');
    c.ep[i] = idx;
    c.eo[i] = ori;
  }
  return c;
}

const BASIC_TURNS: readonly Cubie[] = [
  makeCubie([3, 0, 1, 2, 4, 5, 6, 7], [0, 0, 0, 0, 0, 0, 0, 0], [3, 0, 1, 2, 4, 5, 6, 7, 8, 9, 10, 11], [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]),
  makeCubie([4, 1, 2, 0, 7, 5, 6, 3], [2, 0, 0, 1, 1, 0, 0, 2], [8, 1, 2, 3, 11, 5, 6, 7, 4, 9, 10, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]),
  makeCubie([1, 5, 2, 3, 0, 4, 6, 7], [1, 2, 0, 0, 2, 1, 0, 0], [0, 9, 2, 3, 4, 8, 6, 7, 1, 5, 10, 11], [0, 1, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0]),
  makeCubie([0, 1, 2, 3, 5, 6, 7, 4], [0, 0, 0, 0, 0, 0, 0, 0], [0, 1, 2, 3, 5, 6, 7, 4, 8, 9, 10, 11], [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]),
  makeCubie([0, 2, 6, 3, 4, 1, 5, 7], [0, 1, 2, 0, 0, 2, 1, 0], [0, 1, 10, 3, 4, 5, 9, 7, 8, 2, 6, 11], [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]),
  makeCubie([0, 1, 3, 7, 4, 5, 2, 6], [0, 0, 1, 2, 0, 0, 2, 1], [0, 1, 2, 11, 4, 5, 6, 10, 8, 9, 3, 7], [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 1]),
];

const ALL_MOVES: Cubie[] = [];
for (let f = 0; f < 6; f++) {
  let c = BASIC_TURNS[f];
  ALL_MOVES.push(c);
  c = multiplyCubie(c, BASIC_TURNS[f]);
  ALL_MOVES.push(c);
  c = multiplyCubie(c, BASIC_TURNS[f]);
  ALL_MOVES.push(c);
}

// 120-degree axis rotation S_URF3
const S_URF3 = makeCubie(
  [0, 4, 5, 1, 3, 7, 6, 2],
  [1, 2, 1, 2, 2, 1, 2, 1],
  [1, 8, 5, 9, 3, 11, 7, 10, 0, 4, 6, 2],
  [1, 0, 1, 0, 1, 0, 1, 0, 1, 1, 1, 1],
);
const S_URF3_INV = inverseCubie(S_URF3);
const AXIS_ROT: readonly Cubie[] = [makeCubie(), S_URF3, S_URF3_INV];
const AXIS_ROT_INV: readonly Cubie[] = [makeCubie(), S_URF3_INV, S_URF3];

const UNCONJ_MOVE: Int8Array[] = [0, 1, 2].map((axis) => {
  const map = new Int8Array(18);
  for (let m = 0; m < 18; m++) {
    const conj = multiplyCubie(multiplyCubie(AXIS_ROT[axis], ALL_MOVES[m]), AXIS_ROT_INV[axis]);
    for (let k = 0; k < 18; k++) {
      if (cubieEquals(conj, ALL_MOVES[k])) {
        map[m] = k;
        break;
      }
    }
  }
  return map;
});

const CONJ_TO_VIEW: Int8Array[] = [0, 1, 2].map((axis) => {
  const map = new Int8Array(18);
  for (let m = 0; m < 18; m++) map[UNCONJ_MOVE[axis][m]] = m;
  return map;
});

// D4h symmetries of G1: generated by S_F2, S_U4, S_LR2 (mirror)
const S_F2 = makeCubie([5, 4, 7, 6, 1, 0, 3, 2], [0, 0, 0, 0, 0, 0, 0, 0], [6, 5, 4, 7, 2, 1, 0, 3, 9, 8, 11, 10], [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
const S_U4 = makeCubie([3, 0, 1, 2, 7, 4, 5, 6], [0, 0, 0, 0, 0, 0, 0, 0], [3, 0, 1, 2, 7, 4, 5, 6, 11, 8, 9, 10], [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1]);
const S_LR2 = makeCubie([1, 0, 3, 2, 5, 4, 7, 6], [0, 0, 0, 0, 0, 0, 0, 0], [2, 1, 0, 3, 6, 5, 4, 7, 9, 8, 11, 10], [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);

const SYM: Cubie[] = [];
const SYM_INV: Cubie[] = [];
{
  let c = makeCubie();
  for (let mir = 0; mir < 2; mir++) {
    for (let u4 = 0; u4 < 4; u4++) {
      for (let f2 = 0; f2 < 2; f2++) {
        SYM.push(cloneCubie(c));
        SYM_INV.push(inverseCubie(c));
        c = multiplyCubie(c, S_F2);
      }
      c = multiplyCubie(c, S_U4);
    }
    c = multiplyCubie(c, S_LR2);
  }
}

const SYM_INV_IDX = new Uint8Array(16);
for (let s = 0; s < 16; s++) {
  for (let t = 0; t < 16; t++) {
    if (isSolved(multiplyCubie(SYM[s], SYM[t]))) {
      SYM_INV_IDX[s] = t;
      break;
    }
  }
}

function conjCubie(s: number, cube: Cubie): Cubie {
  const out = multiplyCubie(multiplyCubie(SYM[s], cube), SYM_INV[s]);
  if (s >= 8) {
    for (let i = 0; i < 8; i++) out.co[i] = (3 - out.co[i]) % 3;
  }
  return out;
}

const invMove = (m: number): number => ((m / 3) | 0) * 3 + (2 - (m % 3));
const moveToString = (m: number): string => FACES[(m / 3) | 0] + ['', '2', "'"][m % 3];

// ---------------------------------------------------------------------------
// Coordinate Encoders & Decoders
// ---------------------------------------------------------------------------

const CNK: Int32Array[] = Array.from({ length: 13 }, () => new Int32Array(13));
for (let n = 0; n <= 12; n++) {
  CNK[n][0] = 1;
  for (let k = 1; k <= n; k++) CNK[n][k] = CNK[n - 1][k - 1] + CNK[n - 1][k];
}

function getTwist(c: Cubie): number {
  let v = 0;
  for (let i = 0; i < 7; i++) v = v * 3 + c.co[i];
  return v;
}

function setTwist(c: Cubie, twist: number): void {
  let sum = 0;
  for (let i = 6; i >= 0; i--) {
    const o = twist % 3;
    twist = (twist / 3) | 0;
    c.co[i] = o;
    sum += o;
  }
  c.co[7] = (3 - (sum % 3)) % 3;
}

function getFlip(c: Cubie): number {
  let v = 0;
  for (let i = 0; i < 11; i++) v = (v << 1) | c.eo[i];
  return v;
}

function setFlip(c: Cubie, flip: number): void {
  let parity = 0;
  for (let i = 10; i >= 0; i--) {
    const o = flip & 1;
    flip >>= 1;
    c.eo[i] = o;
    parity ^= o;
  }
  c.eo[11] = parity;
}

function rotLeft(arr: Int8Array, l: number, r: number): void {
  const t = arr[l];
  for (let i = l; i < r; i++) arr[i] = arr[i + 1];
  arr[r] = t;
}

function rotRight(arr: Int8Array, l: number, r: number): void {
  const t = arr[r];
  for (let i = r; i > l; i--) arr[i] = arr[i - 1];
  arr[l] = t;
}

function getPermCoord(perm: Uint8Array, totalLen: number, start: number, count: number, fromEnd: boolean): number {
  const picked = new Int8Array(count);
  let comb = 0;
  let x = 0;
  const end = start + count - 1;
  if (fromEnd) {
    for (let j = totalLen - 1; j >= 0; j--) {
      const p = perm[j];
      if (p >= start && p <= end) {
        comb += CNK[totalLen - 1 - j][x + 1];
        picked[count - 1 - x] = p;
        x++;
      }
    }
  } else {
    for (let j = 0; j < totalLen; j++) {
      const p = perm[j];
      if (p >= start && p <= end) {
        comb += CNK[j][x + 1];
        picked[x] = p;
        x++;
      }
    }
  }
  let order = 0;
  for (let j = count - 1; j >= 0; j--) {
    let k = 0;
    while (picked[j] !== start + j) {
      rotLeft(picked, 0, j);
      k++;
    }
    order = (j + 1) * order + k;
  }
  let fact = 1;
  for (let i = 2; i <= count; i++) fact *= i;
  return comb * fact + order;
}

function setPermCoord(perm: Uint8Array, totalLen: number, start: number, count: number, fromEnd: boolean, idx: number): void {
  let fact = 1;
  for (let i = 2; i <= count; i++) fact *= i;
  let order = idx % fact;
  let comb = (idx / fact) | 0;
  const picked = new Int8Array(count);
  for (let i = 0; i < count; i++) picked[i] = start + i;
  for (let j = 1; j < count; j++) {
    let k = order % (j + 1);
    order = (order / (j + 1)) | 0;
    while (k-- > 0) rotRight(picked, 0, j);
  }
  perm.fill(255);
  let x = count - 1;
  if (fromEnd) {
    for (let j = 0; j < totalLen; j++) {
      const c = CNK[totalLen - 1 - j][x + 1];
      if (comb >= c) {
        perm[j] = picked[count - 1 - x];
        comb -= c;
        x--;
        if (x < 0) break;
      }
    }
  } else {
    for (let j = totalLen - 1; j >= 0; j--) {
      const c = CNK[j][x + 1];
      if (comb >= c) {
        perm[j] = picked[x];
        comb -= c;
        x--;
        if (x < 0) break;
      }
    }
  }
}

function cornerParity(c: Cubie): number {
  let s = 0;
  for (let i = 7; i >= 1; i--) {
    for (let j = i - 1; j >= 0; j--) if (c.cp[j] > c.cp[i]) s++;
  }
  return s & 1;
}

// ---------------------------------------------------------------------------
// Move & Symmetry-Reduced Pruning Tables (built once at startup)
// ---------------------------------------------------------------------------

const N_TWIST = 2187;
const N_FLIP = 2048;
const N_FRTOBR = 11880;
const N_SLICE1 = 495;
const N_SLICE2 = 24;
const N_CP = 40320;
const N_URTOUL = 1320;
const N_UBTODF = 1320;
const N_URTODF = 20160;

const MOVES2 = Int8Array.from([0, 1, 2, 4, 7, 9, 10, 11, 13, 16]);
const IN_MOVES2 = new Uint8Array(18);
for (let i = 0; i < MOVES2.length; i++) IN_MOVES2[MOVES2[i]] = 1;

const NEXT1: Int8Array[] = Array.from({ length: 7 }, (_, last) => {
  const arr: number[] = [];
  for (let f = 0; f < 6; f++) {
    if (last !== 6 && (f === last || f === last - 3)) continue;
    for (let p = 0; p < 3; p++) arr.push(f * 3 + p);
  }
  return Int8Array.from(arr);
});

const NEXT2: Int8Array[] = Array.from({ length: 7 }, (_, last) => {
  const arr: number[] = [];
  for (let i = 0; i < MOVES2.length; i++) {
    const m = MOVES2[i];
    const f = (m / 3) | 0;
    if (last !== 6 && (f === last || f === last - 3)) continue;
    arr.push(m);
  }
  return Int8Array.from(arr);
});

const PARITY_FLIP = new Uint8Array(18);
for (let m = 0; m < 18; m++) PARITY_FLIP[m] = m % 3 === 1 ? 0 : 1;

let twistMove!: Uint16Array;
let flipMove!: Uint16Array;
let frtobrMove!: Uint16Array;
let sliceMove!: Uint16Array;
let cpMove!: Uint16Array;
let urtoulMove!: Uint16Array;
let ubtodfMove!: Uint16Array;
let urtodfMove!: Uint16Array;
let mergeUD!: Int32Array;

let twistConj!: Uint16Array;
let fsRawToClass!: Int32Array;
let fsRawToSym!: Uint8Array;
let fstPrun!: Uint8Array;
let sliceCPPrun!: Uint8Array;
let sliceUDPrun!: Uint8Array;

function buildMoveTable(
  isCorner: boolean,
  size: number,
  getFn: (c: Cubie) => number,
  setFn: (c: Cubie, v: number) => void,
): Uint16Array {
  const tbl = new Uint16Array(size * 18);
  const c = makeCubie();
  const tmp = makeCubie();
  for (let i = 0; i < size; i++) {
    setFn(c, i);
    for (let f = 0; f < 6; f++) {
      const turn = BASIC_TURNS[f];
      for (let p = 0; p < 3; p++) {
        if (isCorner) {
          multiplyCorners(c, turn, tmp);
          c.cp.set(tmp.cp);
          c.co.set(tmp.co);
        } else {
          multiplyEdges(c, turn, tmp);
          c.ep.set(tmp.ep);
          c.eo.set(tmp.eo);
        }
        tbl[i * 18 + f * 3 + p] = getFn(c);
      }
      if (isCorner) {
        multiplyCorners(c, turn, tmp);
        c.cp.set(tmp.cp);
        c.co.set(tmp.co);
      } else {
        multiplyEdges(c, turn, tmp);
        c.ep.set(tmp.ep);
        c.eo.set(tmp.eo);
      }
    }
  }
  return tbl;
}

function initTables(): void {
  twistMove = buildMoveTable(true, N_TWIST, getTwist, setTwist);
  flipMove = buildMoveTable(false, N_FLIP, getFlip, setFlip);
  frtobrMove = buildMoveTable(
    false,
    N_FRTOBR,
    (c) => getPermCoord(c.ep, 12, 8, 4, true),
    (c, v) => setPermCoord(c.ep, 12, 8, 4, true, v),
  );
  sliceMove = new Uint16Array(N_SLICE1 * 18);
  for (let sl = 0; sl < N_SLICE1; sl++) {
    for (let m = 0; m < 18; m++) sliceMove[sl * 18 + m] = (frtobrMove[sl * 24 * 18 + m] / 24) | 0;
  }
  cpMove = buildMoveTable(
    true,
    N_CP,
    (c) => getPermCoord(c.cp, 8, 0, 8, false),
    (c, v) => setPermCoord(c.cp, 8, 0, 8, false, v),
  );
  urtoulMove = buildMoveTable(
    false,
    N_URTOUL,
    (c) => getPermCoord(c.ep, 12, 0, 3, false),
    (c, v) => setPermCoord(c.ep, 12, 0, 3, false, v),
  );
  ubtodfMove = buildMoveTable(
    false,
    N_UBTODF,
    (c) => getPermCoord(c.ep, 12, 3, 3, false),
    (c, v) => setPermCoord(c.ep, 12, 3, 3, false, v),
  );
  urtodfMove = buildMoveTable(
    false,
    N_URTODF,
    (c) => getPermCoord(c.ep, 12, 0, 6, false),
    (c, v) => setPermCoord(c.ep, 12, 0, 6, false, v),
  );

  mergeUD = new Int32Array(336 * 336).fill(-1);
  {
    const ca = makeCubie();
    const cb = makeCubie();
    for (let x = 0; x < 336; x++) {
      setPermCoord(ca.ep, 12, 0, 3, false, x);
      for (let y = 0; y < 336; y++) {
        setPermCoord(cb.ep, 12, 3, 3, false, y);
        let ok = true;
        for (let i = 0; i < 8; i++) {
          if (ca.ep[i] !== 255) {
            if (cb.ep[i] !== 255) {
              ok = false;
              break;
            }
            cb.ep[i] = ca.ep[i];
          }
        }
        if (ok) mergeUD[x * 336 + y] = getPermCoord(cb.ep, 12, 0, 6, false);
      }
    }
  }

  twistConj = new Uint16Array(N_TWIST * 16);
  {
    const c = makeCubie();
    for (let i = 0; i < N_TWIST; i++) {
      setTwist(c, i);
      for (let s = 0; s < 16; s++) twistConj[i * 16 + s] = getTwist(conjCubie(s, c));
    }
  }

  // FlipSlice 16-way symmetry classes
  const N_FS_RAW = N_FLIP * N_SLICE1;
  fsRawToClass = new Int32Array(N_FS_RAW).fill(-1);
  fsRawToSym = new Uint8Array(N_FS_RAW);
  const fsClassRep = new Int32Array(65000);
  const fsSelfSym = new Uint16Array(65000);
  let nFsSym = 0;
  {
    const flipConj = new Uint16Array(N_FLIP * 16);
    const sliceConj = new Uint16Array(N_SLICE1 * 16);
    const sliceFlipXor = new Uint16Array(N_SLICE1 * 16);
    for (let f = 0; f < N_FLIP; f++) {
      const cf = makeCubie();
      setFlip(cf, f);
      for (let s = 0; s < 16; s++) flipConj[f * 16 + s] = getFlip(conjCubie(s, cf));
    }
    for (let sl = 0; sl < N_SLICE1; sl++) {
      const cs = makeCubie();
      setPermCoord(cs.ep, 12, 8, 4, true, sl * 24);
      let u = 0;
      for (let i = 0; i < 12; i++) if (cs.ep[i] === 255) cs.ep[i] = u++;
      for (let s = 0; s < 16; s++) {
        const cc = conjCubie(s, cs);
        sliceConj[sl * 16 + s] = (getPermCoord(cc.ep, 12, 8, 4, true) / 24) | 0;
        sliceFlipXor[sl * 16 + s] = getFlip(cc);
      }
    }
    for (let f = 0; f < N_FLIP; f++) {
      for (let sl = 0; sl < N_SLICE1; sl++) {
        const raw = f * N_SLICE1 + sl;
        if (fsRawToClass[raw] !== -1) continue;
        const cls = nFsSym++;
        fsClassRep[cls] = raw;
        let mask = 0;
        for (let s = 0; s < 16; s++) {
          const nraw = (flipConj[f * 16 + s] ^ sliceFlipXor[sl * 16 + s]) * N_SLICE1 + sliceConj[sl * 16 + s];
          if (nraw === raw) mask |= 1 << s;
          if (fsRawToClass[nraw] === -1) {
            fsRawToClass[nraw] = cls;
            fsRawToSym[nraw] = SYM_INV_IDX[s];
          }
        }
        fsSelfSym[cls] = mask;
      }
    }
  }

  const fsClassMove = new Int32Array(nFsSym * 18);
  const fsClassSym = new Uint8Array(nFsSym * 18);
  for (let cls = 0; cls < nFsSym; cls++) {
    const raw = fsClassRep[cls];
    const f = (raw / N_SLICE1) | 0;
    const sl = raw - f * N_SLICE1;
    for (let m = 0; m < 18; m++) {
      const nraw = flipMove[f * 18 + m] * N_SLICE1 + sliceMove[sl * 18 + m];
      fsClassMove[cls * 18 + m] = fsRawToClass[nraw];
      fsClassSym[cls * 18 + m] = fsRawToSym[nraw];
    }
  }

  // Phase 1 symmetry-reduced pruning table: exact for depths 0..7 and partial at depth 8 due to the 1,000,000-node frontier cap (>=9 marked as 9)
  fstPrun = new Uint8Array(nFsSym * N_TWIST).fill(9);
  {
    fstPrun[0] = 0;
    let q = new Int32Array(1);
    q[0] = 0;
    let qLen = 1;
    for (let d = 0; d < 8; d++) {
      const nd = d + 1;
      const expandMore = nd < 8;
      const nq = expandMore ? new Int32Array(Math.min(1_000_000, Math.max(1024, qLen * 13))) : new Int32Array(0);
      let nLen = 0;
      for (let qi = 0; qi < qLen; qi++) {
        const code = q[qi];
        const cls = code >> 12;
        const tw = code & 4095;
        const fsBase = cls * 18;
        const twBase = tw * 18;
        for (let m = 0; m < 18; m++) {
          const ncls = fsClassMove[fsBase + m];
          const s = fsClassSym[fsBase + m];
          const ntw = twistConj[twistMove[twBase + m] * 16 + s];
          const nidx = ncls * N_TWIST + ntw;
          if (fstPrun[nidx] === 9) {
            fstPrun[nidx] = nd;
            if (expandMore) nq[nLen++] = (ncls << 12) | ntw;
            const mask = fsSelfSym[ncls];
            if (mask !== 1) {
              for (let k = 1; k < 16; k++) {
                if ((mask >> k) & 1) {
                  const ntw2 = twistConj[ntw * 16 + k];
                  const nidx2 = ncls * N_TWIST + ntw2;
                  if (fstPrun[nidx2] === 9) {
                    fstPrun[nidx2] = nd;
                    if (expandMore) nq[nLen++] = (ncls << 12) | ntw2;
                  }
                }
              }
            }
          }
        }
      }
      q = nq;
      qLen = nLen;
    }
  }

  // Phase 2 pruning tables
  {
    const size = N_CP * N_SLICE2;
    sliceCPPrun = new Uint8Array(size).fill(255);
    sliceCPPrun[0] = 0;
    let q = new Int32Array(size);
    let nq = new Int32Array(size);
    q[0] = 0;
    let qLen = 1;
    let done = 1;
    for (let d = 0; qLen > 0 && done < size; d++) {
      let nLen = 0;
      const nd = d + 1;
      for (let i = 0; i < qLen; i++) {
        const cur = q[i];
        const sl = cur % N_SLICE2;
        const cp = (cur / N_SLICE2) | 0;
        const cpBase = cp * 18;
        const slBase = sl * 18;
        for (let mi = 0; mi < MOVES2.length; mi++) {
          const m = MOVES2[mi];
          const nxt = cpMove[cpBase + m] * N_SLICE2 + frtobrMove[slBase + m];
          if (sliceCPPrun[nxt] === 255) {
            sliceCPPrun[nxt] = nd;
            nq[nLen++] = nxt;
            done++;
          }
        }
      }
      const t = q;
      q = nq;
      nq = t;
      qLen = nLen;
    }
  }

  {
    const size = N_URTODF * N_SLICE2 * 2;
    sliceUDPrun = new Uint8Array(size).fill(255);
    sliceUDPrun[0] = 0;
    let q = new Int32Array(size);
    let nq = new Int32Array(size);
    q[0] = 0;
    let qLen = 1;
    let done = 1;
    for (let d = 0; qLen > 0 && done < size; d++) {
      let nLen = 0;
      const nd = d + 1;
      for (let i = 0; i < qLen; i++) {
        const cur = q[i];
        const parity = cur & 1;
        const rest = cur >> 1;
        const sl = rest % N_SLICE2;
        const u = (rest / N_SLICE2) | 0;
        const uBase = u * 18;
        const slBase = sl * 18;
        for (let mi = 0; mi < MOVES2.length; mi++) {
          const m = MOVES2[mi];
          const nxt = ((urtodfMove[uBase + m] * N_SLICE2 + frtobrMove[slBase + m]) << 1) | (parity ^ PARITY_FLIP[m]);
          if (sliceUDPrun[nxt] === 255) {
            sliceUDPrun[nxt] = nd;
            nq[nLen++] = nxt;
            done++;
          }
        }
      }
      const t = q;
      q = nq;
      nq = t;
      qLen = nLen;
    }
  }
}

// ---------------------------------------------------------------------------
// Multi-View Two-Phase Search (3 Axes x Forward/Inverse + Post/Pre Shifts)
// ---------------------------------------------------------------------------

interface ViewState {
  axis: number;
  viewInv: boolean;
  isInvCube: boolean;
  post: number[]; // applied in order after sol when isInvCube=false
  flip0: number;
  slice0: number;
  twist0: number;
  frtobr0: number;
  cp0: number;
  urtoul0: number;
  ubtodf0: number;
  parity0: number;
  minD1: number;
}

function makeView(cBase: Cubie, axis: number, viewInv: boolean, isInvCube: boolean, post: number[]): ViewState {
  let c = multiplyCubie(multiplyCubie(AXIS_ROT_INV[axis], cBase), AXIS_ROT[axis]);
  if (viewInv) c = inverseCubie(c);
  const flip0 = getFlip(c);
  const twist0 = getTwist(c);
  const frtobr0 = getPermCoord(c.ep, 12, 8, 4, true);
  const slice0 = (frtobr0 / 24) | 0;
  const raw = flip0 * N_SLICE1 + slice0;
  const cp0 = getPermCoord(c.cp, 8, 0, 8, false);
  const urtoul0 = getPermCoord(c.ep, 12, 0, 3, false);
  const ubtodf0 = getPermCoord(c.ep, 12, 3, 3, false);
  const parity0 = cornerParity(c);
  const minD1 = fstPrun[fsRawToClass[raw] * N_TWIST + twistConj[twist0 * 16 + fsRawToSym[raw]]];
  return { axis, viewInv, isInvCube, post, flip0, slice0, twist0, frtobr0, cp0, urtoul0, ubtodf0, parity0, minD1 };
}

function decodeViewMoves(path: Int8Array, len: number, v: ViewState): number[] {
  const unconj = UNCONJ_MOVE[v.axis];
  const seq = new Array<number>(len + v.post.length);
  if (!v.viewInv) {
    for (let i = 0; i < len; i++) seq[i] = unconj[path[i]];
  } else {
    for (let i = 0; i < len; i++) seq[i] = unconj[invMove(path[len - 1 - i])];
  }
  for (let i = 0; i < v.post.length; i++) seq[len + i] = v.post[i];
  if (!v.isInvCube) return seq;
  const out = new Array<number>(seq.length);
  for (let i = 0; i < seq.length; i++) out[i] = invMove(seq[seq.length - 1 - i]);
  return out;
}

// Deterministic per-cube transition-check budget (~27-29s total wall time including ~2s table init)
const CUBE_CHECK_BUDGET = 44_000_000;
const QUARTERS = [0, 2, 3, 5, 6, 8, 9, 11, 12, 14, 15, 17];

function solveCube(cube: Cubie): number[] {
  if (isSolved(cube)) return [];

  let bestLen = 30;
  let bestMoves: number[] = [];
  let checksLeft = CUBE_CHECK_BUDGET;
  const path = new Int8Array(64);

  function dist2(urtodf: number, cp: number, slice2: number, parity: number): number {
    const a = sliceCPPrun[cp * N_SLICE2 + slice2];
    const b = sliceUDPrun[((urtodf * N_SLICE2 + slice2) << 1) | parity];
    return a >= b ? a : b;
  }

  function phase2(depth: number, togo: number, urtodf: number, cp: number, slice2: number, parity: number, last: number): boolean {
    if (togo === 0) return urtodf === 0 && cp === 0 && slice2 === 0 && parity === 0;
    const next = NEXT2[last];
    const togo1 = togo - 1;
    for (let i = 0; i < next.length; i++) {
      if (--checksLeft < 0) return false;
      const m = next[i];
      const nu = urtodfMove[urtodf * 18 + m];
      const nc = cpMove[cp * 18 + m];
      const ns = frtobrMove[slice2 * 18 + m];
      const np = parity ^ PARITY_FLIP[m];
      if (sliceCPPrun[nc * N_SLICE2 + ns] > togo1) continue;
      if (sliceUDPrun[((nu * N_SLICE2 + ns) << 1) | np] > togo1) continue;
      path[depth] = m;
      if (phase2(depth + 1, togo1, nu, nc, ns, np, (m / 3) | 0)) return true;
      if (checksLeft < 0) return false;
    }
    return false;
  }

  function startPhase2(v: ViewState, d1: number): void {
    const pLen = v.post.length;
    let cp = v.cp0;
    let frtobr = v.frtobr0;
    let urtoul = v.urtoul0;
    let ubtodf = v.ubtodf0;
    let parity = v.parity0;
    for (let i = 0; i < d1; i++) {
      const m = path[i];
      cp = cpMove[cp * 18 + m];
      frtobr = frtobrMove[frtobr * 18 + m];
      urtoul = urtoulMove[urtoul * 18 + m];
      ubtodf = ubtodfMove[ubtodf * 18 + m];
      parity ^= PARITY_FLIP[m];
    }
    const urtodf = mergeUD[urtoul * 336 + ubtodf];
    const d2min = dist2(urtodf, cp, frtobr, parity);
    const maxD2 = bestLen - 1 - pLen - d1;
    if (d2min > maxD2) return;
    const last = d1 === 0 ? 6 : (path[d1 - 1] / 3) | 0;
    for (let d2 = d2min; d2 <= maxD2 && d1 + d2 + pLen < bestLen; d2++) {
      if (phase2(d1, d2, urtodf, cp, frtobr, parity, last)) {
        bestLen = d1 + d2 + pLen;
        bestMoves = decodeViewMoves(path, d1 + d2, v);
        return;
      }
      if (checksLeft < 0) return;
    }
  }

  function phase1(v: ViewState, depth: number, togo: number, f: number, sl: number, tw: number, last: number): void {
    if (togo === 0) {
      if (depth === 0 || !IN_MOVES2[path[depth - 1]]) startPhase2(v, depth);
      return;
    }
    const next = NEXT1[last];
    const togo1 = togo - 1;
    const fBase = f * 18;
    const slBase = sl * 18;
    const twBase = tw * 18;
    for (let i = 0; i < next.length; i++) {
      if (--checksLeft < 0) return;
      const m = next[i];
      const nf = flipMove[fBase + m];
      const nsl = sliceMove[slBase + m];
      const ntw = twistMove[twBase + m];
      const raw = nf * N_SLICE1 + nsl;
      if (fstPrun[fsRawToClass[raw] * N_TWIST + twistConj[ntw * 16 + fsRawToSym[raw]]] > togo1) continue;
      path[depth] = m;
      phase1(v, depth + 1, togo1, nf, nsl, ntw, (m / 3) | 0);
      if (checksLeft < 0 || bestLen <= 14) return;
    }
  }

  const cubeInv = inverseCubie(cube);

  // Stage 0: 6 base views (3 axes x forward/inverse)
  const v0: ViewState[] = [];
  for (let a = 0; a < 3; a++) {
    v0.push(makeView(cube, a, false, false, []));
    v0.push(makeView(cube, a, true, false, []));
  }

  // Stage 1: 1-move shifts (post-moves on cube, and pre-moves via post-moves on cubeInv)
  const v1: ViewState[] = [];
  for (const pm of QUARTERS) {
    const c1 = multiplyCubie(ALL_MOVES[pm], cube);
    const c1i = multiplyCubie(ALL_MOVES[pm], cubeInv);
    for (let a = 0; a < 3; a++) {
      const vm = CONJ_TO_VIEW[a][pm];
      if (((vm / 3) | 0) % 3 === 0) continue;
      v1.push(makeView(c1, a, false, false, [pm]));
      v1.push(makeView(c1, a, true, false, [pm]));
      v1.push(makeView(c1i, a, false, true, [pm]));
    }
  }

  // Stage 2: 2-move post shifts
  const v2: ViewState[] = [];
  for (const pm1 of QUARTERS) {
    const c1 = multiplyCubie(ALL_MOVES[pm1], cube);
    const f1 = (pm1 / 3) | 0;
    for (let pm2 = 0; pm2 < 18; pm2++) {
      const f2 = (pm2 / 3) | 0;
      if (f2 === f1 || f2 === f1 - 3) continue;
      const c2 = multiplyCubie(ALL_MOVES[pm2], c1);
      for (let a = 0; a < 3; a++) {
        const vm2 = CONJ_TO_VIEW[a][pm2];
        if (vm2 % 3 !== 1 && ((vm2 / 3) | 0) % 3 !== 0) {
          v2.push(makeView(c2, a, false, false, [pm2, pm1]));
        }
        v2.push(makeView(c2, a, true, false, [pm2, pm1]));
      }
    }
  }

  function runPass(views: ViewState[], maxD1: number, pLen: number): void {
    for (let d1 = 0; d1 <= maxD1 && d1 + pLen < bestLen && checksLeft > 0 && bestLen > 14; d1++) {
      for (let i = 0; i < views.length && checksLeft > 0 && d1 + pLen < bestLen && bestLen > 14; i++) {
        const v = views[i];
        if (v.minD1 <= d1) phase1(v, 0, d1, v.flip0, v.slice0, v.twist0, 6);
      }
    }
  }

  // Pass A: p0 up to d1 = 12 (~2.5-4M checks)
  runPass(v0, 12, 0);

  // Pass B: p1 up to d1 = 11 (~2.5-3.5M checks)
  runPass(v1, 11, 1);

  // Pass C: p2 up to d1 = 9 (~2-3M checks)
  runPass(v2, 9, 2);

  // Pass D: p0 at d1 = 13 (when bestLen > 16; balanced across 6 views with rollover)
  if (bestLen > 16 && checksLeft > 0) {
    for (let vi = 0; vi < v0.length; vi++) {
      const v = v0[vi];
      if (v.minD1 > 13 || 13 >= bestLen || checksLeft <= 0) continue;
      const alloc = Math.floor(checksLeft / (v0.length - vi));
      const saved = checksLeft;
      checksLeft = alloc;
      phase1(v, 0, 13, v.flip0, v.slice0, v.twist0, 6);
      checksLeft = saved - (alloc - Math.max(0, checksLeft));
    }
  }

  // Sanity check that the returned moves solve the cube
  let verify = cloneCubie(cube);
  for (let i = 0; i < bestMoves.length; i++) verify = multiplyCubie(verify, ALL_MOVES[bestMoves[i]]);
  if (!isSolved(verify)) throw new Error('Internal solver verification failed');

  return bestMoves;
}

// ---------------------------------------------------------------------------
// Entrypoint
// ---------------------------------------------------------------------------

const INPUT_DIR = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const OUTPUT_DIR = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

initTables();

const ids = readdirSync(INPUT_DIR).sort();
for (const id of ids) {
  const outDir = join(OUTPUT_DIR, id);
  mkdirSync(outDir, { recursive: true });
  const outFile = join(outDir, 'solution.txt');
  try {
    const facelets = readFileSync(join(INPUT_DIR, id, 'cube.txt'), 'utf8').trim();
    const cube = fromFacelets(facelets);
    const moves = solveCube(cube);
    writeFileSync(outFile, moves.map(moveToString).join(' ') + '\n');
  } catch {
    writeFileSync(outFile, '\n');
  }
}
