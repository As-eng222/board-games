// games/chess.js - チェス
// 西洋の将棋。相手のキングを逃げられなくしたら（チェックメイト）勝ち。2人でも、CP とも遊べる。
// 入っているルール: キャスリング・アンパッサン・プロモーション（なりたいコマを選べる）・ステイルメイト（引き分け）

(function () {
  // 最後の "\uFE0E" は「絵文字ではなく文字で出してね」という印（スマホで♟が絵文字になるのを防ぐ）
  const GLYPH = { K: "♚\uFE0E", Q: "♛\uFE0E", R: "♜\uFE0E", B: "♝\uFE0E", N: "♞\uFE0E", P: "♟\uFE0E" };
  const NAMEJ = { Q: "クイーン", R: "ルーク", B: "ビショップ", N: "ナイト" };
  const VALUE = { P: 100, N: 320, B: 330, R: 500, Q: 900, K: 0 };
  const MODES = {
    pvp: { label: "2人で遊ぶ", cpu: false },
    easy: { label: "CP 弱い", cpu: true, depth: 1 },
    normal: { label: "CP 普通", cpu: true, depth: 2 },
    hard: { label: "CP 強い", cpu: true, depth: 3 },
  };
  const COLOR_NAME = { w: "白", b: "黒" };

  // ---------- ルール ----------
  // board[行][列]。0 行目が黒の陣地（上）。コマは "wK"（白キング）のような2文字

  function newPosition() {
    const back = ["R", "N", "B", "Q", "K", "B", "N", "R"];
    const board = [];
    for (let r = 0; r < 8; r++) board.push(new Array(8).fill(null));
    for (let c = 0; c < 8; c++) {
      board[0][c] = "b" + back[c];
      board[1][c] = "bP";
      board[6][c] = "wP";
      board[7][c] = "w" + back[c];
    }
    return { board: board, turn: "w", castle: { wK: true, wQ: true, bK: true, bQ: true }, ep: null };
  }

  function inside(r, c) {
    return r >= 0 && r < 8 && c >= 0 && c < 8;
  }

  function enemy(color) {
    return color === "w" ? "b" : "w";
  }

  // (r, c) が color のコマにねらわれているか
  function attacked(board, r, c, color) {
    const pawnDir = color === "w" ? 1 : -1; // 白のポーンは上（行が小さい方）へ進むので、下からねらう
    for (const dc of [-1, 1]) {
      const y = r + pawnDir;
      const x = c + dc;
      if (inside(y, x) && board[y][x] === color + "P") return true;
    }
    for (const [dy, dx] of [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]]) {
      const y = r + dy;
      const x = c + dx;
      if (inside(y, x) && board[y][x] === color + "N") return true;
    }
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if ((dy || dx) && inside(r + dy, c + dx) && board[r + dy][c + dx] === color + "K") return true;
      }
    }
    const lines = [
      [[1, 0], [-1, 0], [0, 1], [0, -1]], // 縦横: ルーク・クイーン
      [[1, 1], [1, -1], [-1, 1], [-1, -1]], // 斜め: ビショップ・クイーン
    ];
    for (let k = 0; k < 2; k++) {
      for (const [dy, dx] of lines[k]) {
        let y = r + dy;
        let x = c + dx;
        while (inside(y, x)) {
          const p = board[y][x];
          if (p) {
            if (p[0] === color && (p[1] === "Q" || p[1] === (k === 0 ? "R" : "B"))) return true;
            break;
          }
          y += dy;
          x += dx;
        }
      }
    }
    return false;
  }

  function findKing(board, color) {
    for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) if (board[r][c] === color + "K") return [r, c];
    return null;
  }

  function inCheck(pos, color) {
    const k = findKing(pos.board, color);
    return k ? attacked(pos.board, k[0], k[1], enemy(color)) : false;
  }

  // 王手を気にせず、コマの動きだけで行ける手
  function pseudoMoves(pos) {
    const b = pos.board;
    const me = pos.turn;
    const list = [];
    const add = (fr, fc, tr, tc, extra) => list.push(Object.assign({ fr: fr, fc: fc, tr: tr, tc: tc }, extra || {}));
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const p = b[r][c];
        if (!p || p[0] !== me) continue;
        const t = p[1];
        if (t === "P") {
          const dir = me === "w" ? -1 : 1;
          const startRow = me === "w" ? 6 : 1;
          const lastRow = me === "w" ? 0 : 7;
          const pushMove = function (tr, tc, extra) {
            if (tr === lastRow) {
              for (const promo of ["Q", "R", "B", "N"]) add(r, c, tr, tc, Object.assign({ promo: promo }, extra));
            } else add(r, c, tr, tc, extra);
          };
          if (inside(r + dir, c) && !b[r + dir][c]) {
            pushMove(r + dir, c);
            if (r === startRow && !b[r + 2 * dir][c]) add(r, c, r + 2 * dir, c, { double: true });
          }
          for (const dc of [-1, 1]) {
            const y = r + dir;
            const x = c + dc;
            if (!inside(y, x)) continue;
            if (b[y][x] && b[y][x][0] !== me) pushMove(y, x);
            if (pos.ep && pos.ep[0] === y && pos.ep[1] === x) add(r, c, y, x, { ep: true });
          }
        } else if (t === "N" || t === "K") {
          const steps =
            t === "N"
              ? [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]]
              : [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
          for (const [dy, dx] of steps) {
            const y = r + dy;
            const x = c + dx;
            if (inside(y, x) && (!b[y][x] || b[y][x][0] !== me)) add(r, c, y, x);
          }
          if (t === "K") {
            // キャスリング: キングとルークが動いていない・間が空いている・通るマスがねらわれていない
            const row = me === "w" ? 7 : 0;
            if (r === row && c === 4 && !attacked(b, row, 4, enemy(me))) {
              if (pos.castle[me + "K"] && !b[row][5] && !b[row][6] && b[row][7] === me + "R" && !attacked(b, row, 5, enemy(me)) && !attacked(b, row, 6, enemy(me)))
                add(r, c, row, 6, { castle: "K" });
              if (pos.castle[me + "Q"] && !b[row][3] && !b[row][2] && !b[row][1] && b[row][0] === me + "R" && !attacked(b, row, 3, enemy(me)) && !attacked(b, row, 2, enemy(me)))
                add(r, c, row, 2, { castle: "Q" });
            }
          }
        } else {
          const dirs = [];
          if (t !== "B") dirs.push([1, 0], [-1, 0], [0, 1], [0, -1]);
          if (t !== "R") dirs.push([1, 1], [1, -1], [-1, 1], [-1, -1]);
          for (const [dy, dx] of dirs) {
            let y = r + dy;
            let x = c + dx;
            while (inside(y, x)) {
              if (b[y][x]) {
                if (b[y][x][0] !== me) add(r, c, y, x);
                break;
              }
              add(r, c, y, x);
              y += dy;
              x += dx;
            }
          }
        }
      }
    }
    return list;
  }

  // 手を指したあとの局面（元の局面は変えない）
  function makeMove(pos, m) {
    const b = pos.board.map((row) => row.slice());
    const me = pos.turn;
    const piece = b[m.fr][m.fc];
    const castle = Object.assign({}, pos.castle);
    b[m.fr][m.fc] = null;
    if (m.ep) b[m.fr][m.tc] = null; // アンパッサンで取られるポーン
    b[m.tr][m.tc] = m.promo ? me + m.promo : piece;
    if (m.castle) {
      const row = m.tr;
      if (m.castle === "K") {
        b[row][5] = b[row][7];
        b[row][7] = null;
      } else {
        b[row][3] = b[row][0];
        b[row][0] = null;
      }
    }
    if (piece[1] === "K") {
      castle[me + "K"] = false;
      castle[me + "Q"] = false;
    }
    // ルークが動いた・取られたら、そっち側のキャスリングはもうできない
    for (const [r, c, key] of [[7, 0, "wQ"], [7, 7, "wK"], [0, 0, "bQ"], [0, 7, "bK"]]) {
      if ((m.fr === r && m.fc === c) || (m.tr === r && m.tc === c)) castle[key] = false;
    }
    return {
      board: b,
      turn: enemy(me),
      castle: castle,
      ep: m.double ? [(m.fr + m.tr) / 2, m.fc] : null,
    };
  }

  // 本当に指せる手（自分のキングが取られる手はだめ）
  function legalMoves(pos) {
    return pseudoMoves(pos).filter((m) => !inCheck(makeMove(pos, m), pos.turn));
  }

  // ---------- CP ----------

  function evaluate(pos, color) {
    let score = 0;
    const b = pos.board;
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const p = b[r][c];
        if (!p) continue;
        let v = VALUE[p[1]];
        // まん中に近いほど少しよい。ポーンは進むほどよい
        const center = 3.5 - Math.max(Math.abs(3.5 - r), Math.abs(3.5 - c));
        if (p[1] === "N" || p[1] === "B") v += center * 8;
        if (p[1] === "P") v += (p[0] === "w" ? 6 - r : r - 1) * 6 + (c >= 2 && c <= 5 ? center * 4 : 0);
        score += p[0] === color ? v : -v;
      }
    }
    return score;
  }

  function ordered(pos, moves) {
    return moves.sort((a, b) => (pos.board[b.tr][b.tc] ? VALUE[pos.board[b.tr][b.tc][1]] : 0) - (pos.board[a.tr][a.tc] ? VALUE[pos.board[a.tr][a.tc][1]] : 0));
  }

  function search(pos, depth, alpha, beta, color) {
    const moves = legalMoves(pos);
    if (moves.length === 0) {
      if (inCheck(pos, pos.turn)) return pos.turn === color ? -100000 - depth : 100000 + depth;
      return 0;
    }
    if (depth === 0) return evaluate(pos, color);
    const maxing = pos.turn === color;
    let best = maxing ? -Infinity : Infinity;
    for (const m of ordered(pos, moves)) {
      if (m.promo && m.promo !== "Q") continue;
      const s = search(makeMove(pos, m), depth - 1, alpha, beta, color);
      if (maxing) {
        best = Math.max(best, s);
        alpha = Math.max(alpha, s);
      } else {
        best = Math.min(best, s);
        beta = Math.min(beta, s);
      }
      if (alpha >= beta) break;
    }
    return best;
  }

  function chooseCpuMove(pos, depth) {
    let best = -Infinity;
    let picks = [];
    for (const m of ordered(pos, legalMoves(pos))) {
      if (m.promo && m.promo !== "Q") continue;
      let s = search(makeMove(pos, m), depth - 1, -Infinity, Infinity, pos.turn);
      if (depth === 1) s += Math.random() * 80;
      else s += Math.random() * 5;
      if (s > best) {
        best = s;
        picks = [m];
      } else if (s === best) picks.push(m);
    }
    return picks[Math.floor(Math.random() * picks.length)];
  }

  // ---------- 画面 ----------

  let area;
  let modeKey = null;
  let state;
  let cpuColor = null;
  let gameCount = 0;

  function isCpuTurn() {
    return MODES[modeKey].cpu && !state.result && state.pos.turn === cpuColor;
  }

  function newGame(first) {
    gameCount++;
    // 先に指す人が白
    cpuColor = MODES[modeKey].cpu ? (first === 0 ? "b" : "w") : null;
    state = { pos: newPosition(), selected: null, promoting: null, last: null, result: null, history: [] };
    scheduleCpu();
  }

  function doMove(m) {
    state.history.push({ pos: state.pos, last: state.last });
    state.pos = makeMove(state.pos, m);
    state.last = m;
    state.fresh = true;
    Sound.play("move");
    state.selected = null;
    state.promoting = null;
    const moves = legalMoves(state.pos);
    if (moves.length === 0) {
      if (inCheck(state.pos, state.pos.turn)) state.result = { winner: enemy(state.pos.turn), text: "チェックメイト！" };
      else state.result = { winner: null, text: "ステイルメイト（動ける手がない）で引き分け" };
    } else if (onlyKings(state.pos.board)) {
      state.result = { winner: null, text: "キングだけになったので引き分け" };
    }
    scheduleCpu();
  }

  function onlyKings(b) {
    return b.every((row) => row.every((p) => !p || p[1] === "K"));
  }

  function scheduleCpu() {
    if (!isCpuTurn()) return;
    const thisGame = gameCount;
    setTimeout(function () {
      if (thisGame !== gameCount || !isCpuTurn()) return;
      doMove(chooseCpuMove(state.pos, MODES[modeKey].depth));
      render();
    }, 500);
  }

  function clickCell(r, c) {
    if (state.result || isCpuTurn() || state.promoting) return;
    const p = state.pos.board[r][c];
    const sel = state.selected;
    if (sel) {
      const moves = legalMoves(state.pos).filter((m) => m.fr === sel[0] && m.fc === sel[1] && m.tr === r && m.tc === c);
      if (moves.length > 1) {
        state.promoting = moves; // なるコマを選ぶ
        render();
        return;
      }
      if (moves.length === 1) {
        doMove(moves[0]);
        render();
        return;
      }
    }
    state.selected = p && p[0] === state.pos.turn && !(sel && sel[0] === r && sel[1] === c) ? [r, c] : null;
    render();
  }

  function undo() {
    let h = state.history.pop();
    if (h && MODES[modeKey].cpu && h.pos.turn === cpuColor) h = state.history.pop();
    if (!h) return;
    gameCount++;
    state.pos = h.pos;
    state.last = h.last;
    state.result = null;
    state.selected = null;
    state.promoting = null;
    render();
  }

  function who(color) {
    // 名前をつけていれば「はなこ（白）」（common.js の PlayerNames）
    if (!MODES[modeKey].cpu) return PlayerNames.label("chess", COLOR_NAME[color]);
    return PlayerNames.label("chess", COLOR_NAME[color], color === cpuColor ? "cpu" : "you");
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
      area.appendChild(makeElement("p", "mode-note", "先に指す人が白になるよ。"));
      area.appendChild(rules());
      return;
    }

    const status = makeElement("p", "status");
    if (state.result) {
      status.textContent = state.result.text + (state.result.winner ? " " + who(state.result.winner) + " の勝ち！" : "");
    } else if (isCpuTurn()) {
      status.textContent = who(state.pos.turn) + " が考え中…";
    } else {
      status.textContent = who(state.pos.turn) + " の番" + (inCheck(state.pos, state.pos.turn) ? "（チェック！）" : "");
    }
    area.appendChild(status);

    // CP 戦で自分が黒なら、盤をひっくり返して自分を手前にする
    const flip = cpuColor === "w";
    const targets = state.selected
      ? legalMoves(state.pos).filter((m) => m.fr === state.selected[0] && m.fc === state.selected[1])
      : [];
    const board = makeElement("div", "ch-board");
    if (state.fresh) {
      board.classList.add("anim");
      state.fresh = false;
    }
    for (let i = 0; i < 8; i++) {
      for (let j = 0; j < 8; j++) {
        const r = flip ? 7 - i : i;
        const c = flip ? 7 - j : j;
        const cell = makeElement("button", "ch-cell " + ((r + c) % 2 ? "ch-dark" : "ch-light"));
        const p = state.pos.board[r][c];
        if (p) cell.appendChild(makeElement("span", "ch-piece ch-" + p[0], GLYPH[p[1]]));
        if (state.selected && state.selected[0] === r && state.selected[1] === c) cell.classList.add("ch-sel");
        if (targets.some((m) => m.tr === r && m.tc === c)) cell.classList.add(p ? "ch-take" : "ch-to");
        if (state.last && ((state.last.fr === r && state.last.fc === c) || (state.last.tr === r && state.last.tc === c))) cell.classList.add("ch-last");
        if (p && p[1] === "K" && inCheck(state.pos, p[0])) cell.classList.add("ch-check");
        cell.addEventListener("click", function () {
          clickCell(r, c);
        });
        board.appendChild(cell);
      }
    }
    area.appendChild(board);

    if (state.promoting) {
      area.appendChild(makeElement("p", "tb-label", "ポーンが一番奥に着いた！何になる？"));
      const row = makeElement("div", "buttons");
      state.promoting.forEach(function (m) {
        const b = makeElement("button", "small-button", GLYPH[m.promo] + " " + NAMEJ[m.promo]);
        b.addEventListener("click", function () {
          doMove(m);
          render();
        });
        row.appendChild(b);
      });
      area.appendChild(row);
    }

    const buttons = makeElement("div", "buttons");
    if (state.result) {
      const again = makeElement("button", "big-button", "もう一回あそぶ");
      again.addEventListener("click", pickFirst);
      buttons.appendChild(again);
    } else {
      const back = makeElement("button", "small-button", "1手もどす");
      back.addEventListener("click", undo);
      buttons.appendChild(back);
      const resign = makeElement("button", "small-button", "投了する");
      resign.addEventListener("click", function () {
        const loser = MODES[modeKey].cpu ? enemy(cpuColor) : state.pos.turn;
        askConfirm(who(loser) + " が投了する？", function () {
          gameCount++;
          state.result = { winner: enemy(loser), text: who(loser) + " が投了。" };
          render();
        }, "投了する");
      });
      buttons.appendChild(resign);
    }
    const modeButton = makeElement("button", "small-button", "モードを変える");
    modeButton.addEventListener("click", function () {
      const change = function () {
        gameCount++;
        modeKey = null;
        render();
      };
      // ゲームの途中なら、ポップアップでたしかめてから
      if (!state.result) askConfirm("モードを変える？\n今のゲームはおしまいになるよ", change);
      else change();
    });
    buttons.appendChild(modeButton);
    area.appendChild(buttons);
    area.appendChild(rules());
    if (state.result && state.result.winner && !state.cheered) {
      state.cheered = true;
      celebrate(status.textContent, MODES[modeKey].cpu && state.result.winner === cpuColor);
    }
  }

  function rules() {
    const d = makeElement("details", "how-to-play");
    d.appendChild(makeElement("summary", "", "遊び方"));
    const body = makeElement("div");
    body.innerHTML =
      "<p>白から交代で1つずつコマを動かす。相手のキングを取られそうな状態（チェック）にして、逃げられなくしたら勝ち（チェックメイト）。</p>" +
      "<ul><li>♚ キング: まわり1マス</li><li>♛ クイーン: 縦・横・斜めにどこまでも</li><li>♜ ルーク: 縦・横にどこまでも</li><li>♝ ビショップ: 斜めにどこまでも</li><li>♞ ナイト: 「日」の字にとぶ（コマをとびこえられる）</li><li>♟ ポーン: 前に1マス（最初だけ2マス）。取るときは斜め前</li></ul>" +
      "<p>特別なルール: <b>キャスリング</b>（キングを2マス横に動かすと、ルークが反対側にとぶ）、<b>アンパッサン</b>（2マス進んだポーンを、横のポーンが通りすがりに取れる）、<b>プロモーション</b>（ポーンが一番奥に着いたら、クイーンなどになれる）。</p>" +
      "<p>操作: コマを押す → 光ったマスを押す。動けない手は光らないよ。</p>";
    d.appendChild(body);
    return d;
  }

  function pickFirst() {
    gameCount++;
    const labels = MODES[modeKey].cpu ? ["あなた", "CP"] : null;
    if (!labels) {
      newGame(0);
      render();
      return;
    }
    askFirstPlayer(area, labels, function (first) {
      newGame(first);
      render();
    });
  }

  GAMES.push({
    id: "chess",
    name: "チェス",
    players: 2,
    kind: ["盤"], // 一覧の分類（盤・サイコロ・カード・パズル・わいわい）
    sides: ["白", "黒"], // 色の呼び名（名前をつけられる）
    description: "西洋の将棋。相手のキングを追いつめたら勝ち。CP とも遊べる",
    howToPlay: "",
    start: function (gameArea) {
      area = gameArea;
      gameCount++;
      modeKey = null;
      render();
    },
  });
})();
