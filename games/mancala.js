// games/mancala.js - マンカラ（昔から世界中で遊ばれている「種まき」の遊び）
//
// 自分の側の穴を1つえらんで、中の石を全部取り、となりの穴から1つずつ配っていく。
// 右はしの「ゴール」にたまった石が多いほうの勝ち。
//   ・最後の1つが自分のゴールに入ったら、もう1回
//   ・最後の1つが自分の側の空っぽの穴に入ったら、向かいの穴の石といっしょにゴールへ（横取り）
//   ・どちらかの側の穴が全部空になったら終わり。のこった石は、その側の人のゴールへ
//
// 進め方は table.js にまかせる（この端末で交代 / オンライン / CPU）。ここにはルールだけ書く。
// 穴の番号: 0〜5 が席0の穴、6 が席0のゴール、7〜12 が席1の穴、13 が席1のゴール

(function () {
  const PITS = 6;

  function setup(names, first, opts) {
    const seeds = opts.seeds || 4;
    const pits = new Array(14).fill(seeds);
    pits[6] = 0;
    pits[13] = 0;
    return { names: names, pits: pits, current: first, path: [], extra: false, log: [], over: false };
  }

  function store(seat) {
    return seat === 0 ? 6 : 13;
  }

  function mine(seat, i) {
    return seat === 0 ? i >= 0 && i < 6 : i >= 7 && i < 13;
  }

  // 種をまく。新しい穴の中身・最後の穴・通った穴・もう1回か を返す（もとの配列は変えない）
  function sow(pits, seat, p) {
    const next = pits.slice();
    let n = next[p];
    next[p] = 0;
    let i = p;
    const path = [];
    while (n > 0) {
      i = (i + 1) % 14;
      if (i === store(1 - seat)) continue; // 相手のゴールはとばす
      next[i]++;
      path.push(i);
      n--;
    }
    let extra = i === store(seat);
    let captured = 0;
    if (!extra && mine(seat, i) && next[i] === 1 && next[12 - i] > 0) {
      captured = next[12 - i] + 1;
      next[store(seat)] += captured;
      next[i] = 0;
      next[12 - i] = 0;
    }
    // どちらかの側が空になったら終わり
    const side0 = next.slice(0, 6).reduce((a, b) => a + b, 0);
    const side1 = next.slice(7, 13).reduce((a, b) => a + b, 0);
    let end = false;
    if (side0 === 0 || side1 === 0) {
      end = true;
      next[6] += side0;
      next[13] += side1;
      for (let k = 0; k < 13; k++) if (k !== 6) next[k] = 0;
      extra = false;
    }
    return { pits: next, path: path, extra: extra, captured: captured, end: end };
  }

  function legal(pits, seat) {
    const list = [];
    for (let k = 0; k < PITS; k++) {
      const p = seat === 0 ? k : 7 + k;
      if (pits[p] > 0) list.push(p);
    }
    return list;
  }

  function apply(s, a, seat) {
    if (s.over) return "もう終わったよ";
    if (seat !== s.current) return "今は " + s.names[s.current] + " の番だよ";
    if (a.type !== "sow" || !mine(seat, a.p)) return "自分の側の穴をえらんでね";
    if (s.pits[a.p] === 0) return "空っぽの穴はえらべんよ";
    const r = sow(s.pits, seat, a.p);
    s.pits = r.pits;
    s.path = r.path;
    s.extra = r.extra;
    let msg = s.names[seat] + " が石をまいた";
    if (r.captured) msg += "。" + r.captured + " こ横取り！";
    if (r.extra) msg += "。ゴールにぴったり、もう1回！";
    s.log.push(msg);
    if (r.end) {
      s.over = true;
      s.log.push("片方の穴が空になったので終わり");
    } else if (!r.extra) s.current = 1 - seat;
    return null;
  }

  function winner(s) {
    if (s.pits[6] === s.pits[13]) return -1;
    return s.pits[6] > s.pits[13] ? 0 : 1;
  }

  function view(s) {
    return { names: s.names, pits: s.pits.slice(), current: s.current, path: s.path, extra: s.extra, log: s.log, over: s.over, winner: s.over ? winner(s) : -1 };
  }

  // ---------- 画面 ----------

  function pitEl(count, cls) {
    const pit = makeElement("div", "mc-pit " + (cls || ""));
    const dots = makeElement("div", "mc-dots");
    for (let k = 0; k < Math.min(count, 15); k++) dots.appendChild(makeElement("span", "mc-seed"));
    pit.appendChild(dots);
    pit.appendChild(makeElement("span", "mc-count", String(count)));
    return pit;
  }

  function render(v, ctx) {
    const box = ctx.box;
    const myTurn = ctx.seat === v.current && !v.over;
    // 自分の側を下にする。この端末で2人で遊ぶときは、席0（先に名前を入れた人）がずっと下
    const me = !ctx.local ? (ctx.seat === 1 ? 1 : 0) : ctx.humans.length === 1 ? ctx.humans[0] : 0;
    const them = 1 - me;
    let text;
    if (v.over) text = v.winner < 0 ? "引き分け！" : "🎉 " + v.names[v.winner] + " の勝ち！";
    else text = v.names[v.current] + " の番" + (v.extra ? "（もう1回！）" : "") + (myTurn ? "　穴をタップ" : "");
    box.appendChild(makeElement("p", "status", text));

    function pitButton(p, side) {
      const can = myTurn && v.current === side && v.pits[p] > 0;
      const pit = pitEl(v.pits[p], (side === me ? "mc-me" : "mc-them") + (v.path.indexOf(p) >= 0 ? " mc-hit" : "") + (can ? " mc-can" : "") + (v.current === side && !v.over ? " mc-turn" : ""));
      const b = makeElement("button", "mc-btn");
      b.appendChild(pit);
      if (can) {
        b.addEventListener("click", function () {
          ctx.act({ type: "sow", p: p });
        });
      } else b.disabled = true;
      return b;
    }

    const board = makeElement("div", "mc-board");
    const goalThem = pitEl(v.pits[store(them)], "mc-store" + (v.path.indexOf(store(them)) >= 0 ? " mc-hit" : ""));
    goalThem.insertBefore(makeElement("span", "mc-name", v.names[them]), goalThem.firstChild);
    board.appendChild(goalThem);
    const rows = makeElement("div", "mc-rows");
    const top = makeElement("div", "mc-row");
    const bottom = makeElement("div", "mc-row");
    for (let k = PITS - 1; k >= 0; k--) top.appendChild(pitButton(them === 0 ? k : 7 + k, them));
    for (let k = 0; k < PITS; k++) bottom.appendChild(pitButton(me === 0 ? k : 7 + k, me));
    rows.appendChild(top);
    rows.appendChild(bottom);
    board.appendChild(rows);
    const goalMe = pitEl(v.pits[store(me)], "mc-store" + (v.path.indexOf(store(me)) >= 0 ? " mc-hit" : ""));
    goalMe.insertBefore(makeElement("span", "mc-name", v.names[me]), goalMe.firstChild);
    board.appendChild(goalMe);
    box.appendChild(board);
    box.appendChild(makeElement("p", "mode-note", "下の段とゴール（右）が " + v.names[me] + "、上の段とゴール（左）が " + v.names[them] + "。石は反時計まわりに配られるよ"));
    box.appendChild(Table.logBox(v.log, 3));
  }

  // ---------- CPU ----------

  function search(pits, seat, cpu, depth, alpha, beta) {
    const moves = legal(pits, seat);
    if (depth === 0 || moves.length === 0) return pits[store(cpu)] - pits[store(1 - cpu)];
    let best = seat === cpu ? -Infinity : Infinity;
    for (const p of moves) {
      const r = sow(pits, seat, p);
      let score;
      if (r.end) score = (r.pits[store(cpu)] - r.pits[store(1 - cpu)]) * 100;
      else score = search(r.pits, r.extra ? seat : 1 - seat, cpu, depth - 1, alpha, beta);
      if (seat === cpu) {
        best = Math.max(best, score);
        alpha = Math.max(alpha, best);
      } else {
        best = Math.min(best, score);
        beta = Math.min(beta, best);
      }
      if (alpha >= beta) break;
    }
    return best;
  }

  // level: easy は1手先だけ、hard は深く読む
  function cpuMove(s, seat, level) {
    const depth = level === "easy" ? 0 : level === "hard" ? 9 : 6;
    const noise = level === "easy" ? 6 : 0.5;
    let best = null;
    let bestScore = -Infinity;
    for (const p of legal(s.pits, seat)) {
      const r = sow(s.pits, seat, p);
      const score = r.end
        ? (r.pits[store(seat)] - r.pits[store(1 - seat)]) * 100
        : search(r.pits, r.extra ? seat : 1 - seat, seat, depth, -Infinity, Infinity);
      const noisy = score + Math.random() * noise;
      if (noisy > bestScore) {
        bestScore = noisy;
        best = p;
      }
    }
    return { type: "sow", p: best };
  }

  const def = {
    name: "マンカラ",
    min: 2,
    max: 2,
    hidden: false,
    cpu: true,
    cpuLevels: true, // CPU の強さを選べる
    cpuDelay: 900,
    options: [
      {
        key: "seeds",
        label: "1つの穴の石",
        choices: [
          { label: "4こ", value: 4 },
          { label: "3こ（すぐ終わる）", value: 3 },
          { label: "5こ", value: 5 },
        ],
      },
    ],
    rules:
      "<p>下の段の6つの穴が自分の穴、右はしが自分のゴール。</p><p>自分の穴を1つえらぶと、中の石を全部取って、となりから1つずつ反時計まわりに配る（相手のゴールにはいれない）。</p><ul><li>最後の1つが<b>自分のゴール</b>に入ったら、もう1回</li><li>最後の1つが<b>自分の側の空っぽの穴</b>に入ったら、向かいの相手の穴の石といっしょに自分のゴールへ（横取り）</li></ul><p>どちらかの側の穴が全部空になったら終わり。のこりの石はその側の人のゴールへ。ゴールの石が多いほうの勝ち。</p>",
    setup: setup,
    apply: apply,
    view: view,
    actors: (s) => (s.over ? [] : [s.current]),
    isOver: (s) => s.over,
    render: render,
    cpuMove: cpuMove,
  };

  GAMES.push({
    id: "mancala",
    name: "マンカラ",
    players: "2",
    kind: ["盤"], // 一覧の分類（盤・サイコロ・カード・パズル・わいわい）
    description: "穴の石を1つずつまいていく、世界中で遊ばれている種まきゲーム。CP とも遊べる",
    howToPlay: "",
    online: true,
    start: function (area) {
      const token = {};
      area._mcToken = token;
      Table.start(area, def, function () {
        return area.dataset.game === "mancala" && area._mcToken === token;
      });
    },
  });
})();
