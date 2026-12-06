// games/trump-doubt.js - ダウト
// A,2,3,…K の順に、裏向きでカードを出していく。うそをついてもいい。
// 「うそだ！」と思ったら「ダウト」。当たったら出した人が、はずれたら言った人が、場のカードを全部引き取る。

(function () {
  function setup(names, first) {
    const deck = Cards.shuffle(Cards.deck(0));
    const hands = names.map(() => []);
    deck.forEach(function (c, i) {
      hands[(first + i) % names.length].push(c);
    });
    return {
      names: names,
      hands: hands,
      pile: [],
      expect: 1, // 次に出す数字
      phase: "play", // play / doubt
      last: null, // { by, cards, claim }
      answered: [], // ダウトするかどうか答えた人
      reveal: null, // さっきのダウトの結果
      current: first,
      log: ["配ったよ。A から出してね"],
      over: false,
    };
  }

  function others(s, seat) {
    return s.names.map((_, i) => i).filter((i) => i !== seat);
  }

  function apply(s, a, seat) {
    if (s.over) return "もう終わったよ";
    if (s.phase === "play") {
      if (a.type !== "play") return "今はカードを出すところだよ";
      if (seat !== s.current) return "今は " + s.names[s.current] + " の番だよ";
      const hand = s.hands[seat];
      const cards = a.cards || [];
      if (cards.length < 1 || cards.length > 4) return "1〜4枚出してね";
      if (new Set(cards).size !== cards.length || cards.some((c) => hand.indexOf(c) < 0)) return "持っとらんカードがあるよ";
      cards.forEach((c) => hand.splice(hand.indexOf(c), 1));
      s.pile = s.pile.concat(cards);
      s.last = { by: seat, cards: cards.slice(), claim: s.expect };
      s.phase = "doubt";
      s.answered = [];
      s.log.push(s.names[seat] + " が「" + Cards.rankLabel(s.expect) + "」を " + cards.length + " 枚出した");
      return null;
    }
    // ダウトするかどうか
    if (a.type === "passAll") {
      (a.seats || []).forEach(function (i) {
        if (i !== s.last.by && s.answered.indexOf(i) < 0) s.answered.push(i);
      });
      if (s.answered.length >= s.names.length - 1) finish(s, null);
      return null;
    }
    if (seat === s.last.by) return "自分のカードにはダウトできんよ";
    if (s.answered.indexOf(seat) >= 0) return "もう答えたよ";
    if (a.type === "pass") {
      s.answered.push(seat);
      if (s.answered.length >= s.names.length - 1) finish(s, null);
      return null;
    }
    if (a.type === "doubt") {
      finish(s, seat);
      return null;
    }
    return "その操作はできんよ";
  }

  // ダウトの結果を出して、次の人へ
  function finish(s, caller) {
    const last = s.last;
    let taker = null;
    if (caller !== null) {
      const lie = last.cards.some((c) => Cards.rank(c) !== last.claim);
      taker = lie ? last.by : caller;
      s.hands[taker] = s.hands[taker].concat(s.pile);
      s.reveal = { caller: caller, by: last.by, cards: last.cards, lie: lie, taker: taker, count: s.pile.length };
      s.log.push(
        "🔍 " + s.names[caller] + " がダウト！ → " + (lie ? "うそだった！" : "本当だった！") + " " + s.names[taker] + " が " + s.pile.length + " 枚引き取り"
      );
      s.pile = [];
      s.reveal.at = s.log.length; // このあと何か起きたら、めくる動きはもうしない
    } else {
      s.reveal = null;
    }
    if (s.hands[last.by].length === 0) {
      s.over = true;
      s.winner = last.by;
      s.log.push("🎉 " + s.names[last.by] + " があがり！");
      return;
    }
    s.phase = "play";
    s.expect = (s.expect % 13) + 1;
    s.current = (last.by + 1) % s.names.length;
  }

  function view(s, seat) {
    return {
      names: s.names,
      me: seat,
      hand: seat >= 0 ? Cards.sortByRank(s.hands[seat]) : null,
      counts: s.hands.map((h) => h.length),
      pile: s.pile.length,
      expect: s.expect,
      phase: s.phase,
      last: s.last ? { by: s.last.by, n: s.last.cards.length, claim: s.last.claim } : null,
      answered: s.answered.slice(),
      reveal: s.reveal,
      current: s.current,
      log: s.log,
      over: s.over,
      winner: s.winner,
    };
  }

  function render(v, ctx) {
    const box = ctx.box;
    let text;
    if (v.over) text = "🎉 " + v.names[v.winner] + " の勝ち！";
    else if (v.phase === "doubt") text = v.names[v.last.by] + " が「" + Cards.rankLabel(v.last.claim) + "」を " + v.last.n + " 枚… 本当？";
    else if (ctx.seat === v.current) text = "あなたの番：「" + Cards.rankLabel(v.expect) + "」として出してね";
    else text = v.names[v.current] + " が「" + Cards.rankLabel(v.expect) + "」を出す番";
    box.appendChild(makeElement("p", "status", text));

    box.appendChild(
      Cards.seats(v.names, v.counts, {
        me: v.me,
        now: (i) => !v.over && (v.phase === "play" ? i === v.current : i === v.last.by),
        tag: function (i) {
          if (v.phase !== "doubt" || v.over) return "";
          if (i === v.last.by) return "出した人";
          return v.answered.indexOf(i) >= 0 ? "信じる" : "考え中…";
        },
      })
    );

    // 場: A〜K のどこまで来たか と、裏向きのカードの山
    const claim = v.phase === "doubt" && v.last ? v.last.claim : v.expect;
    const center = makeElement("div", "dt-center");
    const track = makeElement("div", "dt-track");
    for (let r = 1; r <= 13; r++) track.appendChild(makeElement("span", "dt-step" + (r === claim ? " dt-step-now" : ""), Cards.rankLabel(r)));
    center.appendChild(track);
    const area = makeElement("div", "dt-area");
    const pile = makeElement("div", "dt-pile");
    const shown = Math.min(v.pile, 30);
    const topN = v.phase === "doubt" && v.last ? v.last.n : 0;
    for (let k = 0; k < shown; k++) {
      const c = makeElement("span", "tb-mini dt-card" + (k >= shown - topN ? " dt-top" : ""));
      const turn = ((k * 47) % 31) - 15; // ばらばらに置いたように少しずつ回す
      c.style.transform = "translate(" + (((k * 13) % 11) - 5) + "px," + (-k * 1.2) + "px) rotate(" + turn + "deg)";
      pile.appendChild(c);
    }
    area.appendChild(pile);
    const info = makeElement("div", "dt-info");
    info.appendChild(makeElement("span", "dt-count", v.pile ? "場に " + v.pile + " 枚" : "場はからっぽ"));
    if (topN) info.appendChild(makeElement("span", "dt-claim", "「" + Cards.rankLabel(v.last.claim) + "」× " + topN + " 枚"));
    area.appendChild(info);
    center.appendChild(area);
    box.appendChild(center);

    if (v.reveal) {
      const r = makeElement("div", "tb-field");
      r.appendChild(
        makeElement("p", "tb-label", "さっきのダウト: " + v.names[v.reveal.by] + " が出したのは…" + (v.reveal.lie ? "うそ！" : "本当！"))
      );
      r.appendChild(Cards.row(v.reveal.cards, { small: true, isNew: v.reveal.at === v.log.length }));
      box.appendChild(r);
    }

    // ダウトの場面
    if (v.phase === "doubt" && !v.over) {
      const row = makeElement("div", "mode-select");
      if (ctx.local) {
        // この端末で交代: 人の名前ごとに「ダウト！」ボタン
        ctx.humans.forEach(function (i) {
          if (i === v.last.by || v.answered.indexOf(i) >= 0) return;
          const b = makeElement("button", "big-button doubt-button", v.names[i] + "：ダウト！");
          b.addEventListener("click", function () {
            ctx.act({ type: "doubt", as: i });
          });
          row.appendChild(b);
        });
        const no = makeElement("button", "small-button", "だれもダウトしない");
        no.addEventListener("click", function () {
          ctx.act({ type: "passAll", seats: ctx.humans, as: v.last.by });
        });
        row.appendChild(no);
      } else if (ctx.seat >= 0 && ctx.seat !== v.last.by && v.answered.indexOf(ctx.seat) < 0) {
        const b = makeElement("button", "big-button doubt-button", "ダウト！");
        b.addEventListener("click", function () {
          ctx.act({ type: "doubt" });
        });
        row.appendChild(b);
        const no = makeElement("button", "small-button", "信じる");
        no.addEventListener("click", function () {
          ctx.act({ type: "pass" });
        });
        row.appendChild(no);
      } else {
        row.appendChild(makeElement("p", "mode-note", "みんなが答えるのを待っとるよ"));
      }
      box.appendChild(row);
    }

    if (v.hand) {
      const ui = ctx.ui;
      const myTurn = v.phase === "play" && ctx.seat === v.current && !v.over;
      ui.sel = (ui.sel || []).filter((c) => v.hand.indexOf(c) >= 0);
      box.appendChild(makeElement("p", "tb-label", "あなた（" + v.names[v.me] + "）の手札"));
      box.appendChild(
        Cards.row(v.hand, {
          each: function (c) {
            return {
              selected: ui.sel.indexOf(c) >= 0,
              onClick: function () {
                if (!myTurn) return;
                const k = ui.sel.indexOf(c);
                if (k >= 0) ui.sel.splice(k, 1);
                else if (ui.sel.length < 4) ui.sel.push(c);
                ctx.box.innerHTML = "";
                render(v, ctx);
              },
            };
          },
        })
      );
      if (myTurn) {
        const play = makeElement("button", "big-button", "「" + Cards.rankLabel(v.expect) + "」として " + ui.sel.length + " 枚出す");
        play.disabled = ui.sel.length === 0;
        play.addEventListener("click", function () {
          const cards = ui.sel.slice();
          ui.sel = [];
          ctx.act({ type: "play", cards: cards });
        });
        const row = makeElement("div", "buttons");
        row.appendChild(play);
        box.appendChild(row);
      }
    }
    box.appendChild(Table.logBox(v.log, 3));
  }

  function cpuMove(s, seat) {
    const hand = s.hands[seat];
    if (s.phase === "play") {
      const real = hand.filter((c) => Cards.rank(c) === s.expect).slice(0, 4);
      if (real.length) return { type: "play", cards: real };
      // うそ: いちばん先まで使わない数字のカードを1枚
      let best = hand[0];
      let far = -1;
      hand.forEach(function (c) {
        const d = (Cards.rank(c) - s.expect + 13) % 13;
        if (d > far) {
          far = d;
          best = c;
        }
      });
      return { type: "play", cards: [best] };
    }
    const claim = s.last.claim;
    const have = hand.filter((c) => Cards.rank(c) === claim).length;
    if (have + s.last.cards.length > 4) return { type: "doubt" }; // 数が合わない！
    if (s.hands[s.last.by].length === 0 && Math.random() < 0.8) return { type: "doubt" };
    if (Math.random() < 0.12 + have * 0.1) return { type: "doubt" };
    return { type: "pass" };
  }

  TRUMP_GAMES.push({
    id: "doubt",
    name: "ダウト",
    players: "3〜6人",
    description: "うそをついてもいい！見やぶって「ダウト！」",
    min: 3,
    max: 6,
    hidden: true,
    cpu: true,
    cpuDelay: 700,
    rules:
      "<p>全部配る。A, 2, 3, … K, A … の順番で、自分の番の数字として1〜4枚を裏向きに出す。本当にその数字じゃなくてもいい（うそOK）。</p><p>うそだと思ったら「ダウト！」。うそだったら出した人が、本当だったらダウトした人が、場のカードを全部引き取る。</p><p>最初に手札がなくなった人の勝ち。</p><p>※ この端末で交代するときは、ダウトの場面で手札が見えんので、自分の手札を覚えておいてね。オンラインなら自分のスマホで見ながら選べるよ。</p>",
    setup: setup,
    apply: apply,
    view: view,
    actors: function (s) {
      if (s.over) return [];
      if (s.phase === "play") return [s.current];
      return others(s, s.last.by).filter((i) => s.answered.indexOf(i) < 0);
    },
    publicPhase: function (s) {
      return s.phase === "doubt";
    },
    isOver: function (s) {
      return s.over;
    },
    render: render,
    cpuMove: cpuMove,
  });
})();
