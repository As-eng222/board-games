// games/doukutsu-tanken.js - 洞窟探検（仮の名前）
//
// みんなで1つのランプの油を使いながら洞窟にもぐって、宝を拾って入口まで帰ってくる運だめしゲーム。
//   ・自分の番のはじめに、持っている宝の数だけランプの油が減る（みんな共通！）
//   ・サイコロ2つ（1〜3）を振って、その合計から「持っている宝の数」を引いた分だけ進む
//   ・1回だけ「引き返す」ができる。入口まで帰れたら、持っている宝が自分のものになる
//   ・油がなくなったとき、まだ洞窟の中にいる人は宝を全部落としてしまう
//     落とした宝は洞窟のいちばん奥に3個ずつの山になって沈み、次の回に拾える（山1つで宝1個と数える）
//   ・これを3回くり返して、宝の点数がいちばん多い人の勝ち

(function () {
  const COLORS = ["#e0524f", "#3a7bd5", "#3a9a5b", "#8a55c4", "#e08a2e", "#2fa3a3"];
  const NAMES = ["赤", "青", "緑", "紫", "橙", "水色"];
  const OIL = 25;
  const ROUNDS = 3;
  const LEVEL_MARKS = ["", "◆", "◆◆", "◆◆◆", "◆◆◆◆"];
  // 深さごとの宝の点数（4段階 × 8個）
  const VALUES = [[0, 0, 1, 1, 2, 2, 3, 3], [4, 4, 5, 5, 6, 6, 7, 7], [8, 8, 9, 9, 10, 10, 11, 11], [12, 12, 13, 13, 14, 14, 15, 15]];

  let area;
  let count = null; // 人数
  let g; // ゲームの状態
  let firstPlayer = 0; // 先手（始める前に選ぶ）

  function shuffle(list) {
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  }

  function newGame() {
    const path = [];
    VALUES.forEach(function (values, level) {
      for (const v of shuffle(values.slice())) path.push({ level: level + 1, value: v, taken: false });
    });
    g = {
      path: path, // path[i] = { level, value, taken }。i が大きいほど深い
      round: 1,
      players: [],
      current: firstPlayer,
      oil: OIL,
      phase: "choose", // choose（進む/引き返す）→ act（拾う/置く）→ 次の人。round-end, end
      dice: null,
      log: "",
    };
    for (let i = 0; i < count; i++) {
      g.players.push({ pos: -1, back: false, safe: false, held: [], score: 0, history: [] });
    }
    startTurn();
  }

  function occupied(pos, except) {
    return g.players.some(function (p, i) {
      return i !== except && !p.safe && p.pos === pos && pos >= 0;
    });
  }

  function startTurn() {
    // 帰ったひとはとばす。全員帰ったらこの回はおしまい
    if (g.players.every(function (p) { return p.safe; })) {
      endRound("全員帰ってきた！");
      return;
    }
    let guard = 0;
    while (g.players[g.current].safe && guard < 10) {
      g.current = (g.current + 1) % count;
      guard++;
    }
    const me = g.players[g.current];
    g.oil -= me.held.length;
    if (g.oil <= 0) {
      g.oil = 0;
      endRound("ランプの油がなくなった！");
      return;
    }
    g.phase = "choose";
  }

  function roll(turnBack) {
    const me = g.players[g.current];
    if (turnBack) me.back = true;
    const d1 = 1 + Math.floor(Math.random() * 3);
    const d2 = 1 + Math.floor(Math.random() * 3);
    const steps = Math.max(0, d1 + d2 - me.held.length);
    g.dice = [d1, d2, steps];
    g.rollId = (g.rollId || 0) + 1; // 何回目にふったか（画面でころがす合図）

    const dir = me.back ? -1 : 1;
    let pos = me.pos;
    for (let s = 0; s < steps; s++) {
      let next = pos + dir;
      // ほかの人がいるマスは数えずにとびこす
      while (next >= 0 && next < g.path.length && occupied(next, g.current)) next += dir;
      if (next < 0) {
        pos = -1; // 入口に着いた
        break;
      }
      if (next >= g.path.length) break; // いちばん奥より先には行けない
      pos = next;
    }
    me.pos = pos;

    if (me.back && me.pos === -1) {
      me.safe = true;
      g.log = NAMES[g.current] + "は入口に帰ってきた！（宝 " + me.held.length + " 個）";
      endTurn();
      return;
    }
    g.log = NAMES[g.current] + "は " + d1 + "＋" + d2 + (me.held.length ? "−" + me.held.length : "") + "＝" + steps + " マス進んだ";
    if (me.pos >= 0) {
      g.phase = "act"; // 拾う・置く・何もしない を選ぶ
    } else {
      endTurn();
    }
  }

  function pickUp() {
    const me = g.players[g.current];
    const tile = g.path[me.pos];
    if (tile.taken) return;
    tile.taken = true;
    me.held.push({ level: tile.level, value: tile.value, n: tile.n || 1 });
    g.log = NAMES[g.current] + "は宝（" + LEVEL_MARKS[tile.level] + "）を拾った";
    endTurn();
  }

  function putDown(index) {
    const me = g.players[g.current];
    const tile = g.path[me.pos];
    if (!tile.taken) return;
    const t = me.held.splice(index, 1)[0];
    tile.taken = false;
    tile.level = t.level;
    tile.value = t.value;
    tile.n = t.n;
    g.log = NAMES[g.current] + "は宝を置いて身軽になった";
    endTurn();
  }

  function endTurn() {
    g.current = (g.current + 1) % count;
    startTurn();
  }

  function endRound(reason) {
    const lines = [reason];
    g.players.forEach(function (p, i) {
      if (p.safe) {
        const sum = p.held.reduce(function (a, t) { return a + t.value; }, 0);
        p.score += sum;
        p.history.push(sum);
        lines.push(NAMES[i] + ": 帰れた！ +" + sum + " 点（" + p.held.map(function (t) { return t.value; }).join("・") + "）");
      } else {
        p.history.push(0);
        lines.push(NAMES[i] + ": 帰れんかった… 宝 " + p.held.length + " 個を落とした");
      }
    });
    // 落とした宝: 入口に近い人の分から順に、3個ずつの山にしていちばん奥へ
    const lost = [];
    g.players
      .map(function (p, i) { return { p: p, i: i }; })
      .filter(function (x) { return !x.p.safe && x.p.held.length; })
      .sort(function (a, b) { return a.p.pos - b.p.pos; })
      .forEach(function (x) { x.p.held.forEach(function (t) { lost.push(t); }); });
    g.sunk = [];
    for (let k = 0; k < lost.length; k += 3) {
      const pile = lost.slice(k, k + 3);
      g.sunk.push({
        level: Math.max.apply(null, pile.map(function (t) { return t.level; })),
        value: pile.reduce(function (a, t) { return a + t.value; }, 0),
        n: pile.reduce(function (a, t) { return a + (t.n || 1); }, 0),
        taken: false,
      });
    }
    if (g.sunk.length) lines.push("落ちた宝は " + g.sunk.length + " つの山になって、洞窟のいちばん奥に沈んだ");
    g.roundReport = lines;
    g.phase = g.round >= ROUNDS ? "end" : "round-end";
  }

  function nextRound() {
    // 拾われたマスは消して、洞窟を短くする
    g.path = g.path.filter(function (t) { return !t.taken; }).concat(g.sunk || []);
    g.sunk = [];
    g.round++;
    g.oil = OIL;
    g.dice = null;
    g.log = "";
    for (const p of g.players) {
      p.pos = -1;
      p.back = false;
      p.safe = false;
      p.held = [];
    }
    startTurn();
  }

  // ---------- 画面 ----------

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
    for (let n = 2; n <= 6; n++) {
      const b = makeElement("button", "big-button", n + "人");
      b.addEventListener("click", function () {
        count = n;
        pickFirstAndStart();
      });
      box.appendChild(b);
    }
    area.appendChild(box);
  }

  function token(i) {
    const t = makeElement("span", "cave-token");
    t.style.background = COLORS[i];
    return t;
  }

  function render() {
    area.innerHTML = "";
    if (count === null) {
      renderSetup();
      return;
    }
    const me = g.players[g.current];

    // 上の情報: 何回目・油
    area.appendChild(makeElement("p", "mode-note", g.round + " / " + ROUNDS + " 回目"));
    const oil = makeElement("div", "cave-oil");
    const bar = makeElement("div", "cave-oil-bar");
    bar.style.width = (g.oil / OIL) * 100 + "%";
    oil.appendChild(bar);
    oil.appendChild(makeElement("span", "cave-oil-text", "ランプの油 " + g.oil + " / " + OIL));
    area.appendChild(oil);

    // 洞窟の道
    const path = makeElement("div", "cave-path");
    const entrance = makeElement("div", "cave-tile entrance", "入口");
    g.players.forEach(function (p, i) {
      if (p.safe || p.pos === -1) entrance.appendChild(token(i));
    });
    path.appendChild(entrance);
    g.path.forEach(function (tile, index) {
      const el = makeElement("div", "cave-tile level-" + tile.level + (tile.taken ? " taken" : ""), tile.taken ? "" : LEVEL_MARKS[tile.level] + (tile.n > 1 ? "×" + tile.n : ""));
      g.players.forEach(function (p, i) {
        if (!p.safe && p.pos === index) el.appendChild(token(i));
      });
      path.appendChild(el);
    });
    area.appendChild(path);

    // みんなの状態
    const table = makeElement("div", "cave-players");
    g.players.forEach(function (p, i) {
      const row = makeElement("div", "cave-player" + (i === g.current && (g.phase === "choose" || g.phase === "act") ? " active" : ""));
      row.appendChild(token(i));
      let state = p.safe ? "帰還" : p.back ? "帰り道" : p.pos === -1 ? "入口" : "もぐり中";
      row.appendChild(makeElement("span", "", NAMES[i] + "　" + state + "　宝 " + p.held.map(function (t) { return LEVEL_MARKS[t.level] + (t.n > 1 ? "×" + t.n : ""); }).join(" ") + "　合計 " + p.score + " 点"));
      table.appendChild(row);
    });
    area.appendChild(table);

    if (g.log) area.appendChild(makeElement("p", "mode-note", g.log));

    const status = makeElement("p", "status");
    const buttons = makeElement("div", "buttons");

    if (g.phase === "choose") {
      status.textContent = NAMES[g.current] + "の番";
      status.style.color = COLORS[g.current];
      if (!me.back) {
        const go = makeElement("button", "big-button", "もぐる（サイコロ）");
        go.addEventListener("click", function () { roll(false); render(); });
        buttons.appendChild(go);
        if (me.pos >= 0) {
          const back = makeElement("button", "big-button", "引き返す（サイコロ）");
          back.addEventListener("click", function () { roll(true); render(); });
          buttons.appendChild(back);
        }
      } else {
        const go = makeElement("button", "big-button", "入口へ（サイコロ）");
        go.addEventListener("click", function () { roll(false); render(); });
        buttons.appendChild(go);
      }
    } else if (g.phase === "act") {
      const tile = g.path[me.pos];
      status.textContent = NAMES[g.current] + "の番（" + g.dice[0] + "＋" + g.dice[1] + (me.held.length ? "−" + me.held.length : "") + "＝" + g.dice[2] + " マス）";
      status.style.color = COLORS[g.current];
      if (!tile.taken) {
        const take = makeElement("button", "big-button", "宝を拾う " + LEVEL_MARKS[tile.level]);
        take.addEventListener("click", function () { pickUp(); render(); });
        buttons.appendChild(take);
      } else {
        me.held.forEach(function (t, index) {
          const drop = makeElement("button", "small-button", LEVEL_MARKS[t.level] + " を置く");
          drop.addEventListener("click", function () { putDown(index); render(); });
          buttons.appendChild(drop);
        });
      }
      const skip = makeElement("button", "small-button", "何もしない");
      skip.addEventListener("click", function () { endTurn(); render(); });
      buttons.appendChild(skip);
    } else if (g.phase === "round-end" || g.phase === "end") {
      const report = makeElement("div", "cave-report");
      for (const line of g.roundReport) report.appendChild(makeElement("p", "", line));
      area.appendChild(report);
      if (g.phase === "round-end") {
        status.textContent = g.round + " 回目おしまい";
        const next = makeElement("button", "big-button", "次の回へ");
        next.addEventListener("click", function () { nextRound(); render(); });
        buttons.appendChild(next);
      } else {
        const best = Math.max(...g.players.map(function (p) { return p.score; }));
        const winners = g.players.map(function (p, i) { return p.score === best ? NAMES[i] : null; }).filter(Boolean);
        status.textContent = "おしまい！ " + winners.join("・") + "の勝ち！（" + best + " 点）";
        cheerOnce(g, status.textContent);
        const again = makeElement("button", "big-button", "もう一回あそぶ");
        again.addEventListener("click", pickFirstAndStart);
        buttons.appendChild(again);
      }
    }
    area.insertBefore(status, area.firstChild);
    // 3Dサイコロ（1〜3 の目のサイコロ。新しくふったときだけころがる）
    if (g.phase === "act" && g.dice) {
      const dr = makeElement("div", "shima-dice");
      dr.appendChild(Dice3D.row([g.dice[0], g.dice[1]], "doukutsu", g.rollId || 0, { size: "40px" }));
      dr.appendChild(makeElement("span", "shima-dice-sum", "→ " + g.dice[2] + " マス"));
      area.appendChild(dr);
    }
    area.appendChild(buttons);

    const change = makeElement("div", "buttons");
    const cb = makeElement("button", "small-button", "人数を変える");
    cb.addEventListener("click", function () {
      const change = function () { count = null; render(); };
      // ゲームの途中なら、ポップアップでたしかめてから
      if (g.phase !== "end") askConfirm("人数を変える？\n今のゲームはおしまいになるよ", change);
      else change();
    });
    change.appendChild(cb);
    area.appendChild(change);
    area.appendChild(makeElement("p", "mode-note", "番のはじめに、持っている宝の数だけ油が減るよ。宝が多いと進みにくくなる。◆が多いほど深くて点数が高い宝（点数は帰るまでひみつ）。帰れんかった人の宝は、いちばん奥に3個ずつの山（×3）になって沈んで、次の回に拾えるよ。"));
  }

  GAMES.push({
    id: "doukutsu-tanken",
    name: "洞窟探検",
    players: "2〜6",
    kind: ["わいわい"], // 一覧の分類（盤・サイコロ・カード・パズル・わいわい）
    origin: "海底探険",
    description: "みんなでランプの油を分け合って、宝を拾って入口まで帰る運だめし",
    howToPlay:
      '<p>みんなで1つのランプの油を使いながら洞窟にもぐって、宝を持って入口まで帰ってくる運だめしゲーム。3回遊んで、宝の点数がいちばん多い人の勝ち。</p><ul><li>自分の番のはじめに、<b>持っている宝の数だけ</b>ランプの油がへる（油はみんなで共通）</li><li>サイコロ2つ（1〜3の目）をふって、合計から「持っている宝の数」を引いた分だけ進む。ほかの人がいるマスはとびこす</li><li>止まったマスの宝は、拾っても拾わなくてもいい。宝は深いほど点が高い</li><li>「引き返す」は1回だけ。入口まで帰れたら、持っている宝が自分の点になる</li><li>油がなくなったときにまだ洞窟の中にいる人は、宝を全部落とす。落とした宝は3個ずつの山になって洞窟のいちばん奥に沈み、次の回に拾える</li></ul>',
    start: function (gameArea) {
      area = gameArea;
      count = null;
      render();
    },
  });
})();
