// games/checkers.js - チェッカー（昔からある遊び。イギリス・アメリカのルール）
//
// 8×8 の盤の黒いマスだけを使う。1人12こ。
//   ・コマは、ななめ前に1マス進む
//   ・ななめとなりの相手のコマを、とびこえて取れる。とびこえた先でまだ取れるなら、続けて取る
//   ・取れるときは、必ず取らないといけない
//   ・いちばん向こうの段に着いたら「キング」になって、ななめうしろにも進める
//   ・相手のコマを全部取るか、相手が動けなくなったら勝ち
//
// 進め方は table.js にまかせる（この端末で交代 / オンライン / CPU）。ここにはルールだけ書く。
// 盤のマス: i = 行 * 8 + 列。コマ: { o: 持ち主の席, k: キングか }。

(function () {
  const N = 8;
  const MAX_QUIET = 80; // 取られずにこれだけ手が進んだら引き分け
  const COLORS = ["赤", "黒"]; // 先の人が赤（下）、あとの人が黒（上）

  function dark(r, c) {
    return (r + c) % 2 === 1;
  }

  function setup(names, first) {
    const board = new Array(N * N).fill(null);
    for (let r = 0; r < N; r++) {
      for (let c = 0; c < N; c++) {
        if (!dark(r, c)) continue;
        if (r < 3) board[r * N + c] = { o: 1 - first, k: false };
        if (r > 4) board[r * N + c] = { o: first, k: false };
      }
    }
    return {
      names: names,
      board: board,
      bottom: first, // 下から上へ進む人（先の人）
      current: first,
      chain: -1, // 続けて取っている途中のコマの場所（なければ -1）
      last: null, // { from, to, cap, id, who }
      moveId: 0,
      quiet: 0,
      log: [],
      over: false,
      winner: -1,
    };
  }

  // ---------- ルール ----------

  function inside(r, c) {
    return r >= 0 && c >= 0 && r < N && c < N;
  }

  // 1つのコマができる1歩（とびこえるか、ふつうに進むか）
  function stepsFrom(board, bottom, i) {
    const p = board[i];
    const r = Math.floor(i / N);
    const c = i % N;
    const fwd = p.o === bottom ? -1 : 1;
    const drs = p.k ? [-1, 1] : [fwd];
    const jumps = [];
    const moves = [];
    for (const dr of drs) {
      for (const dc of [-1, 1]) {
        const r1 = r + dr;
        const c1 = c + dc;
        if (!inside(r1, c1)) continue;
        const q = board[r1 * N + c1];
        if (!q) moves.push({ from: i, to: r1 * N + c1, cap: -1 });
        else if (q.o !== p.o) {
          const r2 = r1 + dr;
          const c2 = c1 + dc;
          if (inside(r2, c2) && !board[r2 * N + c2]) jumps.push({ from: i, to: r2 * N + c2, cap: r1 * N + c1 });
        }
      }
    }
    return { jumps: jumps, moves: moves };
  }

  // 今できる1歩のリスト（取れるなら取る手だけ。続けて取る途中ならそのコマだけ）
  function legalSteps(s) {
    const who = s.current;
    if (s.chain >= 0) return stepsFrom(s.board, s.bottom, s.chain).jumps;
    let jumps = [];
    let moves = [];
    s.board.forEach(function (p, i) {
      if (!p || p.o !== who) return;
      const x = stepsFrom(s.board, s.bottom, i);
      jumps = jumps.concat(x.jumps);
      moves = moves.concat(x.moves);
    });
    return jumps.length ? jumps : moves;
  }

  // 1歩すすめる（state を書きかえる）。手番が終わったら true
  function doStep(s, m) {
    const p = s.board[m.from];
    s.board[m.to] = p;
    s.board[m.from] = null;
    let crowned = false;
    const row = Math.floor(m.to / N);
    if (!p.k && (row === 0 || row === N - 1)) {
      p.k = true;
      crowned = true;
    }
    if (m.cap >= 0) {
      s.board[m.cap] = null;
      s.quiet = 0;
      // キングになったら、そこで番はおしまい。まだ取れるなら続ける
      if (!crowned && stepsFrom(s.board, s.bottom, m.to).jumps.length) {
        s.chain = m.to;
        return { done: false, crowned: crowned };
      }
    } else s.quiet++;
    s.chain = -1;
    return { done: true, crowned: crowned };
  }

  function endTurn(s, seat) {
    s.current = 1 - seat;
    const foeLeft = s.board.some((p) => p && p.o === s.current);
    if (!foeLeft || legalSteps(s).length === 0) {
      s.over = true;
      s.winner = seat;
      s.log.push("🎉 " + s.names[seat] + " の勝ち！（" + s.names[s.current] + " は" + (foeLeft ? "動けるコマがない" : "コマがなくなった") + "）");
      return;
    }
    if (s.quiet >= MAX_QUIET) {
      s.over = true;
      s.winner = -1;
      s.log.push("どちらも取らずに長く続いたので引き分け");
    }
  }

  function apply(s, a, seat) {
    if (s.over) return "もう終わったよ";
    if (seat !== s.current) return "今は " + s.names[s.current] + " の番だよ";
    if (a.type !== "move") return "その操作はできんよ";
    const list = legalSteps(s);
    const m = list.find((x) => x.from === a.from && x.to === a.to);
    if (!m) {
      if (list.length && list[0].cap >= 0) return "取れるコマがあるときは、取らんといけんよ";
      return "そこへは動けんよ";
    }
    const res = doStep(s, m);
    s.moveId++;
    s.last = { from: m.from, to: m.to, cap: m.cap, id: s.moveId, who: seat, crowned: res.crowned };
    if (m.cap >= 0) s.log.push(s.names[seat] + " がとびこえて取った！" + (res.done ? "" : "（まだ続けて取れるよ）"));
    if (res.crowned) s.log.push("👑 " + s.names[seat] + " のコマがキングになった！");
    if (res.done) endTurn(s, seat);
    return null;
  }

  function view(s) {
    return {
      names: s.names,
      board: s.board.map((p) => (p ? { o: p.o, k: p.k } : null)),
      bottom: s.bottom,
      current: s.current,
      chain: s.chain,
      steps: s.over ? [] : legalSteps(s),
      last: s.last,
      log: s.log,
      over: s.over,
      winner: s.winner,
    };
  }

  // ---------- 画面 ----------

  function render(v, ctx) {
    const box = ctx.box;
    const ui = ctx.ui;
    const myTurn = ctx.seat === v.current && !v.over;
    const flip = ctx.seat >= 0 && !ctx.local && ctx.seat !== v.bottom;
    const colorOf = (who) => (who === v.bottom ? 0 : 1);
    if (v.chain >= 0) ui.sel = v.chain;
    if (ui.sel !== null && ui.sel !== undefined && !v.steps.some((m) => m.from === ui.sel)) ui.sel = null;
    const mustTake = v.steps.length && v.steps[0].cap >= 0;

    let text;
    if (v.over) text = v.winner >= 0 ? "🎉 " + v.names[v.winner] + " の勝ち！" : "引き分け！";
    else {
      text = (colorOf(v.current) ? "⚫ " : "🔴 ") + v.names[v.current] + " の番";
      if (myTurn) text += v.chain >= 0 ? "：続けて取ってね" : mustTake ? "：取れるコマがあるよ！" : "";
    }
    box.appendChild(makeElement("p", "status", text));
    const scores = makeElement("div", "tb-scores");
    v.names.forEach(function (n, i) {
      const left = v.board.filter((p) => p && p.o === i).length;
      scores.appendChild(makeElement("span", "tb-score" + (i === v.current && !v.over ? " tb-now" : ""), (colorOf(i) ? "⚫ " : "🔴 ") + n + "　のこり " + left));
    });
    box.appendChild(scores);

    const movable = myTurn ? v.steps.map((m) => m.from) : [];
    const targets = myTurn && ui.sel !== null && ui.sel !== undefined ? v.steps.filter((m) => m.from === ui.sel) : [];
    const board = makeElement("div", "ch-board ck-board");
    const cells = [];
    const pieces = [];
    for (let k = 0; k < N * N; k++) {
      const i = flip ? N * N - 1 - k : k;
      const r = Math.floor(i / N);
      const c = i % N;
      const cell = makeElement("button", "ch-cell " + (dark(r, c) ? "ch-dark" : "ch-light"));
      cells[i] = cell;
      const p = v.board[i];
      if (p) {
        const piece = makeElement("span", "ck-piece ck-" + (colorOf(p.o) ? "black" : "red") + (p.k ? " ck-king" : ""));
        if (p.k) piece.appendChild(makeElement("span", "ck-crown", "👑"));
        cell.appendChild(piece);
        pieces[i] = piece;
        if (movable.indexOf(i) >= 0) piece.classList.add("ck-can");
      }
      if (ui.sel === i) cell.classList.add("ch-sel");
      const t = targets.find((m) => m.to === i);
      if (t) cell.classList.add("ch-to");
      if (v.last && (v.last.to === i || v.last.from === i)) cell.classList.add("ch-last");
      if (movable.indexOf(i) >= 0 || t) {
        cell.addEventListener("click", function () {
          if (t) {
            ctx.act({ type: "move", from: ui.sel, to: i });
            return;
          }
          if (v.chain >= 0) return;
          ui.sel = ui.sel === i ? null : i;
          ctx.box.innerHTML = "";
          render(v, ctx);
        });
      } else cell.disabled = true;
      board.appendChild(cell);
    }
    box.appendChild(board);

    if (v.last && isNewKey("checkers-move", v.last.id)) {
      slideFrom(pieces[v.last.to], cells[v.last.from], v.last.cap >= 0 ? 380 : 280);
      Sound.play("move");
      if (v.last.cap >= 0) {
        fadeOutIn(cells[v.last.cap], "ck-piece ck-" + (colorOf(1 - v.last.who) ? "black" : "red"), "", 200);
        setTimeout(() => Sound.play("capture"), 200);
      }
      if (v.last.crowned) setTimeout(() => Sound.play("goal"), 300);
    }
    box.appendChild(Table.logBox(v.log, 2));
  }

  // ---------- CPU ----------
  // 「続けて取る」まで入れた1手（何歩か）をまとめて考えて、ミニマックス（相手も最善をつくすと考えて読む）で選ぶ

  function clone(s) {
    return { board: s.board.map((p) => (p ? { o: p.o, k: p.k } : null)), bottom: s.bottom, current: s.current, chain: s.chain, quiet: 0 };
  }

  // 1手（何歩かの連続）のリスト。それぞれ { steps: [...], after: 盤の状態 }
  function fullMoves(s) {
    const out = [];
    for (const m of legalSteps(s)) {
      const t = clone(s);
      const res = doStep(t, m);
      if (res.done) {
        t.current = 1 - t.current;
        out.push({ steps: [m], after: t });
      } else {
        for (const rest of fullMoves(t)) out.push({ steps: [m].concat(rest.steps), after: rest.after });
      }
    }
    return out;
  }

  function evaluate(s, me) {
    let score = 0;
    s.board.forEach(function (p, i) {
      if (!p) return;
      const r = Math.floor(i / N);
      const adv = p.o === s.bottom ? N - 1 - r : r; // どれだけ進んだか
      let v = p.k ? 3 : 1 + adv * 0.05;
      const c = i % N;
      if (c === 0 || c === N - 1) v += 0.05; // はしは取られにくい
      score += p.o === me ? v : -v;
    });
    return score;
  }

  function search(s, depth, alpha, beta, me) {
    const moves = fullMoves(s);
    if (moves.length === 0) return s.current === me ? -1000 : 1000;
    if (depth === 0) return evaluate(s, me);
    if (s.current === me) {
      let best = -Infinity;
      for (const m of moves) {
        best = Math.max(best, search(m.after, depth - 1, alpha, beta, me));
        alpha = Math.max(alpha, best);
        if (alpha >= beta) break;
      }
      return best;
    }
    let best = Infinity;
    for (const m of moves) {
      best = Math.min(best, search(m.after, depth - 1, alpha, beta, me));
      beta = Math.min(beta, best);
      if (alpha >= beta) break;
    }
    return best;
  }

  // level: easy は1手先だけ＋でたらめ、hard は深く読む
  function cpuMove(s, seat, level) {
    const depth = level === "easy" ? 0 : level === "hard" ? 6 : 4;
    const noise = level === "easy" ? 1.5 : 0.1;
    const moves = fullMoves(clone(s));
    let best = moves[0];
    let bestScore = -Infinity;
    for (const m of moves) {
      const sc = search(m.after, depth, -Infinity, Infinity, seat) + Math.random() * noise;
      if (sc > bestScore) {
        bestScore = sc;
        best = m;
      }
    }
    const first = best.steps[0];
    return { type: "move", from: first.from, to: first.to };
  }

  const def = {
    name: "チェッカー",
    min: 2,
    max: 2,
    hidden: false,
    cpu: true,
    cpuLevels: true, // CPU の強さを選べる
    cpuDelay: (s) => (s.chain >= 0 ? 600 : 800),
    rules:
      "<p>8×8 の盤の、色のこいマスだけを使う。1人12こ。先の人が🔴赤（下）、あとの人が⚫黒（上）。</p>" +
      "<ul><li>コマは、<b>ななめ前</b>に1マス進む</li>" +
      "<li>ななめとなりの相手のコマを<b>とびこえて取れる</b>（向こうが空いているとき）。とびこえた先でまだ取れるなら、続けて取る</li>" +
      "<li>取れるときは、<b>必ず取らんといけん</b></li>" +
      "<li>いちばん向こうの段に着いたら👑<b>キング</b>。ななめうしろにも進めるようになる</li>" +
      "<li>相手のコマを全部取るか、相手が動けなくなったら勝ち</li></ul>",
    setup: setup,
    apply: apply,
    view: view,
    actors: (s) => (s.over ? [] : [s.current]),
    isOver: (s) => s.over,
    render: render,
    cpuMove: cpuMove,
  };

  GAMES.push({
    id: "checkers",
    name: "チェッカー",
    players: "2",
    kind: ["盤"], // 一覧の分類（盤・サイコロ・カード・パズル・わいわい）
    description: "ななめに進んで、相手のコマをとびこえて取る。向こうに着いたらキング。チェスより覚えることが少ない。CP とも遊べる",
    howToPlay: "",
    online: true,
    start: function (area) {
      const token = {};
      area._ckToken = token;
      Table.start(area, def, function () {
        return area.dataset.game === "checkers" && area._ckToken === token;
      });
    },
  });
})();
