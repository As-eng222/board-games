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
      phase: "play", // play（打つ）→ mark（死に石を決める）→ 終わり
      dead: [], // 死に石だと決めた石のマス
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
    // 死に石は、盤からのぞいて数える（のぞいた所は、まわりの色の陣地になる）
    const b = s.board.slice();
    (s.dead || []).forEach((i) => (b[i] = -1));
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
    return { black: pts[0], white: pts[1] + s.komi, owner: owner, b: b };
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
    s.phase = "over";
    if (s.dead.length) s.log.push("死に石 " + s.dead.length + " 子をのぞいたよ");
    s.log.push("数えたよ：黒 " + r.black + " ／ 白 " + r.white + "（コミ " + s.komi + " 入り）");
    s.log.push("🎉 " + s.names[s.winner] + "（" + (blackWins ? "黒" : "白") + "）の勝ち！");
  }

  function apply(s, a, seat) {
    if (s.over) return "もう終わったよ";
    // 死に石を決めるときは、どちらの人も押せる
    if (s.phase === "mark") {
      if (a.type === "toggle") {
        if (!(s.board[a.i] >= 0)) return "石を押してね";
        // つながった石は、まとめて死に石にする・もどす
        const g = group(s.board, s.N, a.i).stones;
        const on = s.dead.indexOf(a.i) < 0;
        s.dead = s.dead.filter((k) => g.indexOf(k) < 0);
        if (on) s.dead = s.dead.concat(g);
        return null;
      }
      if (a.type === "count") {
        finish(s);
        return null;
      }
      if (a.type === "resume") {
        s.phase = "play";
        s.dead = [];
        s.passes = 0;
        s.log.push(s.names[seat] + " が「まだ続ける」を選んだよ。" + s.names[s.current] + " の番から");
        return null;
      }
      return "今は死に石を決めるところだよ";
    }
    if (seat !== s.current) return "今は " + s.names[s.current] + " の番だよ";
    const color = colorOf(s, seat);
    if (a.type === "pass") {
      s.passes++;
      s.moveId++;
      s.last = { i: -1, caps: [], color: color, id: s.moveId, pass: true };
      s.log.push(s.names[seat] + " はパス");
      s.prevKey = "";
      s.current = 1 - seat;
      if (s.passes >= 2) {
        // 2人続けてパス → 死に石を決める時間。アタリ（あと1手で取られる）の石は、はじめから死に石にしておく
        s.phase = "mark";
        s.dead = [];
        const seen = {};
        s.board.forEach(function (x, i) {
          if (x < 0 || seen[i]) return;
          const g = group(s.board, s.N, i);
          g.stones.forEach((k) => (seen[k] = true));
          if (g.libs <= 1) s.dead = s.dead.concat(g.stones);
        });
        s.log.push("2人続けてパスしたよ。死に石を押して決めてから「これで数える」を押してね");
      }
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
      phase: s.phase,
      dead: s.dead.slice(),
      preview: s.phase === "mark" ? score(s) : null,
      log: s.log,
      over: s.over,
      winner: s.winner,
    };
  }

  // ---------- 画面 ----------

  function render(v, ctx) {
    const box = ctx.box;
    const marking0 = v.phase === "mark";
    const myTurn = !v.over && (marking0 ? ctx.seat >= 0 : ctx.seat === v.current);
    const colOf = (seat) => (seat === v.black ? 0 : 1);
    const STONE = ["⚫", "⚪"];
    let text;
    const marking = v.phase === "mark";
    if (v.over) text = "🎉 " + v.names[v.winner] + " の勝ち！";
    else if (marking) text = "死に石を決めよう";
    else text = STONE[colOf(v.current)] + " " + v.names[v.current] + " の番" + (v.passes ? "（相手はパスしたよ）" : "");
    box.appendChild(makeElement("p", "status", text));
    const scores = makeElement("div", "tb-scores");
    [v.black, 1 - v.black].forEach(function (seat, k) {
      scores.appendChild(makeElement("span", "tb-score" + (seat === v.current && !v.over ? " tb-now" : ""), STONE[k] + " " + v.names[seat] + "　アゲハマ " + v.captured[k]));
    });
    box.appendChild(scores);
    const counted = v.result || v.preview; // 数え（終わったとき、または死に石を決めている途中の見こみ）
    if (counted) box.appendChild(makeElement("p", "tb-label go-count", (v.result ? "" : "今の数え：") + "⚫ 黒 " + counted.black + "　⚪ 白 " + counted.white + "（コミ " + v.komi + "）"));
    if (marking) box.appendChild(makeElement("p", "mode-note", "もう生きられん石を押すと ✕ がつくよ（つながった石はまとめて）。もう1回押すともどる。2人で話し合って決めてね。"));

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
      const dead = v.dead.indexOf(i) >= 0;
      if (who >= 0) cell.appendChild(makeElement("span", "gm-stone gm-" + (who ? "white" : "black") + (dead ? " go-dead" : "")));
      if (dead) cell.appendChild(makeElement("span", "go-x", "✕"));
      if ((who < 0 || dead) && counted && counted.owner[i] >= 0) cell.appendChild(makeElement("span", "go-terr go-terr-" + (counted.owner[i] ? "white" : "black")));
      if (v.last && v.last.i === i) cell.classList.add("gm-last");
      if (stars.indexOf(i) >= 0) cell.classList.add("gm-star");
      if (marking && myTurn && who >= 0) {
        cell.classList.add("go-markable");
        cell.addEventListener("click", () => ctx.act({ type: "toggle", i: i }));
      } else if (!marking && who < 0 && myTurn) cell.addEventListener("click", () => ctx.act({ type: "put", i: i }));
      else cell.disabled = true;
      board.appendChild(cell);
    });
    box.appendChild(board);
    if (v.last && isNewKey("igo-move", v.last.id) && !v.last.pass) {
      Sound.play("move");
      v.last.caps.forEach((j) => fadeOutIn(cells[j], "gm-stone gm-" + (v.last.color ? "black" : "white"), "", 150));
      if (v.last.caps.length) setTimeout(() => Sound.play("capture"), 150);
    }

    if (marking && myTurn) {
      const row = makeElement("div", "buttons");
      const count = makeElement("button", "big-button", "これで数える");
      count.addEventListener("click", () => askConfirm("この死に石で数えて、終わりにする？", () => ctx.act({ type: "count" }), "数える"));
      const resume = makeElement("button", "small-button", "まだ続ける");
      resume.addEventListener("click", () => ctx.act({ type: "resume" }));
      row.appendChild(count);
      row.appendChild(resume);
      box.appendChild(row);
    } else if (myTurn) {
      const row = makeElement("div", "buttons");
      const pass = makeElement("button", "small-button", "パス");
      pass.addEventListener("click", function () {
        if (v.passes) askConfirm("パスする？\n2人続けてパスなので、死に石を決めて数えるよ", () => ctx.act({ type: "pass" }), "パスする");
        else ctx.act({ type: "pass" });
      });
      const resign = makeElement("button", "small-button", "投了する");
      resign.addEventListener("click", () => askConfirm(v.names[v.current] + " が投了する？", () => ctx.act({ type: "resign" }), "投了する"));
      row.appendChild(pass);
      row.appendChild(resign);
      box.appendChild(row);
    }
    if (!v.over && !marking) box.appendChild(makeElement("p", "mode-note", "打つ所がなくなったらパス。2人続けてパスしたら、死に石を決めてから数えるよ。"));
    box.appendChild(Table.logBox(v.log, 2));
  }

  // ---------- CPU ----------
  // 1手先だけ見て、点をつけて選ぶ（取る・にげる・アタリをかける・自分からアタリにならない）

  function isOwnEye(board, n, i, color) {
    return neighbors(n, i).every((j) => board[j] === color);
  }

  // 盤の「勢力」: 空いた所ごとに、近い石の色の力をたして、どちらの陣地になりそうかを見る（ざっくりの見こみ）
  function influence(board, n, color) {
    let total = 0;
    const stones = [];
    board.forEach((x, i) => x >= 0 && stones.push(i));
    for (let i = 0; i < n * n; i++) {
      if (board[i] >= 0) {
        total += board[i] === color ? 1 : -1;
        continue;
      }
      const r = Math.floor(i / n);
      const c = i % n;
      let f = 0;
      for (const j of stones) {
        const d = Math.abs(Math.floor(j / n) - r) + Math.abs((j % n) - c);
        if (d <= 4) f += (board[j] === color ? 1 : -1) / (d * d);
      }
      if (f > 0.15) total += 1;
      else if (f < -0.15) total -= 1;
    }
    return total;
  }

  // 最後まで「でたらめに」打ってみて、どちらが勝つかを見る（モンテカルロ法: たくさん試して、勝ちやすい手を選ぶ）
  function playout(board, n, toMove, maxMoves) {
    const b = board.slice();
    let color = toMove;
    let passes = 0;
    for (let k = 0; k < maxMoves && passes < 2; k++) {
      const empties = [];
      for (let i = 0; i < n * n; i++) if (b[i] === -1 && !isOwnEye(b, n, i, color)) empties.push(i);
      let played = false;
      // まぜた順に、打てる所をさがす
      for (let t = empties.length; t > 0 && !played; t--) {
        const pick = Math.floor(Math.random() * t);
        const i = empties[pick];
        empties[pick] = empties[t - 1];
        const res = tryPut(b, n, i, color, "");
        if (!res) continue;
        for (let j = 0; j < b.length; j++) b[j] = res.board[j];
        played = true;
      }
      passes = played ? 0 : passes + 1;
      color = 1 - color;
    }
    // 数える: 石と、まわりが1色だけの空き所
    let black = 0;
    let white = 0;
    for (let i = 0; i < n * n; i++) {
      let c = b[i];
      if (c === -1) {
        const nb = neighbors(n, i).map((j) => b[j]);
        if (nb.every((x) => x === 0)) c = 0;
        else if (nb.every((x) => x === 1)) c = 1;
      }
      if (c === 0) black++;
      else if (c === 1) white++;
    }
    return { black: black, white: white };
  }

  // すぐ分かる良し悪し（取る・にげる・アタリ・自分からアタリにならない）で、ためす手をしぼる
  function quickScore(s, n, i, color, res) {
    const b = res.board;
    let sc = res.caps.length * 10;
    const mine = group(b, n, i);
    if (mine.libs === 1) sc -= 12 + mine.stones.length * 4;
    for (const j of neighbors(n, i)) {
      if (s.board[j] === color) {
        const g0 = group(s.board, n, j);
        if (g0.libs === 1 && mine.libs > 1) sc += 6 + 2 * g0.stones.length;
      }
      if (b[j] === 1 - color && group(b, n, j).libs === 1) sc += 3;
    }
    const r = Math.floor(i / n);
    const c = i % n;
    const edge = Math.min(r, c, n - 1 - r, n - 1 - c);
    if (edge === 0) sc -= 2;
    if (edge === 2 || edge === 3) sc += 1;
    return sc + Math.random();
  }

  // level: easy はすぐ分かる良し悪しだけ、normal は少し試す、hard はたくさん試す
  function cpuMove(s, seat, level) {
    // 死に石を決めるとき（CPU 同士など）: アタリの石を死に石にしたまま数える
    if (s.phase === "mark") return { type: "count" };
    const n = s.N;
    const color = colorOf(s, seat);
    const cands = [];
    for (let i = 0; i < n * n; i++) {
      if (s.board[i] !== -1 || isOwnEye(s.board, n, i, color)) continue;
      const res = tryPut(s.board, n, i, color, s.prevKey);
      if (!res) continue;
      cands.push({ i: i, res: res, q: quickScore(s, n, i, color, res) });
    }
    if (!cands.length) return { type: "pass" };
    cands.sort((x, y) => y.q - x.q);
    if (level === "easy") {
      const r0 = score(s);
      const ahead0 = color === 0 ? r0.black > r0.white : r0.white > r0.black;
      if (s.passes && ahead0) return { type: "pass" };
      const pickE = cands[Math.floor(Math.random() * Math.min(5, cands.length))];
      if (pickE.q < -5) return { type: "pass" };
      return { type: "put", i: pickE.i };
    }
    // 上から何手かを、でたらめ対局で試す（盤が大きいと時間がかかるので少なめ）
    const hard = level === "hard";
    const top = cands.slice(0, n >= 13 ? (hard ? 8 : 5) : hard ? 12 : 8);
    const tries = n >= 13 ? (hard ? 8 : 5) : hard ? 24 : 12;
    const maxMoves = n * n * 2;
    const margin = (r) => (color === 0 ? r.black - r.white - s.komi : r.white + s.komi - r.black);
    let best = top[0];
    let bestV = -Infinity;
    const started = Date.now();
    for (const c of top) {
      // 考えすぎて画面が止まらんように、0.7秒たったらそこまでで決める
      if (Date.now() - started > (hard ? 900 : 500)) break;
      let wins = 0;
      let sum = 0;
      for (let k = 0; k < tries; k++) {
        const m = margin(playout(c.res.board, n, 1 - color, maxMoves));
        if (m > 0) wins++;
        sum += m;
      }
      const v = wins / tries + (sum / tries) * 0.01 + c.q * 0.01;
      if (v > bestV) {
        bestV = v;
        best = c;
      }
    }
    // パスしたときの見こみもくらべる。パスのほうが良ければパス（打つと自分の陣地をうめるだけのとき）
    let passWins = 0;
    const passTries = Math.max(4, Math.floor(tries / 2));
    for (let k = 0; k < passTries; k++) if (margin(playout(s.board, n, 1 - color, maxMoves)) > 0) passWins++;
    passWins = (passWins / passTries) * tries;
    const r = score(s);
    const ahead = color === 0 ? r.black > r.white : r.white > r.black;
    if (s.passes && ahead && passWins / tries >= 0.9) return { type: "pass" };
    if (best.q < -5 && passWins / tries >= bestV) return { type: "pass" };
    return { type: "put", i: best.i };
  }

  const def = {
    name: "囲碁",
    min: 2,
    max: 2,
    hidden: false,
    cpu: true,
    cpuLevels: true, // CPU の強さを選べる
    // 死に石を決めるときは、人が「これで数える」を押すまで CPU は待つ（CPU 同士ならすぐ数える）
    cpuDelay: (s) => (s.phase === "mark" ? null : 400),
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
      "<p>2人続けてパスしたら、もう生きられん石（死に石）を押して ✕ をつける。死に石は取ったものとして、数えるときにのぞくよ。</p>",
    setup: setup,
    apply: apply,
    view: view,
    actors: (s) => (s.over ? [] : s.phase === "mark" ? [0, 1] : [s.current]),
    isOver: (s) => s.over,
    render: render,
    cpuMove: cpuMove,
  };

  GAMES.push({
    id: "igo",
    name: "囲碁",
    players: "2",
    kind: ["盤"], // 一覧の分類（盤・サイコロ・カード・パズル・わいわい）
    description: "石でかこんで陣地を広げる。9路盤ならすぐ終わってはじめてでも遊べる。CP とも遊べる",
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
