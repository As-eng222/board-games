// games/shogi.js - 将棋
// 相手の玉（王）を取られる形にして、逃げられなくしたら勝ち（詰み）。2人でも、CP とも遊べる。
// 入っているルール: 持ち駒を打つ・成る（選べる）・二歩・打ち歩詰め・行き所のない駒の禁止
// 入っていないルール: 千日手・入玉の点数計算（そうなったら話し合いで決めてね）

(function () {
  const KANJI = { K: "玉", R: "飛", B: "角", G: "金", S: "銀", N: "桂", L: "香", P: "歩" };
  const PROMOTED = { R: "竜", B: "馬", S: "全", N: "圭", L: "杏", P: "と" };
  const VALUE = { P: 100, L: 300, N: 350, S: 500, G: 600, B: 800, R: 1000, K: 0 };
  const PVALUE = { P: 600, L: 600, N: 600, S: 600, B: 1100, R: 1300 };
  const HAND_ORDER = ["R", "B", "G", "S", "N", "L", "P"];
  const SIDE = ["先手", "後手"];
  const MODES = {
    pvp: { label: "2人で遊ぶ", cpu: false },
    easy: { label: "CP 弱い", cpu: true, depth: 1 },
    normal: { label: "CP 普通", cpu: true, depth: 2 },
    hard: { label: "CP 強い", cpu: true, depth: 3 },
  };

  // ---------- ルール ----------
  // board[行][列]。0 行目が後手の陣地（上）。駒は { o: 持ち主 0/1, t: "P" など, p: 成っているか }
  // 先手（0）は上へ（行が小さい方へ）進む

  function newPosition() {
    const board = [];
    for (let r = 0; r < 9; r++) board.push(new Array(9).fill(null));
    const back = ["L", "N", "S", "G", "K", "G", "S", "N", "L"];
    for (let c = 0; c < 9; c++) {
      board[0][c] = { o: 1, t: back[c], p: false };
      board[8][c] = { o: 0, t: back[c], p: false };
      board[2][c] = { o: 1, t: "P", p: false };
      board[6][c] = { o: 0, t: "P", p: false };
    }
    board[1][1] = { o: 1, t: "R", p: false };
    board[1][7] = { o: 1, t: "B", p: false };
    board[7][7] = { o: 0, t: "R", p: false };
    board[7][1] = { o: 0, t: "B", p: false };
    const hand = () => ({ R: 0, B: 0, G: 0, S: 0, N: 0, L: 0, P: 0 });
    return { board: board, hands: [hand(), hand()], turn: 0 };
  }

  function inside(r, c) {
    return r >= 0 && r < 9 && c >= 0 && c < 9;
  }

  const GOLD = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, 0]];
  const KING = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
  const ORTHO = [[-1, 0], [1, 0], [0, -1], [0, 1]];
  const DIAG = [[-1, -1], [-1, 1], [1, -1], [1, 1]];

  // 駒の動き: steps = 1マスだけ、slides = どこまでも。前（先手なら上）を -1 として書いて、後手は上下を反対にする
  function movesOf(piece) {
    const t = piece.t;
    if (piece.p) {
      if (t === "R") return { steps: DIAG, slides: ORTHO };
      if (t === "B") return { steps: ORTHO, slides: DIAG };
      return { steps: GOLD, slides: [] };
    }
    switch (t) {
      case "K":
        return { steps: KING, slides: [] };
      case "G":
        return { steps: GOLD, slides: [] };
      case "S":
        return { steps: [[-1, -1], [-1, 0], [-1, 1], [1, -1], [1, 1]], slides: [] };
      case "N":
        return { steps: [[-2, -1], [-2, 1]], slides: [] };
      case "L":
        return { steps: [], slides: [[-1, 0]] };
      case "P":
        return { steps: [[-1, 0]], slides: [] };
      case "R":
        return { steps: [], slides: ORTHO };
      case "B":
        return { steps: [], slides: DIAG };
    }
  }

  // その駒が行けるマス（味方の駒があるマスはのぞく）
  function targets(board, r, c) {
    const piece = board[r][c];
    const f = piece.o === 0 ? 1 : -1;
    const list = [];
    const mv = movesOf(piece);
    for (const [dy, dx] of mv.steps) {
      const y = r + dy * f;
      const x = c + dx;
      if (inside(y, x) && (!board[y][x] || board[y][x].o !== piece.o)) list.push([y, x]);
    }
    for (const [dy, dx] of mv.slides) {
      let y = r + dy * f;
      let x = c + dx;
      while (inside(y, x)) {
        if (board[y][x]) {
          if (board[y][x].o !== piece.o) list.push([y, x]);
          break;
        }
        list.push([y, x]);
        y += dy * f;
        x += dx;
      }
    }
    return list;
  }

  // (r, c) が by の駒にねらわれているか。
  // マスから8方向にたどって、最初に当たった駒がそこへ動けるかを調べる（全部の駒を調べるより速い）
  function attacked(board, r, c, by) {
    const f = by === 0 ? 1 : -1; // by の駒にとっての「前」の向き
    for (const [dy, dx] of KING) {
      let y = r + dy;
      let x = c + dx;
      let dist = 1;
      while (inside(y, x)) {
        const p = board[y][x];
        if (p) {
          if (p.o === by) {
            // 駒から見た (r, c) の向き（by の前を -1 にそろえる）
            const vy = -dy * f;
            const vx = -dx;
            const mv = movesOf(p);
            if (dist === 1 && mv.steps.some(([a, b]) => a === vy && b === vx)) return true;
            if (mv.slides.some(([a, b]) => a === vy && b === vx)) return true;
          }
          break;
        }
        y += dy;
        x += dx;
        dist++;
      }
    }
    // 桂馬（とびこえてくる）
    for (const dx of [-1, 1]) {
      const y = r + 2 * f;
      const x = c + dx;
      if (inside(y, x)) {
        const p = board[y][x];
        if (p && p.o === by && p.t === "N" && !p.p) return true;
      }
    }
    return false;
  }

  function findKing(board, owner) {
    for (let r = 0; r < 9; r++) for (let c = 0; c < 9; c++) if (board[r][c] && board[r][c].o === owner && board[r][c].t === "K") return [r, c];
    return null;
  }

  function inCheck(pos, owner) {
    const k = findKing(pos.board, owner);
    return k ? attacked(pos.board, k[0], k[1], 1 - owner) : false;
  }

  // 敵陣（先手なら上の3段）
  function inZone(owner, r) {
    return owner === 0 ? r <= 2 : r >= 6;
  }

  // その段に置いたら、もう動けない駒か（歩・香は一番奥、桂は奥の2段）
  function deadEnd(owner, t, r) {
    const far = owner === 0 ? r : 8 - r;
    if (t === "P" || t === "L") return far === 0;
    if (t === "N") return far <= 1;
    return false;
  }

  function pseudoMoves(pos) {
    const b = pos.board;
    const me = pos.turn;
    const list = [];
    for (let r = 0; r < 9; r++) {
      for (let c = 0; c < 9; c++) {
        const p = b[r][c];
        if (!p || p.o !== me) continue;
        for (const [y, x] of targets(b, r, c)) {
          const canPromote = !p.p && p.t !== "K" && p.t !== "G" && (inZone(me, r) || inZone(me, y));
          if (canPromote) list.push({ fr: r, fc: c, tr: y, tc: x, promote: true });
          if (!canPromote || !deadEnd(me, p.t, y)) list.push({ fr: r, fc: c, tr: y, tc: x, promote: false });
        }
      }
    }
    // 持ち駒を打つ
    for (const t of HAND_ORDER) {
      if (!pos.hands[me][t]) continue;
      for (let c = 0; c < 9; c++) {
        // 二歩: 同じ列に自分の歩（成っていない）があったら歩は打てない
        if (t === "P" && b.some((row) => row[c] && row[c].o === me && row[c].t === "P" && !row[c].p)) continue;
        for (let r = 0; r < 9; r++) {
          if (!b[r][c] && !deadEnd(me, t, r)) list.push({ drop: t, tr: r, tc: c });
        }
      }
    }
    return list;
  }

  function makeMove(pos, m) {
    const b = pos.board.map((row) => row.slice());
    const hands = [Object.assign({}, pos.hands[0]), Object.assign({}, pos.hands[1])];
    const me = pos.turn;
    if (m.drop) {
      hands[me][m.drop]--;
      b[m.tr][m.tc] = { o: me, t: m.drop, p: false };
    } else {
      const piece = b[m.fr][m.fc];
      const taken = b[m.tr][m.tc];
      if (taken) hands[me][taken.t]++; // 取った駒は持ち駒に（成っていたら元にもどる）
      b[m.fr][m.fc] = null;
      b[m.tr][m.tc] = m.promote ? { o: me, t: piece.t, p: true } : piece;
    }
    return { board: b, hands: hands, turn: 1 - me };
  }

  function legalMoves(pos, skipDropMate) {
    const me = pos.turn;
    return pseudoMoves(pos).filter(function (m) {
      const next = makeMove(pos, m);
      if (inCheck(next, me)) return false;
      // 打ち歩詰め: 歩を打って詰ませるのは反則
      if (!skipDropMate && m.drop === "P" && inCheck(next, 1 - me) && legalMoves(next, true).length === 0) return false;
      return true;
    });
  }

  // ---------- CP ----------

  function evaluate(pos, me) {
    let score = 0;
    for (let r = 0; r < 9; r++) {
      for (let c = 0; c < 9; c++) {
        const p = pos.board[r][c];
        if (!p) continue;
        let v = p.p ? PVALUE[p.t] : VALUE[p.t];
        // 前に出ている駒は少しよい（玉はのぞく）
        if (p.t !== "K") v += (p.o === 0 ? 8 - r : r) * 3;
        score += p.o === me ? v : -v;
      }
    }
    for (const t of HAND_ORDER) {
      score += pos.hands[me][t] * VALUE[t] * 1.1;
      score -= pos.hands[1 - me][t] * VALUE[t] * 1.1;
    }
    return score;
  }

  function moveValue(pos, m) {
    if (m.drop) return 0;
    const t = pos.board[m.tr][m.tc];
    return (t ? VALUE[t.t] + 50 : 0) + (m.promote ? 200 : 0);
  }

  function search(pos, depth, alpha, beta, me) {
    const moves = legalMoves(pos, true);
    if (moves.length === 0) return pos.turn === me ? -100000 - depth : 100000 + depth;
    if (depth === 0) return evaluate(pos, me);
    moves.sort((a, b) => moveValue(pos, b) - moveValue(pos, a));
    const maxing = pos.turn === me;
    let best = maxing ? -Infinity : Infinity;
    for (const m of moves) {
      const s = search(makeMove(pos, m), depth - 1, alpha, beta, me);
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
    const moves = legalMoves(pos);
    moves.sort((a, b) => moveValue(pos, b) - moveValue(pos, a));
    let best = -Infinity;
    let picks = [];
    let alpha = -Infinity;
    for (const m of moves) {
      let s = search(makeMove(pos, m), depth - 1, alpha, Infinity, pos.turn);
      if (depth === 1) s += Math.random() * 150;
      if (s > best) {
        best = s;
        picks = [m];
      } else if (s === best) picks.push(m);
      if (depth > 1) alpha = Math.max(alpha, best - 1);
    }
    return picks[Math.floor(Math.random() * picks.length)];
  }

  // ---------- 画面 ----------

  let area;
  let modeKey = null;
  let state;
  let cpuSide = -1;
  let gameCount = 0;

  function isCpuTurn() {
    return MODES[modeKey].cpu && !state.result && state.pos.turn === cpuSide;
  }

  function newGame(first) {
    gameCount++;
    cpuSide = MODES[modeKey].cpu ? (first === 0 ? 1 : 0) : -1;
    state = { pos: newPosition(), selected: null, asking: null, last: null, result: null, history: [] };
    scheduleCpu();
  }

  function doMove(m) {
    state.history.push({ pos: state.pos, last: state.last });
    state.pos = makeMove(state.pos, m);
    state.last = m;
    state.fresh = true;
    Sound.play("move");
    state.selected = null;
    state.asking = null;
    if (legalMoves(state.pos).length === 0) {
      state.result = { winner: 1 - state.pos.turn, text: "詰み！" };
    }
    scheduleCpu();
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

  function myMoves() {
    const sel = state.selected;
    if (!sel) return [];
    return legalMoves(state.pos).filter((m) => (sel.drop ? m.drop === sel.drop : !m.drop && m.fr === sel.r && m.fc === sel.c));
  }

  function clickCell(r, c) {
    if (state.result || isCpuTurn() || state.asking) return;
    const moves = myMoves().filter((m) => m.tr === r && m.tc === c);
    if (moves.length === 2) {
      state.asking = moves; // 成る？成らない？
      render();
      return;
    }
    if (moves.length === 1) {
      doMove(moves[0]);
      render();
      return;
    }
    const p = state.pos.board[r][c];
    const sel = state.selected;
    const same = sel && !sel.drop && sel.r === r && sel.c === c;
    state.selected = p && p.o === state.pos.turn && !same ? { r: r, c: c } : null;
    render();
  }

  function clickHand(owner, t) {
    if (state.result || isCpuTurn() || state.asking || owner !== state.pos.turn) return;
    state.selected = state.selected && state.selected.drop === t ? null : { drop: t };
    render();
  }

  function undo() {
    let h = state.history.pop();
    if (h && MODES[modeKey].cpu && h.pos.turn === cpuSide) h = state.history.pop();
    if (!h) return;
    gameCount++;
    state.pos = h.pos;
    state.last = h.last;
    state.result = null;
    state.selected = null;
    state.asking = null;
    render();
  }

  function who(side) {
    // 名前をつけていれば「はなこ（先手）」（common.js の PlayerNames）
    if (!MODES[modeKey].cpu) return PlayerNames.label("shogi", SIDE[side]);
    return PlayerNames.label("shogi", SIDE[side], side === cpuSide ? "cpu" : "you");
  }

  function pieceLabel(p) {
    if (p.t === "K") return p.o === 0 ? "玉" : "王";
    return p.p ? PROMOTED[p.t] : KANJI[p.t];
  }

  function renderHand(owner, flip) {
    const box = makeElement("div", "sg-hand" + (owner === state.pos.turn && !state.result ? " sg-hand-now" : ""));
    box.appendChild(makeElement("span", "sg-hand-name", (owner === 0 ? "☗" : "☖") + who(owner) + " 持ち駒："));
    let any = false;
    for (const t of HAND_ORDER) {
      const n = state.pos.hands[owner][t];
      if (!n) continue;
      any = true;
      const b = makeElement("button", "sg-hand-piece", KANJI[t] + (n > 1 ? n : ""));
      if (state.selected && state.selected.drop === t && owner === state.pos.turn) b.classList.add("sg-sel");
      b.addEventListener("click", function () {
        clickHand(owner, t);
      });
      box.appendChild(b);
    }
    if (!any) box.appendChild(makeElement("span", "sg-none", "なし"));
    return box;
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
      area.appendChild(makeElement("p", "mode-note", "先に指す人が先手（☗）になるよ。"));
      area.appendChild(rules());
      return;
    }

    const status = makeElement("p", "status");
    if (state.result) status.textContent = state.result.text + " " + who(state.result.winner) + " の勝ち！";
    else if (isCpuTurn()) status.textContent = who(state.pos.turn) + " が考え中…";
    else status.textContent = who(state.pos.turn) + " の番" + (inCheck(state.pos, state.pos.turn) ? "（王手！）" : "");
    area.appendChild(status);

    // CP 戦で自分が後手なら、盤をひっくり返して自分を手前にする
    const flip = cpuSide === 0;
    area.appendChild(renderHand(flip ? 0 : 1));

    const moves = myMoves();
    const board = makeElement("div", "sg-board");
    if (state.fresh) {
      board.classList.add("anim");
      state.fresh = false;
    }
    for (let i = 0; i < 9; i++) {
      for (let j = 0; j < 9; j++) {
        const r = flip ? 8 - i : i;
        const c = flip ? 8 - j : j;
        const cell = makeElement("button", "sg-cell");
        const p = state.pos.board[r][c];
        if (p) {
          const span = makeElement("span", "sg-piece" + (p.p ? " sg-promoted" : ""), pieceLabel(p));
          // 相手の駒はさかさまに
          if ((p.o === 1) !== flip) span.classList.add("sg-upside");
          cell.appendChild(span);
        }
        const sel = state.selected;
        if (sel && !sel.drop && sel.r === r && sel.c === c) cell.classList.add("sg-sel");
        if (moves.some((m) => m.tr === r && m.tc === c)) cell.classList.add(p ? "sg-take" : "sg-to");
        const last = state.last;
        if (last && last.tr === r && last.tc === c) cell.classList.add("sg-last");
        cell.addEventListener("click", function () {
          clickCell(r, c);
        });
        board.appendChild(cell);
      }
    }
    area.appendChild(board);
    area.appendChild(renderHand(flip ? 1 : 0));

    if (state.asking) {
      area.appendChild(makeElement("p", "tb-label", "成る？"));
      const row = makeElement("div", "buttons");
      state.asking.forEach(function (m) {
        const b = makeElement("button", m.promote ? "big-button" : "small-button", m.promote ? "成る" : "成らない");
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
        const loser = MODES[modeKey].cpu ? 1 - cpuSide : state.pos.turn;
        askConfirm(who(loser) + " が投了する？", function () {
          gameCount++;
          state.result = { winner: 1 - loser, text: who(loser) + " が投了。" };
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
    if (state.result && !state.cheered) {
      state.cheered = true;
      celebrate(status.textContent, MODES[modeKey].cpu && state.result.winner === cpuSide);
    }
  }

  function rules() {
    const d = makeElement("details", "how-to-play");
    d.appendChild(makeElement("summary", "", "遊び方"));
    const body = makeElement("div");
    body.innerHTML =
      "<p>先手から交代で1手ずつ指す。相手の玉（王）が取られる形（王手）にして、どうやっても逃げられなくしたら勝ち（詰み）。</p>" +
      "<p>取った駒は「持ち駒」になって、自分の番に空いているマスに打てる。</p>" +
      "<p>相手の陣地（奥の3段）に入る・出る・中で動くときに「成る」かどうか選べる。歩・香・桂が動けなくなる場所では必ず成る。</p>" +
      "<p>反則（このアプリでは指せないようになっとるよ）: 二歩（同じ列に自分の歩を2つ）、打ち歩詰め（歩を打って詰ませる）、行き所のない駒を打つ。</p>" +
      "<p>操作: 駒（または持ち駒）を押す → 光ったマスを押す。</p>";
    d.appendChild(body);
    return d;
  }

  function pickFirst() {
    gameCount++;
    if (!MODES[modeKey].cpu) {
      newGame(0);
      render();
      return;
    }
    askFirstPlayer(area, ["あなた", "CP"], function (first) {
      newGame(first);
      render();
    });
  }

  GAMES.push({
    id: "shogi",
    name: "将棋",
    players: 2,
    kind: ["盤"], // 一覧の分類（盤・サイコロ・カード・パズル・わいわい）
    sides: ["先手", "後手"], // 色の呼び名（名前をつけられる）
    description: "日本の将棋。持ち駒を打てる・成れる。CP とも遊べる",
    howToPlay: "",
    start: function (gameArea) {
      area = gameArea;
      gameCount++;
      modeKey = null;
      render();
    },
  });
})();
