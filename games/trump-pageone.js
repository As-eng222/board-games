// games/trump-pageone.js - ページワン（かんたん版）
// 場のいちばん上のカードと「同じマーク」か「同じ数字」のカードを出していく。最初に手札がなくなった人の勝ち。
// 8 は何にでも出せて、次のマークを決められる。

(function () {
  function setup(names, first) {
    const deck = Cards.shuffle(Cards.deck(0));
    const per = names.length >= 5 ? 5 : 7;
    const hands = names.map(() => deck.splice(0, per));
    const top = deck.pop();
    return {
      names: names,
      hands: hands,
      deck: deck,
      pile: [top],
      suit: Cards.suit(top),
      current: first,
      drew: false,
      log: ["最初のカードは " + Cards.label(top)],
      over: false,
    };
  }

  function top(s) {
    return s.pile[s.pile.length - 1];
  }

  function canPlay(s, c) {
    return Cards.rank(c) === 8 || Cards.suit(c) === s.suit || Cards.rank(c) === Cards.rank(top(s));
  }

  function next(s) {
    s.current = (s.current + 1) % s.names.length;
    s.drew = false;
  }

  function apply(s, a, seat) {
    if (s.over) return "もう終わったよ";
    if (seat !== s.current) return "今は " + s.names[s.current] + " の番だよ";
    const hand = s.hands[seat];
    if (a.type === "play") {
      const k = hand.indexOf(a.c);
      if (k < 0) return "そのカードは持っとらんよ";
      if (!canPlay(s, a.c)) return "同じマークか同じ数字（か 8）を出してね";
      if (Cards.rank(a.c) === 8 && !(a.suit >= 0 && a.suit <= 3)) return "次のマークを選んでね";
      hand.splice(k, 1);
      s.pile.push(a.c);
      s.suit = Cards.rank(a.c) === 8 ? a.suit : Cards.suit(a.c);
      s.log.push(s.names[seat] + " が " + Cards.label(a.c) + " を出した" + (Cards.rank(a.c) === 8 ? "（次は " + Cards.mark(s.suit) + "）" : ""));
      if (hand.length === 1) s.log.push("📣 " + s.names[seat] + "「ページワン！」（のこり1枚）");
      if (hand.length === 0) {
        s.over = true;
        s.winner = seat;
        s.log.push("🎉 " + s.names[seat] + " があがり！");
        return null;
      }
      next(s);
      return null;
    }
    if (a.type === "draw") {
      if (s.drew) return "引けるのは1回だけ。出すかパスしてね";
      if (s.deck.length === 0) {
        // 山がなくなったら、場のカードをまぜて山にもどす
        const keep = s.pile.pop();
        s.deck = Cards.shuffle(s.pile);
        s.pile = [keep];
      }
      if (s.deck.length === 0) {
        s.log.push(s.names[seat] + " は引くカードがなくてパス");
        next(s);
        return null;
      }
      hand.push(s.deck.pop());
      s.drew = true;
      s.log.push(s.names[seat] + " が1枚引いた");
      return null;
    }
    if (a.type === "pass") {
      if (!s.drew) return "先に1枚引いてね";
      s.log.push(s.names[seat] + " はパス");
      next(s);
      return null;
    }
    return "その操作はできんよ";
  }

  function view(s, seat) {
    return {
      names: s.names,
      me: seat,
      hand: seat >= 0 ? Cards.sortBySuit(s.hands[seat]) : null,
      counts: s.hands.map((h) => h.length),
      deck: s.deck.length,
      top: top(s),
      suit: s.suit,
      current: s.current,
      drew: s.drew,
      log: s.log,
      over: s.over,
      winner: s.winner,
    };
  }

  function render(v, ctx) {
    const box = ctx.box;
    const myTurn = ctx.seat === v.current && !v.over;
    const playable = function (c) {
      return Cards.rank(c) === 8 || Cards.suit(c) === v.suit || Cards.rank(c) === Cards.rank(v.top);
    };
    let text;
    if (v.over) text = "🎉 " + v.names[v.winner] + " の勝ち！";
    else if (myTurn) text = v.drew ? "出すかパスしてね" : "出せるカードを出すか、1枚引いてね";
    else text = v.names[v.current] + " の番";
    box.appendChild(makeElement("p", "status", text));

    const people = makeElement("div", "tb-people");
    v.names.forEach(function (n, i) {
      const p = makeElement("div", "tb-person" + (i === v.current && !v.over ? " tb-now" : ""));
      p.textContent = n + "：" + v.counts[i] + "枚";
      people.appendChild(p);
    });
    box.appendChild(people);

    const field = makeElement("div", "tb-field pageone-field");
    field.appendChild(Cards.el(null));
    field.appendChild(makeElement("span", "tb-label", "山 " + v.deck + "枚"));
    field.appendChild(Cards.el(v.top));
    const suitTag = makeElement("span", "pageone-suit" + (v.suit === 1 || v.suit === 2 ? " tc-red" : ""), "今のマーク " + Cards.mark(v.suit));
    field.appendChild(suitTag);
    box.appendChild(field);

    if (v.hand) {
      const ui = ctx.ui;
      box.appendChild(makeElement("p", "tb-label", "あなた（" + v.names[v.me] + "）の手札"));
      box.appendChild(
        Cards.row(v.hand, {
          each: function (c) {
            return {
              dim: !playable(c),
              glow: playable(c) && myTurn && ui.eight !== c,
              selected: ui.eight === c,
              onClick: function () {
                if (!myTurn || !playable(c)) return;
                if (Cards.rank(c) === 8) {
                  ui.eight = c; // マークを選ぶボタンを出す
                  ctx.box.innerHTML = "";
                  render(v, ctx);
                  return;
                }
                ctx.act({ type: "play", c: c });
              },
            };
          },
        })
      );
      if (myTurn && ui.eight && v.hand.indexOf(ui.eight) >= 0) {
        box.appendChild(makeElement("p", "tb-label", "8 を出して、次のマークは？"));
        const row = makeElement("div", "buttons");
        [0, 1, 2, 3].forEach(function (su) {
          const b = makeElement("button", "small-button" + (su === 1 || su === 2 ? " tc-red" : ""), Cards.mark(su));
          b.addEventListener("click", function () {
            const c = ui.eight;
            ui.eight = null;
            ctx.act({ type: "play", c: c, suit: su });
          });
          row.appendChild(b);
        });
        box.appendChild(row);
      }
      if (myTurn) {
        const row = makeElement("div", "buttons");
        const draw = makeElement("button", "small-button", "1枚引く");
        draw.disabled = v.drew;
        draw.addEventListener("click", function () {
          ctx.act({ type: "draw" });
        });
        const pass = makeElement("button", "small-button", "パス");
        pass.disabled = !v.drew;
        pass.addEventListener("click", function () {
          ctx.act({ type: "pass" });
        });
        row.appendChild(draw);
        row.appendChild(pass);
        box.appendChild(row);
      }
    }
    box.appendChild(Table.logBox(v.log, 3));
  }

  function cpuMove(s, seat) {
    const hand = s.hands[seat];
    const count = [0, 0, 0, 0];
    hand.forEach((c) => count[Cards.suit(c)]++);
    const ok = hand.filter((c) => canPlay(s, c));
    const normal = ok.filter((c) => Cards.rank(c) !== 8);
    if (normal.length) {
      normal.sort((a, b) => count[Cards.suit(b)] - count[Cards.suit(a)]);
      return { type: "play", c: normal[0] };
    }
    if (ok.length) {
      let best = 0;
      for (let su = 1; su < 4; su++) if (count[su] > count[best]) best = su;
      return { type: "play", c: ok[0], suit: best };
    }
    return s.drew ? { type: "pass" } : { type: "draw" };
  }

  TRUMP_GAMES.push({
    id: "pageone",
    name: "ページワン（かんたん版）",
    players: "2〜6人",
    description: "同じマークか同じ数字を出す。8 でマークを変えられる",
    min: 2,
    max: 6,
    hidden: true,
    cpu: true,
    rules:
      "<p>7枚ずつ配る（5人以上なら5枚）。場のいちばん上のカードと、同じマークか同じ数字のカードを1枚出す。</p><p><b>8</b> はいつでも出せて、次のマークを好きに決められる。</p><p>出せない・出したくないときは山から1枚引く。引いたあと、出せるなら出してもいいし、パスでもいい。</p><p>最初に手札がなくなった人の勝ち。のこり1枚になったら「ページワン！」と言おう。</p>",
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
