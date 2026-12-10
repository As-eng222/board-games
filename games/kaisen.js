// games/kaisen.js - 海戦ゲーム（紙とえんぴつで遊ぶ、昔からある遊び）
//
// 2人が自分の海に船をかくして、交代で相手の海の1マスを「うつ」。船を全部しずめた人の勝ち。
//   ・はじめに、自分の船をたてかよこにならべて置く（相手には見えない）
//   ・自分の番に、相手の海のマスを1つえらぶ。船があれば「命中」、なければ「はずれ」
//   ・船のマスを全部当てられたら、その船は「しずんだ」
//   ・相手の船を先に全部しずめた人の勝ち
//
// 進め方は table.js にまかせる。手札（船の場所）をかくすゲームなので hidden: true。
// オンラインなら自分のスマホで船をかくせる。この端末で交代するときは「〇〇さんの番」画面でかくす。

(function () {
  const FLEETS = {
    8: [4, 3, 3, 2],
    10: [5, 4, 3, 3, 2],
  };
  const SHIP_NAMES = { 5: "大きな船", 4: "中くらいの船", 3: "小さな船", 2: "ボート" };

  function setup(names, first, opts) {
    const n = opts.size || 8;
    return {
      names: names,
      N: n,
      fleet: FLEETS[n],
      again: !!opts.again, // 命中したらもう1回うてるか
      phase: "place",
      ships: [null, null], // 席ごと [{ cells: [...], hits: 0 }]
      shots: [new Array(n * n).fill(0), new Array(n * n).fill(0)], // 席 i が「うった」マス 0=まだ 1=はずれ 2=命中 3=しずめた
      current: first,
      last: null, // { by, i, result, id, sunk }
      shotId: 0,
      log: [],
      over: false,
      winner: -1,
    };
  }

  // ---------- ルール ----------

  // 船の置き方が正しいか（数・長さ・まっすぐ・はみ出さない・重ならない）
  function checkLayout(s, layout) {
    if (!Array.isArray(layout) || layout.length !== s.fleet.length) return "船の数がちがうよ";
    const used = {};
    const lens = layout.map((cells) => (Array.isArray(cells) ? cells.length : 0)).sort((a, b) => b - a);
    const want = s.fleet.slice().sort((a, b) => b - a);
    if (lens.join() !== want.join()) return "船の長さがちがうよ";
    for (const cells of layout) {
      const rows = cells.map((i) => Math.floor(i / s.N));
      const cols = cells.map((i) => i % s.N);
      const sameRow = rows.every((r) => r === rows[0]);
      const sameCol = cols.every((c) => c === cols[0]);
      if (!sameRow && !sameCol) return "船はたてかよこにまっすぐ置いてね";
      const line = (sameRow ? cols : rows).slice().sort((a, b) => a - b);
      for (let k = 1; k < line.length; k++) if (line[k] !== line[k - 1] + 1) return "船はつなげて置いてね";
      for (const i of cells) {
        if (!(i >= 0 && i < s.N * s.N)) return "海からはみ出とるよ";
        if (used[i]) return "船が重なっとるよ";
        used[i] = true;
      }
    }
    return null;
  }

  // おまかせで船をならべる（CPU と「おまかせ」ボタン用）
  function randomLayout(n, fleet) {
    for (;;) {
      const used = {};
      const layout = [];
      let ok = true;
      for (const len of fleet) {
        let placed = false;
        for (let tries = 0; tries < 200 && !placed; tries++) {
          const h = Math.random() < 0.5;
          const r = Math.floor(Math.random() * (h ? n : n - len + 1));
          const c = Math.floor(Math.random() * (h ? n - len + 1 : n));
          const cells = [];
          for (let k = 0; k < len; k++) cells.push(h ? r * n + c + k : (r + k) * n + c);
          if (cells.some((i) => used[i])) continue;
          cells.forEach((i) => (used[i] = true));
          layout.push(cells);
          placed = true;
        }
        if (!placed) {
          ok = false;
          break;
        }
      }
      if (ok) return layout;
    }
  }

  function apply(s, a, seat) {
    if (s.over) return "もう終わったよ";
    if (s.phase === "place") {
      if (a.type !== "place") return "まず船を置いてね";
      if (s.ships[seat]) return "もう置いたよ。相手を待ってね";
      const err = checkLayout(s, a.layout);
      if (err) return err;
      s.ships[seat] = a.layout.map((cells) => ({ cells: cells.slice(), hits: 0 }));
      s.log.push(s.names[seat] + " が船を置いた");
      if (s.ships[0] && s.ships[1]) {
        s.phase = "shoot";
        s.log.push("⚓ 両方の船がそろった！ " + s.names[s.current] + " からうってね");
      }
      return null;
    }
    if (a.type !== "shoot") return "その操作はできんよ";
    if (seat !== s.current) return "今は " + s.names[s.current] + " の番だよ";
    const board = s.shots[seat];
    if (!(a.i >= 0 && a.i < board.length)) return "マスを選んでね";
    if (board[a.i]) return "そこはもううったよ";
    const foe = 1 - seat;
    const ship = s.ships[foe].find((sh) => sh.cells.indexOf(a.i) >= 0);
    s.shotId++;
    let result = "miss";
    if (ship) {
      ship.hits++;
      board[a.i] = 2;
      result = "hit";
      if (ship.hits === ship.cells.length) {
        ship.cells.forEach((i) => (board[i] = 3));
        result = "sunk";
        s.log.push("💥 " + s.names[seat] + " が " + SHIP_NAMES[ship.cells.length] + "（" + ship.cells.length + "マス）をしずめた！");
      } else s.log.push("💥 " + s.names[seat] + "：命中！");
    } else {
      board[a.i] = 1;
      s.log.push(s.names[seat] + "：はずれ");
    }
    s.last = { by: seat, i: a.i, result: result, id: s.shotId };
    if (s.ships[foe].every((sh) => sh.hits === sh.cells.length)) {
      s.over = true;
      s.winner = seat;
      s.log.push("🎉 " + s.names[seat] + " が船を全部しずめた！");
      return null;
    }
    if (!(s.again && result !== "miss")) s.current = foe;
    return null;
  }

  function view(s, seat) {
    const me = seat >= 0 ? seat : -1;
    return {
      names: s.names,
      N: s.N,
      fleet: s.fleet,
      phase: s.phase,
      me: me,
      ready: s.ships.map(Boolean),
      // 自分の船だけ見せる（終わったら全部見せる）
      myShips: me >= 0 && s.ships[me] ? s.ships[me].map((sh) => ({ cells: sh.cells, hits: sh.hits })) : null,
      foeShips: s.over && me >= 0 ? s.ships[1 - me].map((sh) => ({ cells: sh.cells, hits: sh.hits })) : null,
      shots: s.shots.map((b) => b.slice()),
      sunkLens: s.ships.map((list) => (list ? list.filter((sh) => sh.hits === sh.cells.length).map((sh) => sh.cells.length) : [])),
      current: s.current,
      last: s.last,
      log: s.log,
      over: s.over,
      winner: s.winner,
    };
  }

  // ---------- 画面 ----------

  // 海のマスを並べた盤。cellFn(i, cell) で中身をつける
  function grid(v, cls, cellFn) {
    const g = makeElement("div", "ks-grid " + cls);
    g.style.gridTemplateColumns = "repeat(" + v.N + ", 1fr)";
    for (let i = 0; i < v.N * v.N; i++) {
      const cell = makeElement("button", "ks-cell");
      cellFn(i, cell);
      g.appendChild(cell);
    }
    return g;
  }

  function shipCellSet(ships) {
    const set = {};
    (ships || []).forEach(function (sh, k) {
      sh.cells.forEach(function (i, j) {
        set[i] = { k: k, head: j === 0, tail: j === sh.cells.length - 1, h: sh.cells.length > 1 && sh.cells[1] - sh.cells[0] === 1 };
      });
    });
    return set;
  }

  function markShot(cell, state, fresh) {
    if (state === 1) cell.appendChild(makeElement("span", "ks-miss"));
    if (state >= 2) cell.appendChild(makeElement("span", "ks-hit", state === 3 ? "🔥" : "💥"));
    if (state === 3) cell.classList.add("ks-sunk");
    if (fresh) cell.classList.add(state === 1 ? "ks-new-miss" : "ks-new-hit");
  }

  function renderPlace(v, ctx) {
    const box = ctx.box;
    const ui = ctx.ui;
    if (!ui.layout || ui.layoutN !== v.N) {
      ui.layout = [];
      ui.layoutN = v.N;
      ui.dir = "h";
    }
    const me = v.me;
    if (me < 0) {
      box.appendChild(makeElement("p", "status", "みんなが船を置くのを待っとるよ"));
      return;
    }
    if (v.ready[me]) {
      box.appendChild(makeElement("p", "status", "船を置いたよ！ " + v.names[1 - me] + " を待ってね"));
      box.appendChild(grid(v, "ks-mine", function (i, cell) {
        const sh = shipCellSet(v.myShips)[i];
        if (sh) cell.classList.add("ks-ship");
        cell.disabled = true;
      }));
      return;
    }
    const nextLen = v.fleet[ui.layout.length];
    // タッチの画面（マウスがない）は「1回目で場所を見せる → もう1回押して置く」
    const touch = window.matchMedia && window.matchMedia("(hover: none)").matches;
    box.appendChild(makeElement("p", "status", nextLen ? v.names[me] + "：船を置こう（" + (ui.layout.length + 1) + " / " + v.fleet.length + "そう目）" : v.names[me] + "：全部置けたよ！これでよければ「決定」"));

    // 置く船のリスト（置いた船は ✓、今置く船は光る）
    const list = makeElement("div", "ks-ship-list");
    v.fleet.forEach(function (len, k) {
      const item = makeElement("div", "ks-ship-item" + (k < ui.layout.length ? " ks-done" : k === ui.layout.length ? " ks-next" : ""));
      const pic = makeElement("span", "ks-ship-pic");
      for (let j = 0; j < len; j++) pic.appendChild(makeElement("i"));
      item.appendChild(pic);
      item.appendChild(makeElement("span", "ks-ship-name", (k < ui.layout.length ? "✓ " : "") + SHIP_NAMES[len] + "（" + len + "マス）"));
      list.appendChild(item);
    });
    box.appendChild(list);
    if (nextLen) {
      box.appendChild(
        makeElement(
          "p",
          "ks-place-help",
          "👆 " + (touch ? "マスを押すと置く場所が黄色で出るよ。よければもう1回押してね" : "マスを押すと置けるよ（黄色が置く場所）") + "。押したマスから" + (ui.dir === "h" ? "右へよこ" : "下へたて") + "にならぶよ。相手には見えんよ"
        )
      );
    }

    const used = {};
    ui.layout.forEach((cells) => cells.forEach((i) => (used[i] = true)));
    function cellsFrom(i) {
      const r = Math.floor(i / v.N);
      const c = i % v.N;
      const out = [];
      for (let k = 0; k < nextLen; k++) {
        const rr = ui.dir === "h" ? r : r + k;
        const cc = ui.dir === "h" ? c + k : c;
        if (rr >= v.N || cc >= v.N) return null;
        if (used[rr * v.N + cc]) return null;
        out.push(rr * v.N + cc);
      }
      return out;
    }
    const set = shipCellSet(ui.layout.map((cells) => ({ cells: cells })));
    const redraw = function () {
      ctx.box.innerHTML = "";
      render(v, ctx);
    };
    if (ui.pending && !(nextLen && ui.pending.length === nextLen && ui.pending.every((i) => !used[i]))) ui.pending = null;
    const cellEls = [];
    function preview(cells) {
      cellEls.forEach((el) => el.classList.remove("ks-preview"));
      (cells || []).forEach((i) => cellEls[i].classList.add("ks-preview"));
    }
    const place = function (cells) {
      ui.layout.push(cells);
      ui.pending = null;
      Sound.play("move");
      redraw();
    };
    box.appendChild(grid(v, "ks-mine ks-placing", function (i, cell) {
      cellEls[i] = cell;
      if (set[i]) {
        cell.classList.add("ks-ship");
        cell.appendChild(makeElement("span", "ks-ship-no", String(set[i].k + 1)));
      }
      if (ui.pending && ui.pending.indexOf(i) >= 0) cell.classList.add("ks-preview");
      const cells = nextLen ? cellsFrom(i) : null;
      if (cells) {
        cell.classList.add("ks-can");
        cell.addEventListener("mouseenter", () => !touch && preview(cells));
        cell.addEventListener("mouseleave", () => !touch && preview(null));
        cell.addEventListener("click", function () {
          if (!touch || (ui.pending && ui.pending[0] === cells[0])) place(cells);
          else {
            ui.pending = cells;
            redraw();
          }
        });
      } else cell.disabled = true;
    }));
    const row = makeElement("div", "buttons");
    if (ui.pending) {
      const here = makeElement("button", "big-button", "✅ ここに置く");
      here.addEventListener("click", () => place(ui.pending));
      const r0 = makeElement("div", "buttons");
      r0.appendChild(here);
      box.appendChild(r0);
    }
    const turn = makeElement("button", "big-button ks-dir", ui.dir === "h" ? "↔ よこ向き" : "↕ たて向き");
    turn.disabled = !nextLen;
    turn.addEventListener("click", function () {
      ui.dir = ui.dir === "h" ? "v" : "h";
      ui.pending = null;
      redraw();
    });
    const undo = makeElement("button", "small-button", "1つもどす");
    undo.disabled = ui.layout.length === 0;
    undo.addEventListener("click", function () {
      ui.layout.pop();
      ui.pending = null;
      redraw();
    });
    const auto = makeElement("button", "small-button", "🎲 おまかせ");
    auto.addEventListener("click", function () {
      ui.layout = randomLayout(v.N, v.fleet);
      ui.pending = null;
      redraw();
    });
    row.appendChild(turn);
    row.appendChild(undo);
    row.appendChild(auto);
    box.appendChild(row);
    const ok = makeElement("button", "big-button", "⚓ これで決定");
    ok.disabled = ui.layout.length !== v.fleet.length;
    ok.addEventListener("click", function () {
      const layout = ui.layout;
      ui.layout = [];
      ctx.act({ type: "place", layout: layout });
    });
    const row2 = makeElement("div", "buttons");
    row2.appendChild(ok);
    box.appendChild(row2);
  }

  function fleetLine(v, who) {
    const sunk = v.sunkLens[who].slice();
    const line = makeElement("div", "ks-fleet");
    v.fleet.forEach(function (len) {
      const k = sunk.indexOf(len);
      const gone = k >= 0;
      if (gone) sunk.splice(k, 1);
      const ship = makeElement("span", "ks-fleet-ship" + (gone ? " ks-gone" : ""));
      for (let j = 0; j < len; j++) ship.appendChild(makeElement("i"));
      line.appendChild(ship);
    });
    return line;
  }

  function render(v, ctx) {
    const box = ctx.box;
    if (v.phase === "place") {
      renderPlace(v, ctx);
      box.appendChild(Table.logBox(v.log, 2));
      return;
    }
    const me = v.me;
    const myTurn = me >= 0 && me === v.current && !v.over;
    let text;
    if (v.over) text = "🎉 " + v.names[v.winner] + " の勝ち！";
    else if (myTurn) text = v.names[me] + " の番：相手の海のどこをうつ？";
    else text = v.names[v.current] + " の番";
    box.appendChild(makeElement("p", "status", text));
    const fresh = v.last && isNewKey("kaisen-shot", v.last.id);
    if (fresh) {
      if (v.last.result === "miss") Sound.play("move");
      else Sound.play(v.last.result === "sunk" ? "capture" : "card");
    }
    // 見せる人（me）がいなければ、席0 から見た形で両方の海を出す
    const viewer = me >= 0 ? me : 0;
    const foe = 1 - viewer;

    // 相手の海（自分がうつところ）
    const target = makeElement("div", "ks-side");
    target.appendChild(makeElement("p", "tb-label", "🎯 " + v.names[foe] + " の海（" + v.names[viewer] + " がうつ）"));
    target.appendChild(fleetLine(v, foe));
    const foeSet = shipCellSet(v.foeShips);
    target.appendChild(grid(v, "ks-target", function (i, cell) {
      const st = v.shots[viewer][i];
      if (foeSet[i] && !st) cell.classList.add("ks-ship", "ks-reveal");
      markShot(cell, st, fresh && v.last.by === viewer && v.last.i === i);
      if (myTurn && !st) {
        cell.classList.add("ks-aim");
        cell.addEventListener("click", () => ctx.act({ type: "shoot", i: i }));
      } else cell.disabled = true;
    }));
    box.appendChild(target);

    // 自分の海（相手にうたれたところ）
    const mine = makeElement("div", "ks-side ks-side-mine");
    mine.appendChild(makeElement("p", "tb-label", "🛟 " + v.names[viewer] + " の海" + (me >= 0 ? "（自分の船）" : "")));
    mine.appendChild(fleetLine(v, viewer));
    const mySet = shipCellSet(v.myShips);
    mine.appendChild(grid(v, "ks-mine ks-small", function (i, cell) {
      if (mySet[i]) cell.classList.add("ks-ship");
      markShot(cell, v.shots[foe][i], fresh && v.last.by === foe && v.last.i === i);
      cell.disabled = true;
    }));
    box.appendChild(mine);
    box.appendChild(Table.logBox(v.log, 3));
  }

  // ---------- CPU ----------

  // level: easy は当たってもとなりをねらわないことがある、hard はしずんだ船のまわりや、船が入らんすき間はうたない
  function cpuMove(s, seat, level) {
    if (s.phase === "place") return { type: "place", layout: randomLayout(s.N, s.fleet) };
    if (level === "easy" && Math.random() < 0.5) {
      const free0 = [];
      s.shots[seat].forEach((x, i) => x === 0 && free0.push(i));
      return { type: "shoot", i: free0[Math.floor(Math.random() * free0.length)] };
    }
    const n = s.N;
    const b = s.shots[seat];
    const free = (r, c) => r >= 0 && c >= 0 && r < n && c < n && b[r * n + c] === 0;
    // 命中したけど、まだしずんでいないマス
    const hits = [];
    b.forEach((x, i) => x === 2 && hits.push(i));
    if (hits.length) {
      const cand = [];
      // 2つ以上ならんで当たっていたら、その線の先をねらう
      for (const i of hits) {
        const r = Math.floor(i / n);
        const c = i % n;
        for (const [dr, dc] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
          const lined = b[(r - dr) * n + (c - dc)] === 2 && r - dr >= 0 && r - dr < n && c - dc >= 0 && c - dc < n;
          if (free(r + dr, c + dc)) cand.push({ i: (r + dr) * n + c + dc, w: lined ? 10 : 1 });
        }
      }
      if (cand.length) {
        const top = Math.max.apply(null, cand.map((x) => x.w));
        const best = cand.filter((x) => x.w === top);
        return { type: "shoot", i: best[Math.floor(Math.random() * best.length)].i };
      }
    }
    // つよい: のこっている船が置ける形の数をマスごとに数えて、いちばん多いマスをうつ
    if (level === "hard") {
      const left = s.fleet.slice();
      s.ships[1 - seat].forEach(function (sh) {
        if (sh.hits === sh.cells.length) left.splice(left.indexOf(sh.cells.length), 1);
      });
      const heat = new Array(n * n).fill(0);
      for (const len of left) {
        for (let r = 0; r < n; r++) {
          for (let c = 0; c < n; c++) {
            for (const h of [true, false]) {
              const cells = [];
              for (let k = 0; k < len; k++) cells.push(h ? (c + k < n ? r * n + c + k : -1) : r + k < n ? (r + k) * n + c : -1);
              if (cells.some((i) => i < 0 || b[i] !== 0)) continue;
              cells.forEach((i) => heat[i]++);
            }
          }
        }
      }
      let top = -1;
      let pickH = [];
      heat.forEach(function (h, i) {
        if (b[i] !== 0) return;
        if (h > top) {
          top = h;
          pickH = [i];
        } else if (h === top) pickH.push(i);
      });
      if (pickH.length) return { type: "shoot", i: pickH[Math.floor(Math.random() * pickH.length)] };
    }
    // さがすときは、市松もよう（1マスおき）にうつ
    const list = [];
    for (let i = 0; i < n * n; i++) if (b[i] === 0 && (Math.floor(i / n) + (i % n)) % 2 === 0) list.push(i);
    if (!list.length) for (let i = 0; i < n * n; i++) if (b[i] === 0) list.push(i);
    return { type: "shoot", i: list[Math.floor(Math.random() * list.length)] };
  }

  const def = {
    name: "海戦ゲーム",
    min: 2,
    max: 2,
    hidden: true,
    cpu: true,
    cpuLevels: true, // CPU の強さを選べる
    cpuDelay: 900,
    options: [
      {
        key: "size",
        label: "海の大きさ",
        choices: [
          { label: "8×8（船4そう）", value: 8 },
          { label: "10×10（船5そう）", value: 10 },
        ],
      },
      {
        key: "again",
        label: "命中したら",
        choices: [
          { label: "交代", value: false },
          { label: "もう1回うてる", value: true },
        ],
      },
    ],
    rules:
      "<p>2人が自分の海に船をかくして、交代で相手の海をうつ。相手の船を先に全部しずめた人の勝ち。</p>" +
      "<ul><li>はじめに、自分の船をたてかよこにならべて置く。相手には見えない（「おまかせ」でも置ける）</li>" +
      "<li>自分の番に、相手の海のマスを1つ選ぶ。船があれば💥<b>命中</b>、なければ<b>はずれ</b></li>" +
      "<li>船のマスを全部当てられたら、その船はしずむ🔥</li>" +
      "<li>命中したら、そのとなりをねらうのがコツ</li></ul>" +
      "<p>オンラインなら、自分のスマホで船をかくせるよ。この端末で交代するときは、相手に見られんように「〇〇さんの番」画面でわたしてね。</p>",
    setup: setup,
    apply: apply,
    view: view,
    actors: function (s) {
      if (s.over) return [];
      if (s.phase === "place") return [0, 1].filter((i) => !s.ships[i]);
      return [s.current];
    },
    isOver: (s) => s.over,
    render: render,
    cpuMove: cpuMove,
  };

  GAMES.push({
    id: "kaisen",
    name: "海戦ゲーム",
    players: "2",
    kind: ["盤"], // 一覧の分類（盤・サイコロ・カード・パズル・わいわい）
    description: "自分の海に船をかくして、交代で相手の海をうつ。先に全部しずめた人の勝ち。オンラインなら自分のスマホで船をかくせる。CP とも遊べる",
    howToPlay: "",
    online: true,
    start: function (area) {
      const token = {};
      area._ksToken = token;
      Table.start(area, def, function () {
        return area.dataset.game === "kaisen" && area._ksToken === token;
      });
    },
  });
})();
