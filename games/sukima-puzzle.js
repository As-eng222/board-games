// games/sukima-puzzle.js - すきまパズル（仮の名前）
//
// 出てきた形（すきま）を、手元のブロックでぴったり埋める早解きパズル。
// 交代で1問ずつ解いて、かかった時間の合計が少ない人の勝ち。1人でタイムアタックもできる。

(function () {
  const COLORS = ["#e0524f", "#3a7bd5", "#3a9a5b", "#8a55c4", "#e08a2e"];
  const NAMES = ["1番目の人", "2番目の人", "3番目の人", "4番目の人"];
  const GIVE_UP_SECONDS = 180; // あきらめたときの時間
  const GRID = 7; // 問題を置く場所の大きさ（7×7）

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

  // ---------- ゲームの進み方 ----------

  let area;
  let setup = null; // { players, rounds, count }
  let game; // 全体（だれの番か・時間）
  let puzzle; // 今の問題
  let timer = null;
  let firstPlayer = 0; // 最初に解く人（始める前に選ぶ）

  function newGame() {
    game = { turn: 0, times: [], phase: "ready" }; // phase: ready → solving → solved → (次の人) … → end
    for (let p = 0; p < setup.players; p++) game.times.push([]);
  }

  function currentPlayer() {
    return (game.turn + firstPlayer) % setup.players;
  }

  function startPuzzle() {
    const p = makePuzzle(setup.count);
    puzzle = {
      region: p.region,
      pieces: p.pieces.map(function (shape, i) {
        return { shape: shape, at: null, color: COLORS[i] }; // at = 置いた左上の位置
      }),
      selected: 0,
      hover: null,
      startTime: Date.now(),
      seconds: 0,
    };
    game.phase = "solving";
    clearInterval(timer);
    timer = setInterval(function () {
      if (area.dataset.game !== "sukima-puzzle" || game.phase !== "solving") {
        clearInterval(timer);
        return;
      }
      puzzle.seconds = (Date.now() - puzzle.startTime) / 1000;
      const t = area.querySelector(".sukima-timer");
      if (t) t.textContent = puzzle.seconds.toFixed(1) + " 秒";
    }, 100);
    render();
  }

  function finishPuzzle(seconds, gaveUp) {
    clearInterval(timer);
    game.gaveUp = gaveUp === true;
    game.times[currentPlayer()].push(seconds);
    game.phase = "solved";
    render();
  }

  function nextTurn() {
    game.turn++;
    game.phase = game.turn >= setup.players * setup.rounds ? "end" : "ready";
    render();
  }

  // 置いたブロックが使っているマス（ブロック番号つき）
  function occupied(exceptIndex) {
    const map = new Map();
    puzzle.pieces.forEach(function (p, i) {
      if (p.at === null || i === exceptIndex) return;
      for (const [dr, dc] of p.shape) map.set(k(p.at[0] + dr, p.at[1] + dc), i);
    });
    return map;
  }

  function anchor(shape) {
    const maxR = Math.max(...shape.map(function (c) { return c[0]; }));
    const maxC = Math.max(...shape.map(function (c) { return c[1]; }));
    return [Math.floor(maxR / 2), Math.floor(maxC / 2)];
  }

  function fits(index, at) {
    const occ = occupied(index);
    return puzzle.pieces[index].shape.every(function (c) {
      const key = k(at[0] + c[0], at[1] + c[1]);
      return puzzle.region.has(key) && !occ.has(key);
    });
  }

  function isSolved() {
    return occupied(-1).size === puzzle.region.size;
  }

  function clickCell(r, c) {
    const occ = occupied(-1);
    const there = occ.get(k(r, c));
    const sel = puzzle.selected;
    if (sel !== null && puzzle.pieces[sel].at === null) {
      const a = anchor(puzzle.pieces[sel].shape);
      const at = [r - a[0], c - a[1]];
      if (fits(sel, at)) {
        puzzle.pieces[sel].at = at;
        // 次のまだ置いていないブロックを選んでおく
        const next = puzzle.pieces.findIndex(function (p) { return p.at === null; });
        puzzle.selected = next === -1 ? null : next;
        if (isSolved()) {
          finishPuzzle((Date.now() - puzzle.startTime) / 1000);
          return;
        }
        render();
        return;
      }
    }
    if (there !== undefined) {
      // 置いたブロックを押したら外して、それを選ぶ
      puzzle.pieces[there].at = null;
      puzzle.selected = there;
      render();
    }
  }

  // ---------- 画面 ----------

  function paint() {
    const occ = occupied(-1);
    const sel = puzzle.selected;
    const preview = new Set();
    let ok = false;
    if (sel !== null && puzzle.pieces[sel].at === null && puzzle.hover) {
      const a = anchor(puzzle.pieces[sel].shape);
      const at = [puzzle.hover[0] - a[0], puzzle.hover[1] - a[1]];
      ok = fits(sel, at);
      for (const c of puzzle.pieces[sel].shape) preview.add(k(at[0] + c[0], at[1] + c[1]));
    }
    area.querySelectorAll(".sukima-cell").forEach(function (cell) {
      const key = cell.dataset.key;
      cell.className = "sukima-cell";
      cell.style.background = "";
      if (puzzle.region.has(key)) cell.classList.add("hole");
      if (occ.has(key)) cell.style.background = puzzle.pieces[occ.get(key)].color;
      if (preview.has(key)) {
        cell.classList.add(ok ? "preview-ok" : "preview-ng");
        if (ok) cell.style.background = puzzle.pieces[sel].color;
      }
    });
  }

  function makeMini(shape, color) {
    const maxR = Math.max(...shape.map(function (c) { return c[0]; })) + 1;
    const maxC = Math.max(...shape.map(function (c) { return c[1]; })) + 1;
    const mini = makeElement("div", "kado-mini");
    mini.style.gridTemplateColumns = "repeat(" + maxC + ", 1fr)";
    mini.style.width = maxC * 18 + "px";
    const set = new Set(shape.map(function (c) { return k(c[0], c[1]); }));
    for (let r = 0; r < maxR; r++) {
      for (let c = 0; c < maxC; c++) {
        const cell = makeElement("div", "kado-mini-cell");
        if (set.has(k(r, c))) cell.style.background = color;
        mini.appendChild(cell);
      }
    }
    return mini;
  }

  function total(p) {
    return game.times[p].reduce(function (a, b) { return a + b; }, 0); // Python の sum()
  }

  function renderSetup() {
    area.appendChild(makeElement("p", "status", "どうやって遊ぶ？"));
    const options = [
      { label: "1人でタイムアタック", players: 1 },
      { label: "2人で勝負", players: 2 },
      { label: "3人で勝負", players: 3 },
      { label: "4人で勝負", players: 4 },
    ];
    const box = makeElement("div", "mode-select");
    for (const o of options) {
      const b = makeElement("button", "big-button", o.label);
      b.addEventListener("click", function () {
        setup = { players: o.players, rounds: 3, count: Number(area.querySelector("input[name=level]:checked").value) };
        const begin = function (first) {
          firstPlayer = first;
          newGame();
          render();
        };
        if (setup.players === 1) {
          begin(0);
        } else {
          askFirstPlayer(area, NAMES.slice(0, setup.players), begin);
        }
      });
      box.appendChild(b);
    }
    area.appendChild(box);
    const level = makeElement("p", "mode-note");
    level.innerHTML =
      'むずかしさ: <label><input type="radio" name="level" value="3" checked> かんたん（ブロック3つ）</label> ' +
      '<label><input type="radio" name="level" value="4"> ふつう（4つ）</label> ' +
      '<label><input type="radio" name="level" value="5"> むずかしい（5つ）</label>';
    area.appendChild(level);
    area.appendChild(makeElement("p", "mode-note", "1人3問ずつ。かかった時間の合計が少ない人の勝ち。"));
  }

  function render() {
    area.innerHTML = "";
    if (setup === null) {
      renderSetup();
      return;
    }
    const p = currentPlayer();
    const round = Math.floor(game.turn / setup.players) + 1;
    const who = setup.players === 1 ? "あなたの" : NAMES[p] + "の";

    if (game.phase === "end") {
      area.appendChild(makeElement("p", "status", "結果"));
      const list = makeElement("ol", "sukima-result");
      const order = game.times.map(function (_, i) { return i; }).sort(function (a, b) { return total(a) - total(b); });
      for (const i of order) {
        list.appendChild(makeElement("li", "", (setup.players === 1 ? "合計" : NAMES[i] + "　") + total(i).toFixed(1) + " 秒（" + game.times[i].map(function (t) { return t.toFixed(1); }).join(" / ") + "）"));
      }
      area.appendChild(list);
    } else if (game.phase === "ready") {
      area.appendChild(makeElement("p", "status", who + "番（" + round + " / " + setup.rounds + " 問目）"));
      const box = makeElement("div", "mode-select");
      const go = makeElement("button", "big-button", "スタート！");
      go.addEventListener("click", startPuzzle);
      box.appendChild(go);
      area.appendChild(box);
    } else {
      const head = makeElement("p", "status");
      if (game.phase === "solved") {
        const sec = game.times[p][game.times[p].length - 1].toFixed(1);
        head.textContent = game.gaveUp ? "ざんねん… " + sec + " 秒になったよ" : "できた！ " + sec + " 秒";
      } else {
        head.textContent = who + "番（" + round + " / " + setup.rounds + " 問目）";
      }
      area.appendChild(head);
      if (game.phase === "solving") area.appendChild(makeElement("p", "sukima-timer", puzzle.seconds.toFixed(1) + " 秒"));

      const board = makeElement("div", "sukima-board");
      for (let r = 0; r < GRID; r++) {
        for (let c = 0; c < GRID; c++) {
          const cell = makeElement("div", "sukima-cell");
          cell.dataset.key = k(r, c);
          cell.addEventListener("mouseenter", function () {
            puzzle.hover = [r, c];
            paint();
          });
          cell.addEventListener("click", function () {
            if (game.phase !== "solving") return;
            puzzle.hover = [r, c];
            clickCell(r, c);
          });
          board.appendChild(cell);
        }
      }
      area.appendChild(board);

      if (game.phase === "solving") {
        const tray = makeElement("div", "kado-tray");
        puzzle.pieces.forEach(function (piece, i) {
          const b = makeElement("button", "kado-piece");
          if (i === puzzle.selected) b.classList.add("selected");
          if (piece.at !== null) b.classList.add("used");
          b.appendChild(makeMini(piece.shape, piece.color));
          b.addEventListener("click", function () {
            piece.at = null;
            puzzle.selected = i;
            render();
          });
          tray.appendChild(b);
        });
        area.appendChild(tray);

        const tools = makeElement("div", "buttons");
        const rot = makeElement("button", "small-button", "↻ 回す（R）");
        rot.addEventListener("click", function () { turnSelected(rotate); });
        const fl = makeElement("button", "small-button", "⇋ 裏返す（F）");
        fl.addEventListener("click", function () { turnSelected(flip); });
        const give = makeElement("button", "small-button", "あきらめる（" + GIVE_UP_SECONDS + "秒）");
        give.addEventListener("click", function () {
          if (confirm("あきらめますか？ " + GIVE_UP_SECONDS + " 秒になります")) finishPuzzle(GIVE_UP_SECONDS, true);
        });
        tools.appendChild(rot);
        tools.appendChild(fl);
        tools.appendChild(give);
        area.appendChild(tools);
        area.appendChild(makeElement("p", "mode-note", "ブロックを選んで、すきま（白いところ）を押して置く。置いたブロックを押すと外せる。"));
      } else {
        const box = makeElement("div", "buttons");
        const next = makeElement("button", "big-button", "次へ");
        next.addEventListener("click", nextTurn);
        box.appendChild(next);
        area.appendChild(box);
      }
      paint();
    }

    const buttons = makeElement("div", "buttons");
    const again = makeElement("button", "small-button", "最初から");
    again.addEventListener("click", function () {
      clearInterval(timer);
      setup = null;
      render();
    });
    buttons.appendChild(again);
    area.appendChild(buttons);
  }

  function turnSelected(fn) {
    const sel = puzzle.selected;
    if (sel === null || puzzle.pieces[sel].at !== null) return;
    puzzle.pieces[sel].shape = fn(puzzle.pieces[sel].shape);
    render();
  }

  document.addEventListener("keydown", function (event) {
    if (!area || area.dataset.game !== "sukima-puzzle" || !game || game.phase !== "solving") return;
    const key = event.key.toLowerCase();
    if (key === "r") turnSelected(rotate);
    if (key === "f") turnSelected(flip);
  });

  GAMES.push({
    id: "sukima-puzzle",
    name: "すきまパズル",
    players: "1〜4",
    origin: "ウボンゴ",
    description: "すきまをブロックでぴったり埋める早解き。交代でタイムを競う",
    howToPlay: "",
    start: function (gameArea) {
      area = gameArea;
      clearInterval(timer);
      setup = null;
      render();
    },
  });
})();
