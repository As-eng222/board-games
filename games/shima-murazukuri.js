// games/shima-murazukuri.js - 島の村づくり（仮の名前）
//
// 六角形のマスでできた島に、家と道を建てて村を広げる。
//   ・サイコロ2つを振って、出た数のマスのとなりに家があれば資源がもらえる（町なら2つ）
//   ・資源を使って、道・家・町を作る
//   ・7が出たら「嵐」。資源が8枚以上の人は半分なくなる。振った人は嵐をどこかのマスへ動かして、そのマスに家がある人から1枚もらう
//   ・家1点、町2点。先に8点になった人の勝ち
// 1つの画面で遊ぶので、資源はみんなに見えるままにしている。人どうしの交換はなし（島の市場と 4:1 で交換できる）。

(function () {
  const COLORS = ["#e0524f", "#3a7bd5", "#3a9a5b", "#8a55c4"];
  const NAMES = ["赤", "青", "緑", "紫"];
  const GOAL = 8;
  const RES = ["wood", "clay", "wheat", "fish", "stone"];
  const RES_NAMES = { wood: "木", clay: "粘土", wheat: "麦", fish: "魚", stone: "石" };
  const TILE_INFO = {
    wood: { name: "森", color: "#4f8a3c" },
    clay: { name: "粘土山", color: "#c0703a" },
    wheat: { name: "畑", color: "#e6c34a" },
    fish: { name: "入り江", color: "#4aa3d0" },
    stone: { name: "岩山", color: "#8a8a8a" },
    desert: { name: "砂浜", color: "#e8d9b0" },
  };
  const COST = {
    road: { wood: 1, clay: 1 },
    house: { wood: 1, clay: 1, wheat: 1, fish: 1 },
    town: { wheat: 2, stone: 3 },
  };
  const SIZE = 50; // 六角形の大きさ（SVG の中の長さ）

  function shuffle(list) {
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  }

  // ---------- 盤を作る ----------
  // マス（tile）・角（vertex = 家を建てる所）・辺（edge = 道を作る所）

  function buildBoard() {
    const kinds = shuffle(["wood", "wood", "wood", "wood", "clay", "clay", "clay", "wheat", "wheat", "wheat", "wheat",
      "fish", "fish", "fish", "fish", "stone", "stone", "stone", "desert"]);
    const numbers = shuffle([2, 3, 3, 4, 4, 5, 5, 6, 6, 8, 8, 9, 9, 10, 10, 11, 11, 12]);
    const tiles = [];
    const vertices = []; // { x, y, tiles: [], neighbors: [], owner, town }
    const edges = []; // { a, b, owner }
    const vertexIndex = new Map();

    function vertexAt(x, y) {
      const key = Math.round(x) + "," + Math.round(y);
      if (!vertexIndex.has(key)) {
        vertexIndex.set(key, vertices.length);
        vertices.push({ x: x, y: y, tiles: [], neighbors: [], owner: null, town: false });
      }
      return vertexIndex.get(key);
    }

    function addEdge(a, b) {
      const exists = edges.some(function (e) { return (e.a === a && e.b === b) || (e.a === b && e.b === a); });
      if (!exists) {
        edges.push({ a: a, b: b, owner: null });
        vertices[a].neighbors.push(b);
        vertices[b].neighbors.push(a);
      }
    }

    for (let q = -2; q <= 2; q++) {
      for (let r = -2; r <= 2; r++) {
        if (Math.abs(q + r) > 2) continue;
        const kind = kinds.pop();
        const tile = {
          kind: kind,
          number: kind === "desert" ? null : numbers.pop(),
          x: SIZE * Math.sqrt(3) * (q + r / 2),
          y: SIZE * 1.5 * r,
          corners: [],
        };
        for (let i = 0; i < 6; i++) {
          const angle = (Math.PI / 180) * (60 * i - 30);
          tile.corners.push(vertexAt(tile.x + SIZE * Math.cos(angle), tile.y + SIZE * Math.sin(angle)));
        }
        const index = tiles.length;
        tile.corners.forEach(function (v) { vertices[v].tiles.push(index); });
        for (let i = 0; i < 6; i++) addEdge(tile.corners[i], tile.corners[(i + 1) % 6]);
        tiles.push(tile);
      }
    }
    const storm = tiles.findIndex(function (t) { return t.kind === "desert"; });
    return { tiles: tiles, vertices: vertices, edges: edges, storm: storm };
  }

  // ---------- ゲームの状態 ----------

  let area;
  let count = null;
  let g;
  let firstPlayer = 0; // 先手（始める前に選ぶ）

  function newGame() {
    const board = buildBoard();
    g = Object.assign(board, {
      players: [],
      current: firstPlayer,
      // setup-house / setup-road（最初の配置）→ roll → (storm) → main
      phase: "setup-house",
      setupStep: 0, // 何回目の配置か
      lastHouse: null,
      mode: null, // main のときの「何を作るか」: road / house / town
      dice: null,
      log: "最初の家を建ててね（角の○を押す）",
      winner: null,
    });
    for (let i = 0; i < count; i++) {
      const hand = {};
      RES.forEach(function (r) { hand[r] = 0; });
      g.players.push({ hand: hand });
    }
  }

  // 最初の配置の順番: 先手から 1→2→3→3→2→1
  function setupOrder() {
    const order = [];
    for (let i = 0; i < count; i++) order.push((firstPlayer + i) % count);
    for (let i = count - 1; i >= 0; i--) order.push((firstPlayer + i) % count);
    return order;
  }

  function points(p) {
    let total = 0;
    for (const v of g.vertices) {
      if (v.owner === p) total += v.town ? 2 : 1;
    }
    return total;
  }

  function cardCount(p) {
    return RES.reduce(function (a, r) { return a + g.players[p].hand[r]; }, 0);
  }

  function canPay(p, cost) {
    return Object.keys(cost).every(function (r) { return g.players[p].hand[r] >= cost[r]; });
  }

  function pay(p, cost) {
    for (const r in cost) g.players[p].hand[r] -= cost[r];
  }

  // 家を建てられるか（となりの角に家があったらダメ）
  function canHouse(p, v, needRoad) {
    const vert = g.vertices[v];
    if (vert.owner !== null) return false;
    if (vert.neighbors.some(function (n) { return g.vertices[n].owner !== null; })) return false;
    if (!needRoad) return true;
    return g.edges.some(function (e) { return e.owner === p && (e.a === v || e.b === v); });
  }

  // 道を作れるか（自分の家か道につながっている）
  function canRoad(p, e) {
    const edge = g.edges[e];
    if (edge.owner !== null) return false;
    if (g.phase === "setup-road") return edge.a === g.lastHouse || edge.b === g.lastHouse;
    return [edge.a, edge.b].some(function (v) {
      if (g.vertices[v].owner === p) return true;
      if (g.vertices[v].owner !== null) return false; // 人の家ではつながらない
      return g.edges.some(function (o) { return o.owner === p && (o.a === v || o.b === v); });
    });
  }

  function checkWin() {
    if (points(g.current) >= GOAL) {
      g.winner = g.current;
      g.log = NAMES[g.current] + "が " + GOAL + " 点になった！";
    }
  }

  // ---------- 操作 ----------

  function clickVertex(v) {
    const p = g.current;
    if (g.winner !== null) return;
    if (g.phase === "setup-house") {
      if (!canHouse(p, v, false)) return;
      g.vertices[v].owner = p;
      g.lastHouse = v;
      // 2回目の家は、となりのマスの資源を1つずつもらえる
      if (g.setupStep >= count) {
        for (const t of g.vertices[v].tiles) {
          const kind = g.tiles[t].kind;
          if (kind !== "desert") g.players[p].hand[kind]++;
        }
      }
      g.phase = "setup-road";
      g.log = "家から道を1本のばしてね（辺を押す）";
    } else if (g.phase === "main" && g.mode === "house") {
      if (!canHouse(p, v, true) || !canPay(p, COST.house)) return;
      pay(p, COST.house);
      g.vertices[v].owner = p;
      g.mode = null;
      g.log = NAMES[p] + "が家を建てた";
      checkWin();
    } else if (g.phase === "main" && g.mode === "town") {
      const vert = g.vertices[v];
      if (vert.owner !== p || vert.town || !canPay(p, COST.town)) return;
      pay(p, COST.town);
      vert.town = true;
      g.mode = null;
      g.log = NAMES[p] + "が町にした";
      checkWin();
    }
    render();
  }

  function clickEdge(e) {
    const p = g.current;
    if (g.winner !== null) return;
    if (g.phase === "setup-road") {
      if (!canRoad(p, e)) return;
      g.edges[e].owner = p;
      g.setupStep++;
      const order = setupOrder();
      if (g.setupStep >= order.length) {
        g.current = firstPlayer;
        g.phase = "roll";
        g.log = "準備おしまい！ サイコロを振ってね";
      } else {
        g.current = order[g.setupStep];
        g.phase = "setup-house";
        g.log = (g.setupStep >= count ? "2つ目の" : "最初の") + "家を建ててね";
      }
    } else if (g.phase === "main" && g.mode === "road") {
      if (!canRoad(p, e) || !canPay(p, COST.road)) return;
      pay(p, COST.road);
      g.edges[e].owner = p;
      g.mode = null;
      g.log = NAMES[p] + "が道を作った";
    }
    render();
  }

  function roll() {
    const d1 = 1 + Math.floor(Math.random() * 6);
    const d2 = 1 + Math.floor(Math.random() * 6);
    const sum = d1 + d2;
    g.dice = [d1, d2];
    if (sum === 7) {
      // 嵐: 8枚以上持っている人は半分なくす（ランダム）
      const lost = [];
      g.players.forEach(function (pl, i) {
        let n = cardCount(i);
        if (n >= 8) {
          let drop = Math.floor(n / 2);
          lost.push(NAMES[i] + " −" + drop);
          while (drop > 0) {
            const have = RES.filter(function (r) { return pl.hand[r] > 0; });
            pl.hand[have[Math.floor(Math.random() * have.length)]]--;
            drop--;
          }
        }
      });
      g.phase = "storm";
      g.log = "7！ 嵐が来た。" + (lost.length ? "（" + lost.join("・") + "）" : "") + "嵐を動かすマスを押してね";
    } else {
      const got = [];
      g.tiles.forEach(function (t, ti) {
        if (t.number !== sum || ti === g.storm) return;
        for (const v of t.corners) {
          const vert = g.vertices[v];
          if (vert.owner === null) continue;
          const n = vert.town ? 2 : 1;
          g.players[vert.owner].hand[t.kind] += n;
          got.push(NAMES[vert.owner] + " " + RES_NAMES[t.kind] + "+" + n);
        }
      });
      g.phase = "main";
      g.log = sum + " が出た。" + (got.length ? got.join("、") : "だれももらえんかった");
    }
    render();
  }

  function clickTile(t) {
    if (g.phase !== "storm" || t === g.storm) return;
    g.storm = t;
    // そのマスに家がある人（自分以外）から1枚もらう
    const victims = [];
    for (const v of g.tiles[t].corners) {
      const o = g.vertices[v].owner;
      if (o !== null && o !== g.current && cardCount(o) > 0 && !victims.includes(o)) victims.push(o);
    }
    if (victims.length > 0) {
      const v = victims[Math.floor(Math.random() * victims.length)];
      const have = RES.filter(function (r) { return g.players[v].hand[r] > 0; });
      const r = have[Math.floor(Math.random() * have.length)];
      g.players[v].hand[r]--;
      g.players[g.current].hand[r]++;
      g.log = "嵐を動かして、" + NAMES[v] + "から" + RES_NAMES[r] + "を1枚もらった";
    } else {
      g.log = "嵐を動かした";
    }
    g.phase = "main";
    render();
  }

  function trade(give, get) {
    const hand = g.players[g.current].hand;
    if (hand[give] < 4 || give === get) return;
    hand[give] -= 4;
    hand[get] += 1;
    g.log = RES_NAMES[give] + "4枚を" + RES_NAMES[get] + "1枚に交換した";
    render();
  }

  function endTurn() {
    g.current = (g.current + 1) % count;
    g.phase = "roll";
    g.mode = null;
    g.dice = null;
    g.log = NAMES[g.current] + "の番。サイコロを振ってね";
    render();
  }

  // ---------- 画面 ----------

  const SVG = "http://www.w3.org/2000/svg";
  function svgEl(tag, attrs) {
    const el = document.createElementNS(SVG, tag); // SVG の部品は createElementNS で作る
    for (const k in attrs) el.setAttribute(k, attrs[k]);
    return el;
  }

  function renderBoard() {
    const svg = svgEl("svg", { viewBox: "-270 -240 540 480", class: "shima-board" });
    const p = g.current;

    // 海
    svg.appendChild(svgEl("rect", { x: -270, y: -240, width: 540, height: 480, rx: 20, fill: "#9fd3ea" }));

    g.tiles.forEach(function (t, ti) {
      const points = t.corners.map(function (v) { return g.vertices[v].x + "," + g.vertices[v].y; }).join(" ");
      const hex = svgEl("polygon", { points: points, fill: TILE_INFO[t.kind].color, stroke: "#f5ecd7", "stroke-width": 3 });
      if (g.phase === "storm" && ti !== g.storm) hex.classList.add("shima-pick");
      hex.addEventListener("click", function () { clickTile(ti); });
      svg.appendChild(hex);
      const label = svgEl("text", { x: t.x, y: t.y - 18, "text-anchor": "middle", class: "shima-tile-name" });
      label.textContent = TILE_INFO[t.kind].name;
      label.style.pointerEvents = "none";
      svg.appendChild(label);
      if (t.number !== null) {
        const hot = t.number === 6 || t.number === 8;
        svg.appendChild(svgEl("circle", { cx: t.x, cy: t.y + 6, r: 15, fill: "#fffaf0", "pointer-events": "none" }));
        const num = svgEl("text", { x: t.x, y: t.y + 12, "text-anchor": "middle", class: "shima-number" + (hot ? " hot" : "") });
        num.textContent = t.number;
        num.style.pointerEvents = "none";
        svg.appendChild(num);
      }
      if (ti === g.storm) {
        const storm = svgEl("text", { x: t.x, y: t.y + 40, "text-anchor": "middle", class: "shima-storm" });
        storm.textContent = "🌀";
        storm.style.pointerEvents = "none";
        svg.appendChild(storm);
      }
    });

    // 道
    const roadMode = g.phase === "setup-road" || (g.phase === "main" && g.mode === "road");
    g.edges.forEach(function (e, ei) {
      const a = g.vertices[e.a];
      const b = g.vertices[e.b];
      if (e.owner !== null) {
        svg.appendChild(svgEl("line", { x1: a.x, y1: a.y, x2: b.x, y2: b.y, stroke: COLORS[e.owner], "stroke-width": 9, "stroke-linecap": "round" }));
      } else if (roadMode && canRoad(p, ei)) {
        const line = svgEl("line", { x1: a.x, y1: a.y, x2: b.x, y2: b.y, class: "shima-spot", "stroke-width": 10, "stroke-linecap": "round" });
        line.addEventListener("click", function () { clickEdge(ei); });
        svg.appendChild(line);
      }
    });

    // 家・町
    const houseMode = g.phase === "setup-house" || (g.phase === "main" && g.mode === "house");
    g.vertices.forEach(function (v, vi) {
      if (v.owner !== null) {
        const size = v.town ? 13 : 9;
        const shape = v.town
          ? svgEl("rect", { x: v.x - size, y: v.y - size, width: size * 2, height: size * 2, rx: 3 })
          : svgEl("circle", { cx: v.x, cy: v.y, r: size });
        shape.setAttribute("fill", COLORS[v.owner]);
        shape.setAttribute("stroke", "white");
        shape.setAttribute("stroke-width", 3);
        if (g.phase === "main" && g.mode === "town" && v.owner === p && !v.town) {
          shape.classList.add("shima-pick");
          shape.addEventListener("click", function () { clickVertex(vi); });
        }
        svg.appendChild(shape);
      } else if (houseMode && canHouse(p, vi, g.phase === "main")) {
        const spot = svgEl("circle", { cx: v.x, cy: v.y, r: 9, class: "shima-spot-dot" });
        spot.addEventListener("click", function () { clickVertex(vi); });
        svg.appendChild(spot);
      }
    });
    return svg;
  }

  function pickFirstAndStart() {
    askFirstPlayer(area, NAMES.slice(0, count), function (first) {
      firstPlayer = first;
      newGame();
      render();
    });
  }

  function renderSetup() {
    area.appendChild(makeElement("p", "status", "何人で遊ぶ？"));
    const box = makeElement("div", "mode-select");
    for (let n = 2; n <= 4; n++) {
      const b = makeElement("button", "big-button", n + "人");
      b.addEventListener("click", function () {
        count = n;
        pickFirstAndStart();
      });
      box.appendChild(b);
    }
    area.appendChild(box);
  }

  function costText(cost) {
    return Object.keys(cost).map(function (r) { return RES_NAMES[r] + (cost[r] > 1 ? "×" + cost[r] : ""); }).join("+");
  }

  function render() {
    area.innerHTML = "";
    if (count === null) {
      renderSetup();
      return;
    }
    const p = g.current;
    const status = makeElement("p", "status");
    status.textContent = g.winner !== null ? NAMES[g.winner] + "の勝ち！" : NAMES[p] + "の番" + (g.dice ? "（🎲 " + g.dice[0] + "＋" + g.dice[1] + "）" : "");
    status.style.color = COLORS[g.winner !== null ? g.winner : p];
    area.appendChild(status);
    area.appendChild(makeElement("p", "mode-note", g.log));

    area.appendChild(renderBoard());

    // みんなの資源と点数
    const table = makeElement("div", "shima-players");
    g.players.forEach(function (pl, i) {
      const row = makeElement("div", "shima-player" + (i === p ? " active" : ""));
      const dot = makeElement("span", "cave-token");
      dot.style.background = COLORS[i];
      row.appendChild(dot);
      row.appendChild(makeElement("span", "shima-name", NAMES[i] + " " + points(i) + "点"));
      for (const r of RES) row.appendChild(makeElement("span", "shima-res res-" + r, RES_NAMES[r] + " " + pl.hand[r]));
      table.appendChild(row);
    });
    area.appendChild(table);

    const buttons = makeElement("div", "buttons");
    if (g.winner !== null) {
      const again = makeElement("button", "big-button", "もう一回あそぶ");
      again.addEventListener("click", pickFirstAndStart);
      buttons.appendChild(again);
    } else if (g.phase === "roll") {
      const r = makeElement("button", "big-button", "🎲 サイコロを振る");
      r.addEventListener("click", roll);
      buttons.appendChild(r);
    } else if (g.phase === "main") {
      const builds = [
        ["road", "道（" + costText(COST.road) + "）"],
        ["house", "家（" + costText(COST.house) + "）"],
        ["town", "町にする（" + costText(COST.town) + "）"],
      ];
      for (const [k, label] of builds) {
        const b = makeElement("button", "small-button" + (g.mode === k ? " current" : ""), label);
        b.disabled = !canPay(p, COST[k]);
        b.addEventListener("click", function () {
          g.mode = g.mode === k ? null : k;
          render();
        });
        buttons.appendChild(b);
      }
      const end = makeElement("button", "big-button", "番を終わる");
      end.addEventListener("click", endTurn);
      buttons.appendChild(end);
    }
    area.appendChild(buttons);

    if (g.phase === "main") {
      // 市場で 4:1 の交換
      const market = makeElement("div", "buttons shima-market");
      market.appendChild(makeElement("span", "", "市場で交換: "));
      const give = makeElement("select");
      const get = makeElement("select");
      for (const r of RES) {
        const o1 = makeElement("option", "", RES_NAMES[r] + "×4");
        o1.value = r;
        o1.disabled = g.players[p].hand[r] < 4;
        give.appendChild(o1);
        const o2 = makeElement("option", "", RES_NAMES[r] + "×1");
        o2.value = r;
        get.appendChild(o2);
      }
      const firstOk = RES.find(function (r) { return g.players[p].hand[r] >= 4; });
      if (firstOk) give.value = firstOk;
      market.appendChild(give);
      market.appendChild(makeElement("span", "", " → "));
      market.appendChild(get);
      const go = makeElement("button", "small-button", "交換");
      go.disabled = !firstOk;
      go.addEventListener("click", function () { trade(give.value, get.value); });
      market.appendChild(go);
      area.appendChild(market);
    }

    const change = makeElement("div", "buttons");
    const cb = makeElement("button", "small-button", "人数を変える");
    cb.addEventListener("click", function () {
      if (confirm("今のゲームをやめますか？")) {
        count = null;
        render();
      }
    });
    change.appendChild(cb);
    area.appendChild(change);
    area.appendChild(makeElement("p", "mode-note", "家1点・町2点。先に" + GOAL + "点で勝ち。家どうしは1つ以上はなす。7が出たら嵐（資源8枚以上の人は半分なくなる）。"));
  }

  GAMES.push({
    id: "shima-murazukuri",
    name: "島の村づくり",
    players: "2〜4",
    description: "サイコロで資源を集めて、道・家・町を作って村を広げる（簡単版）",
    howToPlay: "",
    start: function (gameArea) {
      area = gameArea;
      count = null;
      render();
    },
  });
})();
