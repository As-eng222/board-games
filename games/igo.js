// games/igo.js - 囲碁（昔からある遊び。9路盤・13路盤）
//
// 黒と白で交代に、線の交わるところへ石を置く。最後に「自分の石＋囲んだ陣地」が多いほうの勝ち。
//   ・まわりを相手の石に全部かこまれた石（空いている所＝「呼吸点」がなくなった石）は取られる
//   ・置いたとたんに取られる所には置けない（相手の石を取れるときは置ける）
//   ・すぐに取り返して同じ形にもどす手（コウ）は、1手ほかに打ってからでないとだめ
//   ・打つ所がなくなったら「パス」。2人続けてパスしたら終わり
//   ・数え方: 盤の上の自分の石 ＋ 自分の石だけでかこんだ空き所。白にはコミ（あと番のハンデ）をたす
//
// 進め方は table.js にまかせる（この端末で交代 / オンライン / CPU）。ここにはルールだけ書く。
// 盤: board[i] = -1（空き）/ 0（黒）/ 1（白）。i = 行 * N + 列。石の色で考えて、席とは black で対応させる。

(function () {
  function setup(names, first, opts) {
    const n = opts.size || 9;
    return {
      names: names,
      N: n,
      komi: opts.komi === undefined ? 6.5 : opts.komi,
      board: new Array(n * n).fill(-1),
      black: first, // 黒をもつ席（先に打つ）
      current: first,
      prevKey: "", // 1手前の盤（コウの判定用）
      passes: 0,
      captured: [0, 0], // 色ごとに、取った石の数
      last: null, // { i, caps, color, id, pass }
      moveId: 0,
      result: null, // 終わったときの数え
      log: [],
      over: false,
      winner: -1,
    };
  }

  // ---------- ルール ----------

  function neighbors(n, i) {
    const r = Math.floor(i / n);
    const c = i % n;
    const out = [];
    if (r > 0) out.push(i - n);
    if (r < n - 1) out.push(i + n);
    if (c > 0) out.push(i - 1);
    if (c < n - 1) out.push(i + 1);
    return out;
  }

  // i の石とつながった石のかたまりと、その呼吸点（まわりの空き所）の数
  function group(board, n, i) {
    const color = board[i];
    const stones = [i];
    const seen = { [i]: true };
    const libs = {};
    for (let k = 0; k < stones.length; k++) {
      for (const j of neighbors(n, stones[k])) {
        if (board[j] === -1) libs[j] = true;
        else if (board[j] === color && !seen[j]) {
          seen[j] = true;
          stones.push(j);
        }
      }
    }
    return { stones: stones, libs: Object.keys(libs).length };
  }

  // color が i に打ったらどうなるか。だめなら null、よければ { board, caps }
  function tryPut(board, n, i, color, prevKey) {
    if (board[i] !== -1) return null;
    const b = board.slice();
    b[i] = color;
    const caps = [];
    for (const j of neighbors(n, i)) {
      if (b[j] === 1 - color && caps.indexOf(j) < 0) {
        const g = group(b, n, j);
        if (g.libs === 0) g.stones.forEach((k) => caps.push(k));
      }
    }
    caps.forEach((k) => (b[k] = -1));
    if (group(b, n, i).libs === 0) return null; // 自分から取られる所（自殺手）
    if (prevKey && b.join() === prevKey) return null; // コウ
    return { board: b, caps: caps };
  }

  // 数える: 石 ＋ 片方の色だけにかこまれた空き所（中国ルールの数え方）
  function score(s) {
    const n = s.N;
    const b = s.board;
    const pts = [0, 0];
    const owner = new Array(n * n).fill(-1);
    b.forEach((x) => x >= 0 && pts[x]++);
    const seen = {};
    for (let i = 0; i < n * n; i++) {
      if (b[i] !== -1 || seen[i]) continue;
      const area = [i];
      seen[i] = true;
      const touch = {};
      for (let k = 0; k < area.length; k++) {
        for (const j of neighbors(n, area[k])) {
          if (b[j] === -1 && !seen[j]) {
            seen[j] = true;
            area.push(j);
          } else if (b[j] >= 0) touch[b[j]] = true;
        }
      }
      const colors = Object.keys(touch);
      if (colors.length === 1) {
        const col = Number(colors[0]);
        pts[col] += area.length;
        area.forEach((k) => (owner[k] = col));
      }
    }
    return { black: pts[0], white: pts[1] + s.komi, owner: owner };
  }

  function colorOf(s, seat) {
    return seat === s.black ? 0 : 1;
  }

  function finish(s) {
    const r = score(s);
    s.result = r;
    s.over = true;
    const blackWins = r.black > r.white;
    s.winner = blackWins ? s.black : 1 - s.black;
    s.log.push("数えたよ：黒 " + r.black + " ／ 白 " + r.white + "（コミ " + s.komi + " 入り）");
    s.log.push("🎉 " + s.names[s.winner] + "（" + (blackWins ? "黒" : "白") + "）の勝ち！");
  }

  function apply(s, a, seat) {
    if (s.over) return "もう終わったよ";
    if (seat !== s.current) return "今は " + s.names[s.current] + " の番だよ";
    const color = colorOf(s, seat);
    if (a.type === "pass") {
      s.passes++;
      s.moveId++;
      s.last = { i: -1, caps: [], color: color, id: s.moveId, pass: true };
      s.log.push(s.names[seat] + " はパス");
      s.prevKey = "";
      s.current = 1 - seat;
      if (s.passes >= 2) finish(s);
      return null;
    }
    if (a.type === "resign") {
      s.over = true;
      s.winner = 1 - seat;
      s.log.push(s.names[seat] + " が投了。🎉 " + s.names[1 - seat] + " の勝ち！");
      return null;
    }
    if (a.type !== "put" || !(a.i >= 0 && a.i < s.board.length)) return "交わる所を選んでね";
    if (s.board[a.i] !== -1) return "そこにはもう石があるよ";
    const res = tryPut(s.board, s.N, a.i, color, s.prevKey);
    if (!res) return "そこには打てんよ（すぐ取られる所か、コウですぐには取り返せん所）";
    s.prevKey = s.board.join();
    s.board = res.board;
    s.captured[color] += res.caps.length;
    s.passes = 0;
    s.moveId++;
    s.last = { i: a.i, caps: res.caps, color: color, id: s.moveId };
    if (res.caps.length) s.log.push(s.names[seat] + " が " + res.caps.length + " 子取った！");
    s.current = 1 - seat;
    return null;
  }

  function view(s) {
    return {
      names: s.names,
      N: s.N,
      komi: s.komi,
      board: s.board.slice(),
      black: s.black,
      current: s.current,
      captured: s.captured.slice(),
      passes: s.passes,
      last: s.last,
      result: s.result,
      log: s.log,
      over: s.over,
      winner: s.winner,
    };
  }

  // ---------- 画面 ----------

  function render(v, ctx) {
    const box = ctx.box;
    const myTurn = ctx.seat === v.current && !v.over;
    const colOf = (seat) => (seat === v.black ? 0 : 1);
    const STONE = ["⚫", "⚪"];
    let text;
    if (v.over) text = "🎉 " + v.names[v.winner] + " の勝ち！";
    else text = STONE[colOf(v.current)] + " " + v.names[v.current] + " の番" + (v.passes ? "（相手はパスしたよ）" : "");
    box.appendChild(makeElement("p", "status", text));
    const scores = makeElement("div", "tb-scores");
    [v.black, 1 - v.black].forEach(function (seat, k) {
      scores.appendChild(makeElement("span", "tb-score" + (seat === v.current && !v.over ? " tb-now" : ""), STONE[k] + " " + v.names[seat] + "　アゲハマ " + v.captured[k]));
    });
    box.appendChild(scores);
    if (v.result) box.appendChild(makeElement("p", "tb-label", "⚫ 黒 " + v.result.black + "　⚪ 白 " + v.result.white + "（コミ " + v.komi + "）"));

    const n = v.N;
    const d = n >= 13 ? 3 : 2;
    const mid = (n - 1) / 2;
    const stars = [[d, d], [d, n - 1 - d], [n - 1 - d, d], [n - 1 - d, n - 1 - d], [mid, mid]].map((p) => p[0] * n + p[1]);
    const board = makeElement("div", "gm-board go-board");
    board.style.gridTemplateColumns = "repeat(" + n + ", 1fr)";
    const cells = [];
    v.board.forEach(function (who, i) {
      const r = Math.floor(i / n);
      const c = i % n;
      // 盤のはしでは線をはみ出させない
      const cell = makeElement("button", "gm-cell go-cell" + (r === 0 ? " go-top" : "") + (r === n - 1 ? " go-bottom" : "") + (c === 0 ? " go-left" : "") + (c === n - 1 ? " go-right" : ""));
      cells[i] = cell;
      if (who >= 0) cell.appendChild(makeElement("span", "gm-stone gm-" + (who ? "white" : "black")));
      else if (v.result && v.result.owner[i] >= 0) cell.appendChild(makeElement("span", "go-terr go-terr-" + (v.result.owner[i] ? "white" : "black")));
      if (v.last && v.last.i === i) cell.classList.add("gm-last");
      if (stars.indexOf(i) >= 0) cell.classList.add("gm-star");
      if (who < 0 && myTurn) cell.addEventListener("click", () => ctx.act({ type: "put", i: i }));
      else cell.disabled = true;
      board.appendChild(cell);
    });
    box.appendChild(board);
    if (v.last && isNewKey("igo-move", v.last.id) && !v.last.pass) {
      Sound.play("move");
      v.last.caps.forEach((j) => fadeOutIn(cells[j], "gm-stone gm-" + (v.last.color ? "black" : "white"), "", 150));
      if (v.last.caps.length) setTimeout(() => Sound.play("capture"), 150);
    }

    if (myTurn) {
      const row = makeElement("div", "buttons");
      const pass = makeElement("button", "small-button", "パス");
      pass.addEventListener("click", function () {
        if (v.passes) askConfirm("パスする？\n2人続けてパスなので、ここで数えて終わるよ", () => ctx.act({ type: "pass" }), "パスして終わる");
        else ctx.act({ type: "pass" });
      });
      const resign = makeElement("button", "small-button", "投了する");
      resign.addEventListener("click", () => askConfirm(v.names[v.current] + " が投了する？", () => ctx.act({ type: "resign" }), "投了する"));
      row.appendChild(pass);
      row.appendChild(resign);
      box.appendChild(row);
    }
    if (!v.over) box.appendChild(makeElement("p", "mode-note", "終わる前に、もう生きられん石（死に石）は取っておこう。2人続けてパスしたら数えるよ。"));
    box.appendChild(Table.logBox(v.log, 2));
  }

  // ---------- CPU ----------
  // 1手先だけ見て、点をつけて選ぶ（取る・にげる・アタリをかける・自分からアタリにならない）

  function isOwnEye(board, n, i, color) {
    return neighbors(n, i).every((j) => board[j] === color);
  }

  function cpuMove(s, seat) {
    const n = s.N;
    const color = colorOf(s, seat);
    let best = null;
    let bestScore = -Infinity;
    const stones = s.board.filter((x) => x >= 0).length;
    for (let i = 0; i < n * n; i++) {
      if (s.board[i] !== -1 || isOwnEye(s.board, n, i, color)) continue;
      const res = tryPut(s.board, n, i, color, s.prevKey);
      if (!res) continue;
      const b = res.board;
      let sc = res.caps.length * 12;
      const mine = group(b, n, i);
      if (mine.libs === 1) sc -= 15 + mine.stones.length * 3; // 自分からアタリ
      sc += Math.min(mine.libs, 4) * 0.6;
      // 前にアタリだった自分の石を助けたか
      for (const j of neighbors(n, i)) {
        if (s.board[j] === color && group(s.board, n, j).libs === 1) sc += 8 * group(s.board, n, j).stones.length;
        if (b[j] === 1 - color) {
          const g = group(b, n, j);
          if (g.libs === 1) sc += 4 + g.stones.length; // アタリをかけた
        }
      }
      // 打ちはじめは3線・4線、はしは打たない
      const r = Math.floor(i / n);
      const c = i % n;
      const edge = Math.min(r, c, n - 1 - r, n - 1 - c);
      if (stones < n) sc += edge === 2 || edge === 3 ? 2 : edge === 0 ? -3 : 0;
      else sc += edge === 0 ? -1 : 0;
      // 近くに石があるほうがよい
      if (neighbors(n, i).some((j) => s.board[j] >= 0)) sc += 1;
      sc += Math.random() * 1.5;
      if (sc > bestScore) {
        bestScore = sc;
        best = i;
      }
    }
    // 打つ所がない、相手がパスして自分が勝っている、または盤がほぼうまったらパス
    const r = score(s);
    const ahead = color === 0 ? r.black > r.white : r.white > r.black;
    if (best === null || (s.passes && ahead) || (bestScore < 1 && stones > n * n * 0.6)) return { type: "pass" };
    return { type: "put", i: best };
  }

  const def = {
    name: "囲碁",
    min: 2,
    max: 2,
    hidden: false,
    cpu: true,
    cpuDelay: 700,
    options: [
      {
        key: "size",
        label: "盤の大きさ",
        choices: [
          { label: "9路（はじめて向け）", value: 9 },
          { label: "13路", value: 13 },
        ],
      },
      {
        key: "komi",
        label: "コミ（白へのハンデ）",
        choices: [
          { label: "6目半", value: 6.5 },
          { label: "なし（半目だけ）", value: 0.5 },
        ],
      },
    ],
    rules:
      "<p>先に打つ人が黒⚫、あとの人が白⚪。交代で、線の交わるところに石を置く。最後に「自分の石＋かこんだ陣地」が多いほうの勝ち。</p>" +
      "<ul><li>相手の石のまわり（上下左右）を全部ふさいだら、その石を取れる</li>" +
      "<li>置いたとたんに取られる所には置けない（相手の石が取れるときは置ける）</li>" +
      "<li>1つ取られてすぐ取り返せる形（コウ）は、ほかに1手打ってからでないと取り返せない</li>" +
      "<li>打つ所がなくなったら「パス」。2人続けてパスしたら数える</li>" +
      "<li>数え方：盤の上の自分の石 ＋ 自分の石だけでかこんだ空き所。白にはコミ（あとから打つハンデ）をたす</li></ul>" +
      "<p>パスする前に、もう生きられん石（死に石）は取っておいてね。アプリは「盤の上にある石」をそのまま数えるよ。</p>",
    setup: setup,
    apply: apply,
    view: view,
    actors: (s) => (s.over ? [] : [s.current]),
    isOver: (s) => s.over,
    render: render,
    cpuMove: cpuMove,
  };

  GAMES.push({
    id: "igo",
    name: "囲碁",
    players: "2",
    description: "石でかこんで陣地を広げる。9路盤ならすぐ終わってはじめてでも遊べる。CP とも遊べる（CP はまだ弱め）",
    howToPlay: "",
    online: true,
    start: function (area) {
      const token = {};
      area._goToken = token;
      Table.start(area, def, function () {
        return area.dataset.game === "igo" && area._goToken === token;
      });
    },
  });
})();
