// games/backgammon.js - バックギャモン（5000年前からあると言われる、世界でいちばん古い遊びのひとつ）
//
// 2人で15こずつのコマを、サイコロの目だけ進めて、自分の陣地（ホーム）に集めてから盤の外へ出す。
// 先に15こ全部出した人の勝ち。
//   ・サイコロ2つの目を、1つずつ別のコマに使っても、同じコマに続けて使ってもいい
//   ・ゾロ目なら、その目を4回使える
//   ・相手のコマが2つ以上ある点には止まれない。1つだけなら「ヒット」して、そのコマをバーに送る
//   ・バーにコマがある人は、それを盤にもどすのが先
//   ・使える目は、できるだけ全部使わないといけない
//
// 進め方は table.js にまかせる（この端末で交代 / オンライン / CPU）。ここにはルールだけ書く。
// 盤: pts[0〜23]。プラスは席0（白）のコマの数、マイナスは席1（黒）のコマの数。
// 席0 は 23 → 0 の向きに進んで、0〜5 がホーム。席1 は 0 → 23 の向きで、18〜23 がホーム。

(function () {
  const FACES = ["", "⚀", "⚁", "⚂", "⚃", "⚄", "⚅"];

  function setup(names, first) {
    const pts = new Array(24).fill(0);
    pts[23] = 2;
    pts[12] = 5;
    pts[7] = 3;
    pts[5] = 5;
    pts[0] = -2;
    pts[11] = -5;
    pts[16] = -3;
    pts[18] = -5;
    return { names: names, pts: pts, bar: [0, 0], off: [0, 0], current: first, dice: [], rolled: [], last: [], log: [], over: false, winner: -1 };
  }

  const sign = (p) => (p === 0 ? 1 : -1);
  const own = (s, p, i) => s.pts[i] * sign(p) > 0;
  const countAt = (s, p, i) => Math.max(0, s.pts[i] * sign(p));

  function allHome(s, p) {
    if (s.bar[p]) return false;
    for (let i = 0; i < 24; i++) {
      const home = p === 0 ? i <= 5 : i >= 18;
      if (!home && own(s, p, i)) return false;
    }
    return true;
  }

  // 1つの目 d で動ける手: { from（-1 はバー）, to（-1 は外）, die }
  function steps(s, p, d) {
    const list = [];
    const canLand = (t) => s.pts[t] * sign(p) >= -1; // 相手が2つ以上でなければOK
    if (s.bar[p]) {
      const t = p === 0 ? 24 - d : d - 1;
      if (canLand(t)) list.push({ from: -1, to: t, die: d });
      return list;
    }
    const home = allHome(s, p);
    for (let f = 0; f < 24; f++) {
      if (!own(s, p, f)) continue;
      const t = p === 0 ? f - d : f + d;
      if (t >= 0 && t < 24) {
        if (canLand(t)) list.push({ from: f, to: t, die: d });
      } else if (home) {
        const exact = p === 0 ? t === -1 : t === 24;
        // 大きい目で出せるのは、それより遠いコマがないときだけ
        let farther = false;
        if (!exact) {
          for (let k = 0; k < 24; k++) {
            if (own(s, p, k) && (p === 0 ? k > f : k < f)) farther = true;
          }
        }
        if (exact || !farther) list.push({ from: f, to: -1, die: d });
      }
    }
    return list;
  }

  function clone(s) {
    return { pts: s.pts.slice(), bar: s.bar.slice(), off: s.off.slice() };
  }

  // 手を動かす（取ったら true）
  function doStep(s, p, m) {
    const sg = sign(p);
    if (m.from === -1) s.bar[p]--;
    else s.pts[m.from] -= sg;
    if (m.to === -1) {
      s.off[p]++;
      return false;
    }
    let hit = false;
    if (s.pts[m.to] === -sg) {
      s.pts[m.to] = 0;
      s.bar[1 - p]++;
      hit = true;
    }
    s.pts[m.to] += sg;
    return hit;
  }

  function without(dice, d) {
    const k = dice.indexOf(d);
    return dice.slice(0, k).concat(dice.slice(k + 1));
  }

  // 残りの目で、最大で何回動けるか
  function maxUse(s, p, dice) {
    if (!dice.length) return 0;
    let best = 0;
    for (const d of new Set(dice)) {
      for (const m of steps(s, p, d)) {
        const t = clone(s);
        doStep(t, p, m);
        best = Math.max(best, 1 + maxUse(t, p, without(dice, d)));
        if (best === dice.length) return best;
      }
    }
    return best;
  }

  // 今えらべる手（できるだけ多くの目を使う決まりも守る）
  function legalSteps(s, p) {
    const dice = s.dice;
    if (!dice.length) return [];
    const total = maxUse(s, p, dice);
    if (total === 0) return [];
    let list = [];
    for (const d of new Set(dice)) {
      for (const m of steps(s, p, d)) {
        const t = clone(s);
        doStep(t, p, m);
        if (1 + maxUse(t, p, without(dice, d)) === total) list.push(m);
      }
    }
    // 1回しか動けないときは、大きいほうの目を使えるなら大きいほうで
    if (total === 1 && dice.length === 2 && dice[0] !== dice[1]) {
      const big = Math.max(dice[0], dice[1]);
      if (list.some((m) => m.die === big)) list = list.filter((m) => m.die === big);
    }
    return list;
  }

  function endTurn(s) {
    s.dice = [];
    s.current = 1 - s.current;
  }

  function apply(s, a, seat) {
    if (s.over) return "もう終わったよ";
    if (seat !== s.current) return "今は " + s.names[s.current] + " の番だよ";
    if (a.type === "roll") {
      if (s.dice.length) return "コマを動かしてね";
      const d1 = 1 + Math.floor(Math.random() * 6);
      const d2 = 1 + Math.floor(Math.random() * 6);
      s.rolled = [d1, d2];
      s.rollId = (s.rollId || 0) + 1;
      s.rollBy = seat;
      s.dice = d1 === d2 ? [d1, d1, d1, d1] : [d1, d2];
      s.last = [];
      if (legalSteps(s, seat).length === 0) {
        s.log.push(s.names[seat] + " は " + d1 + "・" + d2 + "。動けるコマがない");
        endTurn(s);
      }
      return null;
    }
    if (a.type === "step") {
      const m = legalSteps(s, seat).find((x) => x.from === a.from && x.to === a.to);
      if (!m) return "そこへは動かせんよ";
      const hit = doStep(s, seat, m);
      s.dice = without(s.dice, m.die);
      s.last.push(m.to);
      if (hit) s.log.push(s.names[seat] + " がヒット！相手のコマをバーへ");
      if (s.off[seat] === 15) {
        s.over = true;
        s.winner = seat;
        s.log.push(s.names[seat] + " が15こ全部出した！");
        return null;
      }
      if (legalSteps(s, seat).length === 0) endTurn(s);
      return null;
    }
    return "その操作はできんよ";
  }

  function view(s) {
    return {
      names: s.names,
      pts: s.pts.slice(),
      bar: s.bar.slice(),
      off: s.off.slice(),
      current: s.current,
      dice: s.dice.slice(),
      rolled: s.rolled.slice(),
      rollId: s.rollId || 0,
      rollBy: s.rollBy === undefined ? s.current : s.rollBy,
      moves: s.over ? [] : legalSteps(s, s.current),
      last: s.last.slice(),
      log: s.log,
      over: s.over,
      winner: s.winner,
    };
  }

  // ---------- 画面 ----------

  function render(v, ctx) {
    const box = ctx.box;
    const ui = ctx.ui;
    const p = v.current;
    const myTurn = ctx.seat === p && !v.over;
    if (ui.key !== v.log.length + "-" + v.dice.join("") + "-" + p) {
      ui.key = v.log.length + "-" + v.dice.join("") + "-" + p;
      ui.from = v.bar[p] ? -1 : null; // バーにあれば、それしか動かせない
    }
    function redraw() {
      ctx.box.innerHTML = "";
      render(v, ctx);
    }
    // 自分（見ている人）を下・右から左へ進むように見せる
    const me = ctx.seat === 1 ? 1 : 0;
    const stoneCls = ["bg-white", "bg-black"];

    let text;
    if (v.over) text = "🎉 " + v.names[v.winner] + " の勝ち！";
    else if (!v.dice.length) text = v.names[p] + " の番：サイコロをふってね";
    else text = v.names[p] + "：のこりの目 " + v.dice.map((d) => FACES[d]).join(" ");
    box.appendChild(makeElement("p", "status", text));
    box.appendChild(makeElement("p", "tb-label", "⚪ " + v.names[0] + "（出した数 " + v.off[0] + "/15）　⚫ " + v.names[1] + "（出した数 " + v.off[1] + "/15）"));

    const sources = new Set(v.moves.map((m) => m.from));
    const targets = ui.from === null ? [] : v.moves.filter((m) => m.from === ui.from);

    function stack(count, cls) {
      const col = makeElement("div", "bg-stack");
      for (let k = 0; k < Math.min(count, 5); k++) col.appendChild(makeElement("span", "bg-stone " + cls));
      if (count > 5) col.appendChild(makeElement("span", "bg-more", "×" + count));
      return col;
    }

    function pointEl(i, top) {
      const n = v.pts[i];
      const who = n > 0 ? 0 : n < 0 ? 1 : -1;
      const pt = makeElement("button", "bg-point " + (top ? "bg-top" : "bg-bottom") + ((i % 2 === 0) === top ? " bg-a" : " bg-b"));
      if (who >= 0) pt.appendChild(stack(Math.abs(n), stoneCls[who]));
      if (v.last.indexOf(i) >= 0) pt.classList.add("bg-last");
      const target = targets.find((m) => m.to === i);
      if (myTurn && target) {
        pt.classList.add("bg-can");
        pt.addEventListener("click", () => ctx.act({ type: "step", from: target.from, to: i }));
      } else if (myTurn && sources.has(i)) {
        pt.classList.add(ui.from === i ? "bg-sel" : "bg-pick");
        pt.addEventListener("click", function () {
          ui.from = ui.from === i ? null : i;
          redraw();
        });
      } else pt.disabled = true;
      return pt;
    }

    // 上の段と下の段。me=0 のとき 下: 11→0（右へ行くほどホーム）、上: 12→23
    const order = me === 0 ? { bottom: [11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0], top: [12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23] } : { bottom: [12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23], top: [11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0] };
    const board = makeElement("div", "bg-board");
    ["top", "bottom"].forEach(function (side) {
      const row = makeElement("div", "bg-row bg-row-" + side);
      order[side].forEach(function (i, k) {
        if (k === 6) {
          // まん中のバー
          const owner = side === "top" ? 1 - me : me;
          const bar = makeElement("button", "bg-bar");
          if (v.bar[owner]) bar.appendChild(stack(v.bar[owner], stoneCls[owner]));
          if (myTurn && owner === p && sources.has(-1)) {
            bar.classList.add(ui.from === -1 ? "bg-sel" : "bg-pick");
            bar.addEventListener("click", function () {
              ui.from = -1;
              redraw();
            });
          } else bar.disabled = true;
          row.appendChild(bar);
        }
        row.appendChild(pointEl(i, side === "top"));
      });
      // 出したコマ置き場
      const owner = side === "top" ? 1 - me : me;
      const tray = makeElement("button", "bg-off");
      tray.appendChild(makeElement("span", "bg-off-count", String(v.off[owner])));
      const offMove = targets.find((m) => m.to === -1);
      if (myTurn && owner === p && offMove) {
        tray.classList.add("bg-can");
        tray.addEventListener("click", () => ctx.act({ type: "step", from: offMove.from, to: -1 }));
      } else tray.disabled = true;
      row.appendChild(tray);
      board.appendChild(row);
    });
    box.appendChild(board);

    const row = makeElement("div", "bg-dice-row");
    // 3Dサイコロ（白の人は白、黒の人は黒のサイコロ）。使いおわった目はうすくする
    const dark = v.rollBy === 1;
    const dice = Dice3D.row(v.rolled.length ? v.rolled : [0, 0], "backgammon", v.rollId, dark ? { color: "#2f2a26", pip: "#f4efe6" } : {});
    if (v.rolled.length === 2 && v.rolled[0] !== v.rolled[1]) {
      v.rolled.forEach(function (d, i) {
        if (v.dice.indexOf(d) < 0) dice.children[i].classList.add("d3-used");
      });
    }
    row.appendChild(dice);
    if (myTurn && !v.dice.length) {
      const b = makeElement("button", "big-button", "🎲 サイコロをふる");
      b.addEventListener("click", () => ctx.act({ type: "roll" }));
      row.appendChild(b);
    } else if (myTurn) {
      row.appendChild(makeElement("span", "mode-note", ui.from === null ? "光っとるコマをタップ" : "行き先をタップ"));
    }
    box.appendChild(row);
    box.appendChild(Table.logBox(v.log, 3));
  }

  // ---------- CPU ----------

  // 動かし方を全部ならべる（最後の形が同じものはまとめる）
  function allSequences(s, p) {
    const out = new Map();
    function walk(t, dice, seq) {
      const ss = { pts: t.pts, bar: t.bar, off: t.off, dice: dice };
      const list = legalSteps(ss, p);
      if (!list.length) {
        const key = t.pts.join(",") + "|" + t.bar.join(",") + "|" + t.off.join(",");
        if (!out.has(key)) out.set(key, { seq: seq, t: t });
        return;
      }
      for (const m of list) {
        const u = clone(t);
        doStep(u, p, m);
        walk(u, without(dice, m.die), seq.concat([m]));
      }
    }
    walk(clone(s), s.dice.slice(), []);
    return Array.from(out.values());
  }

  function pips(t, p) {
    let n = t.bar[p] * 25;
    for (let i = 0; i < 24; i++) {
      const c = Math.max(0, t.pts[i] * sign(p));
      n += c * (p === 0 ? i + 1 : 24 - i);
    }
    return n;
  }

  function evaluate(t, p) {
    let score = (pips(t, 1 - p) - pips(t, p)) * 1.0;
    score += t.off[p] * 6 + t.bar[1 - p] * 12 - t.bar[p] * 12;
    for (let i = 0; i < 24; i++) {
      const c = t.pts[i] * sign(p);
      const home = p === 0 ? i <= 5 : i >= 18;
      if (c === 1) score -= 6; // ひとりぼっちのコマはヒットされやすい
      if (c >= 2) score += home ? 5 : 3; // 2つ以上で「ブロック」
    }
    return score;
  }

  function cpuMove(s, seat) {
    if (!s.dice.length) return { type: "roll" };
    // 1歩ずつ動くので、いちばんよい並びの最初の1歩を返す
    let best = null;
    let bestScore = -Infinity;
    allSequences(s, seat).forEach(function (x) {
      const sc = evaluate(x.t, seat) + Math.random() * 0.5;
      if (sc > bestScore) {
        bestScore = sc;
        best = x.seq[0];
      }
    });
    return { type: "step", from: best.from, to: best.to };
  }

  const def = {
    name: "バックギャモン",
    min: 2,
    max: 2,
    hidden: false,
    cpu: true,
    cpuDelay: 700,
    rules:
      "<p>⚪ と ⚫ が15こずつ。自分のコマを、サイコロの目の数だけ進めて、全部を自分のホーム（下の段の右がわ6つ）に集め、そこから盤の外へ出す。先に15こ全部出した人の勝ち。</p>" +
      "<ul><li>サイコロ2つの目は、別々のコマに使っても、1つのコマに続けて使ってもいい。ゾロ目なら4回</li>" +
      "<li>相手のコマが<b>2つ以上</b>ある点には止まれない。<b>1つだけ</b>なら止まって「ヒット」、そのコマはまん中のバーへ</li>" +
      "<li>バーにコマがある人は、相手のホームから入れなおすのが先</li><li>使える目は、できるだけ全部使う決まり</li></ul>" +
      "<p>動かし方: 光っとるコマ（点）をタップ → 光った行き先をタップ。外へ出すときは右はしの置き場をタップ。</p>",
    setup: setup,
    apply: apply,
    view: view,
    actors: (s) => (s.over ? [] : [s.current]),
    isOver: (s) => s.over,
    render: render,
    cpuMove: cpuMove,
  };

  GAMES.push({
    id: "backgammon",
    name: "バックギャモン",
    players: "2",
    kind: ["盤", "サイコロ"], // 一覧の分類（盤・サイコロ・カード・パズル・わいわい）
    description: "サイコロでコマを進めて、先に全部ゴールから出したら勝ち。ヒットでかけひき。世界最古級の遊び。CP とも遊べる",
    howToPlay: "",
    online: true,
    start: function (area) {
      const token = {};
      area._bgToken = token;
      Table.start(area, def, function () {
        return area.dataset.game === "backgammon" && area._bgToken === token;
      });
    },
  });
})();
