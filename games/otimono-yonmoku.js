// games/otimono-yonmoku.js - 落ちもの四目（仮の名前）
//
// 縦に立てた盤（7列×6段）。列を選ぶとコマが下まで落ちる。
// 縦・横・斜めに4つ並べたら勝ち。2人でも、CP とも遊べる。

(function () {
  // 遊び方の種類（始める前に選ぶ）。K 個並べたら勝ち。並べる数に合わせて盤の大きさも変える
  const VARIANTS = {
    3: { rows: 4, cols: 5, label: "3つ並べ（5×4）" },
    4: { rows: 6, cols: 7, label: "4つ並べ（7×6）" },
    5: { rows: 7, cols: 9, label: "5つ並べ（9×7）" },
  };
  let K = 4;
  let ROWS = 6;
  let COLS = 7;
  const PLAYER_NAMES = ["赤", "青"];
  const PLAYER_CLASSES = ["red", "blue"];
  const MODES = {
    pvp: { label: "2人で遊ぶ", cpu: false },
    easy: { label: "CP 弱い", cpu: true, depth: 1 },
    normal: { label: "CP 普通", cpu: true, depth: 4 },
    hard: { label: "CP 強い", cpu: true, depth: 8 },
  };
  const CPU_PLAYER = 1;
  const CPU_WAIT = 1200;
  // 調べる向き: 右・下・右下・左下
  const DIRECTIONS = [[0, 1], [1, 0], [1, 1], [1, -1]];

  // ---------- ルール ----------

  // board[行][列]。null は空。0 行目がいちばん上
  function newBoard() {
    const board = [];
    for (let r = 0; r < ROWS; r++) {
      board.push(new Array(COLS).fill(null)); // Python: [None] * COLS
    }
    return board;
  }

  // その列で、コマが落ちる行。満杯なら -1
  function dropRow(board, col) {
    for (let r = ROWS - 1; r >= 0; r--) {
      if (board[r][col] === null) {
        return r;
      }
    }
    return -1;
  }

  function validCols(board) {
    const cols = [];
    for (let c = 0; c < COLS; c++) {
      if (board[0][c] === null) {
        cols.push(c);
      }
    }
    return cols;
  }

  // (row, col) に置いたコマで4つ並んだか。並んだら4マスのリスト、なければ null
  function findLineAt(board, row, col) {
    const player = board[row][col];
    for (const [dr, dc] of DIRECTIONS) {
      const cells = [[row, col]];
      for (const sign of [1, -1]) {
        let r = row + dr * sign;
        let c = col + dc * sign;
        while (r >= 0 && r < ROWS && c >= 0 && c < COLS && board[r][c] === player) {
          cells.push([r, c]);
          r += dr * sign;
          c += dc * sign;
        }
      }
      if (cells.length >= K) {
        return cells;
      }
    }
    return null;
  }

  // ---------- CP（ミニマックス＋アルファベータ） ----------

  // 4マスの窓ごとに点数をつける
  function evaluate(board, cpu) {
    let score = 0;
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        for (const [dr, dc] of DIRECTIONS) {
          const endR = r + dr * (K - 1);
          const endC = c + dc * (K - 1);
          if (endR < 0 || endR >= ROWS || endC < 0 || endC >= COLS) {
            continue;
          }
          let mine = 0;
          let theirs = 0;
          for (let i = 0; i < K; i++) {
            const v = board[r + dr * i][c + dc * i];
            if (v === cpu) mine++;
            else if (v !== null) theirs++;
          }
          // あと1つでそろう窓は大きく数える
          if (theirs === 0) score += mine === K - 1 ? 20 : mine * mine;
          if (mine === 0) score -= theirs === K - 1 ? 25 : theirs * theirs + (theirs > 1 ? 1 : 0);
        }
      }
      // まん中の列は強い
      if (board[r][Math.floor(COLS / 2)] === cpu) score += 3;
    }
    return score;
  }

  // 真ん中の列から先に調べると、アルファベータがよく効く
  function orderedCols(board) {
    return validCols(board).sort(function (a, b) {
      const mid = Math.floor(COLS / 2);
      return Math.abs(a - mid) - Math.abs(b - mid);
    });
  }

  function minimax(board, depth, alpha, beta, current, cpu) {
    const cols = orderedCols(board);
    if (cols.length === 0) return 0; // 引き分け
    if (depth === 0) return evaluate(board, cpu);
    let best = current === cpu ? -Infinity : Infinity;
    for (const col of cols) {
      const row = dropRow(board, col);
      board[row][col] = current; // ためしに置く
      let score;
      if (findLineAt(board, row, col)) {
        score = current === cpu ? 10000 + depth : -10000 - depth;
      } else {
        score = minimax(board, depth - 1, alpha, beta, 1 - current, cpu);
      }
      board[row][col] = null; // もどす
      if (current === cpu) {
        best = Math.max(best, score);
        alpha = Math.max(alpha, best);
      } else {
        best = Math.min(best, score);
        beta = Math.min(beta, best);
      }
      if (alpha >= beta) break;
    }
    return best;
  }

  function chooseCpuCol(board, depth, cpu) {
    let bestScore = -Infinity;
    let bestCols = [];
    for (const col of orderedCols(board)) {
      const row = dropRow(board, col);
      board[row][col] = cpu;
      let score;
      if (findLineAt(board, row, col)) {
        score = 100000;
      } else {
        score = minimax(board, depth - 1, -Infinity, Infinity, 1 - cpu, cpu);
      }
      board[row][col] = null;
      if (depth === 1) score += Math.random() * 30; // 弱いは少しでたらめに
      if (score > bestScore) {
        bestScore = score;
        bestCols = [col];
      } else if (score === bestScore) {
        bestCols.push(col);
      }
    }
    return bestCols[Math.floor(Math.random() * bestCols.length)];
  }

  // ---------- 画面 ----------

  let area;
  let state;
  let modeKey = null;
  let firstPlayer = 0;
  let gameCount = 0;

  function newGame() {
    gameCount++;
    state = { board: newBoard(), current: firstPlayer, winner: null, winLine: null, last: null };
    scheduleCpu();
  }

  function isCpuTurn() {
    return MODES[modeKey].cpu && state.winner === null && state.current === CPU_PLAYER;
  }

  function scheduleCpu() {
    if (!isCpuTurn()) return;
    const thisGame = gameCount;
    setTimeout(function () {
      if (thisGame !== gameCount || !isCpuTurn()) return;
      // 5つ並べは盤が広くて考えるのに時間がかかるので、少し浅く読む
      const depth = Math.min(MODES[modeKey].depth, K === 5 ? 6 : 99);
      drop(chooseCpuCol(state.board, depth, CPU_PLAYER));
      render();
    }, CPU_WAIT);
  }

  function drop(col) {
    const row = dropRow(state.board, col);
    if (row < 0) return;
    state.board[row][col] = state.current;
    state.last = [row, col];
    state.fresh = true;
    Sound.play("move");
    const line = findLineAt(state.board, row, col);
    if (line) {
      state.winner = state.current;
      state.winLine = line;
      return;
    }
    if (validCols(state.board).length === 0) {
      state.winner = "draw";
      return;
    }
    state.current = 1 - state.current;
    scheduleCpu();
  }

  function clickCol(col) {
    if (state.winner !== null || isCpuTurn()) return;
    drop(col);
    render();
  }

  function pickFirstAndStart() {
    gameCount++;
    const labels = MODES[modeKey].cpu ? ["あなた（赤）", "CP（青）"] : PLAYER_NAMES.map((n) => PlayerNames.label("otimono-yonmoku", n));
    askFirstPlayer(area, labels, function (first) {
      firstPlayer = first;
      newGame();
      render();
    });
  }

  function label(player) {
    // 名前をつけていれば「はなこ（赤）」（common.js の PlayerNames）
    return PlayerNames.label("otimono-yonmoku", PLAYER_NAMES[player], MODES[modeKey].cpu && player === CPU_PLAYER ? "cpu" : null);
  }

  function renderModeSelect() {
    const row = makeElement("div", "buttons variant-select");
    for (const key of Object.keys(VARIANTS)) {
      const v = VARIANTS[key];
      const button = makeElement("button", "small-button" + (K === Number(key) ? " current" : ""), v.label);
      button.addEventListener("click", function () {
        K = Number(key);
        ROWS = v.rows;
        COLS = v.cols;
        render();
      });
      row.appendChild(button);
    }
    area.appendChild(row);
    area.appendChild(makeElement("p", "status", "どうやって遊ぶ？"));
    const box = makeElement("div", "mode-select");
    for (const key of Object.keys(MODES)) {
      const button = makeElement("button", "big-button", MODES[key].label);
      button.addEventListener("click", function () {
        modeKey = key;
        pickFirstAndStart();
      });
      box.appendChild(button);
    }
    area.appendChild(box);
    area.appendChild(makeElement("p", "mode-note", "CP と遊ぶときは、あなたが赤・CP が青。次の画面で先手を選べます。"));
  }

  function render() {
    area.innerHTML = "";
    if (modeKey === null) {
      renderModeSelect();
      return;
    }

    const status = makeElement("p", "status");
    if (state.winner === "draw") {
      status.textContent = "引き分け！";
    } else if (state.winner !== null) {
      status.textContent = label(state.winner) + "の勝ち！（" + K + "つ並んだ）";
      status.classList.add(PLAYER_CLASSES[state.winner]);
    } else if (isCpuTurn()) {
      status.textContent = label(CPU_PLAYER) + "が考え中…";
      status.classList.add(PLAYER_CLASSES[CPU_PLAYER]);
    } else {
      status.textContent = label(state.current) + "の番です（列を押してね）";
      status.classList.add(PLAYER_CLASSES[state.current]);
    }
    area.appendChild(status);

    const board = makeElement("div", "drop-board");
    if (state.fresh) {
      board.classList.add("anim");
      state.fresh = false;
    }
    board.style.gridTemplateColumns = "repeat(" + COLS + ", 1fr)";
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const cell = makeElement("button", "drop-cell");
        const v = state.board[r][c];
        if (v !== null) {
          cell.appendChild(makeElement("div", "drop-piece " + PLAYER_CLASSES[v]));
        }
        if (state.winLine && state.winLine.some(function (p) { return p[0] === r && p[1] === c; })) {
          cell.classList.add("win");
        }
        if (state.last && state.last[0] === r && state.last[1] === c) {
          cell.classList.add("last");
          cell.style.setProperty("--fall", r + 1); // 何段落ちるか（落ちる動きに使う）
        }
        cell.addEventListener("click", function () {
          clickCol(c);
        });
        board.appendChild(cell);
      }
    }
    area.appendChild(board);

    const buttons = makeElement("div", "buttons");
    if (state.winner !== null) {
      const again = makeElement("button", "big-button", "もう一回あそぶ");
      again.addEventListener("click", function () {
        pickFirstAndStart();
      });
      buttons.appendChild(again);
    }
    const modeButton = makeElement("button", "small-button", "モードを変える");
    modeButton.addEventListener("click", function () {
      const change = function () {
        gameCount++;
        modeKey = null;
        render();
      };
      // ゲームの途中なら、ポップアップでたしかめてから
      if (state.winner === null) askConfirm("モードを変える？\n今のゲームはおしまいになるよ", change);
      else change();
    });
    buttons.appendChild(modeButton);
    area.appendChild(buttons);
    if (state.winner !== null && state.winner !== "draw" && !state.cheered) {
      state.cheered = true;
      celebrate(status.textContent, MODES[modeKey].cpu && state.winner === CPU_PLAYER);
    }
  }

  GAMES.push({
    id: "otimono-yonmoku",
    name: "落ちもの四目",
    players: 2,
    kind: ["盤"], // 一覧の分類（盤・サイコロ・カード・パズル・わいわい）
    sides: ["赤", "青"], // 色の呼び名（名前をつけられる）
    origin: "コネクトフォー（四目並べ）",
    description: "列を選ぶとコマが下まで落ちる。縦・横・斜めに4つ並べたら勝ち（3つ・5つも選べる）。CP とも遊べる",
    howToPlay:
      '<p>縦に立てた盤で遊ぶ並べっこ。縦・横・ななめのどれかに、自分のコマを4つ並べたら勝ち。</p><ul><li>自分の番には、列を1つ選ぶ。コマはその列のいちばん下の空いているところまで落ちる</li><li>相手が並べそうなところは、先にふさごう</li><li>盤がいっぱいになっても、だれも並べられなかったら引き分け</li><li>始める前に「3つ並べ」「5つ並べ」も選べる</li></ul>',
    start: function (gameArea) {
      area = gameArea;
      gameCount++;
      modeKey = null;
      render();
    },
  });
})();
