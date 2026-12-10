// games/hit-blow.js - ヒット＆ブロー（昔からある色当て・数字当ての遊び）
//
// コンピュータがこっそり決めた「4つの色の並び」を当てる。
// 予想を出すと、ヒント（ヒット＝色も場所も合っている数、ブロー＝色は合っているけど場所がちがう数）がもらえる。
// みんなで交代に予想して、先に4ヒットした人の勝ち。ほかの人の予想とヒントも見えるので、それもヒントになる。
//
// 進め方は table.js にまかせる（この端末で交代 / オンライン / CPU）。ここにはルールだけ書く。

(function () {
  const COLORS = ["🔴", "🟡", "🟢", "🔵", "🟣", "🟠"];
  const LEN = 4;

  function shuffle(list) {
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  }

  function setup(names, first) {
    return {
      names: names,
      secret: shuffle([0, 1, 2, 3, 4, 5]).slice(0, LEN), // 同じ色は使わない
      history: [], // { who, guess, hit, blow }
      current: first,
      log: [],
      over: false,
      winner: -1,
    };
  }

  function judge(secret, guess) {
    let hit = 0;
    let blow = 0;
    guess.forEach(function (g, i) {
      if (secret[i] === g) hit++;
      else if (secret.indexOf(g) >= 0) blow++;
    });
    return { hit: hit, blow: blow };
  }

  function apply(s, a, seat) {
    if (s.over) return "もう終わったよ";
    if (seat !== s.current) return "今は " + s.names[s.current] + " の番だよ";
    const g = a.guess;
    if (a.type !== "guess" || !Array.isArray(g) || g.length !== LEN) return LEN + "つの色をえらんでね";
    if (g.some((x) => !(x >= 0 && x < COLORS.length))) return "その色はないよ";
    if (new Set(g).size !== LEN) return "同じ色は使えんよ";
    const r = judge(s.secret, g);
    s.history.push({ who: seat, guess: g.slice(), hit: r.hit, blow: r.blow });
    s.log.push(s.names[seat] + ": " + g.map((x) => COLORS[x]).join("") + " → " + r.hit + "ヒット " + r.blow + "ブロー");
    if (r.hit === LEN) {
      s.over = true;
      s.winner = seat;
      return null;
    }
    s.current = (s.current + 1) % s.names.length;
    return null;
  }

  function view(s) {
    return {
      names: s.names,
      history: s.history.map((h) => Object.assign({}, h)),
      current: s.current,
      log: s.log,
      over: s.over,
      winner: s.winner,
      secret: s.over ? s.secret.slice() : null,
    };
  }

  // ---------- 画面 ----------

  function pegs(list, cls) {
    const row = makeElement("span", "hb2-pegs " + (cls || ""));
    list.forEach((x) => row.appendChild(makeElement("span", "hb2-peg", x === null ? "⚪" : COLORS[x])));
    return row;
  }

  function render(v, ctx) {
    const box = ctx.box;
    const ui = ctx.ui;
    const myTurn = ctx.seat === v.current && !v.over;
    if (!ui.guess || ui.turn !== v.history.length) {
      ui.turn = v.history.length;
      ui.guess = [];
    }
    function redraw() {
      ctx.box.innerHTML = "";
      render(v, ctx);
    }

    let text;
    if (v.over) text = "🎉 " + v.names[v.winner] + " が当てた！（" + v.history.length + " 回目）";
    else text = v.names[v.current] + " の番" + (myTurn ? "：4つの色をえらんでね" : "");
    box.appendChild(makeElement("p", "status", text));

    // 答え（終わったら見える）
    const answer = makeElement("div", "hb2-answer");
    answer.appendChild(makeElement("span", "tb-label", "答え"));
    if (v.secret) answer.appendChild(pegs(v.secret, "hb2-open"));
    else answer.appendChild(makeElement("span", "hb2-pegs hb2-closed", "❓❓❓❓"));
    box.appendChild(answer);

    // これまでの予想
    const list = makeElement("div", "hb2-history");
    v.history.forEach(function (h, k) {
      const row = makeElement("div", "hb2-row" + (k === v.history.length - 1 ? " hb2-new" : ""));
      row.appendChild(makeElement("span", "hb2-who", k + 1 + ". " + v.names[h.who]));
      row.appendChild(pegs(h.guess));
      const hint = makeElement("span", "hb2-hint");
      hint.appendChild(makeElement("b", "hb2-hit", h.hit + "H"));
      hint.appendChild(makeElement("b", "hb2-blow", h.blow + "B"));
      row.appendChild(hint);
      list.appendChild(row);
    });
    if (!v.history.length) list.appendChild(makeElement("p", "mode-note", "まだ予想はないよ"));
    box.appendChild(list);

    // 予想をつくる
    if (myTurn) {
      const mine = makeElement("div", "hb2-build");
      const slots = [];
      for (let i = 0; i < LEN; i++) slots.push(i < ui.guess.length ? ui.guess[i] : null);
      mine.appendChild(pegs(slots, "hb2-slots"));
      box.appendChild(mine);
      const palette = makeElement("div", "hb2-palette");
      COLORS.forEach(function (c, i) {
        const b = makeElement("button", "hb2-color", c);
        b.disabled = ui.guess.indexOf(i) >= 0 || ui.guess.length >= LEN;
        b.addEventListener("click", function () {
          ui.guess.push(i);
          redraw();
        });
        palette.appendChild(b);
      });
      box.appendChild(palette);
      const row = makeElement("div", "buttons");
      const back = makeElement("button", "small-button", "1つ消す");
      back.disabled = ui.guess.length === 0;
      back.addEventListener("click", function () {
        ui.guess.pop();
        redraw();
      });
      const go = makeElement("button", "big-button", "これで予想！");
      go.disabled = ui.guess.length !== LEN;
      go.addEventListener("click", function () {
        ctx.act({ type: "guess", guess: ui.guess.slice() });
      });
      row.appendChild(back);
      row.appendChild(go);
      box.appendChild(row);
    }
    box.appendChild(makeElement("p", "mode-note", "H＝ヒット（色も場所も合っとる）　B＝ブロー（色は合っとるけど場所がちがう）"));
  }

  // ---------- CPU ----------

  // ありえる答えを全部ならべて、これまでのヒントに全部合うものからえらぶ
  let ALL = null;
  function allCodes() {
    if (ALL) return ALL;
    ALL = [];
    for (let a = 0; a < 6; a++)
      for (let b = 0; b < 6; b++)
        for (let c = 0; c < 6; c++)
          for (let d = 0; d < 6; d++) if (new Set([a, b, c, d]).size === 4) ALL.push([a, b, c, d]);
    return ALL;
  }

  function cpuMove(s) {
    // CPU はぜんぶのヒントのうち、ときどき1つ見落とす（強すぎないように）
    const hints = s.history.filter(() => Math.random() < 0.85);
    const ok = allCodes().filter((code) =>
      hints.every(function (h) {
        const r = judge(code, h.guess);
        return r.hit === h.hit && r.blow === h.blow;
      })
    );
    const list = ok.length ? ok : allCodes();
    return { type: "guess", guess: list[Math.floor(Math.random() * list.length)].slice() };
  }

  const def = {
    name: "ヒット＆ブロー",
    min: 1,
    max: 4,
    hidden: false,
    cpu: true,
    cpuDelay: 1200,
    rules:
      "<p>コンピュータが、6色の中からちがう色を4つえらんで、こっそり並べとる。それを当てるゲーム。</p><p>自分の番に4つの色の並びを予想すると、ヒントが出る。<b>ヒット</b>は色も場所も合っている数、<b>ブロー</b>は色は合っているけど場所がちがう数。</p><p>みんなで交代に予想して、先に<b>4ヒット</b>した人の勝ち。ほかの人の予想とヒントも使えるよ。1人なら、何回で当てられるかちょうせん！</p>",
    setup: setup,
    apply: apply,
    view: view,
    actors: (s) => (s.over ? [] : [s.current]),
    isOver: (s) => s.over,
    render: render,
    cpuMove: cpuMove,
  };

  GAMES.push({
    id: "hit-blow",
    name: "ヒット＆ブロー",
    players: "1〜4",
    kind: ["パズル"], // 一覧の分類（盤・サイコロ・カード・パズル・わいわい）
    description: "かくれた4つの色の並びを、ヒントをたよりに当てる推理ゲーム。CP とも遊べる",
    howToPlay: "",
    online: true,
    start: function (area) {
      const token = {};
      area._hbbToken = token;
      Table.start(area, def, function () {
        return area.dataset.game === "hit-blow" && area._hbbToken === token;
      });
    },
  });
})();
