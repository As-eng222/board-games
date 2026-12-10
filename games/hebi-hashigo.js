// games/hebi-hashigo.js - へびとはしご（インドの昔遊びから広まった、世界中のすごろく）
//
// 1〜100 のマスを、サイコロで進んで 100 をめざす。
//   ・はしごの下に止まったら、はしごの上までのぼれる
//   ・へびの頭に止まったら、しっぽまですべり落ちる
//   ・100 にはぴったりで入る（多かった分はもどる）。「こえてもOK」も選べる
//   ・6 が出たらもう1回ふれる（選べる）
//
// 進め方は table.js にまかせる（この端末で交代 / オンライン / CPU）。ここにはルールだけ書く。
// へびとはしごの場所は、このアプリで決めたもの。

(function () {
  const COLORS = ["#e8505b", "#3b82f6", "#22a55a", "#f2b705", "#9b59b6", "#ff8c42"];
  const GOAL = 100;
  // はしご: 下 → 上
  const LADDERS = { 3: 22, 8: 30, 20: 41, 28: 55, 36: 57, 50: 69, 63: 81, 71: 92 };
  // へび: 頭 → しっぽ
  const SNAKES = { 17: 4, 34: 12, 47: 25, 59: 40, 66: 45, 87: 54, 94: 73, 98: 79 };
  const STEP_MS = 170; // 1マス進むのにかかる時間
  const SLIDE_MS = 700; // はしご・へびで動くのにかかる時間

  function setup(names, first, opts) {
    return {
      names: names,
      pos: names.map(() => 0), // 0 = スタート前（盤の外）
      current: first,
      die: 0,
      rollId: 0,
      rollBy: first,
      exact: opts.exact !== false, // ぴったりで 100 に入るか
      six: opts.six !== false, // 6 でもう1回
      last: null, // { seat, from, mid, to, id }
      log: [],
      over: false,
      winner: -1,
    };
  }

  function apply(s, a, seat) {
    if (s.over) return "もう終わったよ";
    if (seat !== s.current) return "今は " + s.names[s.current] + " の番だよ";
    if (a.type !== "roll") return "その操作はできんよ";
    const d = 1 + Math.floor(Math.random() * 6);
    s.die = d;
    s.rollId++;
    s.rollBy = seat;
    const from = s.pos[seat];
    let mid = from + d;
    let msg = s.names[seat] + " は " + d;
    if (mid > GOAL) {
      if (s.exact) {
        mid = GOAL - (mid - GOAL); // 多かった分はもどる
        msg += "。100 をこえた分もどって " + mid;
      } else mid = GOAL;
    }
    let to = mid;
    if (LADDERS[mid]) {
      to = LADDERS[mid];
      msg += "。🪜 はしごで " + mid + " → " + to + " へのぼった！";
    } else if (SNAKES[mid]) {
      to = SNAKES[mid];
      msg += "。🐍 へびで " + mid + " → " + to + " へすべり落ちた…";
    } else msg += "。" + to + " マスへ";
    s.pos[seat] = to;
    s.last = { seat: seat, from: from, mid: mid, to: to, id: s.rollId, d: d };
    s.log.push(msg);
    if (to === GOAL) {
      s.over = true;
      s.winner = seat;
      s.log.push("🎉 " + s.names[seat] + " がゴール！");
      return null;
    }
    if (!(s.six && d === 6)) s.current = (s.current + 1) % s.names.length;
    else s.log.push("6 が出たのでもう1回！");
    return null;
  }

  function view(s) {
    return {
      names: s.names,
      pos: s.pos.slice(),
      current: s.current,
      die: s.die,
      rollId: s.rollId,
      rollBy: s.rollBy,
      last: s.last,
      log: s.log,
      over: s.over,
      winner: s.winner,
    };
  }

  // ---------- 画面 ----------

  // マスの番号 → 盤の上の [行, 列]（下の段が 1〜10、上へ行くほど大きい。段ごとに向きが変わる）
  function cellOf(n) {
    const k = n - 1;
    const row = 9 - Math.floor(k / 10);
    const inRow = k % 10;
    const col = Math.floor(k / 10) % 2 === 0 ? inRow : 9 - inRow;
    return [row, col];
  }
  // マス番号 → 盤の上の % の位置（コマの中心）。0（スタート前）は盤の左下の外
  function pct(n) {
    if (n <= 0) return { x: -4, y: 96 };
    const [r, c] = cellOf(n);
    return { x: c * 10 + 5, y: r * 10 + 5 };
  }

  // はしごとへびを、SVG（線や形で絵をかくしくみ）でかく
  function drawArt() {
    const NS = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(NS, "svg");
    svg.setAttribute("viewBox", "0 0 100 100");
    svg.setAttribute("class", "sh-art");
    function add(tag, attrs, parent) {
      const e = document.createElementNS(NS, tag);
      for (const k in attrs) e.setAttribute(k, attrs[k]);
      (parent || svg).appendChild(e);
      return e;
    }
    // はしご: 2本の柱と、横の段
    for (const lo in LADDERS) {
      const a = pct(Number(lo));
      const b = pct(LADDERS[lo]);
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len = Math.hypot(dx, dy);
      const nx = (-dy / len) * 2.2; // 柱どうしの間の半分
      const ny = (dx / len) * 2.2;
      const g = add("g", { class: "sh-ladder" });
      add("line", { x1: a.x + nx, y1: a.y + ny, x2: b.x + nx, y2: b.y + ny }, g);
      add("line", { x1: a.x - nx, y1: a.y - ny, x2: b.x - nx, y2: b.y - ny }, g);
      const rungs = Math.max(2, Math.round(len / 5));
      for (let k = 1; k < rungs; k++) {
        const t = k / rungs;
        const x = a.x + dx * t;
        const y = a.y + dy * t;
        add("line", { x1: x + nx, y1: y + ny, x2: x - nx, y2: y - ny, class: "sh-rung" }, g);
      }
    }
    // へび: くねくねした線と、頭
    Object.keys(SNAKES).forEach(function (head, i) {
      const a = pct(Number(head));
      const b = pct(SNAKES[head]);
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len = Math.hypot(dx, dy);
      const nx = -dy / len;
      const ny = dx / len;
      const waves = Math.max(2, Math.round(len / 9));
      let d = "M " + a.x + " " + a.y;
      for (let k = 1; k <= waves; k++) {
        const t0 = (k - 0.5) / waves;
        const t1 = k / waves;
        const side = k % 2 ? 4 : -4;
        d += " Q " + (a.x + dx * t0 + nx * side) + " " + (a.y + dy * t0 + ny * side) + " " + (a.x + dx * t1) + " " + (a.y + dy * t1);
      }
      const g = add("g", { class: "sh-snake sh-snake-" + (i % 4) });
      add("path", { d: d, class: "sh-snake-body" }, g);
      add("path", { d: d, class: "sh-snake-stripe" }, g);
      add("circle", { cx: a.x, cy: a.y, r: 2.8, class: "sh-snake-head" }, g);
      add("circle", { cx: a.x - 0.9, cy: a.y - 0.6, r: 0.6, class: "sh-snake-eye" }, g);
      add("circle", { cx: a.x + 0.9, cy: a.y - 0.6, r: 0.6, class: "sh-snake-eye" }, g);
    });
    return svg;
  }

  function hopTime(last) {
    if (!last) return 0;
    const steps = Math.abs(last.mid - last.from) + (last.from + last.d > GOAL ? 2 : 0);
    return steps * STEP_MS + (last.to !== last.mid ? SLIDE_MS + 150 : 0);
  }

  // さっきのコマを、1マスずつはねさせて進め、はしご・へびならそのあとすべらせる
  function playMove(v, board, tokEls) {
    const last = v.last;
    const el = tokEls[last.seat];
    if (!el) return;
    // 通るマスのならび（100 をこえたらもどる）
    const path = [last.from];
    let p = last.from;
    for (let k = 0; k < last.d; k++) {
      p = p + 1;
      path.push(p > GOAL ? GOAL - (p - GOAL) : p);
    }
    if (path[path.length - 1] !== last.mid) path[path.length - 1] = last.mid; // 「こえてもOK」のとき
    const n = path.length - 1;
    const frames = [];
    const base = "translate(-50%, -50%)";
    path.forEach(function (cell, i) {
      const pos = pct(cell);
      frames.push({ left: pos.x + "%", top: pos.y + "%", transform: base, offset: i / n });
      if (i < n) {
        const nx = pct(path[i + 1]);
        frames.push({ left: (pos.x + nx.x) / 2 + "%", top: (pos.y + nx.y) / 2 + "%", transform: base + " translateY(-60%) scale(1.3)", offset: (i + 0.5) / n });
      }
    });
    const hopMs = n * STEP_MS;
    el.style.zIndex = 6;
    const final = pct(last.to);
    const midPos = pct(last.mid);
    if (last.to !== last.mid) {
      // まず mid まで（終わったら mid にとどまる）、そのあと はしご・へびで to まですべる
      el.animate(frames, { duration: hopMs, easing: "linear" });
      el.animate(
        [
          { left: midPos.x + "%", top: midPos.y + "%", transform: base + " scale(1.2)" },
          { left: final.x + "%", top: final.y + "%", transform: base + (last.to > last.mid ? " scale(1.35)" : " rotate(360deg) scale(0.85)"), offset: 0.85 },
          { left: final.x + "%", top: final.y + "%", transform: base },
        ],
        { duration: SLIDE_MS, delay: hopMs + 150, easing: "ease-in-out", fill: "backwards" }
      );
      setTimeout(() => Sound.play(last.to > last.mid ? "goal" : "lose"), hopMs + 100);
    } else {
      el.animate(frames, { duration: hopMs, easing: "linear" });
    }
    for (let i = 1; i <= n; i++) setTimeout(() => Sound.play("hop"), i * STEP_MS - 40);
    // 止まったところで光の輪
    const ring = makeElement("div", "ld-ring sh-ring");
    ring.style.left = final.x + "%";
    ring.style.top = final.y + "%";
    ring.style.animationDelay = hopTime(last) + "ms";
    board.appendChild(ring);
    setTimeout(() => ring.remove(), hopTime(last) + 800);
    setTimeout(() => (el.style.zIndex = ""), hopTime(last));
  }

  function render(v, ctx) {
    const box = ctx.box;
    const myTurn = ctx.seat === v.current && !v.over;
    let text;
    if (v.over) text = "🎉 " + v.names[v.winner] + " の勝ち！";
    else text = v.names[v.current] + " の番：サイコロをふってね";
    box.appendChild(makeElement("p", "status", text));

    const people = makeElement("div", "ld-people");
    v.names.forEach(function (n, i) {
      const p = makeElement("span", "ld-person" + (i === v.current && !v.over ? " tb-now" : ""));
      const dot = makeElement("span", "ld-dot");
      dot.style.background = COLORS[i];
      p.appendChild(dot);
      p.appendChild(document.createTextNode(" " + n + "　" + (v.pos[i] ? v.pos[i] + " マス" : "スタート前")));
      people.appendChild(p);
    });
    box.appendChild(people);

    // 盤: 10×10 のマス。下の段から 1〜100
    const board = makeElement("div", "sh-board");
    for (let r = 0; r < 10; r++) {
      for (let c = 0; c < 10; c++) {
        const k = (9 - r) * 10 + ((9 - r) % 2 === 0 ? c : 9 - c) + 1;
        const cell = makeElement("div", "sh-cell sh-c" + ((r + c) % 2) + " sh-t" + ((k * 7) % 5));
        cell.appendChild(makeElement("span", "sh-num", k === GOAL ? "🏁" : String(k)));
        board.appendChild(cell);
      }
    }
    board.appendChild(drawArt());
    // コマ（同じマスに何人かいたら少しずらす）
    const stack = {};
    const tokEls = [];
    v.pos.forEach(function (n, i) {
      const k = (stack[n] = (stack[n] || 0) + 1) - 1;
      const at = pct(n);
      const tok = makeElement("span", "ld-token sh-token");
      tok.style.background = COLORS[i];
      tok.style.left = at.x + (n === 0 ? k * 5 : k * 2) + "%";
      tok.style.top = at.y - (n === 0 ? 0 : k * 2) + "%";
      tokEls[i] = tok;
      board.appendChild(tok);
    });
    box.appendChild(board);
    if (v.last && isNewKey("hebi-move", v.last.id)) playMove(v, board, tokEls);

    // サイコロ（ふった人の色。新しくふったときだけころがる）
    const row = makeElement("div", "ld-dice-row");
    const fresh = isNewKey("hebi-die", v.rollId) && v.rollId > 0;
    const die = Dice3D.make(v.die, { roll: fresh, size: "54px", color: COLORS[v.rollBy], pip: "#fff" });
    if (fresh) Sound.play("dice");
    if (myTurn) {
      die.classList.add("ld-die-btn", "d3-idle");
      die.addEventListener("click", () => ctx.act({ type: "roll" }));
      const b = makeElement("button", "big-button", "🎲 サイコロをふる");
      b.addEventListener("click", () => ctx.act({ type: "roll" }));
      row.appendChild(die);
      row.appendChild(b);
    } else row.appendChild(die);
    box.appendChild(row);
    box.appendChild(Table.logBox(v.log, 3));
  }

  const def = {
    name: "へびとはしご",
    min: 2,
    max: 6,
    hidden: false,
    cpu: true,
    // CPU は、サイコロとコマの動きが終わるのを待ってからふる
    cpuDelay: (s) => Math.max(1000, 900 + hopTime(s.last)),
    options: [
      {
        key: "exact",
        label: "ゴール",
        choices: [
          { label: "100 にぴったり（多かった分はもどる）", value: true },
          { label: "100 をこえてもOK", value: false },
        ],
      },
      {
        key: "six",
        label: "6 が出たら",
        choices: [
          { label: "もう1回ふれる", value: true },
          { label: "ふつうに交代", value: false },
        ],
      },
    ],
    rules:
      "<p>サイコロをふって、出た数だけ進む。先に <b>100</b> のマスに着いた人の勝ち。</p>" +
      "<ul><li>🪜 はしごの下に止まったら、はしごの上までのぼれる</li><li>🐍 へびの頭に止まったら、しっぽまですべり落ちる</li>" +
      "<li>100 にはぴったりで入る。多かった分はもどる（始める前に「こえてもOK」にもできる）</li><li>6 が出たらもう1回ふれる（選べる）</li></ul>" +
      "<p>運だけのゲームじゃけえ、小さい子とも同じように遊べるよ。</p>",
    setup: setup,
    apply: apply,
    view: view,
    actors: (s) => (s.over ? [] : [s.current]),
    isOver: (s) => s.over,
    render: render,
    cpuMove: () => ({ type: "roll" }),
  };

  GAMES.push({
    id: "hebi-hashigo",
    name: "へびとはしご",
    players: "2〜6",
    kind: ["サイコロ"], // 一覧の分類（盤・サイコロ・カード・パズル・わいわい）
    description: "サイコロで 100 をめざすすごろく。はしごでのぼって、へびですべり落ちる。運だけで小さい子とも遊べる",
    howToPlay: "",
    online: true,
    start: function (area) {
      const token = {};
      area._shToken = token;
      Table.start(area, def, function () {
        return area.dataset.game === "hebi-hashigo" && area._shToken === token;
      });
    },
  });
})();
