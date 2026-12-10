// games/reversi.js - リバーシ
// 相手のコマをはさむと、自分の色にひっくり返せる。最後に多い方の勝ち。2人でも、CP とも遊べる。

(function () {
  const SIZE = 8;
  const NAMES = ["黒", "白"];
  const CLASSES = ["rv-black", "rv-white"];
  const MODES = {
    pvp: { label: "2人で遊ぶ", cpu: false },
    easy: { label: "CP 弱い", cpu: true, depth: 1 },
    normal: { label: "CP 普通", cpu: true, depth: 3 },
    hard: { label: "CP 強い", cpu: true, depth: 5 },
  };
  const CPU_WAIT = 900;
  const DIRS = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
  // マスの価値（角は強い、角のとなりは危ない）
  const WEIGHT = [
    [100, -20, 10, 5, 5, 10, -20, 100],
    [-20, -40, -2, -2, -2, -2, -40, -20],
    [10, -2, 1, 1, 1, 1, -2, 10],
    [5, -2, 1, 0, 0, 1, -2, 5],
    [5, -2, 1, 0, 0, 1, -2, 5],
    [10, -2, 1, 1, 1, 1, -2, 10],
    [-20, -40, -2, -2, -2, -2, -40, -20],
    [100, -20, 10, 5, 5, 10, -20, 100],
  ];

  // ---------- ルール ----------

  function newBoard() {
    const b = [];
    for (let r = 0; r < SIZE; r++) b.push(new Array(SIZE).fill(null));
    b[3][3] = 1;
    b[4][4] = 1;
    b[3][4] = 0;
    b[4][3] = 0;
    return b;
  }

  // (r, c) に player が置いたら、ひっくり返るマスのリスト
  function flips(board, r, c, player) {
    if (board[r][c] !== null) return [];
    const all = [];
    for (const [dr, dc] of DIRS) {
      const line = [];
      let y = r + dr;
      let x = c + dc;
      while (y >= 0 && y < SIZE && x >= 0 && x < SIZE && board[y][x] === 1 - player) {
        line.push([y, x]);
        y += dr;
        x += dc;
      }
      if (line.length && y >= 0 && y < SIZE && x >= 0 && x < SIZE && board[y][x] === player) {
        all.push(...line);
      }
    }
    return all;
  }

  function legalMoves(board, player) {
    const list = [];
    for (let r = 0; r < SIZE; r++) {
      for (let c = 0; c < SIZE; c++) {
        if (board[r][c] === null && flips(board, r, c, player).length) list.push([r, c]);
      }
    }
    return list;
  }

  // 置いた後の新しい盤を返す
  function play(board, r, c, player) {
    const next = board.map((row) => row.slice());
    next[r][c] = player;
    flips(board, r, c, player).forEach(([y, x]) => (next[y][x] = player));
    return next;
  }

  function count(board) {
    const n = [0, 0];
    board.forEach((row) => row.forEach((v) => v !== null && n[v]++));
    return n;
  }

  // ---------- CP ----------

  function evaluate(board, cpu) {
    let score = 0;
    for (let r = 0; r < SIZE; r++) {
      for (let c = 0; c < SIZE; c++) {
        if (board[r][c] === cpu) score += WEIGHT[r][c];
        else if (board[r][c] === 1 - cpu) score -= WEIGHT[r][c];
      }
    }
    // 打てる場所が多いほうが有利
    score += 5 * (legalMoves(board, cpu).length - legalMoves(board, 1 - cpu).length);
    return score;
  }

  function minimax(board, player, depth, alpha, beta, cpu) {
    const moves = legalMoves(board, player);
    if (moves.length === 0) {
      if (legalMoves(board, 1 - player).length === 0) {
        const n = count(board);
        return (n[cpu] - n[1 - cpu]) * 1000; // 終局
      }
      return minimax(board, 1 - player, depth, alpha, beta, cpu); // パス
    }
    if (depth === 0) return evaluate(board, cpu);
    let best = player === cpu ? -Infinity : Infinity;
    for (const [r, c] of moves) {
      const score = minimax(play(board, r, c, player), 1 - player, depth - 1, alpha, beta, cpu);
      if (player === cpu) {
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

  function chooseCpuMove(board, cpu, depth) {
    let best = -Infinity;
    let picks = [];
    for (const [r, c] of legalMoves(board, cpu)) {
      let score = minimax(play(board, r, c, cpu), 1 - cpu, depth - 1, -Infinity, Infinity, cpu);
      if (depth === 1) score += Math.random() * 60; // 弱いは少しでたらめ
      if (score > best) {
        best = score;
        picks = [[r, c]];
      } else if (score === best) picks.push([r, c]);
    }
    return picks[Math.floor(Math.random() * picks.length)];
  }

  // ---------- 画面 ----------

  let area;
  let modeKey = null;
  let state;
  let cpuPlayer = 1;
  let gameCount = 0;

  function isCpuTurn() {
    return MODES[modeKey].cpu && !state.over && state.current === cpuPlayer;
  }

  function newGame(first) {
    gameCount++;
    // 先に打つ人が黒
    cpuPlayer = MODES[modeKey].cpu ? (first === 0 ? 1 : 0) : -1;
    state = { board: newBoard(), current: 0, over: false, last: null, message: "", history: [] };
    scheduleCpu();
  }

  function afterMove() {
    const p = state.current;
    if (legalMoves(state.board, 1 - p).length) {
      state.current = 1 - p;
      state.message = "";
    } else if (legalMoves(state.board, p).length) {
      state.message = NAMES[1 - p] + " は打てる場所がないのでパス";
    } else {
      state.over = true;
    }
    scheduleCpu();
  }

  function move(r, c) {
    state.history.push({ board: state.board, current: state.current, last: state.last, message: state.message });
    state.flipped = flips(state.board, r, c, state.current); // 裏返るマス（くるっと動かす用）
    state.board = play(state.board, r, c, state.current);
    state.last = [r, c];
    state.fresh = true;
    Sound.play("move");
    afterMove();
  }

  function scheduleCpu() {
    if (!isCpuTurn()) return;
    const thisGame = gameCount;
    setTimeout(function () {
      if (thisGame !== gameCount || !isCpuTurn()) return;
      const [r, c] = chooseCpuMove(state.board, cpuPlayer, MODES[modeKey].depth);
      move(r, c);
      render();
    }, CPU_WAIT);
  }

  function undo() {
    // CP 戦では、自分の手までもどす
    let h = state.history.pop();
    while (h && MODES[modeKey].cpu && h.current === cpuPlayer) h = state.history.pop();
    if (!h) return;
    gameCount++;
    state.board = h.board;
    state.current = h.current;
    state.last = h.last;
    state.message = h.message;
    state.over = false;
    render();
  }

  function who(p) {
    // 名前をつけていれば「はなこ（黒）」（common.js の PlayerNames）
    if (!MODES[modeKey].cpu) return PlayerNames.label("reversi", NAMES[p]);
    return PlayerNames.label("reversi", NAMES[p], p === cpuPlayer ? "cpu" : "you");
  }

  function render() {
    area.innerHTML = "";
    if (modeKey === null) {
      area.appendChild(makeElement("p", "status", "どうやって遊ぶ？"));
      const box = makeElement("div", "mode-select");
      for (const key of Object.keys(MODES)) {
        const b = makeElement("button", "big-button", MODES[key].label);
        b.addEventListener("click", function () {
          modeKey = key;
          pickFirst();
        });
        box.appendChild(b);
      }
      area.appendChild(box);
      area.appendChild(makeElement("p", "mode-note", "先に打つ人が黒になるよ。"));
      return;
    }

    const n = count(state.board);
    const status = makeElement("p", "status");
    if (state.over) {
      status.textContent = n[0] === n[1] ? "引き分け！" : who(n[0] > n[1] ? 0 : 1) + " の勝ち！";
    } else if (isCpuTurn()) {
      status.textContent = who(state.current) + " が考え中…";
    } else {
      status.textContent = who(state.current) + " の番";
    }
    area.appendChild(status);
    area.appendChild(makeElement("p", "tb-scores", "⚫ " + who(0) + " " + n[0] + "　⚪ " + who(1) + " " + n[1]));
    if (state.message) area.appendChild(makeElement("p", "mode-note", state.message));

    const hints = state.over || isCpuTurn() ? [] : legalMoves(state.board, state.current);
    const board = makeElement("div", "rv-board");
    if (state.fresh) {
      board.classList.add("anim");
      state.fresh = false;
    }
    for (let r = 0; r < SIZE; r++) {
      for (let c = 0; c < SIZE; c++) {
        const cell = makeElement("button", "rv-cell");
        const v = state.board[r][c];
        if (v !== null) cell.appendChild(makeElement("div", "rv-stone " + CLASSES[v]));
        else if (hints.some(([y, x]) => y === r && x === c)) cell.appendChild(makeElement("div", "rv-hint"));
        if (state.last && state.last[0] === r && state.last[1] === c) cell.classList.add("rv-last");
        if ((state.flipped || []).some(([y, x]) => y === r && x === c)) cell.classList.add("rv-flip");
        cell.addEventListener("click", function () {
          if (state.over || isCpuTurn()) return;
          if (!flips(state.board, r, c, state.current).length) return;
          move(r, c);
          render();
        });
        board.appendChild(cell);
      }
    }
    area.appendChild(board);

    const buttons = makeElement("div", "buttons");
    if (state.over) {
      const again = makeElement("button", "big-button", "もう一回あそぶ");
      again.addEventListener("click", pickFirst);
      buttons.appendChild(again);
    } else {
      const back = makeElement("button", "small-button", "1手もどす");
      back.addEventListener("click", undo);
      buttons.appendChild(back);
    }
    const modeButton = makeElement("button", "small-button", "モードを変える");
    modeButton.addEventListener("click", function () {
      const change = function () {
        gameCount++;
        modeKey = null;
        render();
      };
      // ゲームの途中なら、ポップアップでたしかめてから
      if (!state.over) askConfirm("モードを変える？\n今のゲームはおしまいになるよ", change);
      else change();
    });
    buttons.appendChild(modeButton);
    area.appendChild(buttons);
    if (state.over && n[0] !== n[1] && !state.cheered) {
      state.cheered = true;
      celebrate(status.textContent, MODES[modeKey].cpu && (n[0] > n[1] ? 0 : 1) === cpuPlayer);
    }
  }

  function pickFirst() {
    gameCount++;
    const labels = MODES[modeKey].cpu ? ["あなた", "CP"] : ["プレイヤー1", "プレイヤー2"];
    askFirstPlayer(area, labels, function (first) {
      newGame(first);
      render();
    });
  }

  GAMES.push({
    id: "reversi",
    name: "リバーシ",
    players: 2,
    kind: ["盤"], // 一覧の分類（盤・サイコロ・カード・パズル・わいわい）
    sides: ["黒", "白"], // 色の呼び名（名前をつけられる）
    description: "はさんでひっくり返す。最後に自分の色が多いほうの勝ち。CP とも遊べる",
    howToPlay:
      '<p>相手のコマを自分のコマではさんで、自分の色にひっくり返すゲーム。最後に自分の色が多いほうの勝ち。</p><ul><li>黒から始める。自分の番には、相手のコマを1つ以上はさめるマスにだけ置ける（置けるマスに小さな点が出る）</li><li>縦・横・ななめに、まっすぐはさまれた相手のコマが全部ひっくり返る</li><li>置ける場所がないときはパス。2人とも置けなくなったら終わり</li><li>四すみは、とられにくい大事な場所</li></ul>',
    start: function (gameArea) {
      area = gameArea;
      gameCount++;
      modeKey = null;
      render();
    },
  });
})();
