// games/sukima-puzzle.js - すきまパズル（このアプリのオリジナルの名前）
//
// 出てきた形（すきま）を、手元のブロックでぴったり埋める早解きパズル。
// 全部で9ラウンド。みんなが同じ時間に、自分の問題を解く（オンラインなら同時、この端末なら交代で1人ずつ）。
// 制限時間の中で、早くできた順に宝石がもらえる。
//   1番: 青い宝石 ＋ 袋から1つ　2番: 茶色の宝石 ＋ 袋から1つ　3〜4番: 袋から1つ　できんかった人: なし
// 宝石の点: 赤4・青3・緑2・茶1。9ラウンドのあと、宝石の点がいちばん多い人の勝ち（同じなら、かかった時間の合計が少ない人）。
//
// 進め方は table.js にまかせる（この端末で交代 / オンライン）。ここにはルールだけ書く。

(function () {
  const COLORS = ["#e0524f", "#3a7bd5", "#3a9a5b", "#8a55c4", "#e08a2e"];
  const GRID = 7; // 問題を置く場所の大きさ（7×7）
  const ROUNDS = 9;
  const GEMS = { red: { icon: "🔴", pts: 4, name: "赤" }, blue: { icon: "🔷", pts: 3, name: "青" }, green: { icon: "🟢", pts: 2, name: "緑" }, brown: { icon: "🟤", pts: 1, name: "茶" } };

  // 使うブロック（3〜5マス）
  const SHAPES = [
    [[0, 0], [0, 1], [0, 2]],
    [[0, 0], [1, 0], [1, 1]],
    [[0, 0], [0, 1], [0, 2], [0, 3]],
    [[0, 0], [0, 1], [1, 0], [1, 1]],
    [[0, 0], [0, 1], [0, 2], [1, 1]],
    [[0, 0], [1, 0], [2, 0], [2, 1]],
    [[0, 1], [0, 2], [1, 0], [1, 1]],
    [[0, 0], [0, 1], [1, 0], [1, 1], [2, 0]],
    [[0, 0], [1, 0], [2, 0], [3, 0], [3, 1]],
    [[0, 0], [0, 1], [0, 2], [1, 1], [2, 1]],
    [[0, 0], [0, 2], [1, 0], [1, 1], [1, 2]],
    [[0, 1], [1, 0], [1, 1], [1, 2], [2, 1]],
  ];

  function normalize(cells) {
    const minR = Math.min(...cells.map(function (c) { return c[0]; }));
    const minC = Math.min(...cells.map(function (c) { return c[1]; }));
    return cells.map(function (c) { return [c[0] - minR, c[1] - minC]; });
  }
  function rotate(cells) {
    return normalize(cells.map(function (c) { return [c[1], -c[0]]; }));
  }
  function flip(cells) {
    return normalize(cells.map(function (c) { return [c[0], -c[1]]; }));
  }
  function randomInt(n) {
    return Math.floor(Math.random() * n);
  }
  function randomTransform(shape) {
    let s = normalize(shape);
    for (let i = randomInt(4); i > 0; i--) s = rotate(s);
    if (Math.random() < 0.5) s = flip(s);
    return s;
  }
  function k(r, c) {
    return r + "," + c;
  }

  // ---------- 問題を作る ----------
  // ブロックを実際にくっつけて並べて、その形を「すきま」にする。だから必ず解ける。

  function tryMakePuzzle(count) {
    const pieces = [];
    for (let i = 0; i < count; i++) pieces.push(SHAPES[randomInt(SHAPES.length)]);
    const filled = new Set();
    for (const piece of pieces) {
      let placed = false;
      for (let attempt = 0; attempt < 200 && !placed; attempt++) {
        const shape = randomTransform(piece);
        const r0 = randomInt(GRID);
        const c0 = randomInt(GRID);
        const cells = shape.map(function (c) { return [r0 + c[0], c0 + c[1]]; });
        const inside = cells.every(function (c) {
          return c[0] < GRID && c[1] < GRID && !filled.has(k(c[0], c[1]));
        });
        // 2個目からは、すでにある形にくっついていること
        const touching = filled.size === 0 || cells.some(function (c) {
          return [[1, 0], [-1, 0], [0, 1], [0, -1]].some(function (d) {
            return filled.has(k(c[0] + d[0], c[1] + d[1]));
          });
        });
        if (inside && touching) {
          cells.forEach(function (c) { filled.add(k(c[0], c[1])); });
          placed = true;
        }
      }
      if (!placed) return null;
    }
    return { pieces: pieces, region: filled };
  }

  // まとまった形のほうが遊びやすいので、何回か作って「はみ出しが少ない」ものを選ぶ
  function makePuzzle(count) {
    let best = null;
    let bestArea = Infinity;
    for (let i = 0; i < 40; i++) {
      const p = tryMakePuzzle(count);
      if (p === null) continue;
      const cells = [...p.region].map(function (s) { return s.split(",").map(Number); });
      const h = Math.max(...cells.map(function (c) { return c[0]; })) - Math.min(...cells.map(function (c) { return c[0]; })) + 1;
      const w = Math.max(...cells.map(function (c) { return c[1]; })) - Math.min(...cells.map(function (c) { return c[1]; })) + 1;
      if (h * w < bestArea) {
        bestArea = h * w;
        best = p;
      }
    }
    // 真ん中に寄せる
    const cells = [...best.region].map(function (s) { return s.split(",").map(Number); });
    const minR = Math.min(...cells.map(function (c) { return c[0]; }));
    const maxR = Math.max(...cells.map(function (c) { return c[0]; }));
    const minC = Math.min(...cells.map(function (c) { return c[1]; }));
    const maxC = Math.max(...cells.map(function (c) { return c[1]; }));
    const dr = Math.floor((GRID - (maxR - minR + 1)) / 2) - minR;
    const dc = Math.floor((GRID - (maxC - minC + 1)) / 2) - minC;
    const region = new Set(cells.map(function (c) { return k(c[0] + dr, c[1] + dc); }));
    // 手元のブロックは向きをばらばらにして渡す
    return { region: region, pieces: best.pieces.map(randomTransform) };
  }

  // ---------- 状態 ----------

  function setup(names, first, opts) {
    const bag = [];
    ["red", "blue", "green", "brown"].forEach((g) => {
      for (let i = 0; i < 10; i++) bag.push(g);
    });
    const s = {
      names: names,
      count: (opts && opts.count) || 3,
      limit: (opts && opts.limit) || 60,
      round: 0,
      bag: shuffle(bag),
      gems: names.map(() => ({ red: 0, blue: 0, green: 0, brown: 0 })),
      time: names.map(() => 0),
      log: [],
      over: false,
      winner: -1,
    };
    newRound(s);
    return s;
  }

  function shuffle(list) {
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  }

  function newRound(s) {
    s.round++;
    s.phase = "solve";
    s.puzzles = s.names.map(() => {
      const p = makePuzzle(s.count);
      return { region: Array.from(p.region), pieces: p.pieces };
    });
    s.done = s.names.map(() => null); // 解けた秒数 / false（できんかった）/ null（まだ）
    s.got = s.names.map(() => []);
    s.order = [];
  }

  const points = (g) => Object.keys(GEMS).reduce((a, k) => a + g[k] * GEMS[k].pts, 0);
  const keyOf = (cells) => normalize(cells).map((c) => c[0] + "," + c[1]).sort().join(";");

  // 回したり裏返したりして、同じ形か
  function sameShape(a, b) {
    const target = keyOf(b);
    let x = normalize(a);
    for (let f = 0; f < 2; f++) {
      for (let r = 0; r < 4; r++) {
        if (keyOf(x) === target) return true;
        x = rotate(x);
      }
      x = flip(x);
    }
    return false;
  }

  // 置き方が正しいか（すきまをぴったり、重ならずに埋めとるか）
  function check(puzzle, placed) {
    if (!Array.isArray(placed) || placed.length !== puzzle.pieces.length) return false;
    const region = new Set(puzzle.region);
    const used = new Set();
    for (let i = 0; i < placed.length; i++) {
      const cells = placed[i];
      if (!Array.isArray(cells) || !sameShape(cells, puzzle.pieces[i])) return false;
      for (const c of cells) {
        const key = k(c[0], c[1]);
        if (!region.has(key) || used.has(key)) return false;
        used.add(key);
      }
    }
    return used.size === region.size;
  }

  function finishRound(s) {
    const n = s.names.length;
    s.order = s.names.map((_, i) => i).filter((i) => s.done[i] !== false).sort((a, b) => s.done[a] - s.done[b]);
    s.order.forEach(function (i, rank) {
      if (rank === 0) s.got[i].push("blue");
      if (rank === 1) s.got[i].push("brown");
      if (s.bag.length) s.got[i].push(s.bag.pop());
      s.got[i].forEach((g) => s.gems[i][g]++);
    });
    s.names.forEach((_, i) => (s.time[i] += s.done[i] === false ? s.limit : s.done[i]));
    s.log.push(s.round + "ラウンド: " + (s.order.length ? s.order.map((i, r) => r + 1 + "番 " + s.names[i]).join("、") : "だれもできんかった"));
    s.phase = "result";
    if (s.round >= ROUNDS) {
      s.over = true;
      let best = 0;
      for (let i = 1; i < n; i++) {
        const a = points(s.gems[i]);
        const b = points(s.gems[best]);
        if (a > b || (a === b && s.time[i] < s.time[best])) best = i;
      }
      s.winner = best;
    }
  }

  function apply(s, a, seat) {
    if (s.over) return "もう終わったよ";
    if (s.phase === "result") {
      if (a.type !== "next") return "次へボタンを押してね";
      newRound(s);
      return null;
    }
    if (s.done[seat] !== null) return "もう終わっとるよ。みんなを待ってね";
    if (a.type === "solve") {
      if (!check(s.puzzles[seat], a.placed)) return "まだぴったり埋まっとらんよ";
      const sec = Math.max(0, Math.min(s.limit, Number(a.seconds) || 0));
      s.done[seat] = Math.round(sec * 10) / 10;
    } else if (a.type === "fail") {
      s.done[seat] = false;
    } else return "その操作はできんよ";
    if (s.done.every((d) => d !== null)) finishRound(s);
    return null;
  }

  function view(s, seat) {
    const show = s.phase === "result" || s.over;
    return {
      names: s.names,
      seat: seat,
      round: s.round,
      rounds: ROUNDS,
      limit: s.limit,
      phase: s.phase,
      puzzle: seat >= 0 ? { region: s.puzzles[seat].region.slice(), pieces: s.puzzles[seat].pieces.map((p) => p.map((c) => c.slice())) } : null,
      done: s.done.map((d, i) => (show || i === seat ? d : d === null ? null : true)),
      got: s.got.map((g) => g.slice()),
      order: s.order.slice(),
      gems: s.gems.map((g) => Object.assign({}, g)),
      points: s.gems.map(points),
      track: ROUNDS - s.round + (s.phase === "result" || s.over ? 0 : 1),
      log: s.log,
      over: s.over,
      winner: s.winner,
    };
  }

  // ---------- 画面 ----------

  let active = null; // キーボード（R / F）で回すための、今解いている画面

  function anchor(shape) {
    const maxR = Math.max(...shape.map((c) => c[0]));
    const maxC = Math.max(...shape.map((c) => c[1]));
    return [Math.floor(maxR / 2), Math.floor(maxC / 2)];
  }

  function makeMini(shape, color) {
    const maxR = Math.max(...shape.map((c) => c[0])) + 1;
    const maxC = Math.max(...shape.map((c) => c[1])) + 1;
    const mini = makeElement("div", "kado-mini");
    mini.style.gridTemplateColumns = "repeat(" + maxC + ", 1fr)";
    mini.style.width = maxC * 18 + "px";
    const set = new Set(shape.map((c) => k(c[0], c[1])));
    for (let r = 0; r < maxR; r++) {
      for (let c = 0; c < maxC; c++) {
        const cell = makeElement("div", "kado-mini-cell");
        if (set.has(k(r, c))) cell.style.background = color;
        mini.appendChild(cell);
      }
    }
    return mini;
  }

  function gemLine(g) {
    return Object.keys(GEMS)
      .filter((x) => g[x])
      .map((x) => GEMS[x].icon + "×" + g[x])
      .join(" ");
  }

  function scoreTable(v) {
    const box = makeElement("div", "sukima-scores");
    v.names.forEach(function (n, i) {
      const row = makeElement("div", "sukima-score" + (i === v.seat ? " me" : ""));
      let st = "";
      if (v.phase === "solve") st = v.done[i] === null ? "とき中…" : v.done[i] === false ? "時間切れ" : "できた！";
      else st = v.done[i] === false ? "できんかった" : v.done[i] + " 秒";
      row.appendChild(makeElement("span", "sukima-score-name", n));
      row.appendChild(makeElement("span", "sukima-score-st", st));
      if (v.phase !== "solve" && v.got[i].length) row.appendChild(makeElement("span", "sukima-score-got", "+" + v.got[i].map((x) => GEMS[x].icon).join("")));
      row.appendChild(makeElement("span", "sukima-score-gems", (gemLine(v.gems[i]) || "宝石なし") + "　" + v.points[i] + "点"));
      box.appendChild(row);
    });
    return box;
  }

  function render(v, ctx) {
    const box = ctx.box;
    const ui = ctx.ui;
    if (ui.timer) clearInterval(ui.timer);
    active = null;

    let text;
    if (v.over) text = "🏆 " + v.names[v.winner] + " の勝ち！";
    else if (v.phase === "result") text = v.round + "ラウンドの結果";
    else text = v.round + " / " + v.rounds + " ラウンド";
    box.appendChild(makeElement("p", "status", text));
    box.appendChild(makeElement("p", "tb-label", "のこりの青と茶の宝石：" + v.track + " ラウンド分　宝石の点 🔴4 🔷3 🟢2 🟤1"));

    const mine = v.seat >= 0 && v.phase === "solve" && v.done[v.seat] === null && !v.over;
    if (mine) {
      const key = v.round + "-" + v.seat;
      if (ui.key !== key) {
        ui.key = key;
        ui.pieces = v.puzzle.pieces.map((shape, i) => ({ shape: shape, at: null, color: COLORS[i] }));
        ui.selected = 0;
        ui.start = Date.now();
        ui.hover = null;
      }
      const region = new Set(v.puzzle.region);
      const limit = v.limit;
      const timerEl = makeElement("p", "sukima-timer", "");
      box.appendChild(timerEl);
      const tick = function () {
        if (!timerEl.isConnected) {
          clearInterval(ui.timer);
          return;
        }
        const left = limit - (Date.now() - ui.start) / 1000;
        timerEl.textContent = "⏳ のこり " + Math.max(0, left).toFixed(1) + " 秒";
        timerEl.classList.toggle("hurry", left < 10);
        if (left <= 0) {
          clearInterval(ui.timer);
          ctx.act({ type: "fail" });
        }
      };
      tick();
      ui.timer = setInterval(tick, 100);

      const occupied = function (except) {
        const map = new Map();
        ui.pieces.forEach(function (p, i) {
          if (p.at === null || i === except) return;
          for (const [dr, dc] of p.shape) map.set(k(p.at[0] + dr, p.at[1] + dc), i);
        });
        return map;
      };
      const fits = function (index, at) {
        const occ = occupied(index);
        return ui.pieces[index].shape.every(function (c) {
          const kk = k(at[0] + c[0], at[1] + c[1]);
          return region.has(kk) && !occ.has(kk);
        });
      };
      const redraw = function () {
        ctx.box.innerHTML = "";
        render(v, ctx);
      };
      const paint = function () {
        const occ = occupied(-1);
        const sel = ui.selected;
        const preview = new Set();
        let ok = false;
        if (sel !== null && ui.pieces[sel].at === null && ui.hover) {
          const a = anchor(ui.pieces[sel].shape);
          const at = [ui.hover[0] - a[0], ui.hover[1] - a[1]];
          ok = fits(sel, at);
          for (const c of ui.pieces[sel].shape) preview.add(k(at[0] + c[0], at[1] + c[1]));
        }
        board.querySelectorAll(".sukima-cell").forEach(function (cell) {
          const kk = cell.dataset.key;
          cell.className = "sukima-cell";
          cell.style.background = "";
          if (region.has(kk)) cell.classList.add("hole");
          if (occ.has(kk)) cell.style.background = ui.pieces[occ.get(kk)].color;
          if (preview.has(kk)) {
            cell.classList.add(ok ? "preview-ok" : "preview-ng");
            if (ok) cell.style.background = ui.pieces[sel].color;
          }
        });
      };
      const clickCell = function (r, c) {
        const there = occupied(-1).get(k(r, c));
        const sel = ui.selected;
        if (sel !== null && ui.pieces[sel].at === null) {
          const a = anchor(ui.pieces[sel].shape);
          const at = [r - a[0], c - a[1]];
          if (fits(sel, at)) {
            ui.pieces[sel].at = at;
            const next = ui.pieces.findIndex((p) => p.at === null);
            ui.selected = next === -1 ? null : next;
            if (next === -1) {
              clearInterval(ui.timer);
              const placed = ui.pieces.map((p) => p.shape.map((cc) => [p.at[0] + cc[0], p.at[1] + cc[1]]));
              ctx.act({ type: "solve", placed: placed, seconds: (Date.now() - ui.start) / 1000 });
              return;
            }
            redraw();
            return;
          }
        }
        if (there !== undefined) {
          ui.pieces[there].at = null;
          ui.selected = there;
          redraw();
        }
      };
      const turn = function (fn) {
        const sel = ui.selected;
        if (sel === null || ui.pieces[sel].at !== null) return;
        ui.pieces[sel].shape = fn(ui.pieces[sel].shape);
        redraw();
      };
      active = { turn: turn };

      const board = makeElement("div", "sukima-board");
      for (let r = 0; r < GRID; r++) {
        for (let c = 0; c < GRID; c++) {
          const cell = makeElement("div", "sukima-cell");
          cell.dataset.key = k(r, c);
          cell.addEventListener("mouseenter", function () {
            ui.hover = [r, c];
            paint();
          });
          cell.addEventListener("click", function () {
            ui.hover = [r, c];
            clickCell(r, c);
          });
          board.appendChild(cell);
        }
      }
      box.appendChild(board);
      const tray = makeElement("div", "kado-tray");
      ui.pieces.forEach(function (piece, i) {
        const b = makeElement("button", "kado-piece");
        if (i === ui.selected) b.classList.add("selected");
        if (piece.at !== null) b.classList.add("used");
        b.appendChild(makeMini(piece.shape, piece.color));
        b.addEventListener("click", function () {
          piece.at = null;
          ui.selected = i;
          redraw();
        });
        tray.appendChild(b);
      });
      box.appendChild(tray);
      const tools = makeElement("div", "buttons");
      const rot = makeElement("button", "small-button", "↻ 回す（R）");
      rot.addEventListener("click", () => turn(rotate));
      const fl = makeElement("button", "small-button", "⇋ 裏返す（F）");
      fl.addEventListener("click", () => turn(flip));
      const give = makeElement("button", "small-button", "あきらめる");
      give.addEventListener("click", function () {
        askConfirm("このラウンドはあきらめる？\n（宝石はもらえんよ）", function () {
          ctx.act({ type: "fail" });
        }, "あきらめる");
      });
      tools.appendChild(rot);
      tools.appendChild(fl);
      tools.appendChild(give);
      box.appendChild(tools);
      box.appendChild(makeElement("p", "mode-note", "ブロックを選んで、すきま（白いところ）を押して置く。置いたブロックを押すと外せる。"));
      paint();
    } else if (v.phase === "solve" && !v.over) {
      box.appendChild(makeElement("p", "mode-note", v.seat >= 0 && v.done[v.seat] !== null ? "おつかれさま！みんながとき終わるのを待っとるよ" : "みんながといとるよ…"));
    }

    box.appendChild(scoreTable(v));

    if (v.phase === "result" && !v.over) {
      const row = makeElement("div", "mode-select");
      const b = makeElement("button", "big-button", "次のラウンドへ");
      b.addEventListener("click", () => ctx.act({ type: "next", as: 0 }));
      row.appendChild(b);
      box.appendChild(row);
    }
  }

  document.addEventListener("keydown", function (event) {
    if (!active) return;
    const area = document.getElementById("game-area");
    if (!area || area.dataset.game !== "sukima-puzzle") return;
    const key = event.key.toLowerCase();
    if (key === "r") active.turn(rotate);
    if (key === "f") active.turn(flip);
  });

  const def = {
    name: "すきまパズル",
    min: 1,
    max: 4,
    hidden: true,
    cpu: false,
    options: [
      {
        key: "count",
        label: "むずかしさ",
        choices: [
          { label: "かんたん（ブロック3つ）", value: 3 },
          { label: "むずかしい（ブロック4つ）", value: 4 },
        ],
      },
      {
        key: "limit",
        label: "制限時間",
        choices: [
          { label: "60秒", value: 60 },
          { label: "90秒", value: 90 },
          { label: "120秒", value: 120 },
        ],
      },
    ],
    rules:
      "<p>すきま（白いところ）を、手元のブロックで<b>ぴったり</b>埋めるパズル。全部で<b>9ラウンド</b>。</p>" +
      "<p>みんな自分の問題を、<b>同じ制限時間</b>で解く。オンラインならみんな同時に、この端末なら交代で1人ずつ（時間は1人ずつ計る）。</p>" +
      "<p><b>早くできた順に宝石</b>：1番は 🔷青 ＋ 袋から1つ、2番は 🟤茶 ＋ 袋から1つ、3番と4番は 袋から1つ。時間切れの人はなし。</p>" +
      "<p>宝石の点は 🔴赤4・🔷青3・🟢緑2・🟤茶1。9ラウンドのあと、点がいちばん多い人の勝ち（同じなら、かかった時間の合計が少ない人）。</p>",
    setup: setup,
    apply: apply,
    view: view,
    actors: function (s) {
      if (s.over || s.phase !== "solve") return [];
      return s.names.map((_, i) => i).filter((i) => s.done[i] === null);
    },
    isOver: (s) => s.over,
    publicPhase: (s) => s.phase === "result",
    render: render,
    cpuMove: () => null,
  };

  GAMES.push({
    id: "sukima-puzzle",
    name: "すきまパズル",
    players: "1〜4",
    kind: ["パズル"], // 一覧の分類（盤・サイコロ・カード・パズル・わいわい）
    origin: "ウボンゴ",
    description: "すきまをブロックでぴったり埋める早解き。早くできた順に宝石がもらえる。オンラインなら同時に解ける",
    howToPlay: "",
    online: true,
    start: function (area) {
      const token = {};
      area._skToken = token;
      Table.start(area, def, function () {
        return area.dataset.game === "sukima-puzzle" && area._skToken === token;
      });
    },
  });
})();
