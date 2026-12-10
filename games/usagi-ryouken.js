// games/usagi-ryouken.js - ウサギと猟犬（フランスで昔から遊ばれている追いかけっこ）
//
// 1人は猟犬3びき、もう1人はウサギ1ぴき。交代で、線にそってとなりの空いた点へ1つ動く。
//   ・猟犬は、うしろ（左）にはもどれない。ウサギはどっちへでも動ける
//   ・ウサギを動けなくしたら、猟犬の勝ち
//   ・ウサギが猟犬全員より左へにげたら、ウサギの勝ち
//   ・猟犬が10回続けて「たて」にしか動かなかったら（時間かせぎ）、ウサギの勝ち
//
// 進め方は table.js にまかせる（この端末で交代 / オンライン / CPU）。ここにはルールだけ書く。

(function () {
  // 11の点: [行, 列]。まん中の行だけ 0〜4、上と下の行は 1〜3
  const POS = [
    [1, 0],
    [0, 1], [1, 1], [2, 1],
    [0, 2], [1, 2], [2, 2],
    [0, 3], [1, 3], [2, 3],
    [1, 4],
  ];
  const id = (r, c) => POS.findIndex((p) => p[0] === r && p[1] === c);
  const EDGES = [
    // よこ
    [[0, 1], [0, 2]], [[0, 2], [0, 3]],
    [[1, 0], [1, 1]], [[1, 1], [1, 2]], [[1, 2], [1, 3]], [[1, 3], [1, 4]],
    [[2, 1], [2, 2]], [[2, 2], [2, 3]],
    // たて
    [[0, 1], [1, 1]], [[1, 1], [2, 1]], [[0, 2], [1, 2]], [[1, 2], [2, 2]], [[0, 3], [1, 3]], [[1, 3], [2, 3]],
    // ななめ
    [[1, 0], [0, 1]], [[1, 0], [2, 1]], [[0, 1], [1, 2]], [[2, 1], [1, 2]],
    [[1, 2], [0, 3]], [[1, 2], [2, 3]], [[0, 3], [1, 4]], [[2, 3], [1, 4]],
  ].map((e) => [id(e[0][0], e[0][1]), id(e[1][0], e[1][1])]);
  const ADJ = POS.map(() => []);
  EDGES.forEach(function (e) {
    ADJ[e[0]].push(e[1]);
    ADJ[e[1]].push(e[0]);
  });
  const STALL = 10;
  const HOUNDS = 0; // 役わりの番号
  const HARE = 1;

  function setup(names, first) {
    // 先に動く人（first）が猟犬
    const roles = [0, 0];
    roles[first] = HOUNDS;
    roles[1 - first] = HARE;
    return {
      names: names,
      roles: roles,
      hounds: [id(1, 0), id(0, 1), id(2, 1)],
      hare: id(1, 4),
      turn: HOUNDS, // 今動く役わり
      stall: 0, // 猟犬がたてに動いた回数（続けて）
      last: null,
      log: [],
      over: false,
      winRole: -1,
    };
  }

  function occupied(s, p) {
    return s.hare === p || s.hounds.indexOf(p) >= 0;
  }

  function roleMoves(s, role) {
    const list = [];
    if (role === HARE) {
      ADJ[s.hare].forEach((to) => !occupied(s, to) && list.push({ from: s.hare, to: to }));
    } else {
      s.hounds.forEach(function (from) {
        ADJ[from].forEach(function (to) {
          if (!occupied(s, to) && POS[to][1] >= POS[from][1]) list.push({ from: from, to: to });
        });
      });
    }
    return list;
  }

  function seatOf(s, role) {
    return s.roles[0] === role ? 0 : 1;
  }

  // 動かして、勝ち負けを調べる（CPU の読みでも使う）
  function doMove(s, m) {
    if (s.turn === HARE) {
      s.hare = m.to;
    } else {
      s.hounds = s.hounds.map((h) => (h === m.from ? m.to : h));
      s.stall = POS[m.to][1] === POS[m.from][1] ? s.stall + 1 : 0;
    }
    s.last = m;
    s.turn = 1 - s.turn;
    const left = Math.min.apply(null, s.hounds.map((h) => POS[h][1]));
    if (POS[s.hare][1] < left) {
      s.over = true;
      s.winRole = HARE;
      s.why = "ウサギがにげきった！";
    } else if (s.stall >= STALL) {
      s.over = true;
      s.winRole = HARE;
      s.why = "猟犬が" + STALL + "回続けてたてに動いたので、ウサギの勝ち";
    } else if (s.turn === HARE && roleMoves(s, HARE).length === 0) {
      s.over = true;
      s.winRole = HOUNDS;
      s.why = "ウサギをつかまえた！";
    } else if (s.turn === HOUNDS && roleMoves(s, HOUNDS).length === 0) {
      s.over = true;
      s.winRole = HARE;
      s.why = "猟犬が動けなくなった";
    }
  }

  function apply(s, a, seat) {
    if (s.over) return "もう終わったよ";
    if (seat !== seatOf(s, s.turn)) return "今は " + s.names[seatOf(s, s.turn)] + " の番だよ";
    if (a.type !== "move") return "動かすコマをえらんでね";
    const ok = roleMoves(s, s.turn).find((m) => m.from === a.from && m.to === a.to);
    if (!ok) return s.turn === HOUNDS ? "猟犬は、線にそってとなりの空いた点へ（左にはもどれんよ）" : "線にそってとなりの空いた点へ動いてね";
    doMove(s, ok);
    s.log.push((s.turn === HARE ? "🐕 猟犬" : "🐇 ウサギ") + " が動いた");
    if (s.over) s.log.push(s.why);
    return null;
  }

  function view(s) {
    return {
      names: s.names,
      roles: s.roles.slice(),
      hounds: s.hounds.slice(),
      hare: s.hare,
      turn: s.turn,
      stall: s.stall,
      moves: s.over ? [] : roleMoves(s, s.turn),
      last: s.last,
      log: s.log,
      over: s.over,
      winRole: s.winRole,
      why: s.why,
    };
  }

  // ---------- 画面 ----------

  function render(v, ctx) {
    const box = ctx.box;
    const ui = ctx.ui;
    const cur = v.roles[0] === v.turn ? 0 : 1;
    const myTurn = ctx.seat === cur && !v.over;
    if (ui.key !== v.log.length) {
      ui.key = v.log.length;
      ui.from = v.turn === HARE ? v.hare : -1; // ウサギは1ぴきなので最初からえらんでおく
    }
    function redraw() {
      ctx.box.innerHTML = "";
      render(v, ctx);
    }
    const roleName = (r) => (r === HOUNDS ? "🐕 猟犬" : "🐇 ウサギ");
    let text;
    if (v.over) text = "🎉 " + v.names[v.roles[0] === v.winRole ? 0 : 1] + "（" + roleName(v.winRole) + "）の勝ち！";
    else text = v.names[cur] + "（" + roleName(v.turn) + "）の番";
    box.appendChild(makeElement("p", "status", text));
    if (v.over) box.appendChild(makeElement("p", "mode-note", v.why));
    box.appendChild(makeElement("p", "tb-label", roleName(HOUNDS) + "：" + v.names[v.roles[0] === HOUNDS ? 0 : 1] + "　" + roleName(HARE) + "：" + v.names[v.roles[0] === HARE ? 0 : 1] + "　たて移動 " + v.stall + "/" + STALL));

    const board = makeElement("div", "uh-board");
    board.innerHTML =
      '<svg viewBox="-0.5 -0.5 5 3" class="uh-lines">' +
      EDGES.map((e) => '<line x1="' + POS[e[0]][1] + '" y1="' + POS[e[0]][0] + '" x2="' + POS[e[1]][1] + '" y2="' + POS[e[1]][0] + '" />').join("") +
      "</svg>";
    const targets = v.moves.filter((m) => m.from === ui.from).map((m) => m.to);
    const sources = v.moves.map((m) => m.from);
    POS.forEach(function (pos, i) {
      const pt = makeElement("button", "uh-point");
      pt.style.left = ((pos[1] + 0.5) / 5) * 100 + "%";
      pt.style.top = ((pos[0] + 0.5) / 3) * 100 + "%";
      if (v.hare === i) pt.appendChild(makeElement("span", "uh-piece uh-hare", "🐇"));
      if (v.hounds.indexOf(i) >= 0) pt.appendChild(makeElement("span", "uh-piece uh-hound", "🐕"));
      if (v.last && v.last.to === i) pt.classList.add("uh-last");
      let action = null;
      if (myTurn) {
        if (ui.from >= 0 && targets.indexOf(i) >= 0) {
          pt.classList.add("uh-can");
          action = () => ctx.act({ type: "move", from: ui.from, to: i });
        } else if (sources.indexOf(i) >= 0) {
          pt.classList.add(ui.from === i ? "uh-sel" : "uh-pick");
          action = function () {
            ui.from = ui.from === i ? -1 : i;
            redraw();
          };
        }
      }
      if (action) pt.addEventListener("click", action);
      else pt.disabled = true;
      board.appendChild(pt);
    });
    box.appendChild(board);
    box.appendChild(Table.logBox(v.log, 2));
  }

  // ---------- CPU ----------

  function copy(s) {
    return { hounds: s.hounds.slice(), hare: s.hare, turn: s.turn, stall: s.stall, over: false, winRole: -1, roles: s.roles };
  }

  // 猟犬から見た点数（大きいほど猟犬が有利）
  function evaluate(s) {
    if (s.over) return s.winRole === HOUNDS ? 1000 : -1000;
    const hareMoves = ADJ[s.hare].filter((p) => !occupied(s, p)).length;
    const behind = s.hounds.reduce((a, h) => a + Math.max(0, POS[h][1] - POS[s.hare][1]), 0); // ウサギより右（前）に出すぎた猟犬
    const spread = s.hounds.reduce((a, h) => a + POS[h][1], 0);
    return -hareMoves * 10 - behind * 15 + spread * 3 - s.stall * 4;
  }

  function search(s, depth, alpha, beta) {
    if (depth === 0 || s.over) return evaluate(s) * (s.over ? 1 + depth : 1);
    const list = roleMoves(s, s.turn);
    const max = s.turn === HOUNDS;
    let best = max ? -Infinity : Infinity;
    for (const m of list) {
      const t = copy(s);
      doMove(t, m);
      const val = search(t, depth - 1, alpha, beta);
      if (max) {
        best = Math.max(best, val);
        alpha = Math.max(alpha, best);
      } else {
        best = Math.min(best, val);
        beta = Math.min(beta, best);
      }
      if (alpha >= beta) break;
    }
    return best;
  }

  // level: easy は少し先まで、hard はもっと先まで読む
  function cpuMove(s, seat, level) {
    const depth = level === "easy" ? 1 : level === "hard" ? 9 : 7;
    const noise = level === "easy" ? 8 : 2;
    const max = s.turn === HOUNDS;
    let best = null;
    let bestVal = max ? -Infinity : Infinity;
    roleMoves(s, s.turn).forEach(function (m) {
      const t = copy(s);
      doMove(t, m);
      const val = search(t, depth, -Infinity, Infinity) + Math.random() * noise;
      if (max ? val > bestVal : val < bestVal) {
        bestVal = val;
        best = m;
      }
    });
    return { type: "move", from: best.from, to: best.to };
  }

  const def = {
    name: "ウサギと猟犬",
    min: 2,
    max: 2,
    hidden: false,
    cpu: true,
    cpuLevels: true, // CPU の強さを選べる
    cpuDelay: 800,
    rules:
      "<p>先に動く人が<b>🐕 猟犬（3びき）</b>、あとの人が<b>🐇 ウサギ（1ぴき）</b>。交代で、どれか1つを線にそってとなりの空いた点へ動かす（コマをタップ → 行き先をタップ）。</p><ul><li>猟犬はうしろ（左）にはもどれない。ウサギはどっちへでも動ける</li><li>ウサギが動けなくなったら、猟犬の勝ち</li><li>ウサギが猟犬全員より左へにげたら、ウサギの勝ち</li><li>猟犬が" +
      STALL +
      "回続けてたてにしか動かなかったら、ウサギの勝ち</li></ul>",
    setup: setup,
    apply: apply,
    view: view,
    actors: (s) => (s.over ? [] : [seatOf(s, s.turn)]),
    isOver: (s) => s.over,
    render: render,
    cpuMove: cpuMove,
  };

  GAMES.push({
    id: "usagi-ryouken",
    name: "ウサギと猟犬",
    players: "2",
    kind: ["盤"], // 一覧の分類（盤・サイコロ・カード・パズル・わいわい）
    description: "3びきの猟犬でウサギを追いつめるか、ウサギがにげきるか。フランスの昔遊び。CP とも遊べる",
    howToPlay: "",
    online: true,
    start: function (area) {
      const token = {};
      area._uhToken = token;
      Table.start(area, def, function () {
        return area.dataset.game === "usagi-ryouken" && area._uhToken === token;
      });
    },
  });
})();
