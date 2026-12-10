// games/domino.js - ドミノ（世界中で遊ばれている牌の遊び）
//
// 0〜6 の目が2つずつ書かれた牌が28枚。同じ目どうしをつなげて、1列に並べていく。
// 自分の番に、列の左はしか右はしの目と同じ目の牌を出す。出せなければ山から引く（山がなければパス）。
// 先に手の牌を全部出した人が、みんなの残りの目の合計をもらう。
// だれも出せなくなったら（ブロック）、残りの目がいちばん少ない人の勝ち。
//
// 進め方は table.js にまかせる（この端末で交代 / オンライン / CPU）。ここにはルールだけ書く。
// 牌 id = a × 7 + b（a ≦ b）。列は [{ a, b }]（左から右へ、となりどうしの目が合う向き）。

(function () {
  const pips = (id) => [Math.floor(id / 7), id % 7];
  const sum = (id) => pips(id)[0] + pips(id)[1];
  const DOTS = [[], [4], [0, 8], [0, 4, 8], [0, 2, 6, 8], [0, 2, 4, 6, 8], [0, 2, 3, 5, 6, 8]];

  function shuffle(list) {
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  }

  function setup(names, first, opts) {
    const s = {
      names: names,
      target: opts && opts.target !== undefined ? opts.target : 50,
      scores: names.map(() => 0),
      starter: first,
      round: 0,
      log: [],
      over: false,
      winner: -1,
    };
    newRound(s);
    return s;
  }

  function newRound(s) {
    const all = [];
    for (let a = 0; a <= 6; a++) for (let b = a; b <= 6; b++) all.push(a * 7 + b);
    shuffle(all);
    const n = s.names.length;
    const per = n === 2 ? 7 : n === 3 ? 7 : 6;
    s.hands = s.names.map((_, i) => all.slice(i * per, (i + 1) * per).sort((x, y) => x - y));
    s.bone = all.slice(n * per);
    s.chain = [];
    s.current = s.starter;
    s.passes = 0;
    s.phase = "play";
    s.result = null;
    s.lastAt = -1;
    s.lastSide = "";
    s.round++;
    s.log.push("── " + s.round + "回目（" + s.names[s.starter] + " から）──");
  }

  const ends = (s) => (s.chain.length ? [s.chain[0].a, s.chain[s.chain.length - 1].b] : null);

  // その牌をどちらにつなげるか（"L" / "R"）のリスト
  function sides(s, id) {
    const e = ends(s);
    if (!e) return ["R"];
    const [x, y] = pips(id);
    const list = [];
    if (x === e[0] || y === e[0]) list.push("L");
    if (x === e[1] || y === e[1]) list.push("R");
    return list;
  }
  const playable = (s, p) => s.hands[p].filter((id) => sides(s, id).length > 0);

  function place(s, id, side) {
    const [x, y] = pips(id);
    if (!s.chain.length) {
      s.chain.push({ a: x, b: y, id: id });
      return;
    }
    const e = ends(s);
    if (side === "L") s.chain.unshift(y === e[0] ? { a: x, b: y, id: id } : { a: y, b: x, id: id });
    else s.chain.push(x === e[1] ? { a: x, b: y, id: id } : { a: y, b: x, id: id });
  }

  const handSum = (s, i) => s.hands[i].reduce((a, id) => a + sum(id), 0);

  function endRound(s, w, blocked) {
    let gain = 0;
    s.names.forEach((_, i) => {
      if (i !== w) gain += handSum(s, i);
    });
    if (blocked) gain -= handSum(s, w);
    gain = Math.max(0, gain);
    s.scores[w] += gain;
    s.result = { winner: w, gain: gain, blocked: blocked, sums: s.names.map((_, i) => handSum(s, i)) };
    s.log.push((blocked ? "ブロック！ " : "") + s.names[w] + " の勝ち +" + gain + "点");
    s.phase = "result";
    s.starter = (s.starter + 1) % s.names.length;
    if (!s.target || s.scores[w] >= s.target) {
      s.over = true;
      const top = Math.max.apply(null, s.scores);
      const tops = s.scores.map((x, i) => i).filter((i) => s.scores[i] === top);
      s.winner = tops.length === 1 ? tops[0] : -1;
    }
  }

  function next(s) {
    s.current = (s.current + 1) % s.names.length;
  }

  function apply(s, a, seat) {
    if (s.over) return "もう終わったよ";
    if (s.phase === "result") {
      if (a.type !== "next") return "次へボタンを押してね";
      newRound(s);
      return null;
    }
    if (seat !== s.current) return "今は " + s.names[s.current] + " の番だよ";
    const p = seat;
    if (a.type === "play") {
      if (s.hands[p].indexOf(a.id) < 0) return "その牌は持っとらんよ";
      const ok = sides(s, a.id);
      if (!ok.length) return "その牌はつながらんよ";
      const side = ok.indexOf(a.side) >= 0 ? a.side : ok[0];
      place(s, a.id, side);
      s.hands[p] = s.hands[p].filter((x) => x !== a.id);
      s.passes = 0;
      s.lastAt = s.log.length + 1;
      s.lastSide = side;
      const [x, y] = pips(a.id);
      s.log.push(s.names[p] + " が [" + x + "|" + y + "] を出した");
      if (!s.hands[p].length) {
        endRound(s, p, false);
        return null;
      }
      next(s);
      return null;
    }
    if (a.type === "draw") {
      if (playable(s, p).length) return "出せる牌があるよ";
      if (!s.bone.length) return "山はもうないよ。パスしてね";
      s.hands[p].push(s.bone.pop());
      s.hands[p].sort((x, y) => x - y);
      s.log.push(s.names[p] + " が山から1枚引いた");
      return null;
    }
    if (a.type === "pass") {
      if (playable(s, p).length) return "出せる牌があるよ";
      if (s.bone.length) return "まず山から引いてね";
      s.passes++;
      s.log.push(s.names[p] + "：パス");
      if (s.passes >= s.names.length) {
        // ブロック：残りの目がいちばん少ない人の勝ち（同じなら先に近い人）
        let w = 0;
        s.names.forEach((_, i) => {
          if (handSum(s, i) < handSum(s, w)) w = i;
        });
        endRound(s, w, true);
        return null;
      }
      next(s);
      return null;
    }
    return "その操作はできんよ";
  }

  function view(s, seat) {
    const show = s.phase === "result" || s.over;
    return {
      names: s.names,
      seat: seat,
      hands: s.hands.map((h, i) => (i === seat || show ? h.slice() : null)),
      counts: s.hands.map((h) => h.length),
      bone: s.bone.length,
      chain: s.chain.map((t) => Object.assign({}, t)),
      ends: ends(s),
      current: s.current,
      phase: s.phase,
      scores: s.scores.slice(),
      target: s.target,
      round: s.round,
      result: s.result,
      lastAt: s.lastAt,
      lastSide: s.lastSide,
      log: s.log,
      over: s.over,
      winner: s.winner,
      canPlay: seat >= 0 && s.phase === "play" ? playable(s, seat) : [],
      sidesOf: seat >= 0 && s.phase === "play" ? s.hands[seat].reduce((o, id) => ((o[id] = sides(s, id)), o), {}) : {},
    };
  }

  // ---------- 画面 ----------

  function half(n) {
    const h = makeElement("span", "dm-half");
    for (let k = 0; k < 9; k++) h.appendChild(makeElement("span", DOTS[n].indexOf(k) >= 0 ? "dm-dot" : "dm-nodot"));
    return h;
  }

  function tile(a, b, o) {
    o = o || {};
    const t = makeElement(o.onClick ? "button" : "span", "dm-tile " + (o.vertical ? "dm-v" : "dm-h") + (a === b ? " dm-double" : ""));
    t.appendChild(half(a));
    t.appendChild(makeElement("span", "dm-line"));
    t.appendChild(half(b));
    if (o.glow) t.classList.add("dm-glow");
    if (o.sel) t.classList.add("dm-sel");
    if (o.dim) t.classList.add("dm-dim");
    if (o.isNew) t.classList.add("dm-new");
    if (o.end) t.classList.add("dm-end");
    if (o.onClick) t.addEventListener("click", o.onClick);
    return t;
  }

  function render(v, ctx) {
    const box = ctx.box;
    const ui = ctx.ui;
    const me = v.seat;
    const myTurn = me >= 0 && me === v.current && v.phase === "play" && !v.over;
    if (ui.key !== v.log.length) {
      ui.key = v.log.length;
      ui.sel = null;
    }
    function redraw() {
      ctx.box.innerHTML = "";
      render(v, ctx);
    }
    const fresh = v.lastAt === v.log.length;

    let text;
    if (v.over) text = v.winner >= 0 ? "🎉 " + v.names[v.winner] + " の優勝！" : "引き分け！";
    else if (v.phase === "result") text = (v.result.blocked ? "ブロック！ " : "") + v.names[v.result.winner] + " の勝ち（+" + v.result.gain + "点）";
    else if (myTurn) text = v.canPlay.length ? "あなたの番：光っとる牌を出してね" : v.bone ? "出せる牌がない…山から引いてね" : "出せる牌がない…パスしてね";
    else text = v.names[v.current] + " の番";
    box.appendChild(makeElement("p", "status", text));
    box.appendChild(makeElement("p", "tb-label", v.round + "回目" + (v.target ? "　" + v.target + "点で優勝" : "") + "　山 " + v.bone + "枚"));

    // みんな
    const seats = makeElement("div", "dm-seats");
    v.names.forEach(function (n, i) {
      const st = makeElement("div", "dm-seat" + (i === v.current && v.phase === "play" ? " dm-now" : "") + (i === me ? " dm-me" : "") + (v.result && v.result.winner === i ? " dm-win" : ""));
      st.appendChild(makeElement("span", "dm-name", (i === v.current && v.phase === "play" ? "▶ " : "") + n));
      st.appendChild(makeElement("span", "dm-score", v.scores[i] + "点"));
      if (v.hands[i] && i !== me) {
        const row = makeElement("div", "dm-mini-row");
        v.hands[i].forEach((id) => row.appendChild(tile(pips(id)[0], pips(id)[1], { vertical: true })));
        st.appendChild(row);
      } else if (i !== me) {
        const row = makeElement("div", "dm-backs");
        for (let k = 0; k < v.counts[i]; k++) row.appendChild(makeElement("span", "dm-back"));
        st.appendChild(row);
      }
      if (v.result) st.appendChild(makeElement("span", "dm-left", "のこり " + v.result.sums[i]));
      seats.appendChild(st);
    });
    box.appendChild(seats);

    // 列
    const sel = ui.sel;
    const selSides = sel !== null ? v.sidesOf[sel] || [] : [];
    const table = makeElement("div", "dm-table");
    if (!v.chain.length) table.appendChild(makeElement("p", "dm-empty", myTurn ? "好きな牌を1枚出してはじめよう" : "まだ牌はないよ"));
    const line = makeElement("div", "dm-chain");
    if (myTurn && selSides.indexOf("L") >= 0 && v.chain.length) {
      const b = makeElement("button", "dm-drop", "◀ ここ");
      b.addEventListener("click", () => ctx.act({ type: "play", id: sel, side: "L" }));
      line.appendChild(b);
    }
    v.chain.forEach(function (t, k) {
      const isNew = fresh && ((v.lastSide === "L" && k === 0) || (v.lastSide === "R" && k === v.chain.length - 1));
      line.appendChild(tile(t.a, t.b, { vertical: t.a === t.b, isNew: isNew, end: k === 0 || k === v.chain.length - 1 }));
    });
    if (myTurn && selSides.indexOf("R") >= 0 && v.chain.length) {
      const b = makeElement("button", "dm-drop", "ここ ▶");
      b.addEventListener("click", () => ctx.act({ type: "play", id: sel, side: "R" }));
      line.appendChild(b);
    }
    table.appendChild(line);
    if (v.ends) table.appendChild(makeElement("p", "dm-ends", "はしの目：左 " + v.ends[0] + "　右 " + v.ends[1]));
    box.appendChild(table);

    // 自分の手
    if (me >= 0 && v.hands[me]) {
      const mine = makeElement("div", "dm-hand");
      v.hands[me].forEach(function (id) {
        const can = v.canPlay.indexOf(id) >= 0;
        const o = { vertical: true, glow: myTurn && can && sel !== id, sel: sel === id, dim: myTurn && !can };
        if (myTurn && can) {
          o.onClick = function () {
            const sd = v.sidesOf[id];
            const e = v.ends;
            // つなげる場所が1つだけ（か、両はしが同じ目）なら、すぐ出す
            if (!v.chain.length || sd.length === 1 || (e && e[0] === e[1])) {
              ctx.act({ type: "play", id: id, side: sd[0] });
              return;
            }
            ui.sel = ui.sel === id ? null : id;
            redraw();
          };
        }
        mine.appendChild(tile(pips(id)[0], pips(id)[1], o));
      });
      box.appendChild(makeElement("p", "tb-label", "あなたの牌（目の合計 " + v.hands[me].reduce((a, id) => a + sum(id), 0) + "）"));
      box.appendChild(mine);
      if (myTurn && sel !== null) box.appendChild(makeElement("p", "mode-note", "左と右、どっちにつなぐ？「ここ」をタップ"));
    }

    // ボタン
    if (myTurn && !v.canPlay.length) {
      const row = makeElement("div", "mode-select");
      const b = makeElement("button", "big-button", v.bone ? "🀫 山から引く" : "パス");
      b.addEventListener("click", () => ctx.act({ type: v.bone ? "draw" : "pass" }));
      row.appendChild(b);
      box.appendChild(row);
    }
    if (v.phase === "result" && !v.over) {
      const row = makeElement("div", "mode-select");
      const b = makeElement("button", "big-button", "次の回へ");
      b.addEventListener("click", () => ctx.act({ type: "next", as: v.current }));
      row.appendChild(b);
      box.appendChild(row);
    }
    box.appendChild(Table.logBox(v.log, 3));
  }

  // ---------- CPU ----------

  function cpuMove(s, seat, level) {
    if (s.phase === "result") return { type: "next" };
    const p = seat;
    const list = playable(s, p);
    if (!list.length) return s.bone.length ? { type: "draw" } : { type: "pass" };
    // やさしい: 出せる牌から、てきとうに選ぶ
    if (level === "easy") {
      const id = list[Math.floor(Math.random() * list.length)];
      const sd = sides(s, id);
      return { type: "play", id: id, side: sd[Math.floor(Math.random() * sd.length)] };
    }
    // 大きい目から出す。のこった手の目とつながるはしを作れるとよい
    let best = null;
    let bestScore = -Infinity;
    list.forEach(function (id) {
      sides(s, id).forEach(function (side) {
        const t = { chain: s.chain.map((c) => Object.assign({}, c)) };
        place(t, id, side);
        const e = ends(t);
        const rest = s.hands[p].filter((x) => x !== id);
        let sc = sum(id) * 2 + (pips(id)[0] === pips(id)[1] ? 4 : 0);
        sc += rest.filter((x) => pips(x).some((n) => n === e[0] || n === e[1])).length * 3;
        sc += Math.random();
        if (sc > bestScore) {
          bestScore = sc;
          best = { type: "play", id: id, side: side };
        }
      });
    });
    return best;
  }

  const def = {
    name: "ドミノ",
    min: 2,
    max: 4,
    hidden: true,
    cpu: true,
    cpuLevels: true, // CPU の強さを選べる
    cpuDelay: 900,
    options: [
      {
        key: "target",
        label: "優勝の点数",
        choices: [
          { label: "50点", value: 50 },
          { label: "100点", value: 100 },
          { label: "1回だけ", value: 0 },
        ],
      },
    ],
    rules:
      "<p>牌は28枚。どれも 0〜6 の目が2つ書いてある。2〜3人なら7枚、4人なら6枚ずつ配って、のこりは山。</p>" +
      "<p>自分の番に、列の<b>左はしか右はしの目と同じ目</b>がある牌を1枚つなげる。出せる牌がなければ山から1枚ずつ引く。山もなければパス。</p>" +
      "<p>先に手の牌を全部出した人が、<b>ほかの人の残りの目の合計</b>を点数にもらう。みんな出せなくなったら（ブロック）、残りの目がいちばん少ない人の勝ち。</p>" +
      "<p>決めた点数に先にとどいた人が優勝！大きい目の牌は早めに出すのがコツ。</p>",
    setup: setup,
    apply: apply,
    view: view,
    actors: (s) => (s.over || s.phase === "result" ? [] : [s.current]),
    isOver: (s) => s.over,
    publicPhase: (s) => s.phase === "result",
    render: render,
    cpuMove: cpuMove,
  };

  GAMES.push({
    id: "domino",
    name: "ドミノ",
    players: "2〜4",
    kind: ["カード"], // 一覧の分類（盤・サイコロ・カード・パズル・わいわい）
    description: "同じ目の牌をつなげて、先に手の牌をなくした人の勝ち。世界中で遊ばれとる牌の遊び。CP とも遊べる",
    howToPlay: "",
    online: true,
    start: function (area) {
      const token = {};
      area._dmToken = token;
      Table.start(area, def, function () {
        return area.dataset.game === "domino" && area._dmToken === token;
      });
    },
  });
})();
