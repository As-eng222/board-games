// games/trump-babanuki.js - ババ抜き
// 同じ数字が2枚そろったら捨てる。となりの人から1枚ずつ引いて、ジョーカーが最後に残った人の負け。

(function () {
  // 同じ数字のペアを捨てる。捨てた枚数を返す
  function dropPairs(hand) {
    let dropped = 0;
    for (let r = 1; r <= 13; r++) {
      let idx = [];
      for (let i = 0; i < hand.length; i++) if (Cards.rank(hand[i]) === r && !Cards.isJoker(hand[i])) idx.push(i);
      while (idx.length >= 2) {
        const a = idx.pop();
        const b = idx.pop();
        hand.splice(Math.max(a, b), 1);
        hand.splice(Math.min(a, b), 1);
        dropped += 2;
        idx = [];
        for (let i = 0; i < hand.length; i++) if (Cards.rank(hand[i]) === r && !Cards.isJoker(hand[i])) idx.push(i);
      }
    }
    return dropped;
  }

  function setup(names, first) {
    const deck = Cards.shuffle(Cards.deck(1));
    const hands = names.map(function () {
      return [];
    });
    deck.forEach(function (c, i) {
      hands[(first + i) % names.length].push(c);
    });
    hands.forEach(function (h) {
      dropPairs(h);
      Cards.shuffle(h);
    });
    const s = { names: names, hands: hands, done: [], current: first, last: null, log: ["カードを配って、そろったペアを捨てたよ"], over: false };
    checkDone(s);
    if (!s.over && s.hands[s.current].length === 0) s.current = nextActive(s, s.current);
    return s;
  }

  function active(s, i) {
    return s.done.indexOf(i) < 0;
  }

  function nextActive(s, from) {
    const n = s.names.length;
    for (let k = 1; k <= n; k++) {
      const i = (from + k) % n;
      if (active(s, i)) return i;
    }
    return from;
  }

  // 手札がなくなった人をあがりにする
  function checkDone(s) {
    s.hands.forEach(function (h, i) {
      if (h.length === 0 && active(s, i)) {
        s.done.push(i);
        s.log.push(s.names[i] + " があがり！");
      }
    });
    const left = s.names.map((_, i) => i).filter((i) => active(s, i));
    if (left.length <= 1) {
      s.over = true;
      s.loser = left[0];
    }
  }

  function apply(s, a, seat) {
    if (s.over) return "もう終わったよ";
    if (seat !== s.current) return "今は " + s.names[s.current] + " の番だよ";
    if (a.type !== "draw") return "その操作はできんよ";
    const from = nextActive(s, s.current);
    const hand = s.hands[from];
    if (!(a.i >= 0 && a.i < hand.length)) return "そのカードは引けんよ";
    const card = hand.splice(a.i, 1)[0];
    Cards.shuffle(hand);
    const mine = s.hands[seat];
    mine.push(card);
    const dropped = dropPairs(mine);
    Cards.shuffle(mine);
    s.last = { who: seat, from: from, card: card, pair: dropped > 0 };
    s.log.push(s.names[seat] + " が " + s.names[from] + " から1枚引いた" + (dropped ? "（ペアで捨てた）" : ""));
    checkDone(s);
    if (!s.over) s.current = active(s, seat) ? nextActive(s, seat) : nextActive(s, seat);
    return null;
  }

  function view(s, seat) {
    return {
      names: s.names,
      me: seat,
      hand: seat >= 0 ? Cards.sortByRank(s.hands[seat]) : null,
      counts: s.hands.map(function (h) {
        return h.length;
      }),
      done: s.done.slice(),
      current: s.current,
      from: s.over ? -1 : nextActive(s, s.current),
      // 自分が引いたカードだけ教える
      drew: s.last && s.last.who === seat ? s.last.card : null,
      log: s.log,
      over: s.over,
      loser: s.loser,
      jokerHand: s.over ? s.hands[s.loser] : null,
    };
  }

  function render(v, ctx) {
    const box = ctx.box;
    let text;
    if (v.over) text = "🃏 " + v.names[v.loser] + " にジョーカーが残った！";
    else if (ctx.seat === v.current) text = v.names[v.from] + " から1枚引いてね";
    else text = v.names[v.current] + " が " + v.names[v.from] + " から引く番";
    box.appendChild(makeElement("p", "status", text));

    // みんなの残り枚数
    const people = makeElement("div", "tb-people");
    v.names.forEach(function (n, i) {
      const p = makeElement("div", "tb-person" + (i === v.current && !v.over ? " tb-now" : ""));
      const place = v.done.indexOf(i);
      p.textContent = n + "：" + (place >= 0 ? place + 1 + "番あがり" : v.counts[i] + "枚");
      people.appendChild(p);
    });
    box.appendChild(people);

    // 引くカード（裏向き）
    if (!v.over && ctx.seat === v.current) {
      box.appendChild(makeElement("p", "tb-label", v.names[v.from] + " の手札"));
      const backs = [];
      for (let i = 0; i < v.counts[v.from]; i++) backs.push(null);
      box.appendChild(
        Cards.row(backs, {
          cls: "tc-fan",
          each: function (c, i) {
            return {
              onClick: function () {
                ctx.act({ type: "draw", i: i });
              },
            };
          },
        })
      );
    }

    if (v.hand) {
      box.appendChild(makeElement("p", "tb-label", "あなた（" + v.names[v.me] + "）の手札"));
      if (v.drew) box.appendChild(makeElement("p", "mode-note", "さっき引いたカード: " + Cards.label(v.drew)));
      box.appendChild(Cards.row(v.hand, {}));
    }
    box.appendChild(Table.logBox(v.log, 3));
  }

  TRUMP_GAMES.push({
    id: "babanuki",
    name: "ババ抜き",
    players: "2〜6人",
    description: "となりから引いて、ペアを捨てる。ジョーカーが残ったら負け",
    min: 2,
    max: 6,
    hidden: true,
    cpu: true,
    rules:
      "<p>ジョーカー1枚を入れて全部配る。同じ数字が2枚あったら捨てる。</p><p>自分の番に、次の人の手札から1枚引く。ペアができたら捨てる。手札がなくなったらあがり。最後にジョーカーを持っていた人の負け。</p>",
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
    cpuMove: function (s) {
      const from = nextActive(s, s.current);
      return { type: "draw", i: Math.floor(Math.random() * s.hands[from].length) };
    },
  });
})();
