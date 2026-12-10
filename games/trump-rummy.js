// games/trump-rummy.js - ラミー（昔からあるトランプの遊び）
//
// 手札で「組」を作って場に出していく。最初に手札がなくなった人の勝ち。
//   ・自分の番: ①山か捨て札（いちばん上）から1枚とる → ②組を出す・つけ足す（しなくてもよい）→ ③1枚捨てる
//   ・組は2種類: 同じ数字3〜4枚（マークはちがう）／ 同じマークの続き番号3枚以上（A は 1 として A-2-3）
//   ・場にある組（だれのでも）に、手札をつけ足せる
//   ・手札がなくなったらあがり（最後は捨てずにあがってもよい）

(function () {
  function value(c) {
    const r = Cards.rank(c);
    return r === 1 ? 1 : r >= 10 ? 10 : r;
  }

  function dealCount(n) {
    return n === 2 ? 10 : n <= 4 ? 7 : 6;
  }

  function setup(names, first) {
    const deck = Cards.shuffle(Cards.deck(0));
    const per = dealCount(names.length);
    const hands = names.map(() => deck.splice(0, per));
    return {
      names: names,
      hands: hands,
      deck: deck,
      pile: [deck.pop()],
      melds: [], // { cards: [...], by: 席 }
      current: first,
      phase: "draw", // draw（1枚とる）→ play（出す・捨てる）
      took: null, // 今とったカード（目立たせる用）
      last: null, // { type, by, cards, id }
      actId: 0,
      log: [],
      over: false,
      winner: -1,
    };
  }

  // ---------- 組のチェック ----------

  // 同じ数字 3〜4枚（マークはばらばら）
  function isSet(cards) {
    if (cards.length < 3 || cards.length > 4) return false;
    const r = Cards.rank(cards[0]);
    const suits = {};
    for (const c of cards) {
      if (Cards.rank(c) !== r || suits[Cards.suit(c)]) return false;
      suits[Cards.suit(c)] = true;
    }
    return true;
  }

  // 同じマークの続き番号 3枚以上（A は 1）
  function isRun(cards) {
    if (cards.length < 3) return false;
    const s = Cards.suit(cards[0]);
    if (cards.some((c) => Cards.suit(c) !== s)) return false;
    const ranks = cards.map(Cards.rank).sort((a, b) => a - b);
    for (let k = 1; k < ranks.length; k++) if (ranks[k] !== ranks[k - 1] + 1) return false;
    return true;
  }

  function isMeld(cards) {
    return isSet(cards) || isRun(cards);
  }

  function sortMeld(cards) {
    return isRun(cards) ? cards.slice().sort((a, b) => Cards.rank(a) - Cards.rank(b)) : Cards.sortBySuit(cards);
  }

  function canLay(meld, c) {
    return isMeld(meld.cards.concat([c]));
  }

  // ---------- ルール ----------

  function next(s) {
    s.current = (s.current + 1) % s.names.length;
    s.phase = "draw";
    s.took = null;
  }

  function checkOut(s, seat) {
    if (s.hands[seat].length > 0) return false;
    s.over = true;
    s.winner = seat;
    const pts = s.hands.map((h) => h.reduce((t, c) => t + value(c), 0));
    s.log.push("🎉 " + s.names[seat] + " があがり！");
    s.log.push("のこりの手札の点: " + s.names.map((n, i) => (i === seat ? "" : n + " " + pts[i])).filter(Boolean).join("・"));
    return true;
  }

  // 山が2回なくなったとき: のこりの手札の点（A=1、J・Q・K=10）が少ない人の勝ち
  function endByPoints(s) {
    const pts = s.hands.map((h) => h.reduce((t, c) => t + value(c), 0));
    let best = 0;
    pts.forEach((p, i) => p < pts[best] && (best = i));
    s.over = true;
    s.winner = best;
    s.log.push("山が2回なくなったので終わり。手札の点: " + s.names.map((n, i) => n + " " + pts[i]).join("・"));
    s.log.push("🎉 点がいちばん少ない " + s.names[best] + " の勝ち！");
  }

  function apply(s, a, seat) {
    if (s.over) return "もう終わったよ";
    if (seat !== s.current) return "今は " + s.names[s.current] + " の番だよ";
    const hand = s.hands[seat];
    if (s.phase === "draw") {
      if (a.type !== "draw") return "まず山か捨て札から1枚とってね";
      let c;
      if (a.from === "pile") {
        if (!s.pile.length) return "捨て札がないよ";
        c = s.pile.pop();
        s.log.push(s.names[seat] + " が捨て札の " + Cards.label(c) + " をとった");
      } else {
        if (!s.deck.length) {
          // 山が2回なくなったら、そこで終わり（手札の点が少ない人の勝ち）
          if (s.refills >= 1) {
            endByPoints(s);
            return null;
          }
          // 山がなくなったら、捨て札（いちばん上以外）をまぜて山にもどす
          s.refills = (s.refills || 0) + 1;
          const top = s.pile.pop();
          s.deck = Cards.shuffle(s.pile);
          s.pile = top ? [top] : [];
          s.log.push("山がなくなったので、捨て札をまぜて山にもどした");
        }
        if (!s.deck.length) return "山も捨て札もないよ";
        c = s.deck.pop();
        s.log.push(s.names[seat] + " が山から1枚とった");
      }
      hand.push(c);
      s.took = c;
      s.phase = "play";
      return null;
    }
    // play
    if (a.type === "meld") {
      const cards = a.cards || [];
      if (cards.some((c) => hand.indexOf(c) < 0) || new Set(cards).size !== cards.length) return "手札のカードを選んでね";
      if (!isMeld(cards)) return "組になっとらんよ（同じ数字3〜4枚か、同じマークの続き番号3枚以上）";
      cards.forEach((c) => hand.splice(hand.indexOf(c), 1));
      s.melds.push({ cards: sortMeld(cards), by: seat });
      s.actId++;
      s.last = { type: "meld", by: seat, m: s.melds.length - 1, cards: cards, id: s.actId };
      s.log.push(s.names[seat] + " が組を出した：" + sortMeld(cards).map(Cards.label).join(" "));
      checkOut(s, seat);
      return null;
    }
    if (a.type === "lay") {
      const m = s.melds[a.m];
      if (!m) return "つけ足す組を選んでね";
      if (hand.indexOf(a.c) < 0) return "手札のカードを選んでね";
      if (!canLay(m, a.c)) return "その組にはつけ足せんよ";
      hand.splice(hand.indexOf(a.c), 1);
      m.cards = sortMeld(m.cards.concat([a.c]));
      s.actId++;
      s.last = { type: "lay", by: seat, m: a.m, cards: [a.c], id: s.actId };
      s.log.push(s.names[seat] + " が " + Cards.label(a.c) + " をつけ足した");
      checkOut(s, seat);
      return null;
    }
    if (a.type === "discard") {
      const k = hand.indexOf(a.c);
      if (k < 0) return "捨てるカードを1枚選んでね";
      hand.splice(k, 1);
      s.pile.push(a.c);
      s.actId++;
      s.last = { type: "discard", by: seat, cards: [a.c], id: s.actId };
      s.log.push(s.names[seat] + " が " + Cards.label(a.c) + " を捨てた");
      if (checkOut(s, seat)) return null;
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
      top: s.pile.length ? s.pile[s.pile.length - 1] : null,
      melds: s.melds.map((m) => ({ cards: m.cards.slice(), by: m.by })),
      current: s.current,
      phase: s.phase,
      took: seat === s.current ? s.took : null,
      last: s.last,
      log: s.log,
      over: s.over,
      winner: s.winner,
      // 終わったら、みんなの手札を見せる
      allHands: s.over ? s.hands.map((h) => Cards.sortBySuit(h)) : null,
    };
  }

  // ---------- 画面 ----------

  function render(v, ctx) {
    const box = ctx.box;
    const ui = ctx.ui;
    const myTurn = ctx.seat === v.current && !v.over && v.hand;
    if (!ui.sel || !myTurn || v.phase !== "play") ui.sel = [];
    ui.sel = ui.sel.filter((c) => v.hand && v.hand.indexOf(c) >= 0);
    const redraw = function () {
      ctx.box.innerHTML = "";
      render(v, ctx);
    };
    const fresh = v.last && isNewKey("rummy-act", v.last.id);
    if (fresh) Sound.play("card");

    let text;
    if (v.over) text = "🎉 " + v.names[v.winner] + " の勝ち！";
    else if (myTurn) text = v.phase === "draw" ? "山か捨て札から1枚とってね" : "組を出す・つけ足す → 最後に1枚捨ててね";
    else text = v.names[v.current] + " の番";
    box.appendChild(makeElement("p", "status", text));

    box.appendChild(
      Cards.seats(v.names, v.counts, {
        me: v.me,
        now: (i) => i === v.current && !v.over,
        tag: (i) => (v.counts[i] === 1 && !v.over ? "あと1枚！" : ""),
      })
    );

    // 山と捨て札
    const field = makeElement("div", "tb-field rm-field");
    const drawing = myTurn && v.phase === "draw";
    const deckEl = Cards.el(null, drawing ? { glow: true, onClick: () => ctx.act({ type: "draw", from: "deck" }) } : {});
    field.appendChild(deckEl);
    field.appendChild(makeElement("span", "tb-label", "山 " + v.deck + "枚"));
    if (v.top) {
      field.appendChild(Cards.el(v.top, drawing ? { glow: true, isNew: fresh && v.last.type === "discard", onClick: () => ctx.act({ type: "draw", from: "pile" }) } : { isNew: fresh && v.last.type === "discard" }));
      field.appendChild(makeElement("span", "tb-label", "捨て札"));
    } else field.appendChild(makeElement("span", "tb-label", "捨て札なし"));
    box.appendChild(field);

    // 場の組
    const one = ui.sel.length === 1 ? ui.sel[0] : null;
    const meldBox = makeElement("div", "tb-field rm-melds");
    if (!v.melds.length) meldBox.appendChild(makeElement("span", "tb-label", "場の組：まだないよ"));
    v.melds.forEach(function (m, k) {
      const ok = myTurn && v.phase === "play" && one && isMeld(m.cards.concat([one]));
      const wrap = makeElement(ok ? "button" : "div", "rm-meld" + (ok ? " rm-can" : ""));
      wrap.appendChild(makeElement("span", "rm-by", v.names[m.by]));
      const isNewMeld = fresh && v.last.m === k;
      wrap.appendChild(Cards.row(m.cards, { each: (c) => ({ small: true, isNew: isNewMeld && v.last.cards.indexOf(c) >= 0 }) }));
      if (ok) {
        wrap.addEventListener("click", function () {
          ui.sel = [];
          ctx.act({ type: "lay", m: k, c: one });
        });
      }
      meldBox.appendChild(wrap);
    });
    box.appendChild(meldBox);

    // 自分の手札
    if (v.hand) {
      box.appendChild(makeElement("p", "tb-label", "あなた（" + v.names[v.me] + "）の手札" + (myTurn && v.phase === "play" ? "　押して選ぶ" : "")));
      box.appendChild(
        Cards.row(v.hand, {
          each: function (c) {
            return {
              selected: ui.sel.indexOf(c) >= 0,
              isNew: c === v.took,
              onClick: function () {
                if (!myTurn || v.phase !== "play") return;
                const k = ui.sel.indexOf(c);
                if (k >= 0) ui.sel.splice(k, 1);
                else ui.sel.push(c);
                redraw();
              },
            };
          },
        })
      );
      if (myTurn && v.phase === "play") {
        const row = makeElement("div", "buttons");
        const meld = makeElement("button", "small-button", "🃏 組を出す");
        meld.disabled = !isMeld(ui.sel);
        meld.addEventListener("click", function () {
          const cards = ui.sel;
          ui.sel = [];
          ctx.act({ type: "meld", cards: cards });
        });
        const discard = makeElement("button", "big-button", "1枚捨てる");
        discard.disabled = ui.sel.length !== 1;
        discard.addEventListener("click", function () {
          const c = ui.sel[0];
          ui.sel = [];
          ctx.act({ type: "discard", c: c });
        });
        row.appendChild(meld);
        row.appendChild(discard);
        box.appendChild(row);
        if (one && v.melds.some((m) => isMeld(m.cards.concat([one])))) box.appendChild(makeElement("p", "mode-note", "光っとる組を押すと、そこにつけ足せるよ"));
      }
    }
    if (v.allHands) {
      v.allHands.forEach(function (h, i) {
        if (!h.length) return;
        box.appendChild(makeElement("p", "tb-label", v.names[i] + " ののこり"));
        box.appendChild(Cards.row(h, { small: true }));
      });
    }
    box.appendChild(Table.logBox(v.log, 3));
  }

  // ---------- CPU ----------

  // 手札から作れる組を1つさがす（なければ null）。長い組を先に
  function findMeld(hand) {
    let best = null;
    // 同じ数字
    const byRank = {};
    hand.forEach((c) => (byRank[Cards.rank(c)] = (byRank[Cards.rank(c)] || []).concat([c])));
    for (const r in byRank) {
      const list = byRank[r];
      const uniq = [];
      const seen = {};
      list.forEach((c) => {
        if (!seen[Cards.suit(c)]) {
          seen[Cards.suit(c)] = true;
          uniq.push(c);
        }
      });
      if (uniq.length >= 3 && (!best || uniq.length > best.length)) best = uniq.slice(0, 4);
    }
    // 続き番号
    for (let su = 0; su < 4; su++) {
      const list = hand.filter((c) => Cards.suit(c) === su).sort((a, b) => Cards.rank(a) - Cards.rank(b));
      let run = [];
      for (const c of list) {
        if (run.length && Cards.rank(c) === Cards.rank(run[run.length - 1]) + 1) run.push(c);
        else if (!run.length || Cards.rank(c) !== Cards.rank(run[run.length - 1])) run = [c];
        if (run.length >= 3 && (!best || run.length > best.length)) best = run.slice();
      }
    }
    return best;
  }

  // カードが、手札のほかのカードとどれだけ「組になりそう」か
  function links(hand, c) {
    let n = 0;
    for (const d of hand) {
      if (d === c) continue;
      if (Cards.rank(d) === Cards.rank(c)) n += 2;
      if (Cards.suit(d) === Cards.suit(c) && Math.abs(Cards.rank(d) - Cards.rank(c)) <= 2) n += Math.abs(Cards.rank(d) - Cards.rank(c)) === 1 ? 2 : 1;
    }
    return n;
  }

  function cpuMove(s, seat) {
    const hand = s.hands[seat];
    if (s.phase === "draw") {
      const top = s.pile[s.pile.length - 1];
      if (top) {
        const withTop = hand.concat([top]);
        const m = findMeld(withTop);
        if ((m && m.indexOf(top) >= 0) || s.melds.some((x) => canLay(x, top))) return { type: "draw", from: "pile" };
      }
      return { type: "draw", from: "deck" };
    }
    const m = findMeld(hand);
    if (m) return { type: "meld", cards: m };
    for (let k = 0; k < s.melds.length; k++) {
      for (const c of hand) if (canLay(s.melds[k], c)) return { type: "lay", m: k, c: c };
    }
    // 組になりにくくて、点の大きいカードを捨てる（今とった捨て札はなるべく捨てない）
    let best = hand[0];
    let bestScore = Infinity;
    for (const c of hand) {
      const sc = links(hand, c) * 10 - value(c) + (c === s.took ? 50 : 0);
      if (sc < bestScore) {
        bestScore = sc;
        best = c;
      }
    }
    return { type: "discard", c: best };
  }

  TRUMP_GAMES.push({
    id: "rummy",
    name: "ラミー",
    players: "2〜6人",
    description: "同じ数字や続き番号の「組」を作って出す。最初に手札がなくなった人の勝ち",
    min: 2,
    max: 6,
    hidden: true,
    cpu: true,
    cpuDelay: 700,
    rules:
      "<p>2人なら10枚、3〜4人なら7枚、5〜6人なら6枚ずつ配る。のこりは山、1枚めくって捨て札にする。</p>" +
      "<p>自分の番は ①<b>山か捨て札のいちばん上から1枚とる</b> → ②組を出す・つけ足す（しなくてもいい）→ ③<b>1枚捨てる</b>。</p>" +
      "<ul><li>組は2種類：<b>同じ数字3〜4枚</b>（マークはちがう）、<b>同じマークの続き番号3枚以上</b>（A は 1 として A-2-3）</li>" +
      "<li>場にある組（だれのでも）に、手札をつけ足せる。カードを1枚選んで、光った組を押してね</li>" +
      "<li>手札がなくなったらあがり。最後は捨てずにあがってもいい</li>" +
      "<li>山が2回なくなったら終わり。のこりの手札の点（A=1、J・Q・K=10、ほかは数字どおり）がいちばん少ない人の勝ち</li></ul>",
    setup: setup,
    apply: apply,
    view: view,
    actors: (s) => (s.over ? [] : [s.current]),
    isOver: (s) => s.over,
    render: render,
    cpuMove: cpuMove,
  });
})();
