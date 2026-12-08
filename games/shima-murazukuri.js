// games/shima-murazukuri.js - 島の村づくり（仮の名前）
//
// 六角形のマスでできた島に、家と道を建てて村を広げる。
//   ・サイコロ2つを振って、出た数のマスのとなりに家があれば資源がもらえる（町なら2つ）
//   ・資源を使って、道・家・町を作る。市場で 4:1 の交換、ほかの人との交換もできる
//   ・7が出たら「嵐」。資源が8枚以上の人は半分なくなる。振った人は嵐をどこかのマスへ動かして、そのマスに家がある人から1枚もらう
//   ・家1点、町2点。先に8点になった人の勝ち
// 遊び方は2つ。
//   ・この端末で遊ぶ: 1つの画面をみんなで見る（手札は見せ合う）
//   ・オンライン: 親機が部屋を作り、子機が部屋コードで入る。手札は自分の端末にだけ出る（online.js を使う）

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

  // =====================================================================
  // ゲームの状態とルール
  //   ゲームを進めるのは「この端末で遊ぶ」か「オンラインの親機」だけ。
  //   操作は全部 { type: "...", ... } の形（action）にして apply() に渡す。
  // =====================================================================

  let area;
  let g = null; // ゲームの状態（オンラインの子機は親機から届いたものを持つ）

  function newGame(names, first) {
    const board = buildBoard();
    g = Object.assign(board, {
      names: names, // 表示する名前
      count: names.length,
      first: first,
      players: [],
      current: first,
      // setup-house / setup-road（最初の配置）→ roll → (storm) → main
      phase: "setup-house",
      setupStep: 0,
      lastHouse: null,
      dice: null,
      offer: null, // 人どうしの交換の申しこみ { give: {...}, want: {...} }
      log: "最初の家を建ててね（角の○を押す）",
      winner: null,
    });
    for (let i = 0; i < names.length; i++) {
      const hand = {};
      RES.forEach(function (r) { hand[r] = 0; });
      g.players.push({ hand: hand });
    }
  }

  function nameOf(p) {
    return g.names[p];
  }

  // 最初の配置の順番: 先手から 1→2→3→3→2→1
  function setupOrder() {
    const order = [];
    for (let i = 0; i < g.count; i++) order.push((g.first + i) % g.count);
    for (let i = g.count - 1; i >= 0; i--) order.push((g.first + i) % g.count);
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
    const pl = g.players[p];
    if (pl.hand === null) return pl.handCount; // 子機では、ほかの人の手札は枚数だけ分かる
    return RES.reduce(function (a, r) { return a + pl.hand[r]; }, 0);
  }

  function canPay(p, cost) {
    const hand = g.players[p].hand;
    if (hand === null) return false;
    return Object.keys(cost).every(function (r) { return hand[r] >= cost[r]; });
  }

  function pay(p, cost) {
    for (const r in cost) g.players[p].hand[r] -= cost[r];
  }

  function receive(p, cost) {
    for (const r in cost) g.players[p].hand[r] += cost[r];
  }

  function costText(cost) {
    const parts = Object.keys(cost).filter(function (r) { return cost[r] > 0; }).map(function (r) {
      return RES_NAMES[r] + (cost[r] > 1 ? "×" + cost[r] : "");
    });
    return parts.length ? parts.join("+") : "なし";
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
      g.log = nameOf(g.current) + "が " + GOAL + " 点になった！";
    }
  }

  function randomRes(p) {
    const have = RES.filter(function (r) { return g.players[p].hand[r] > 0; });
    return have[Math.floor(Math.random() * have.length)];
  }

  // 操作を1つ実行する。actor = 操作した人の番号。ルールに合わないときは何もしない
  function apply(a, actor) {
    if (g === null || g.winner !== null) return;
    const p = g.current;
    const myTurn = actor === p;

    if (a.type === "house" && myTurn) {
      if (g.phase === "setup-house") {
        if (!canHouse(p, a.v, false)) return;
        g.vertices[a.v].owner = p;
        g.lastHouse = a.v;
        // 2回目の家は、となりのマスの資源を1つずつもらえる
        if (g.setupStep >= g.count) {
          for (const t of g.vertices[a.v].tiles) {
            const kind = g.tiles[t].kind;
            if (kind !== "desert") g.players[p].hand[kind]++;
          }
        }
        g.phase = "setup-road";
        g.log = "家から道を1本のばしてね（辺を押す）";
      } else if (g.phase === "main") {
        if (!canHouse(p, a.v, true) || !canPay(p, COST.house)) return;
        pay(p, COST.house);
        g.vertices[a.v].owner = p;
        g.log = nameOf(p) + "が家を建てた";
        checkWin();
      }
    } else if (a.type === "town" && myTurn && g.phase === "main") {
      const vert = g.vertices[a.v];
      if (vert.owner !== p || vert.town || !canPay(p, COST.town)) return;
      pay(p, COST.town);
      vert.town = true;
      g.log = nameOf(p) + "が町にした";
      checkWin();
    } else if (a.type === "road" && myTurn) {
      if (g.phase === "setup-road") {
        if (!canRoad(p, a.e)) return;
        g.edges[a.e].owner = p;
        g.setupStep++;
        const order = setupOrder();
        if (g.setupStep >= order.length) {
          g.current = g.first;
          g.phase = "roll";
          g.log = "準備おしまい！ " + nameOf(g.current) + "からサイコロを振ってね";
        } else {
          g.current = order[g.setupStep];
          g.phase = "setup-house";
          g.log = nameOf(g.current) + "は" + (g.setupStep >= g.count ? "2つ目の" : "最初の") + "家を建ててね";
        }
      } else if (g.phase === "main") {
        if (!canRoad(p, a.e) || !canPay(p, COST.road)) return;
        pay(p, COST.road);
        g.edges[a.e].owner = p;
        g.log = nameOf(p) + "が道を作った";
      }
    } else if (a.type === "roll" && myTurn && g.phase === "roll") {
      roll();
    } else if (a.type === "storm" && myTurn && g.phase === "storm") {
      moveStorm(a.t);
    } else if (a.type === "trade4" && myTurn && g.phase === "main") {
      const hand = g.players[p].hand;
      if (!RES.includes(a.give) || !RES.includes(a.get) || hand[a.give] < 4 || a.give === a.get) return;
      hand[a.give] -= 4;
      hand[a.get] += 1;
      g.log = nameOf(p) + "が市場で" + RES_NAMES[a.give] + "4枚を" + RES_NAMES[a.get] + "1枚に交換した";
    } else if (a.type === "offer" && myTurn && g.phase === "main") {
      const give = cleanCost(a.give);
      const want = cleanCost(a.want);
      if (!give || !want || !canPay(p, give)) return;
      g.offer = { give: give, want: want };
      g.log = nameOf(p) + "が交換を申しこんだ: " + costText(give) + " を出すけえ " + costText(want) + " ちょうだい";
    } else if (a.type === "cancelOffer" && myTurn) {
      g.offer = null;
      g.log = "交換の申しこみを取り消した";
    } else if (a.type === "accept" && !myTurn && g.offer !== null && g.phase === "main") {
      if (!canPay(actor, g.offer.want) || !canPay(p, g.offer.give)) return;
      pay(p, g.offer.give);
      receive(actor, g.offer.give);
      pay(actor, g.offer.want);
      receive(p, g.offer.want);
      g.log = nameOf(actor) + "が交換を受けた！";
      g.offer = null;
    } else if (a.type === "end" && myTurn && g.phase === "main") {
      g.current = (g.current + 1) % g.count;
      g.phase = "roll";
      g.dice = null;
      g.offer = null;
      g.log = nameOf(g.current) + "の番。サイコロを振ってね";
    }
  }

  // 子機から届いた数字を、正しい形にそろえる（変な値はしめ出す）
  function cleanCost(c) {
    if (!c || typeof c !== "object") return null;
    const out = {};
    let total = 0;
    for (const r of RES) {
      const n = Math.floor(Number(c[r]) || 0);
      if (n < 0 || n > 19) return null;
      if (n > 0) out[r] = n;
      total += n;
    }
    return total > 0 ? out : null;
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
        let drop = cardCount(i) >= 8 ? Math.floor(cardCount(i) / 2) : 0;
        if (drop > 0) lost.push(nameOf(i) + " −" + drop);
        while (drop > 0) {
          pl.hand[randomRes(i)]--;
          drop--;
        }
      });
      g.phase = "storm";
      g.log = "7！ 嵐が来た。" + (lost.length ? "（" + lost.join("・") + "）" : "") + nameOf(g.current) + "は嵐を動かすマスを押してね";
    } else {
      const got = [];
      g.tiles.forEach(function (t, ti) {
        if (t.number !== sum || ti === g.storm) return;
        for (const v of t.corners) {
          const vert = g.vertices[v];
          if (vert.owner === null) continue;
          const n = vert.town ? 2 : 1;
          g.players[vert.owner].hand[t.kind] += n;
          got.push(nameOf(vert.owner) + " " + RES_NAMES[t.kind] + "+" + n);
        }
      });
      g.phase = "main";
      g.log = sum + " が出た。" + (got.length ? got.join("、") : "だれももらえんかった");
    }
  }

  function moveStorm(t) {
    if (typeof t !== "number" || t < 0 || t >= g.tiles.length || t === g.storm) return;
    g.storm = t;
    // そのマスに家がある人（自分以外）から1枚もらう
    const victims = [];
    for (const v of g.tiles[t].corners) {
      const o = g.vertices[v].owner;
      if (o !== null && o !== g.current && cardCount(o) > 0 && !victims.includes(o)) victims.push(o);
    }
    if (victims.length > 0) {
      const v = victims[Math.floor(Math.random() * victims.length)];
      const r = randomRes(v);
      g.players[v].hand[r]--;
      g.players[g.current].hand[r]++;
      g.log = "嵐を動かして、" + nameOf(v) + "から1枚もらった";
    } else {
      g.log = "嵐を動かした";
    }
    g.phase = "main";
  }

  // =====================================================================
  // 遊び方（この端末 / オンラインの親機 / オンラインの子機）
  // =====================================================================

  // net.role: "local"（この端末で遊ぶ）/ "host"（親機）/ "client"（子機）
  // net.seat: この端末の人の番号。local は null、親機が盤を映すだけなら -1
  let net = { role: "local", seat: null };
  let screen = "menu"; // menu / host-lobby / join / client-wait / game
  let cheered = false; // 勝ったときのお祝いをもう出したか
  let ui = { mode: null, offerGive: {}, offerWant: {}, error: "" }; // この端末だけの画面の状態

  function resetUi() {
    ui.mode = null;
    ui.offerGive = {};
    ui.offerWant = {};
  }

  // ボタンが押されたら、ここに操作を送る
  function send(action) {
    if (net.role === "client") {
      net.link.send({ type: "act", action: action });
      ui.mode = null;
      return;
    }
    const actor = action.as !== undefined && net.role === "local" ? action.as : net.role === "local" ? g.current : net.seat;
    apply(action, actor);
    ui.mode = null;
    if (net.role === "host") broadcast();
    render();
  }

  // ---------- 親機 ----------

  // 子機ごとに「その人に見せてよい状態」を作る（ほかの人の手札は枚数だけ）
  function viewFor(seat) {
    const copy = JSON.parse(JSON.stringify(g)); // Python の copy.deepcopy
    copy.players.forEach(function (pl, i) {
      if (i !== seat) {
        pl.handCount = RES.reduce(function (a, r) { return a + pl.hand[r]; }, 0);
        pl.hand = null;
      }
    });
    return copy;
  }

  function broadcast() {
    for (const m of net.members) {
      if (m.seat !== undefined) net.link.sendTo(m.id, { type: "state", state: viewFor(m.seat), seat: m.seat });
      else net.link.sendTo(m.id, { type: "lobby", names: lobbyNames() });
    }
  }

  function lobbyNames() {
    const names = [];
    if (net.hostPlays) names.push(net.hostName + "（親機）");
    for (const m of net.members) names.push(m.name);
    return names;
  }

  function startHost() {
    // 一覧画面の「みんなの部屋」に入っていたら、その部屋を使う
    const inRoom = typeof Room !== "undefined" && Room.role === "host";
    net = { role: "host", seat: null, members: [], hostPlays: true, hostName: inRoom ? Room.name : "親機の人", code: null, link: null, inRoom: inRoom };
    screen = "host-lobby";
    ui.error = "";
    net.link = (inRoom ? Room.hostLink : Online.host)({
      onReady: function (code) {
        net.code = code;
        render();
      },
      onJoin: function (id, name) {
        // ゲーム中に、同じ名前の人が入り直したら同じ席にもどす
        const old = net.members.find(function (m) { return m.name === name && !m.connected; });
        if (old && g !== null) {
          old.id = id;
          old.connected = true;
          g.log = name + "がもどってきた";
        } else if (g === null) {
          net.members.push({ id: id, name: name, connected: true });
        } else {
          net.link.sendTo(id, { type: "error", text: "もうゲームが始まっとるよ" });
          return;
        }
        broadcast();
        render();
      },
      onMessage: function (id, msg) {
        const m = net.members.find(function (x) { return x.id === id; });
        if (!m || m.seat === undefined || msg.type !== "act") return;
        apply(msg.action, m.seat);
        broadcast();
        render();
      },
      onLeave: function (id) {
        const m = net.members.find(function (x) { return x.id === id; });
        if (!m) return;
        if (g === null) {
          net.members = net.members.filter(function (x) { return x !== m; });
        } else {
          m.connected = false;
          g.log = m.name + "の通信が切れた（同じ名前で入り直せるよ）";
          broadcast();
        }
        render();
      },
      onError: function (text) {
        ui.error = text;
        render();
      },
    });
    render();
  }

  function hostStartGame() {
    const names = [];
    const seats = [];
    if (net.hostPlays) {
      names.push(net.hostName);
      seats.push("host");
    }
    for (const m of net.members) {
      names.push(m.name);
      seats.push(m);
    }
    screen = "picking"; // 選んでいる間に通信が来ても、画面を描き直さないように
    askFirstPlayer(area, names, function (first) {
      seats.forEach(function (s, i) {
        if (s === "host") net.seat = i;
        else s.seat = i;
      });
      if (!net.hostPlays) net.seat = -1;
      newGame(names, first);
      screen = "game";
      broadcast();
      render();
    });
  }

  // ---------- 子機 ----------

  function joinRoom(code, name) {
    const inRoom = typeof Room !== "undefined" && Room.role === "client";
    net = { role: "client", seat: null, link: null, inRoom: inRoom };
    screen = "client-wait";
    ui.error = "";
    ui.waitNames = [];
    const handlers = {
      onOpen: function () {
        render();
      },
      onMessage: function (msg) {
        if (msg.type === "lobby") {
          ui.waitNames = msg.names;
        } else if (msg.type === "state") {
          g = msg.state;
          net.seat = msg.seat;
          screen = "game";
        } else if (msg.type === "error") {
          ui.error = msg.text;
        }
        render();
      },
      onClose: function () {
        ui.error = "親機との通信が切れた";
        render();
      },
      onError: function (text) {
        ui.error = text;
        screen = "join";
        render();
      },
    };
    net.link = inRoom ? Room.clientLink(handlers) : Online.join(code, name, handlers);
    render();
  }

  function leaveOnline() {
    if (net.link) net.link.close();
    net = { role: "local", seat: null };
    g = null;
    screen = "menu";
    resetUi();
    render();
  }

  // =====================================================================
  // 画面
  // =====================================================================

  const SVG = "http://www.w3.org/2000/svg";
  function svgEl(tag, attrs) {
    const el = document.createElementNS(SVG, tag); // SVG の部品は createElementNS で作る
    for (const k in attrs) el.setAttribute(k, attrs[k]);
    return el;
  }

  // この端末で、今の番の操作をしてよいか
  function canControl() {
    if (g === null || g.winner !== null) return false;
    if (net.role === "local") return true;
    return net.seat === g.current;
  }

  // この端末で見える手札の持ち主か
  function canSeeHand(p) {
    if (net.role === "local") return true;
    return net.seat === p;
  }

  function renderBoard() {
    const svg = svgEl("svg", { viewBox: "-270 -240 540 480", class: "shima-board" });
    const p = g.current;
    const control = canControl();

    svg.appendChild(svgEl("rect", { x: -270, y: -240, width: 540, height: 480, rx: 20, fill: "#9fd3ea" }));

    g.tiles.forEach(function (t, ti) {
      const pts = t.corners.map(function (v) { return g.vertices[v].x + "," + g.vertices[v].y; }).join(" ");
      const hex = svgEl("polygon", { points: pts, fill: TILE_INFO[t.kind].color, stroke: "#f5ecd7", "stroke-width": 3 });
      if (control && g.phase === "storm" && ti !== g.storm) {
        hex.classList.add("shima-pick");
        hex.addEventListener("click", function () { send({ type: "storm", t: ti }); });
      }
      svg.appendChild(hex);
      const label = svgEl("text", { x: t.x, y: t.y - 18, "text-anchor": "middle", class: "shima-tile-name", "pointer-events": "none" });
      label.textContent = TILE_INFO[t.kind].name;
      svg.appendChild(label);
      if (t.number !== null) {
        const hot = t.number === 6 || t.number === 8;
        svg.appendChild(svgEl("circle", { cx: t.x, cy: t.y + 6, r: 15, fill: "#fffaf0", "pointer-events": "none" }));
        const num = svgEl("text", { x: t.x, y: t.y + 12, "text-anchor": "middle", class: "shima-number" + (hot ? " hot" : ""), "pointer-events": "none" });
        num.textContent = t.number;
        svg.appendChild(num);
      }
      if (ti === g.storm) {
        const storm = svgEl("text", { x: t.x, y: t.y + 40, "text-anchor": "middle", class: "shima-storm", "pointer-events": "none" });
        storm.textContent = "🌀";
        svg.appendChild(storm);
      }
    });

    const roadMode = control && (g.phase === "setup-road" || (g.phase === "main" && ui.mode === "road"));
    g.edges.forEach(function (e, ei) {
      const a = g.vertices[e.a];
      const b = g.vertices[e.b];
      if (e.owner !== null) {
        svg.appendChild(svgEl("line", { x1: a.x, y1: a.y, x2: b.x, y2: b.y, stroke: COLORS[e.owner], "stroke-width": 9, "stroke-linecap": "round" }));
      } else if (roadMode && canRoad(p, ei)) {
        const line = svgEl("line", { x1: a.x, y1: a.y, x2: b.x, y2: b.y, class: "shima-spot", "stroke-width": 10, "stroke-linecap": "round" });
        line.addEventListener("click", function () { send({ type: "road", e: ei }); });
        svg.appendChild(line);
      }
    });

    const houseMode = control && (g.phase === "setup-house" || (g.phase === "main" && ui.mode === "house"));
    g.vertices.forEach(function (v, vi) {
      if (v.owner !== null) {
        const size = v.town ? 13 : 9;
        const shape = v.town
          ? svgEl("rect", { x: v.x - size, y: v.y - size, width: size * 2, height: size * 2, rx: 3 })
          : svgEl("circle", { cx: v.x, cy: v.y, r: size });
        shape.setAttribute("fill", COLORS[v.owner]);
        shape.setAttribute("stroke", "white");
        shape.setAttribute("stroke-width", 3);
        if (control && g.phase === "main" && ui.mode === "town" && v.owner === p && !v.town) {
          shape.classList.add("shima-pick");
          shape.addEventListener("click", function () { send({ type: "town", v: vi }); });
        }
        svg.appendChild(shape);
      } else if (houseMode && canHouse(p, vi, g.phase === "main")) {
        const spot = svgEl("circle", { cx: v.x, cy: v.y, r: 9, class: "shima-spot-dot" });
        spot.addEventListener("click", function () { send({ type: "house", v: vi }); });
        svg.appendChild(spot);
      }
    });
    return svg;
  }

  function renderPlayers() {
    const table = makeElement("div", "shima-players");
    g.players.forEach(function (pl, i) {
      const row = makeElement("div", "shima-player" + (i === g.current ? " active" : ""));
      const dot = makeElement("span", "cave-token");
      dot.style.background = COLORS[i];
      row.appendChild(dot);
      row.appendChild(makeElement("span", "shima-name", nameOf(i) + (i === net.seat ? "（あなた）" : "") + " " + points(i) + "点"));
      if (canSeeHand(i) && pl.hand !== null) {
        for (const r of RES) row.appendChild(makeElement("span", "shima-res res-" + r, RES_NAMES[r] + " " + pl.hand[r]));
      } else {
        row.appendChild(makeElement("span", "shima-hidden", "手札 " + cardCount(i) + " 枚"));
      }
      table.appendChild(row);
    });
    return table;
  }

  // 交換の申しこみがあるときの表示
  function renderOffer() {
    const box = makeElement("div", "shima-offer");
    box.appendChild(makeElement("p", "", "🤝 " + nameOf(g.current) + "の申しこみ: " + costText(g.offer.give) + " を出すけえ、" + costText(g.offer.want) + " ちょうだい"));
    const buttons = makeElement("div", "buttons");
    // 受けられる人（この端末で操作してよい人）にだけボタンを出す
    for (let i = 0; i < g.count; i++) {
      if (i === g.current) continue;
      if (net.role !== "local" && net.seat !== i) continue;
      const b = makeElement("button", "small-button", (net.role === "local" ? nameOf(i) + "が" : "") + "受ける");
      b.disabled = !canPay(i, g.offer.want);
      b.addEventListener("click", function () { send({ type: "accept", as: i }); });
      buttons.appendChild(b);
    }
    if (canControl()) {
      const cancel = makeElement("button", "small-button", "取り消す");
      cancel.addEventListener("click", function () { send({ type: "cancelOffer" }); });
      buttons.appendChild(cancel);
    }
    box.appendChild(buttons);
    return box;
  }

  // 交換の申しこみを作るところ
  function renderOfferMaker() {
    const box = makeElement("details", "shima-offer-maker");
    box.open = ui.offerOpen === true;
    box.addEventListener("toggle", function () { ui.offerOpen = box.open; });
    box.appendChild(makeElement("summary", "", "🤝 ほかの人に交換を申しこむ"));
    const hand = g.players[g.current].hand;
    const grid = makeElement("div", "shima-offer-grid");
    grid.appendChild(makeElement("span", "", ""));
    grid.appendChild(makeElement("span", "shima-offer-head", "出す"));
    grid.appendChild(makeElement("span", "shima-offer-head", "ほしい"));
    for (const r of RES) {
      grid.appendChild(makeElement("span", "shima-res res-" + r, RES_NAMES[r]));
      for (const [store, max] of [[ui.offerGive, hand[r]], [ui.offerWant, 9]]) {
        const cell = makeElement("span", "shima-stepper");
        const minus = makeElement("button", "small-button", "−");
        const n = makeElement("span", "", String(store[r] || 0));
        const plus = makeElement("button", "small-button", "＋");
        minus.addEventListener("click", function () { store[r] = Math.max(0, (store[r] || 0) - 1); render(); });
        plus.addEventListener("click", function () { store[r] = Math.min(max, (store[r] || 0) + 1); render(); });
        cell.appendChild(minus);
        cell.appendChild(n);
        cell.appendChild(plus);
        grid.appendChild(cell);
      }
    }
    box.appendChild(grid);
    const go = makeElement("button", "small-button", "申しこむ");
    go.addEventListener("click", function () {
      send({ type: "offer", give: ui.offerGive, want: ui.offerWant });
      ui.offerGive = {};
      ui.offerWant = {};
    });
    box.appendChild(go);
    return box;
  }

  function renderMarket() {
    const p = g.current;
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
    go.addEventListener("click", function () { send({ type: "trade4", give: give.value, get: get.value }); });
    market.appendChild(go);
    return market;
  }

  function renderGame() {
    const p = g.current;
    const status = makeElement("p", "status");
    if (g.winner !== null) {
      status.textContent = nameOf(g.winner) + "の勝ち！";
    } else {
      let who = nameOf(p) + "の番";
      if (net.role !== "local" && net.seat === p) who = "あなたの番！";
      status.textContent = who + (g.dice ? "（🎲 " + g.dice[0] + "＋" + g.dice[1] + "）" : "");
    }
    status.style.color = COLORS[g.winner !== null ? g.winner : p];
    area.appendChild(status);
    // 勝ったら1回だけお祝い
    if (g.winner === null) cheered = false;
    else if (!cheered) {
      cheered = true;
      setTimeout(function () {
        celebrate(status.textContent);
      }, 0);
    }
    if (net.role !== "local") {
      area.appendChild(makeElement("p", "mode-note", net.role === "host" ? "オンライン（部屋コード " + net.code + "）" : "オンライン（子機）"));
    }
    area.appendChild(makeElement("p", "mode-note", g.log));
    if (ui.error) area.appendChild(makeElement("p", "mode-note shima-error", ui.error));

    area.appendChild(renderBoard());
    area.appendChild(renderPlayers());
    if (g.offer !== null && g.winner === null) area.appendChild(renderOffer());

    const buttons = makeElement("div", "buttons");
    const control = canControl();
    if (g.winner !== null) {
      if (net.role !== "client") {
        const again = makeElement("button", "big-button", "もう一回あそぶ");
        again.addEventListener("click", function () {
          if (net.role === "local") pickLocal(g.count);
          else hostStartGame();
        });
        buttons.appendChild(again);
      }
    } else if (control && g.phase === "roll") {
      const r = makeElement("button", "big-button", "🎲 サイコロを振る");
      r.addEventListener("click", function () { send({ type: "roll" }); });
      buttons.appendChild(r);
    } else if (control && g.phase === "main") {
      const builds = [
        ["road", "道（" + costText(COST.road) + "）"],
        ["house", "家（" + costText(COST.house) + "）"],
        ["town", "町にする（" + costText(COST.town) + "）"],
      ];
      for (const [k, label] of builds) {
        const b = makeElement("button", "small-button" + (ui.mode === k ? " current" : ""), label);
        b.disabled = !canPay(p, COST[k]);
        b.addEventListener("click", function () {
          ui.mode = ui.mode === k ? null : k;
          render();
        });
        buttons.appendChild(b);
      }
      const end = makeElement("button", "big-button", "番を終わる");
      end.addEventListener("click", function () { send({ type: "end" }); });
      buttons.appendChild(end);
    } else if (!control && g.winner === null) {
      buttons.appendChild(makeElement("p", "mode-note", nameOf(p) + "の番を待っとるよ"));
    }
    area.appendChild(buttons);

    if (control && g.phase === "main") {
      area.appendChild(renderMarket());
      if (g.offer === null) area.appendChild(renderOfferMaker());
    }

    const change = makeElement("div", "buttons");
    const cb = makeElement("button", "small-button", net.role === "local" ? "人数を変える" : "オンラインをやめる");
    cb.addEventListener("click", function () {
      if (confirm("今のゲームをやめますか？")) leaveOnline();
    });
    change.appendChild(cb);
    area.appendChild(change);
    area.appendChild(makeElement("p", "mode-note", "家1点・町2点。先に" + GOAL + "点で勝ち。家どうしは1つ以上はなす。7が出たら嵐（資源8枚以上の人は半分なくなる）。"));
  }

  function pickLocal(n) {
    const names = NAMES.slice(0, n);
    askFirstPlayer(area, names, function (first) {
      net = { role: "local", seat: null };
      newGame(names, first);
      screen = "game";
      resetUi();
      render();
    });
  }

  function renderMenu() {
    area.appendChild(makeElement("p", "status", "この端末で遊ぶ（何人？）"));
    const box = makeElement("div", "mode-select");
    for (let n = 2; n <= 4; n++) {
      const b = makeElement("button", "big-button", n + "人");
      b.addEventListener("click", function () { pickLocal(n); });
      box.appendChild(b);
    }
    area.appendChild(box);

    area.appendChild(makeElement("p", "status", "オンラインで遊ぶ"));
    area.appendChild(makeElement("p", "mode-note", "それぞれのスマホに自分の手札だけが出ます。部屋コードを知っている人だけ入れます。"));
    const online = makeElement("div", "mode-select");
    if (!Online.available()) {
      online.appendChild(makeElement("p", "mode-note shima-error", "オンラインの部品が読みこめんかった（インターネットにつながっとる？）"));
    } else {
      const hostB = makeElement("button", "big-button", "部屋を作る（親機）");
      hostB.addEventListener("click", startHost);
      const joinB = makeElement("button", "big-button", "部屋に入る（子機）");
      joinB.addEventListener("click", function () {
        screen = "join";
        ui.error = "";
        render();
      });
      online.appendChild(hostB);
      online.appendChild(joinB);
    }
    area.appendChild(online);
  }

  function renderHostLobby() {
    if (net.inRoom) {
      area.appendChild(makeElement("p", "status", "部屋 " + net.code + " のみんなで遊ぶよ"));
      area.appendChild(makeElement("p", "mode-note", "みんなのスマホにもこのゲームが開いたよ。名前が出そろったら始めてね"));
    } else {
      area.appendChild(makeElement("p", "status", "部屋を作ったよ"));
      area.appendChild(makeElement("p", "shima-code", net.code ? net.code : "…"));
      area.appendChild(makeElement("p", "mode-note", "みんなは自分のスマホで同じアプリを開いて「部屋に入る」→ この部屋コードを入れてね"));
    }
    if (ui.error) area.appendChild(makeElement("p", "mode-note shima-error", ui.error));

    const me = makeElement("div", "shima-lobby-me");
    const check = makeElement("input");
    check.type = "checkbox";
    check.checked = net.hostPlays;
    check.addEventListener("change", function () {
      net.hostPlays = check.checked;
      broadcast();
      render();
    });
    const label = makeElement("label");
    label.appendChild(check);
    label.appendChild(document.createTextNode(" この端末の人も遊ぶ　名前: "));
    me.appendChild(label);
    const nameInput = makeElement("input");
    nameInput.value = net.hostName;
    nameInput.maxLength = 10;
    nameInput.addEventListener("change", function () {
      net.hostName = nameInput.value.trim() || "親機の人";
      broadcast();
    });
    me.appendChild(nameInput);
    area.appendChild(me);
    area.appendChild(makeElement("p", "mode-note", "チェックを外すと、この端末は盤を映すだけ（テレビ用）になるよ"));

    const list = makeElement("ul", "shima-lobby-list");
    for (const n of lobbyNames()) list.appendChild(makeElement("li", "", n));
    area.appendChild(list);

    const count = lobbyNames().length;
    const box = makeElement("div", "buttons");
    const start = makeElement("button", "big-button", "この " + count + " 人で始める");
    start.disabled = count < 2 || count > 4;
    start.addEventListener("click", hostStartGame);
    box.appendChild(start);
    const cancel = makeElement("button", "small-button", "やめる");
    cancel.addEventListener("click", leaveOnline);
    box.appendChild(cancel);
    area.appendChild(box);
    if (count > 4) area.appendChild(makeElement("p", "mode-note shima-error", "遊べるのは4人までよ"));
  }

  function renderJoin() {
    area.appendChild(makeElement("p", "status", "部屋に入る"));
    if (ui.error) area.appendChild(makeElement("p", "mode-note shima-error", ui.error));
    const form = makeElement("div", "shima-join");
    const code = makeElement("input");
    code.placeholder = "部屋コード（4文字）";
    code.maxLength = 4;
    code.autocapitalize = "characters";
    const name = makeElement("input");
    name.placeholder = "あなたの名前";
    name.maxLength = 10;
    name.value = localStorage.getItem("bg-name") || ""; // 前に入れた名前を覚えておく
    const go = makeElement("button", "big-button", "入る");
    go.addEventListener("click", function () {
      if (code.value.trim().length !== 4 || !name.value.trim()) {
        ui.error = "部屋コード（4文字）と名前を入れてね";
        render();
        return;
      }
      localStorage.setItem("bg-name", name.value.trim());
      joinRoom(code.value, name.value.trim());
    });
    form.appendChild(code);
    form.appendChild(name);
    form.appendChild(go);
    area.appendChild(form);
    const back = makeElement("button", "small-button", "もどる");
    back.addEventListener("click", function () {
      screen = "menu";
      render();
    });
    area.appendChild(back);
  }

  function renderClientWait() {
    area.appendChild(makeElement("p", "status", "親機が始めるのを待っとるよ"));
    if (ui.error) area.appendChild(makeElement("p", "mode-note shima-error", ui.error));
    const list = makeElement("ul", "shima-lobby-list");
    for (const n of ui.waitNames || []) list.appendChild(makeElement("li", "", n));
    area.appendChild(list);
    const back = makeElement("button", "small-button", "やめる");
    back.addEventListener("click", leaveOnline);
    area.appendChild(back);
  }

  function render() {
    if (area.dataset.game !== "shima-murazukuri") return; // ほかのゲームを開いとるときは描かない
    if (screen === "picking") return; // 先手を選んでいるところ
    area.innerHTML = "";
    if (screen === "menu") renderMenu();
    else if (screen === "host-lobby") renderHostLobby();
    else if (screen === "join") renderJoin();
    else if (screen === "client-wait") renderClientWait();
    else renderGame();
  }

  GAMES.push({
    id: "shima-murazukuri",
    name: "島の村づくり",
    players: "2〜4",
    origin: "カタン",
    description: "サイコロで資源を集めて、道・家・町を作って村を広げる。オンラインで手札をかくして遊べる",
    howToPlay: "",
    online: true,
    start: function (gameArea) {
      area = gameArea;
      if (net.link) net.link.close();
      net = { role: "local", seat: null };
      g = null;
      screen = "menu";
      resetUi();
      // みんなの部屋に入っていたら、すぐ部屋の画面へ
      if (typeof Room !== "undefined" && Room.role === "host") startHost();
      else if (typeof Room !== "undefined" && Room.role === "client") joinRoom("", Room.name);
      else render();
    },
  });
})();
