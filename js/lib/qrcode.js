(function () {
  const ALIGNMENT_POS = {
    1: [],
    2: [6, 18],
    3: [6, 22],
    4: [6, 26],
    5: [6, 30],
    6: [6, 34],
    7: [6, 22, 38],
    8: [6, 24, 42],
    9: [6, 26, 46],
    10: [6, 28, 50],
    11: [6, 30, 54],
    12: [6, 32, 58],
    13: [6, 34, 62],
    14: [6, 26, 46, 66],
    15: [6, 26, 48, 70],
  };

  const RS_BLOCKS = {
    1:  { L: [[1, 26, 19]], M: [[1, 26, 16]], Q: [[1, 26, 13]], H: [[1, 26, 9]] },
    2:  { L: [[1, 44, 34]], M: [[1, 44, 28]], Q: [[1, 44, 22]], H: [[1, 44, 16]] },
    3:  { L: [[1, 70, 55]], M: [[1, 70, 44]], Q: [[2, 35, 17]], H: [[2, 35, 13]] },
    4:  { L: [[1, 100, 80]], M: [[2, 50, 32]], Q: [[2, 50, 24]], H: [[4, 25, 9]] },
    5:  { L: [[1, 134, 108]], M: [[2, 67, 43]], Q: [[2, 33, 15], [2, 34, 16]], H: [[2, 33, 11], [2, 34, 12]] },
    6:  { L: [[2, 86, 68]], M: [[4, 43, 27]], Q: [[4, 43, 19]], H: [[4, 43, 15]] },
    7:  { L: [[2, 98, 78]], M: [[4, 49, 31]], Q: [[2, 32, 14], [4, 33, 15]], H: [[4, 39, 13], [1, 40, 14]] },
    8:  { L: [[2, 121, 97]], M: [[2, 60, 38], [2, 61, 39]], Q: [[4, 40, 18], [2, 41, 19]], H: [[4, 40, 14], [2, 41, 15]] },
    9:  { L: [[2, 146, 116]], M: [[3, 58, 36], [2, 59, 37]], Q: [[4, 36, 16], [4, 37, 17]], H: [[4, 36, 12], [4, 37, 13]] },
    10: { L: [[2, 86, 68], [2, 87, 69]], M: [[4, 69, 43], [1, 70, 44]], Q: [[6, 43, 19], [2, 44, 20]], H: [[6, 43, 15], [2, 44, 16]] },
    11: { L: [[4, 101, 81]], M: [[1, 80, 50], [4, 81, 51]], Q: [[4, 50, 22], [4, 51, 23]], H: [[3, 36, 12], [8, 37, 13]] },
    12: { L: [[2, 116, 92], [2, 117, 93]], M: [[6, 58, 36], [2, 59, 37]], Q: [[4, 46, 20], [6, 47, 21]], H: [[7, 42, 14], [4, 43, 15]] },
    13: { L: [[4, 133, 107]], M: [[8, 59, 37], [1, 60, 38]], Q: [[8, 44, 20], [4, 45, 21]], H: [[12, 33, 11], [4, 34, 12]] },
    14: { L: [[3, 145, 115], [1, 146, 116]], M: [[4, 64, 40], [5, 65, 41]], Q: [[11, 36, 16], [5, 37, 17]], H: [[11, 36, 12], [5, 37, 13]] },
    15: { L: [[5, 109, 87], [1, 110, 88]], M: [[5, 65, 41], [5, 66, 42]], Q: [[5, 54, 24], [7, 55, 25]], H: [[11, 36, 12], [7, 37, 13]] },
  };

  const EXP_TABLE = new Array(512);
  const LOG_TABLE = new Array(256);
  let x = 1;
  for (let i = 0; i < 255; i++) {
    EXP_TABLE[i] = x;
    LOG_TABLE[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) EXP_TABLE[i] = EXP_TABLE[i - 255];

  function gfMul(a, b) {
    return a === 0 || b === 0 ? 0 : EXP_TABLE[LOG_TABLE[a] + LOG_TABLE[b]];
  }

  function rsGeneratorPoly(degree) {
    let poly = [1];
    for (let i = 0; i < degree; i++) {
      const next = new Array(poly.length + 1).fill(0);
      const factor = EXP_TABLE[i];
      for (let j = 0; j < poly.length; j++) {
        next[j] ^= poly[j];
        next[j + 1] ^= gfMul(poly[j], factor);
      }
      poly = next;
    }
    return poly;
  }

  function rsEncode(data, ecCount) {
    const gen = rsGeneratorPoly(ecCount);
    const msg = data.concat(new Array(ecCount).fill(0));
    for (let i = 0; i < data.length; i++) {
      const coef = msg[i];
      if (coef !== 0) {
        for (let j = 0; j < gen.length; j++) {
          msg[i + j] ^= gfMul(gen[j], coef);
        }
      }
    }
    return msg.slice(data.length);
  }

  const EC_BITS = { L: 1, M: 0, Q: 3, H: 2 };

  function calcFormatBits(ecLevel, mask) {
    const data = (EC_BITS[ecLevel] << 3) | mask;
    let rem = data;
    for (let i = 0; i < 10; i++) {
      rem = (rem << 1) ^ (((rem >> 9) & 1) * 0x537);
    }
    return ((data << 10) | rem) ^ 0x5412;
  }

  function calcVersionBits(version) {
    let rem = version;
    for (let i = 0; i < 12; i++) {
      rem = (rem << 1) ^ (((rem >> 11) & 1) * 0x1f25);
    }
    return (version << 12) | rem;
  }

  function generateMatrix(text, ecLevel = "M") {
    const utf8 = Array.from(new TextEncoder().encode(text));
    let version = null;

    for (let v = 1; v <= 15; v++) {
      const blocks = RS_BLOCKS[v][ecLevel];
      const totalDataCw = blocks.reduce((acc, [cnt, , dcw]) => acc + cnt * dcw, 0);
      const ccBits = v <= 9 ? 8 : 16;
      if (4 + ccBits + utf8.length * 8 <= totalDataCw * 8) {
        version = v;
        break;
      }
    }
    if (!version) throw new Error("El texto supera la capacidad máxima (hasta versión 15).");

    const blocks = RS_BLOCKS[version][ecLevel];
    const totalDataCw = blocks.reduce((acc, [cnt, , dcw]) => acc + cnt * dcw, 0);
    const ccBits = version <= 9 ? 8 : 16;

    const bits = [];
    const putBits = (val, len) => {
      for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1);
    };

    putBits(0b0100, 4);
    putBits(utf8.length, ccBits);
    utf8.forEach((b) => putBits(b, 8));

    putBits(0, Math.min(4, totalDataCw * 8 - bits.length));
    while (bits.length % 8 !== 0) bits.push(0);

    const dataCw = [];
    for (let i = 0; i < bits.length; i += 8) {
      let byte = 0;
      for (let j = 0; j < 8; j++) byte = (byte << 1) | bits[i + j];
      dataCw.push(byte);
    }

    const pad = [0xec, 0x11];
    for (let i = 0; dataCw.length < totalDataCw; i++) dataCw.push(pad[i % 2]);

    const dataBlocks = [];
    const ecBlocks = [];
    let offset = 0;
    blocks.forEach(([cnt, tcw, dcw]) => {
      const ecCnt = tcw - dcw;
      for (let i = 0; i < cnt; i++) {
        const db = dataCw.slice(offset, offset + dcw);
        offset += dcw;
        dataBlocks.push(db);
        ecBlocks.push(rsEncode(db, ecCnt));
      }
    });

    const codewords = [];
    const maxDcw = Math.max(...dataBlocks.map((b) => b.length));
    for (let i = 0; i < maxDcw; i++) {
      dataBlocks.forEach((b) => { if (i < b.length) codewords.push(b[i]); });
    }
    const maxEcw = Math.max(...ecBlocks.map((b) => b.length));
    for (let i = 0; i < maxEcw; i++) {
      ecBlocks.forEach((b) => { if (i < b.length) codewords.push(b[i]); });
    }

    const size = version * 4 + 17;
    const modules = Array.from({ length: size }, () => Array(size).fill(false));
    const isFunc = Array.from({ length: size }, () => Array(size).fill(false));

    const setFunc = (r, c, dark) => {
      if (r >= 0 && r < size && c >= 0 && c < size) {
        modules[r][c] = dark;
        isFunc[r][c] = true;
      }
    };

    const drawFinder = (r, c) => {
      for (let dr = -1; dr <= 7; dr++) {
        for (let dc = -1; dc <= 7; dc++) {
          const rr = r + dr, cc = c + dc;
          if (rr >= 0 && rr < size && cc >= 0 && cc < size) {
            const dark =
              dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6 &&
              (dr === 0 || dr === 6 || dc === 0 || dc === 6 || (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4));
            setFunc(rr, cc, dark);
          }
        }
      }
    };

    drawFinder(0, 0);
    drawFinder(0, size - 7);
    drawFinder(size - 7, 0);

    for (let i = 8; i < size - 8; i++) {
      setFunc(6, i, i % 2 === 0);
      setFunc(i, 6, i % 2 === 0);
    }

    const pos = ALIGNMENT_POS[version];
    for (let i = 0; i < pos.length; i++) {
      for (let j = 0; j < pos.length; j++) {
        const isCorner =
          (i === 0 && j === 0) ||
          (i === 0 && j === pos.length - 1) ||
          (i === pos.length - 1 && j === 0);
        if (isCorner) continue;
        const r = pos[i], c = pos[j];
        for (let dr = -2; dr <= 2; dr++) {
          for (let dc = -2; dc <= 2; dc++) {
            setFunc(r + dr, c + dc, Math.max(Math.abs(dr), Math.abs(dc)) !== 1);
          }
        }
      }
    }

    setFunc(size - 8, 8, true);
    for (let i = 0; i < 9; i++) {
      if (!isFunc[8][i]) setFunc(8, i, false);
      if (!isFunc[i][8]) setFunc(i, 8, false);
    }
    for (let i = 0; i < 8; i++) {
      if (!isFunc[8][size - 1 - i]) setFunc(8, size - 1 - i, false);
      if (!isFunc[size - 1 - i][8]) setFunc(size - 1 - i, 8, false);
    }

    if (version >= 7) {
      const vbits = calcVersionBits(version);
      for (let i = 0; i < 18; i++) {
        const bit = ((vbits >> i) & 1) === 1;
        const r = Math.floor(i / 3);
        const c = size - 11 + (i % 3);
        setFunc(r, c, bit);
        setFunc(c, r, bit);
      }
    }

    const bitStream = [];
    codewords.forEach((cw) => {
      for (let i = 7; i >= 0; i--) bitStream.push(((cw >> i) & 1) === 1);
    });

    let bitIdx = 0;
    let upward = true;
    for (let col = size - 1; col > 0; col -= 2) {
      if (col === 6) col--;
      for (let step = 0; step < size; step++) {
        const r = upward ? size - 1 - step : step;
        for (let dc = 0; dc >= -1; dc--) {
          const c = col + dc;
          if (!isFunc[r][c]) {
            modules[r][c] = bitIdx < bitStream.length ? bitStream[bitIdx++] : false;
          }
        }
      }
      upward = !upward;
    }

    const maskCond = (m, r, c) => {
      switch (m) {
        case 0: return (r + c) % 2 === 0;
        case 1: return r % 2 === 0;
        case 2: return c % 3 === 0;
        case 3: return (r + c) % 3 === 0;
        case 4: return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
        case 5: return ((r * c) % 2) + ((r * c) % 3) === 0;
        case 6: return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
        case 7: return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
      }
    };

    const tlCoords = [
      [8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [8, 7], [8, 8],
      [7, 8], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8],
    ];
    const trBlCoords = [
      [size - 1, 8], [size - 2, 8], [size - 3, 8], [size - 4, 8],
      [size - 5, 8], [size - 6, 8], [size - 7, 8],
      [8, size - 8], [8, size - 7], [8, size - 6], [8, size - 5],
      [8, size - 4], [8, size - 3], [8, size - 2], [8, size - 1],
    ];

    const drawFormat = (mat, mask) => {
      const fbits = calcFormatBits(ecLevel, mask);
      for (let i = 0; i < 15; i++) {
        const bit = ((fbits >> (14 - i)) & 1) === 1;
        mat[tlCoords[i][0]][tlCoords[i][1]] = bit;
        mat[trBlCoords[i][0]][trBlCoords[i][1]] = bit;
      }
    };

    const penalty = (mat) => {
      let score = 0;
      for (let r = 0; r < size; r++) {
        let runC = mat[r][0], runLen = 1;
        for (let c = 1; c < size; c++) {
          if (mat[r][c] === runC) runLen++;
          else {
            if (runLen >= 5) score += 3 + (runLen - 5);
            runC = mat[r][c];
            runLen = 1;
          }
        }
        if (runLen >= 5) score += 3 + (runLen - 5);
      }
      for (let c = 0; c < size; c++) {
        let runC = mat[0][c], runLen = 1;
        for (let r = 1; r < size; r++) {
          if (mat[r][c] === runC) runLen++;
          else {
            if (runLen >= 5) score += 3 + (runLen - 5);
            runC = mat[r][c];
            runLen = 1;
          }
        }
        if (runLen >= 5) score += 3 + (runLen - 5);
      }
      for (let r = 0; r < size - 1; r++) {
        for (let c = 0; c < size - 1; c++) {
          const v = mat[r][c];
          if (v === mat[r][c + 1] && v === mat[r + 1][c] && v === mat[r + 1][c + 1]) score += 3;
        }
      }
      let dark = 0;
      for (let r = 0; r < size; r++) for (let c = 0; c < size; c++) if (mat[r][c]) dark++;
      score += Math.floor(Math.abs(dark * 20 - size * size * 10) / (size * size)) * 10;
      return score;
    };

    let bestMat = null;
    let bestPen = Infinity;
    for (let m = 0; m < 8; m++) {
      const cand = modules.map((row) => row.slice());
      for (let r = 0; r < size; r++) {
        for (let c = 0; c < size; c++) {
          if (!isFunc[r][c] && maskCond(m, r, c)) cand[r][c] = !cand[r][c];
        }
      }
      drawFormat(cand, m);
      const p = penalty(cand);
      if (p < bestPen) {
        bestPen = p;
        bestMat = cand;
      }
    }

    return { matrix: bestMat, version, size };
  }

  function renderToCanvas(canvas, matrix, { fg = "#000000", bg = "#ffffff", size = 320, quiet = 4 } = {}) {
    const n = matrix.length;
    const total = n + quiet * 2;
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, size, size);

    const cell = size / total;
    ctx.fillStyle = fg;
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (matrix[r][c]) {
          const x = Math.floor((c + quiet) * cell);
          const y = Math.floor((r + quiet) * cell);
          const w = Math.ceil((c + quiet + 1) * cell) - x;
          const h = Math.ceil((r + quiet + 1) * cell) - y;
          ctx.fillRect(x, y, w, h);
        }
      }
    }
  }

  function renderToSVG(matrix, { fg = "#000000", bg = "#ffffff", quiet = 4 } = {}) {
    const n = matrix.length;
    const total = n + quiet * 2;
    let rects = "";
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (matrix[r][c]) {
          rects += `<rect x="${c + quiet}" y="${r + quiet}" width="1" height="1"/>`;
        }
      }
    }
    return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" shape-rendering="crispEdges">
  <rect width="100%" height="100%" fill="${bg}"/>
  <g fill="${fg}">${rects}</g>
</svg>`;
  }

  window.QRCodeLib = { generateMatrix, renderToCanvas, renderToSVG };
})();
