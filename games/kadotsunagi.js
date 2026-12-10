// games/kadotsunagi.js - かどつなぎ（仮の名前）
//
// 1〜5マスのブロック21個ずつを、交代で盤に置いていく陣取り。
//   ・最初の1個は、自分の角のマスにかかるように置く
//   ・2個目からは、自分のブロックと「角だけ」でくっつける（辺でくっつけるのはダメ）
//   ・置けなくなった人はおしまい。全員置けなくなったら、残ったマスが少ない人の勝ち

(function () {
  const COLORS = ["red", "blue", "green", "purple"];
  const NAMES = ["赤", "青", "緑", "紫"];

  // 21個のブロック（[行, 列] のリスト）
  const SHAPES = [
    [[0, 0]],
    [[0, 0], [0, 1]],
    [[0, 0], [0, 1], [0, 2]],
    [[0, 0], [1, 0], [1, 1]],
    [[0, 0], [0, 1], [0, 2], [0, 3]],
    [[0, 0], [0, 1], [1, 0], [1, 1]],
    [[0, 0], [0, 1], [0, 2], [1, 1]],
    [[0, 0], [1, 0], [2, 0], [2, 1]],
    [[0, 1], [0, 2], [1, 0], [1, 1]],
    [[0, 1], [0, 2], [1, 0], [1, 1], [2, 1]],
    [[0, 0], [0, 1], [0, 2], [0, 3], [0, 4]],
    [[0, 0], [1, 0], [2, 0], [3, 0], [3, 1]],
    [[0, 1], [1, 1], [2, 0], [2, 1], [3, 0]],
    [[0, 0], [0, 1], [1, 0], [1, 1], [2, 0]],
    [[0, 0], [0, 1], [0, 2], [1, 1], [2, 1]],
    [[0, 0], [0, 2], [1, 0], [1, 1], [1, 2]],
    [[0, 0], [1, 0], [2, 0], [2, 1], [2, 2]],
    [[0, 0], [1, 0], [1, 1], [2, 1], [2, 2]],
    [[0, 1], [1, 0], [1, 1], [1, 2], [2, 1]],
    [[0, 1], [1, 0], [1, 1], [2, 1], [3, 1]],
    [[0, 0], [0, 1], [1, 1], [2, 1], [2, 2]],
  ];

  // 形を左上にそろえる（いちばん小さい行・列を0にする）
  function normalize(cells) {
    const minR = Math.min(...cells.map(function (c) { return c[0]; }));
    const minC = Math.min(...cells.map(function (c) { return c[1]; }));
    return cells.map(function (c) { return [c[0] - minR, c[1] - minC]; });
  }

  function rotate(cells) {
    return normalize(cells.map(function (c) { return [c[1], -c[0]]; })); // 90度回す
  }

  function flip(cells) {
    return normalize(cells.map(function (c) { return [c[0], -c[1]]; })); // 左右反転
  }

  // 回転・反転した8通り（同じ形は1つにまとめる）
  function orientations(shape) {
    const result = [];
    const seen = new Set();
    let cur = normalize(shape);
    for (let f = 0; f < 2; f++) {
      for (let r = 0; r < 4; r++) {
        const k = JSON.stringify(cur.slice().sort());
        if (!seen.has(k)) {
          seen.add(k);
          result.push(cur);
        }
        cur = rotate(cur);
      }
      cur = flip(cur);
    }
    return result;
  }

  let area;
  let state;
  let players = null; // 2〜4
  let firstPlayer = 0; // 先手（始める前に選ぶ）

  function newGame() {
    const size = players === 2 ? 14 : 20;
    const board = [];
    for (let r = 0; r < size; r++) board.push(new Array(size).fill(null));
    const corners = [[0, 0], [size - 1, size - 1], [0, size - 1], [size - 1, 0]];
    const order = players === 2 ? [corners[0], corners[1]] : corners.slice(0, players);
    state = {
      size: size,
      board: board,
      corners: order,
      remaining: [], // remaining[player] = まだ置いていないブロック番号のリスト
      placedAny: [],
      out: [], // 置けなくなったか
      current: firstPlayer,
      piece: null, // 選んでいるブロック番号
      shape: null, // 今の向きの形
      hover: null, // マウスがあるマス
      finished: false,
      lastPlaced: [],
    };
    for (let p = 0; p < players; p++) {
      state.remaining.push(SHAPES.map(function (_, i) { return i; }));
      state.placedAny.push(false);
      state.out.push(false);
    }
  }

  // その形を (row, col) を左上にして置けるか
  function canPlace(player, shape, row, col) {
    let touchesCorner = false;
    let coversStart = false;
    const start = state.corners[player];
    for (const [dr, dc] of shape) {
      const r = row + dr;
      const c = col + dc;
      if (r < 0 || c < 0 || r >= state.size || c >= state.size) return false;
      if (state.board[r][c] !== null) return false;
      // 辺でとなりに自分の色があったらダメ
      for (const [ar, ac] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        if (cellIs(r + ar, c + ac, player)) return false;
      }
      for (const [ar, ac] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        if (cellIs(r + ar, c + ac, player)) touchesCorner = true;
      }
      if (r === start[0] && c === start[1]) coversStart = true;
    }
    return state.placedAny[player] ? touchesCorner : coversStart;
  }

  function cellIs(r, c, player) {
    return r >= 0 && c >= 0 && r < state.size && c < state.size && state.board[r][c] === player;
  }

  // どこかに1つでも置けるか
  function canPlayAny(player) {
    for (const index of state.remaining[player]) {
      for (const shape of orientations(SHAPES[index])) {
        for (let r = 0; r < state.size; r++) {
          for (let c = 0; c < state.size; c++) {
            if (canPlace(player, shape, r, c)) return true;
          }
        }
      }
    }
    return false;
  }

  // マウスのマスに、形のどこを合わせるか（形のまん中あたり）
  function anchorOffset(shape) {
    const maxR = Math.max(...shape.map(function (c) { return c[0]; }));
    const maxC = Math.max(...shape.map(function (c) { return c[1]; }));
    return [Math.floor(maxR / 2), Math.floor(maxC / 2)];
  }

  function previewOrigin() {
    if (state.shape === null || state.hover === null) return null;
    const [ar, ac] = anchorOffset(state.shape);
    return [state.hover[0] - ar, state.hover[1] - ac];
  }

  function nextPlayer() {
    for (let i = 0; i < players; i++) {
      state.current = (state.current + 1) % players;
      if (!state.out[state.current]) {
        if (canPlayAny(state.current)) return;
        state.out[state.current] = true; // 置けないのでおしまい
      }
    }
    state.finished = true;
  }

  function place() {
    const origin = previewOrigin();
    if (origin === null || !canPlace(state.current, state.shape, origin[0], origin[1])) return;
    state.lastPlaced = [];
    for (const [dr, dc] of state.shape) {
      state.board[origin[0] + dr][origin[1] + dc] = state.current;
      state.lastPlaced.push((origin[0] + dr) + "," + (origin[1] + dc));
    }
    const rem = state.remaining[state.current];
    rem.splice(rem.indexOf(state.piece), 1);
    state.placedAny[state.current] = true;
    state.piece = null;
    state.shape = null;
    if (rem.length === 0) state.out[state.current] = true;
    nextPlayer();
    render();
  }

  function giveUp() {
    askConfirm(NAMES[state.current] + "は、もう置かずにおしまいにする？", function () {
      state.out[state.current] = true;
      state.piece = null;
      state.shape = null;
      nextPlayer();
      render();
    });
  }

  function leftCells(player) {
    let total = 0;
    for (const index of state.remaining[player]) total += SHAPES[index].length;
    return total;
  }

  // ---------- 画面 ----------

  // 盤のマスだけ色を塗り直す（マウスを動かすたびに全部作り直すと重いので）
  function paintBoard() {
    const origin = previewOrigin();
    const preview = new Set();
    let valid = false;
    if (origin !== null) {
      valid = canPlace(state.current, state.shape, origin[0], origin[1]);
      for (const [dr, dc] of state.shape) preview.add((origin[0] + dr) + "," + (origin[1] + dc));
    }
    const cells = area.querySelectorAll(".kado-cell");
    cells.forEach(function (cell) {
      const r = Number(cell.dataset.r);
      const c = Number(cell.dataset.c);
      const k = r + "," + c;
      const v = state.board[r][c];
      cell.className = "kado-cell";
      if (v !== null) cell.classList.add(COLORS[v]);
      if (state.lastPlaced.includes(k)) cell.classList.add("last");
      if (preview.has(k)) cell.classList.add(valid ? "preview-ok" : "preview-ng", "p-" + COLORS[state.current]);
      // まだ置いていない人の「はじめの角」に、その人の色の ○ を出す（今の番の人の角は光らせる）
      state.corners.forEach(function (corner, p) {
        if (p >= state.corners.length || state.placedAny[p] || v !== null) return;
        if (r === corner[0] && c === corner[1]) {
          cell.classList.add("corner-mark", "cm-" + COLORS[p]);
          if (p === state.current) cell.classList.add("start-" + COLORS[p]);
        }
      });
    });
  }

  function makeMini(shape, colorClass) {
    const maxR = Math.max(...shape.map(function (c) { return c[0]; })) + 1;
    const maxC = Math.max(...shape.map(function (c) { return c[1]; })) + 1;
    const mini = makeElement("div", "kado-mini");
    mini.style.gridTemplateColumns = "repeat(" + maxC + ", 1fr)";
    mini.style.width = maxC * 10 + "px";
    const set = new Set(shape.map(function (c) { return c[0] + "," + c[1]; }));
    for (let r = 0; r < maxR; r++) {
      for (let c = 0; c < maxC; c++) {
        mini.appendChild(makeElement("div", set.has(r + "," + c) ? "kado-mini-cell " + colorClass : "kado-mini-cell"));
      }
    }
    return mini;
  }

  function pickFirstAndStart() {
    askFirstPlayer(area, NAMES.slice(0, players), function (first) {
      firstPlayer = first;
      newGame();
      render();
    });
  }

  function renderSetup() {
    area.appendChild(makeElement("p", "status", "何人で遊ぶ？"));
    const box = makeElement("div", "mode-select");
    for (const n of [2, 3, 4]) {
      const button = makeElement("button", "big-button", n + "人");
      button.addEventListener("click", function () {
        players = n;
        pickFirstAndStart();
      });
      box.appendChild(button);
    }
    area.appendChild(box);
  }

  function render() {
    area.innerHTML = "";
    if (players === null) {
      renderSetup();
      return;
    }

    const status = makeElement("p", "status");
    if (state.finished) {
      const scores = [];
      for (let p = 0; p < players; p++) scores.push(leftCells(p));
      const best = Math.min(...scores);
      const winners = [];
      for (let p = 0; p < players; p++) if (scores[p] === best) winners.push(NAMES[p]);
      status.textContent = "おしまい！ " + winners.join("・") + "の勝ち！";
      cheerOnce(state, status.textContent);
    } else {
      status.textContent = NAMES[state.current] + "の番です" + (state.piece === null ? "（ブロックを選んでね）" : "（盤に置いてね）");
      status.classList.add(COLORS[state.current]);
    }
    area.appendChild(status);

    // 残りマスの表
    const scoreLine = makeElement("p", "mode-note");
    const parts = [];
    for (let p = 0; p < players; p++) {
      parts.push(NAMES[p] + " 残り" + leftCells(p) + "マス" + (state.out[p] && !state.finished ? "（おしまい）" : ""));
    }
    scoreLine.textContent = parts.join(" ／ ");
    area.appendChild(scoreLine);

    const board = makeElement("div", "kado-board");
    board.style.gridTemplateColumns = "repeat(" + state.size + ", 1fr)";
    for (let r = 0; r < state.size; r++) {
      for (let c = 0; c < state.size; c++) {
        const cell = makeElement("div", "kado-cell");
        cell.dataset.r = r; // data-r 属性。あとでどのマスか分かるように
        cell.dataset.c = c;
        cell.addEventListener("mouseenter", function () {
          state.hover = [r, c];
          paintBoard();
        });
        cell.addEventListener("click", function () {
          if (state.shape === null || state.finished) return;
          // タッチの画面では1回目のタップで位置を決めて、同じマスをもう一度タップで置く
          const same = state.hover && state.hover[0] === r && state.hover[1] === c;
          state.hover = [r, c];
          const origin = previewOrigin();
          if (same && canPlace(state.current, state.shape, origin[0], origin[1])) {
            place();
          } else {
            paintBoard();
          }
        });
        board.appendChild(cell);
      }
    }
    area.appendChild(board);

    if (!state.finished) {
      const tools = makeElement("div", "buttons");
      const rot = makeElement("button", "small-button", "↻ 回す（R）");
      rot.addEventListener("click", function () {
        if (state.shape) {
          state.shape = rotate(state.shape);
          paintBoard();
        }
      });
      const fl = makeElement("button", "small-button", "⇋ 裏返す（F）");
      fl.addEventListener("click", function () {
        if (state.shape) {
          state.shape = flip(state.shape);
          paintBoard();
        }
      });
      const pass = makeElement("button", "small-button", "もう置かない");
      pass.addEventListener("click", giveUp);
      tools.appendChild(rot);
      tools.appendChild(fl);
      tools.appendChild(pass);
      area.appendChild(tools);

      const tray = makeElement("div", "kado-tray");
      for (const index of state.remaining[state.current]) {
        const button = makeElement("button", "kado-piece");
        if (index === state.piece) button.classList.add("selected");
        const shape = index === state.piece ? state.shape : SHAPES[index];
        button.appendChild(makeMini(shape, COLORS[state.current]));
        button.addEventListener("click", function () {
          state.piece = index;
          state.shape = normalize(SHAPES[index]);
          render();
        });
        tray.appendChild(button);
      }
      area.appendChild(tray);
    }

    const buttons = makeElement("div", "buttons");
    const again = makeElement("button", state.finished ? "big-button" : "small-button", "最初から");
    again.addEventListener("click", function () {
      // ゲームの途中なら、ポップアップでたしかめてから
      if (state.finished) pickFirstAndStart();
      else askConfirm("最初からやり直す？\n今のゲームはおしまいになるよ", pickFirstAndStart);
    });
    buttons.appendChild(again);
    const modeButton = makeElement("button", "small-button", "人数を変える");
    modeButton.addEventListener("click", function () {
      const change = function () {
        players = null;
        render();
      };
      if (state.finished) change();
      else askConfirm("人数を変える？\n今のゲームはおしまいになるよ", change);
    });
    buttons.appendChild(modeButton);
    area.appendChild(buttons);
    area.appendChild(makeElement("p", "mode-note", "最初は自分の角（◎）にかかるように置く。そのあとは自分の色と「角だけ」でくっつける。マウスなら1回クリック、タッチなら同じマスを2回タップで置けます。"));

    paintBoard();
  }

  // R と F のキーで回す・裏返す
  document.addEventListener("keydown", function (event) {
    if (!state || !state.shape || !area || area.dataset.game !== "kadotsunagi" || players === null) return;
    const k = event.key.toLowerCase();
    if (k === "r") state.shape = rotate(state.shape);
    else if (k === "f") state.shape = flip(state.shape);
    else return;
    render();
  });

  GAMES.push({
    id: "kadotsunagi",
    name: "かどつなぎ",
    players: "2〜4",
    kind: ["盤", "パズル"], // 一覧の分類（盤・サイコロ・カード・パズル・わいわい）
    origin: "ブロックス",
    description: "ブロックを角だけでつなげて広げる陣取り。たくさん置けた人の勝ち",
    howToPlay:
      '<p>1〜5マスのブロック21個ずつを、交代で盤に置いていく陣取り。2〜4人で遊ぶ。</p><ul><li>最初の1個は、自分の色の角のマスにかかるように置く</li><li>2個目からは、自分のブロックと<b>角だけ</b>でくっつける。辺どうしでくっつけるのはダメ（ほかの人のブロックとは辺でくっついてもいい）</li><li>ブロックは回したり、うら返したりできる</li><li>置ける場所がなくなった人はおしまい。全員おしまいになったら、残ったブロックのマスが少ない人の勝ち</li></ul>',
    start: function (gameArea) {
      area = gameArea;
      players = null;
      render();
    },
  });
})();
