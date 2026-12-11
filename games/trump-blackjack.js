// games/trump-blackjack.js - ブラックジャック
// みんなで「親（ディーラー）」と勝負。カードの合計を 21 に近づける。21 をこえたら負け。

(function () {
  // 手札の合計。A は 11 として数えて、21 をこえるなら 1 にする
  function total(hand) {
    let sum = 0;
    let aces = 0;
    hand.forEach(function (c) {
      const r = Cards.rank(c);
      if (r === 1) {
        aces++;
        sum += 11;
      } else {
        sum += Math.min(r, 10);
      }
    });
    while (sum > 21 && aces > 0) {
      sum -= 10;
      aces--;
    }
    return sum;
  }

  function setup(names, first) {
    const s = {
      names: names,
      order: names.map((_, k) => (first + k) % names.length),
      wins: names.map(() => 0),
      losses: names.map(() => 0),
      round: 0,
      log: [],
    };
    deal(s);
    return s;
  }

  function deal(s) {
    s.round++;
    s.deck = Cards.shuffle(Cards.deck(0));
    s.dealer = [s.deck.pop(), s.deck.pop()];
    s.hands = s.names.map(() => [s.deck.pop(), s.deck.pop()]);
    s.status = s.hands.map((h) => (total(h) === 21 ? "bj" : "play"));
    s.results = null;
    s.phase = "play";
    s.current = -1;
    s.log.push("第" + s.round + "ラウンド！");
    advance(s);
  }

  // 次にカードを引くか決める人へ。だれもおらんかったら親の番
  function advance(s) {
    const start = s.current < 0 ? 0 : s.order.indexOf(s.current) + 1;
    for (let k = start; k < s.order.length; k++) {
      const i = s.order[k];
      if (s.status[i] === "play") {
        s.current = i;
        return;
      }
    }
    dealerPlay(s);
  }

  function dealerPlay(s) {
    s.current = -1;
    const anyAlive = s.status.some((st) => st !== "bust");
    if (anyAlive) {
      while (total(s.dealer) < 17) s.dealer.push(s.deck.pop());
    }
    const d = total(s.dealer);
    const dealerBj = d === 21 && s.dealer.length === 2;
    s.results = s.hands.map(function (h, i) {
      const me = total(h);
      let r;
      if (s.status[i] === "bust") r = "lose";
      else if (s.status[i] === "bj" && !dealerBj) r = "bj";
      else if (d > 21) r = "win";
      else if (me > d) r = "win";
      else if (me < d) r = "lose";
      else r = "draw";
      if (r === "win" || r === "bj") s.wins[i]++;
      if (r === "lose") s.losses[i]++;
      return r;
    });
    s.phase = "result";
    s.log.push("親は " + d + (d > 21 ? "（バースト！）" : ""));
  }

  function apply(s, a, seat) {
    if (a.type === "next") {
      if (s.phase !== "result") return "まだ勝負中だよ";
      deal(s);
      return null;
    }
    if (s.phase !== "play") return "「次のラウンド」を押してね";
    if (seat !== s.current) return "今は " + s.names[s.current] + " の番だよ";
    if (a.type === "hit") {
      s.hands[seat].push(s.deck.pop());
      const t = total(s.hands[seat]);
      if (t > 21) {
        s.status[seat] = "bust";
        s.log.push(s.names[seat] + " は " + t + " でバースト…");
        advance(s);
      } else if (t === 21) {
        s.status[seat] = "stand";
        advance(s);
      }
      return null;
    }
    if (a.type === "stand") {
      s.status[seat] = "stand";
      s.log.push(s.names[seat] + " は " + total(s.hands[seat]) + " で止めた");
      advance(s);
      return null;
    }
    return "その操作はできんよ";
  }

  function view(s) {
    const hide = s.phase === "play";
    return {
      names: s.names,
      order: s.order,
      dealer: hide ? [s.dealer[0], null] : s.dealer.slice(),
      dealerTotal: hide ? null : total(s.dealer),
      hands: s.hands.map((h) => h.slice()),
      totals: s.hands.map(total),
      status: s.status.slice(),
      results: s.results,
      current: s.current,
      phase: s.phase,
      wins: s.wins.slice(),
      losses: s.losses.slice(),
      round: s.round,
      log: s.log,
    };
  }

  const RESULT = { win: "勝ち！", bj: "ブラックジャック！", lose: "負け", draw: "引き分け" };

  function render(v, ctx) {
    const box = ctx.box;
    let text;
    if (v.phase === "result") text = "第" + v.round + "ラウンドの結果";
    else if (ctx.seat === v.current) text = "あなたの番（" + v.totals[v.current] + "）：引く？止める？";
    else text = v.names[v.current] + " の番";
    box.appendChild(makeElement("p", "status", text));

    const dealer = makeElement("div", "tb-field");
    dealer.appendChild(makeElement("p", "tb-label", "親" + (v.dealerTotal !== null ? "（" + v.dealerTotal + "）" : "")));
    dealer.appendChild(Cards.row(v.dealer, {}));
    box.appendChild(dealer);

    // みんなの手を、たてに長くならんように横にもならべる（.bj-seats は CSS で格子にする）
    const seatsBox = makeElement("div", "bj-seats");
    v.order.forEach(function (i) {
      const line = makeElement("div", "bj-seat" + (i === v.current ? " tb-now" : ""));
      let head = v.names[i] + "（" + v.totals[i] + "）";
      if (v.status[i] === "bust") head += " バースト";
      if (v.status[i] === "bj") head += " ブラックジャック";
      if (v.results) head += " → " + RESULT[v.results[i]];
      line.appendChild(makeElement("p", "tb-label", head + "　通算 " + v.wins[i] + "勝" + v.losses[i] + "敗"));
      line.appendChild(Cards.row(v.hands[i], { small: true }));
      seatsBox.appendChild(line);
    });
    box.appendChild(seatsBox);

    const row = makeElement("div", "buttons");
    if (v.phase === "play" && ctx.seat === v.current) {
      const hit = makeElement("button", "big-button", "もう1枚");
      hit.addEventListener("click", function () {
        ctx.act({ type: "hit" });
      });
      const stand = makeElement("button", "small-button", "止める");
      stand.addEventListener("click", function () {
        ctx.act({ type: "stand" });
      });
      row.appendChild(hit);
      row.appendChild(stand);
    }
    if (v.phase === "result" && (ctx.seat >= 0 || ctx.local)) {
      const next = makeElement("button", "big-button", "次のラウンド");
      next.addEventListener("click", function () {
        ctx.act({ type: "next", as: ctx.seat >= 0 ? ctx.seat : 0 });
      });
      row.appendChild(next);
    }
    box.appendChild(row);
    box.appendChild(Table.logBox(v.log, 3));
  }

  TRUMP_GAMES.push({
    id: "blackjack",
    name: "ブラックジャック",
    players: "1〜6人",
    description: "親と勝負！合計を 21 に近づけよう",
    min: 1,
    max: 6,
    hidden: false,
    cpu: true,
    rules:
      "<p>みんな2枚ずつ配られる。合計が 21 に近いほど強い。21 をこえたら「バースト」で負け。</p><p>数え方: 2〜10 はそのまま、J・Q・K は 10、A は 1 か 11（つごうのいい方）。</p><p>自分の番に「もう1枚」か「止める」。みんな止めたら、親が 17 以上になるまで引いて勝負。最初の2枚で 21 なら「ブラックジャック」。</p>",
    setup: setup,
    apply: apply,
    view: view,
    actors: function (s) {
      return s.phase === "play" ? [s.current] : [];
    },
    isOver: function () {
      return false;
    },
    render: render,
    cpuMove: function (s, seat) {
      return total(s.hands[seat]) < 17 ? { type: "hit" } : { type: "stand" };
    },
  });
})();
