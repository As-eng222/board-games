// games/trump-babanuki.js - ババ抜き
// 同じ数字が2枚そろったら捨てる。となりの人から1枚ずつ引いて、ジョーカーが最後に残った人の負け。
//
// ペアは自動では捨てない。そろったカードが光るので、自分で2枚えらんで「捨てる」。
// 流れ:
//   start   … 配ったあと、みんなが自分のペアを捨てる（全員いっしょ）
//   draw    … 番の人が、次の人の手札から1枚引く
//   discard … 引いてペアができたら、捨てる（ペアがなくなったら次の人へ）

(function () {
  // 手札の中でペアになっている数字 → そのカードのリスト
  function pairGroups(hand) {
    const groups = {};
    hand.forEach(function (c) {
      if (Cards.isJoker(c)) return;
      const r = Cards.rank(c);
      (groups[r] = groups[r] || []).push(c);
    });
    Object.keys(groups).forEach(function (r) {
      if (groups[r].length < 2) delete groups[r];
    });
    return groups;
  }

  function hasPair(hand) {
    return Object.keys(pairGroups(hand)).length > 0;
  }

  function setup(names, first) {
    const deck = Cards.shuffle(Cards.deck(1));
    const hands = names.map(() => []);
    deck.forEach(function (c, i) {
      hands[(first + i) % names.length].push(c);
    });
    return {
      names: names,
      hands: hands,
      done: [],
      current: first,
      phase: hands.some(hasPair) ? "start" : "draw",
      last: null, // { who, from, card }
      lastPair: null, // { who, cards }
      log: ["カードを配ったよ。そろったペアを捨ててね"],
      over: false,
    };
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

  // ペアを1組捨てる
  function discard(s, seat, cards, more) {
    const hand = s.hands[seat];
    cards.forEach((c) => hand.splice(hand.indexOf(c), 1));
    if (more && s.lastPair && s.lastPair.who === seat) s.lastPair.cards = s.lastPair.cards.concat(cards);
    else s.lastPair = { who: seat, cards: cards.slice() };
  }

  // 引く番を次へ（手札がない人はとばす）
  function toNextTurn(s, from) {
    checkDone(s);
    if (s.over) return;
    s.phase = "draw";
    s.current = nextActive(s, from);
  }

  function apply(s, a, seat) {
    if (s.over) return "もう終わったよ";
    const hand = s.hands[seat];

    if (a.type === "discard" || a.type === "discardAll") {
      const mayDiscard = s.phase === "start" || (s.phase === "discard" && seat === s.current);
      if (!mayDiscard) return "今は捨てる番じゃないよ";
      let count = 0;
      if (a.type === "discardAll") {
        const groups = pairGroups(hand);
        Object.keys(groups).forEach(function (r) {
          const g = groups[r];
          for (let k = 0; k + 1 < g.length; k += 2) {
            discard(s, seat, [g[k], g[k + 1]], count > 0);
            count++;
          }
        });
        if (!count) return "ペアがないよ";
      } else {
        const cards = a.cards;
        if (!Array.isArray(cards) || cards.length !== 2 || cards[0] === cards[1]) return "2枚えらんでね";
        if (cards.some((c) => hand.indexOf(c) < 0)) return "持っとらんカードがあるよ";
        if (cards.some((c) => Cards.isJoker(c))) return "ジョーカーは捨てられんよ";
        if (Cards.rank(cards[0]) !== Cards.rank(cards[1])) return "同じ数字の2枚をえらんでね";
        discard(s, seat, cards);
        count = 1;
      }
      s.log.push(s.names[seat] + " がペアを捨てた" + (count > 1 ? "（" + count + "組）" : "（" + Cards.label(s.lastPair.cards[0]) + "・" + Cards.label(s.lastPair.cards[1]) + "）"));
      if (s.phase === "start") {
        // みんなのペアがなくなったら、引くのを始める
        if (!s.hands.some(hasPair)) {
          checkDone(s);
          if (s.over) return null;
          s.phase = "draw";
          if (!active(s, s.current)) s.current = nextActive(s, s.current);
          s.log.push("ペアがなくなったよ。" + s.names[s.current] + " から引いてね");
        }
      } else if (!hasPair(hand)) {
        toNextTurn(s, seat);
      }
      return null;
    }

    if (a.type === "draw") {
      if (s.phase !== "draw") return s.phase === "start" ? "先にみんながペアを捨ててね" : "先にペアを捨ててね";
      if (seat !== s.current) return "今は " + s.names[s.current] + " の番だよ";
      const from = nextActive(s, s.current);
      const theirs = s.hands[from];
      if (!(a.i >= 0 && a.i < theirs.length)) return "そのカードは引けんよ";
      const card = theirs.splice(a.i, 1)[0];
      Cards.shuffle(theirs);
      hand.push(card);
      s.last = { who: seat, from: from, card: card };
      s.lastPair = null;
      s.log.push(s.names[seat] + " が " + s.names[from] + " から1枚引いた");
      s.last.at = s.log.length; // このあと何か起きたら「今引いた」ではなくなる
      checkDone(s);
      if (s.over) return null;
      if (hasPair(hand)) s.phase = "discard";
      else toNextTurn(s, seat);
      return null;
    }
    return "その操作はできんよ";
  }

  function view(s, seat) {
    const hand = seat >= 0 ? Cards.sortByRank(s.hands[seat]) : null;
    return {
      names: s.names,
      me: seat,
      hand: hand,
      pairs: hand ? pairGroups(hand) : {},
      counts: s.hands.map((h) => h.length),
      done: s.done.slice(),
      current: s.current,
      phase: s.phase,
      from: s.over ? -1 : nextActive(s, s.current),
      // 自分が引いたカードだけ教える
      drew: s.last && s.last.who === seat ? s.last.card : null,
      drewNow: !!(s.last && s.last.who === seat && s.last.at === s.log.length),
      lastDraw: s.last ? { who: s.last.who, from: s.last.from } : null,
      lastPair: s.lastPair,
      log: s.log,
      over: s.over,
      loser: s.loser,
    };
  }

  function render(v, ctx) {
    const box = ctx.box;
    const ui = ctx.ui;
    const me = v.me;
    const canDiscard = me >= 0 && !v.over && (v.phase === "start" || (v.phase === "discard" && me === v.current));
    const myDraw = me >= 0 && !v.over && v.phase === "draw" && me === v.current;
    ui.sel = (ui.sel || []).filter((c) => v.hand && v.hand.indexOf(c) >= 0);
    function redraw() {
      ctx.box.innerHTML = "";
      render(v, ctx);
    }

    let text;
    if (v.over) text = "🃏 " + v.names[v.loser] + " にジョーカーが残った！";
    else if (canDiscard && Object.keys(v.pairs).length) text = "✨ ペアがそろっとるよ！2枚えらんで捨ててね";
    else if (v.phase === "start") text = "みんながペアを捨てるのを待っとるよ";
    else if (myDraw) text = v.names[v.from] + " から1枚引いてね";
    else text = v.names[v.current] + " が " + v.names[v.from] + " から引く番";
    box.appendChild(makeElement("p", "status", text));

    // みんなの残り枚数
    const people = makeElement("div", "tb-people");
    v.names.forEach(function (n, i) {
      const p = makeElement("div", "tb-person" + (i === v.current && !v.over && v.phase !== "start" ? " tb-now" : ""));
      const place = v.done.indexOf(i);
      p.textContent = n + "：" + (place >= 0 ? place + 1 + "番あがり" : v.counts[i] + "枚");
      people.appendChild(p);
    });
    box.appendChild(people);

    // さっき捨てたペア（みんなに見える）
    if (v.lastPair) {
      const pile = makeElement("div", "bb-pile");
      pile.appendChild(makeElement("span", "tb-label", v.names[v.lastPair.who] + " が捨てたペア"));
      pile.appendChild(Cards.row(v.lastPair.cards, { small: true }));
      box.appendChild(pile);
    }

    // 引くカード（裏向き）
    if (myDraw) {
      box.appendChild(makeElement("p", "tb-label", v.names[v.from] + " の手札（1枚えらんでね）"));
      const backs = [];
      for (let i = 0; i < v.counts[v.from]; i++) backs.push(null);
      box.appendChild(
        Cards.row(backs, {
          cls: "tc-fan bb-draw",
          each: function (c, i) {
            return {
              onClick: function () {
                ctx.act({ type: "draw", i: i });
              },
            };
          },
        })
      );
    } else if (v.lastDraw && !v.over && v.phase !== "start" && v.lastDraw.who !== me) {
      box.appendChild(makeElement("p", "mode-note", v.names[v.lastDraw.who] + " が " + v.names[v.lastDraw.from] + " から1枚引いた"));
    }

    if (v.hand) {
      box.appendChild(makeElement("p", "tb-label", "あなた（" + v.names[me] + "）の手札"));
      if (v.drew && v.phase !== "start") {
        const joker = Cards.isJoker(v.drew);
        box.appendChild(makeElement("p", "bb-drew" + (joker ? " bb-joker" : ""), (joker ? "😱 ジョーカーを引いた！" : "引いたカード: " + Cards.label(v.drew))));
      }
      // ペアの数字ごとに色を変えて光らせる
      const pairRanks = Object.keys(v.pairs).map(Number);
      box.appendChild(
        Cards.row(v.hand, {
          each: function (c) {
            const inPair = !Cards.isJoker(c) && pairRanks.indexOf(Cards.rank(c)) >= 0;
            return {
              selected: ui.sel.indexOf(c) >= 0,
              pair: canDiscard && inPair ? Cards.rank(c) : 0,
              isNew: v.drewNow && c === v.drew,
              onClick: function () {
                if (!canDiscard) return;
                const k = ui.sel.indexOf(c);
                if (k >= 0) ui.sel.splice(k, 1);
                else {
                  // 違う数字をえらんだら、えらびなおし
                  if (ui.sel.length && Cards.rank(ui.sel[0]) !== Cards.rank(c)) ui.sel = [];
                  ui.sel.push(c);
                  if (ui.sel.length > 2) ui.sel.shift();
                }
                redraw();
              },
            };
          },
        })
      );
      if (canDiscard && pairRanks.length) {
        const row = makeElement("div", "buttons");
        const ok = ui.sel.length === 2 && Cards.rank(ui.sel[0]) === Cards.rank(ui.sel[1]);
        const b = makeElement("button", "big-button", "🗑 この2枚を捨てる");
        b.disabled = !ok;
        b.addEventListener("click", function () {
          const cards = ui.sel.slice();
          ui.sel = [];
          ctx.act({ type: "discard", cards: cards });
        });
        row.appendChild(b);
        const all = makeElement("button", "small-button", "まとめて捨てる");
        all.addEventListener("click", function () {
          ui.sel = [];
          ctx.act({ type: "discardAll" });
        });
        row.appendChild(all);
        box.appendChild(row);
      }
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
      "<p>ジョーカー1枚を入れて全部配る。同じ数字が2枚そろったら、えらんで捨てる（そろったカードは光るよ）。</p><p>自分の番に、次の人の手札から1枚引く。ペアができたら捨てる。手札がなくなったらあがり。最後にジョーカーを持っていた人の負け。</p>",
    setup: setup,
    apply: apply,
    view: view,
    actors: function (s) {
      if (s.over) return [];
      if (s.phase === "start") return s.names.map((_, i) => i).filter((i) => hasPair(s.hands[i]));
      return [s.current];
    },
    isOver: function (s) {
      return s.over;
    },
    render: render,
    cpuMove: function (s, seat) {
      if (s.phase === "start" || s.phase === "discard") return { type: "discardAll" };
      const from = nextActive(s, s.current);
      return { type: "draw", i: Math.floor(Math.random() * s.hands[from].length) };
    },
  });
})();
