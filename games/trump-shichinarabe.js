// games/trump-shichinarabe.js - 七並べ
// 7 を真ん中に置いて、となりの数字をつなげて出していく。パスは3回まで。

(function () {
  const PASS_LIMIT = 3;

  function setup(names, first) {
    const deck = Cards.shuffle(Cards.deck(0));
    const hands = names.map(function () {
      return [];
    });
    deck.forEach(function (c, i) {
      hands[(first + i) % names.length].push(c);
    });
    // board[マーク][数字] = 置いてあるか
    const board = [0, 1, 2, 3].map(function () {
      const row = [];
      for (let r = 0; r <= 14; r++) row.push(false);
      return row;
    });
    hands.forEach(function (h, i) {
      for (let k = h.length - 1; k >= 0; k--) {
        if (Cards.rank(h[k]) === 7) {
          board[Cards.suit(h[k])][7] = true;
          h.splice(k, 1);
        }
      }
    });
    return {
      names: names,
      hands: hands,
      board: board,
      passes: names.map(function () {
        return 0;
      }),
      out: [], // パスを使いきって負けた人
      done: [], // あがった順
      current: first,
      log: ["7 を並べて始めたよ"],
      over: false,
    };
  }

  function canPlay(board, c) {
    const s = Cards.suit(c);
    const r = Cards.rank(c);
    if (board[s][r]) return false;
    return board[s][r - 1] || board[s][r + 1];
  }

  function playing(s, i) {
    return s.out.indexOf(i) < 0 && s.done.indexOf(i) < 0;
  }

  function advance(s) {
    const n = s.names.length;
    const left = s.names.map((_, i) => i).filter((i) => playing(s, i));
    if (left.length <= 1) {
      if (left.length === 1) s.done.push(left[0]);
      s.over = true;
      return;
    }
    for (let k = 1; k <= n; k++) {
      const i = (s.current + k) % n;
      if (playing(s, i)) {
        s.current = i;
        return;
      }
    }
  }

  function apply(s, a, seat) {
    if (s.over) return "もう終わったよ";
    if (seat !== s.current) return "今は " + s.names[s.current] + " の番だよ";
    const hand = s.hands[seat];
    if (a.type === "play") {
      const k = hand.indexOf(a.c);
      if (k < 0) return "そのカードは持っとらんよ";
      if (!canPlay(s.board, a.c)) return "そのカードはまだ出せんよ（となりの数字が並んでから）";
      hand.splice(k, 1);
      s.board[Cards.suit(a.c)][Cards.rank(a.c)] = true;
      s.log.push(s.names[seat] + " が " + Cards.label(a.c) + " を出した");
      if (hand.length === 0) {
        s.done.push(seat);
        s.log.push(s.names[seat] + " があがり！");
      }
      advance(s);
      return null;
    }
    if (a.type === "pass") {
      s.passes[seat] += 1;
      if (s.passes[seat] > PASS_LIMIT) {
        // 4回目のパスで負け。持っていたカードは全部ならべる
        hand.forEach(function (c) {
          s.board[Cards.suit(c)][Cards.rank(c)] = true;
        });
        s.hands[seat] = [];
        s.out.push(seat);
        s.log.push(s.names[seat] + " はパスを使いきって負け…（カードを全部ならべた）");
      } else {
        s.log.push(s.names[seat] + " はパス（" + s.passes[seat] + "回目）");
      }
      advance(s);
      return null;
    }
    return "その操作はできんよ";
  }

  // 結果の順位: あがった順 → 負けた人は後から負けた人ほど上
  function ranking(s) {
    return s.done.concat(s.out.slice().reverse());
  }

  function view(s, seat) {
    return {
      names: s.names,
      me: seat,
      hand: seat >= 0 ? Cards.sortBySuit(s.hands[seat]) : null,
      counts: s.hands.map((h) => h.length),
      board: s.board,
      passes: s.passes.slice(),
      out: s.out.slice(),
      done: s.done.slice(),
      current: s.current,
      log: s.log,
      over: s.over,
      ranking: s.over ? ranking(s) : null,
    };
  }

  function render(v, ctx) {
    const box = ctx.box;
    let text;
    if (v.over) text = "🎉 1位は " + v.names[v.ranking[0]] + "！";
    else if (ctx.seat === v.current) text = "あなたの番（出せるカードは明るく光っとるよ）";
    else text = v.names[v.current] + " の番";
    box.appendChild(makeElement("p", "status", text));

    // 盤（4段 × 13列）
    const board = makeElement("div", "nanarabe-board");
    for (let s = 0; s < 4; s++) {
      for (let r = 1; r <= 13; r++) {
        const c = "shdc"[s] + r;
        board.appendChild(v.board[s][r] ? Cards.el(c, { small: true }) : Cards.el(null, { small: true, empty: true }));
      }
    }
    box.appendChild(board);

    box.appendChild(
      Cards.seats(v.names, v.counts, {
        me: v.me,
        now: (i) => i === v.current && !v.over,
        gone: (i) => v.done.indexOf(i) >= 0 || v.out.indexOf(i) >= 0,
        tag: function (i) {
          if (v.done.indexOf(i) >= 0) return "🎉 あがり";
          if (v.out.indexOf(i) >= 0) return "😢 パスしすぎで負け";
          return "パス " + "●".repeat(Math.min(v.passes[i], 3)) + "○".repeat(3 - Math.min(v.passes[i], 3));
        },
      })
    );

    if (v.over) {
      box.appendChild(
        makeElement(
          "p",
          "tb-result",
          v.ranking
            .map(function (i, k) {
              return k + 1 + "位 " + v.names[i];
            })
            .join("　")
        )
      );
    }

    if (v.hand) {
      const myTurn = ctx.seat === v.current && !v.over;
      box.appendChild(makeElement("p", "tb-label", "あなた（" + v.names[v.me] + "）の手札"));
      box.appendChild(
        Cards.row(v.hand, {
          each: function (c) {
            const ok = canPlay(v.board, c);
            return {
              dim: !ok,
              glow: ok && myTurn,
              onClick: function () {
                if (myTurn) ctx.act({ type: "play", c: c });
              },
            };
          },
        })
      );
      if (myTurn) {
        const row = makeElement("div", "buttons");
        const left = 3 - v.passes[v.me];
        const pass = makeElement("button", "small-button", left > 0 ? "パス（のこり" + left + "回）" : "パス（負けになる）");
        pass.addEventListener("click", function () {
          ctx.act({ type: "pass" });
        });
        row.appendChild(pass);
        box.appendChild(row);
      }
    }
    box.appendChild(Table.logBox(v.log, 3));
  }

  // CPU: 出せるカードのうち、同じマークで先につながるカードを多く持っている方を出す
  function cpuMove(s, seat) {
    const hand = s.hands[seat];
    const ok = hand.filter((c) => canPlay(s.board, c));
    if (ok.length === 0) return { type: "pass" };
    let best = ok[0];
    let bestScore = -1;
    ok.forEach(function (c) {
      const su = Cards.suit(c);
      const r = Cards.rank(c);
      const dir = r < 7 ? -1 : 1;
      const score = hand.filter((h) => Cards.suit(h) === su && (Cards.rank(h) - r) * dir > 0).length + Math.random() * 0.5;
      if (score > bestScore) {
        bestScore = score;
        best = c;
      }
    });
    return { type: "play", c: best };
  }

  TRUMP_GAMES.push({
    id: "shichinarabe",
    name: "七並べ",
    players: "2〜6人",
    description: "7 からつなげて出す。止めて意地悪するのも作戦",
    min: 2,
    max: 6,
    hidden: true,
    cpu: true,
    rules:
      "<p>全部配って、7 は最初に場に並べる。自分の番に、場のカードのとなりの数字（同じマーク）を1枚出す。</p><p>出せないとき・出したくないときはパス。パスは3回まで。4回目で負けになって、持っていたカードは全部場に並べる。</p><p>早く手札がなくなった人から勝ち。</p>",
    setup: setup,
    apply: apply,
    view: view,
    actors: function (s) {
      return s.over ? [] : [s.current];
    },
    isOver: function (s) {
      return s.over;
    },
    render: render,
    cpuMove: cpuMove,
  });
})();
