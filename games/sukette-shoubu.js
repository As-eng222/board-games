// games/sukette-shoubu.js - すけっと勝負（このアプリのオリジナルの名前とお話）
//
// 1〜15 の数字カードを1枚ずつ持って、どんぐりを賭けて勝負する。
// ふつうは数字が大きい人が勝つ。でも、まん中の「すけっと」カードの数字は、
// 勝負した人の中でいちばん小さい数字の人に足される。だから小さい数字でも大逆転できる。
//
// 進め方は table.js にまかせる（この端末で交代 / オンライン / CPU）。ここにはルールだけ書く。
// 1ラウンドの流れ:
//   pick   … 順番に1回ずつ「山から引いて、2枚から1枚すてる」か「すけっとを替える」
//   bet    … 順番に「勝負する（どんぐり1つ）」か「おりる」
//   reveal … 勝負した人のカードを見せて、勝った人がどんぐりを全部もらう

(function () {
  const START_COINS = 4;
  const ROUNDS = 7; // 元の遊びと同じ7ラウンド（場のどんぐり 1×6 ＋ 最後に2）

  function shuffle(list) {
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  }

  function setup(names, first, opts) {
    const s = {
      names: names,
      coins: names.map(() => START_COINS),
      rounds: ROUNDS,
      round: 0,
      starter: first,
      carry: 0, // だれも勝負しなかったときに、次へ持ちこすどんぐり
      log: [],
      over: false,
    };
    newRound(s);
    return s;
  }

  // 最後のラウンドだけ、場に出るどんぐりも、勝負に出すどんぐりも2こ
  function bonus(s) {
    return s.round === s.rounds ? 2 : 1;
  }
  function betCost(s, seat) {
    return Math.min(s.round === s.rounds ? 2 : 1, s.coins[seat]);
  }

  function newRound(s) {
    s.round++;
    s.deck = shuffle(Array.from({ length: 15 }, (_, i) => i + 1));
    s.hands = s.names.map(() => s.deck.pop());
    s.helper = s.deck.pop(); // すけっとカード
    s.discards = s.names.map(() => []); // すてたカード（みんなに見える）
    s.drawn = null; // 引いて、まだどちらをすてるか決めていないカード
    s.phase = "pick";
    s.current = s.starter;
    s.done = 0; // この段階で終わった人の数
    s.bets = s.names.map(() => null); // true 勝負 / false おりる
    s.pot = bonus(s) + s.carry;
    s.carry = 0;
    s.result = null;
  }

  function next(s) {
    s.current = (s.current + 1) % s.names.length;
    s.done++;
    if (s.done < s.names.length) {
      // どんぐりがなくなった人は脱落。何もせずとばす
      if (s.phase === "pick" && s.coins[s.current] === 0) {
        next(s);
        return;
      }
      if (s.phase === "bet" && s.coins[s.current] === 0) {
        s.bets[s.current] = false;
        s.log.push(s.names[s.current] + " はどんぐりがないので見学");
        next(s);
      }
      return;
    }
    s.done = 0;
    s.current = s.starter;
    if (s.phase === "pick") {
      s.phase = "bet";
      if (s.coins[s.current] === 0) {
        s.bets[s.current] = false;
        s.log.push(s.names[s.current] + " はどんぐりがないので見学");
        next(s);
      }
    } else {
      showdown(s);
    }
  }

  function showdown(s) {
    const players = s.names.map((_, i) => i).filter((i) => s.bets[i]);
    s.phase = "reveal";
    if (players.length === 0) {
      s.carry = s.pot;
      s.result = { players: [], totals: {}, low: -1, winner: -1 };
      s.log.push("だれも勝負せんかった。どんぐり " + s.pot + " こは次へ持ちこし");
    } else {
      const low = players.reduce((a, b) => (s.hands[b] < s.hands[a] ? b : a));
      const totals = {};
      players.forEach((i) => (totals[i] = s.hands[i] + (players.length > 1 && i === low ? s.helper : 0)));
      // いちばん大きい合計。同じなら、このラウンドで先の順番の人の勝ち
      const n = s.names.length;
      const order = (i) => (i - s.starter + n) % n;
      let winner = players[0];
      players.forEach(function (i) {
        if (totals[i] > totals[winner] || (totals[i] === totals[winner] && order(i) < order(winner))) winner = i;
      });
      s.lastWinner = winner;
      s.coins[winner] += s.pot;
      s.result = { players: players, totals: totals, low: players.length > 1 ? low : -1, winner: winner, pot: s.pot };
      s.log.push(s.names[winner] + " の勝ち！どんぐり " + s.pot + " こゲット");
    }
    if (s.round >= s.rounds || s.coins.filter((c) => c > 0).length <= 1) s.over = true;
  }

  function apply(s, a, seat) {
    if (s.over) return "もう終わったよ";
    if (s.phase === "reveal") {
      if (a.type !== "next") return "次のラウンドボタンを押してね";
      // 勝った人が次のラウンドの1番目。だれも勝負しなかったら次の人へ
      if (s.result && s.result.winner >= 0) s.starter = s.result.winner;
      else {
        do s.starter = (s.starter + 1) % s.names.length;
        while (s.coins[s.starter] === 0);
      }
      newRound(s);
      return null;
    }
    if (seat !== s.current) return "今は " + s.names[s.current] + " の番だよ";

    if (s.phase === "pick") {
      if (a.type === "draw") {
        if (s.drawn !== null) return "もう引いたよ。どちらかをすててね";
        s.drawn = s.deck.pop();
        return null;
      }
      if (a.type === "keep") {
        if (s.drawn === null) return "先に山から引いてね";
        const old = s.hands[seat];
        const keepNew = a.which === "new";
        s.hands[seat] = keepNew ? s.drawn : old;
        s.discards[seat].push(keepNew ? old : s.drawn);
        s.drawn = null;
        s.log.push(s.names[seat] + " は1枚引いて、" + s.discards[seat][s.discards[seat].length - 1] + " をすてた");
        next(s);
        return null;
      }
      if (a.type === "helper") {
        if (s.drawn !== null) return "引いたカードのどちらかをすててね";
        const old = s.helper;
        s.helper = s.deck.pop();
        s.log.push(s.names[seat] + " がすけっとを替えた（" + old + " → " + s.helper + "）");
        next(s);
        return null;
      }
      return "引くか、すけっとを替えるかしてね";
    }

    if (s.phase === "bet") {
      if (a.type !== "bet") return "勝負するか、おりるかを決めてね";
      if (a.yes && s.coins[seat] < 1) return "どんぐりが足りんよ";
      s.bets[seat] = !!a.yes;
      if (a.yes) {
        const cost = betCost(s, seat);
        s.coins[seat] -= cost;
        s.pot += cost;
      }
      s.log.push(s.names[seat] + (a.yes ? " は勝負！" : " はおりた"));
      next(s);
      return null;
    }
    return "その操作はできんよ";
  }

  function view(s, seat) {
    const v = {
      names: s.names,
      coins: s.coins.slice(),
      round: s.round,
      rounds: s.rounds,
      helper: s.helper,
      discards: s.discards.map((d) => d.slice()),
      phase: s.phase,
      current: s.current,
      bets: s.bets.slice(),
      pot: s.pot,
      carry: s.carry,
      left: s.deck.length,
      log: s.log,
      over: s.over,
      me: null,
    };
    if (seat >= 0) {
      v.me = { seat: seat, card: s.hands[seat], drawn: seat === s.current ? s.drawn : null };
    }
    if (s.phase === "reveal") {
      v.result = s.result;
      v.hands = s.result.players.length ? s.hands.slice() : null;
    }
    return v;
  }

  // ---------- 画面 ----------

  function el(tag, cls, text) {
    return makeElement(tag, cls, text);
  }

  function btn(cls, text, onClick) {
    const b = el("button", cls, text);
    b.addEventListener("click", onClick);
    return b;
  }

  // 数字カード（数字が大きいほど色が濃くなる）
  function card(n, extra) {
    const c = el("div", "sk-card" + (extra ? " " + extra : ""));
    c.style.setProperty("--hue", String(200 - n * 12));
    c.appendChild(el("span", "sk-num", String(n)));
    return c;
  }

  function render(v, ctx) {
    const box = ctx.box;
    const me = v.me;

    // 上の文字
    let text;
    if (v.over) {
      const best = Math.max.apply(null, v.coins);
      text = "🏆 " + v.names.filter((_, i) => v.coins[i] === best).join("・") + " の勝ち！";
    } else if (v.phase === "reveal") {
      text = v.result.winner >= 0 ? "🌰 " + v.names[v.result.winner] + " がこのラウンドの勝ち！" : "だれも勝負せんかった";
    } else if (me && me.seat === v.current) {
      text = v.phase === "pick" ? "引く？すけっとを替える？" : "勝負する？おりる？";
    } else {
      text = v.names[v.current] + " の番";
    }
    box.appendChild(el("p", "status", text));
    box.appendChild(el("p", "tb-label", "ラウンド " + v.round + " / " + v.rounds + (v.round === v.rounds ? "（最後！場のどんぐり多め）" : "")));

    // みんなのどんぐり・すてたカード
    const table = el("div", "sk-players");
    v.names.forEach(function (n, i) {
      const row = el("div", "sk-player" + (i === v.current && !v.over && v.phase !== "reveal" ? " tb-now" : ""));
      let mark = "";
      if (v.bets[i] === true) mark = " 🔥勝負";
      else if (v.bets[i] === false) mark = " 💤おりた";
      row.appendChild(el("span", "sk-name", n + "　🌰" + v.coins[i] + mark));
      const ds = el("span", "sk-discards");
      v.discards[i].forEach((d) => ds.appendChild(card(d, "sk-mini")));
      if (v.hands) ds.appendChild(card(v.hands[i], "sk-mini sk-open" + (v.result.players.indexOf(i) < 0 ? " sk-fold" : "")));
      row.appendChild(ds);
      table.appendChild(row);
    });
    box.appendChild(table);

    // まん中: すけっと・場のどんぐり
    const field = el("div", "sk-field");
    const help = el("div", "sk-slot");
    help.appendChild(el("span", "tb-label", "🤝 すけっと"));
    help.appendChild(card(v.helper, "sk-helper"));
    field.appendChild(help);
    const pot = el("div", "sk-slot");
    pot.appendChild(el("span", "tb-label", "場のどんぐり"));
    pot.appendChild(el("span", "sk-pot", "🌰×" + v.pot));
    field.appendChild(pot);
    box.appendChild(field);

    // 勝負の結果
    if (v.phase === "reveal" && v.result.players.length) {
      const r = v.result;
      const ul = el("ul", "sk-result");
      r.players.forEach(function (i) {
        const plus = i === r.low ? "（+すけっと " + v.helper + "）" : "";
        ul.appendChild(el("li", i === r.winner ? "sk-win" : "", v.names[i] + ": " + v.hands[i] + plus + " = " + r.totals[i]));
      });
      box.appendChild(ul);
    }

    // 自分の手札
    if (me && v.phase !== "reveal") {
      const mine = el("div", "sk-mine");
      mine.appendChild(el("span", "tb-label", "あなたのカード"));
      const cards = el("div", "sk-row");
      cards.appendChild(card(me.card));
      if (me.drawn !== null) cards.appendChild(card(me.drawn, "sk-new"));
      mine.appendChild(cards);
      box.appendChild(mine);
    }

    // ボタン
    if (!v.over && v.phase === "reveal") {
      box.appendChild(el("div", "mode-select")).appendChild(
        btn("big-button", "次のラウンドへ", function () {
          ctx.act({ type: "next", as: v.current });
        })
      );
    } else if (me && me.seat === v.current && !v.over) {
      const row = el("div", "buttons");
      if (v.phase === "pick" && me.drawn === null) {
        row.appendChild(btn("big-button", "🂠 山から引く", () => ctx.act({ type: "draw" })));
        row.appendChild(btn("big-button", "🤝 すけっとを替える", () => ctx.act({ type: "helper" })));
      } else if (v.phase === "pick") {
        row.appendChild(btn("big-button", me.card + " をのこす", () => ctx.act({ type: "keep", which: "old" })));
        row.appendChild(btn("big-button", me.drawn + " をのこす", () => ctx.act({ type: "keep", which: "new" })));
      } else if (v.phase === "bet") {
        row.appendChild(btn("big-button", "🔥 勝負（🌰" + (v.round === v.rounds ? Math.min(2, v.coins[v.current]) : 1) + "）", () => ctx.act({ type: "bet", yes: true })));
        row.appendChild(btn("big-button", "💤 おりる", () => ctx.act({ type: "bet", yes: false })));
      }
      box.appendChild(row);
    }
    box.appendChild(Table.logBox(v.log, 3));
  }

  // ---------- CPU ----------

  function cpuMove(s, seat) {
    if (s.phase === "reveal") return { type: "next" };
    const mine = s.hands[seat];
    if (s.phase === "pick") {
      if (s.drawn !== null) {
        // 大きいほうを残す。ただし、すけっとが大きいときは小さいカードで逆転をねらうことも
        const big = Math.max(mine, s.drawn);
        const small = Math.min(mine, s.drawn);
        const keepSmall = s.helper >= 10 && small <= 3;
        const keep = keepSmall ? small : big;
        return { type: "keep", which: keep === s.drawn && keep !== mine ? "new" : "old" };
      }
      if (mine <= 4 && s.helper <= 6 && Math.random() < 0.6) return { type: "helper" };
      return { type: "draw" };
    }
    // bet
    let yes = mine >= 11 || (mine <= 3 && s.helper >= 9);
    if (!yes && mine >= 8) yes = Math.random() < 0.5;
    if (!yes) yes = Math.random() < 0.12;
    if (s.coins[seat] < 1) yes = false;
    return { type: "bet", yes: yes };
  }

  const def = {
    name: "すけっと勝負",
    min: 3,
    max: 6,
    hidden: true,
    cpu: true,
    rules:
      "<p>カードは 1〜15 が1枚ずつ。みんな1枚ずつ持って（ほかの人には見せない）、まん中に「すけっと」カードを1枚表にする。どんぐりは1人 " +
      START_COINS +
      " こから。全部で <b>7ラウンド</b>。</p>" +
      "<p><b>① 順番に1回ずつ</b>、どちらかをする。</p>" +
      "<ul><li>山から1枚引いて、2枚のうち1枚をのこし、もう1枚は表にしてすてる</li><li>山の1枚を、新しい「すけっと」にする</li></ul>" +
      "<p><b>② 順番に</b>、どんぐり1こを出して「勝負」するか「おりる」かを決める。<b>7ラウンド目だけは2こ</b>（1こしかなければ1こで勝負できる）。</p>" +
      "<p><b>③ 勝負した人だけ</b>カードを見せる。いちばん小さい数字の人には、すけっとの数字が足される！合計がいちばん大きい人が、勝負に出たどんぐり全部と、まん中のどんぐり1こ（7ラウンド目は2こ）をもらう。同じ合計なら、そのラウンドで先の順番の人の勝ち。1人しか勝負せんかったら、見せずにその人の勝ち。だれも勝負せんかったら、まん中のどんぐりは次へ持ちこし。</p>" +
      "<p>勝った人が次のラウンドの1番目。どんぐりがなくなった人は脱落。7ラウンド終わって、どんぐりがいちばん多い人の勝ち。</p>",
    setup: setup,
    apply: apply,
    view: view,
    actors: function (s) {
      if (s.over) return [];
      if (s.phase === "reveal") return [];
      return [s.current];
    },
    isOver: function (s) {
      return s.over;
    },
    publicPhase: function (s) {
      return s.phase === "reveal";
    },
    render: render,
    cpuMove: cpuMove,
  };

  GAMES.push({
    id: "sukette-shoubu",
    name: "すけっと勝負",
    players: "3〜6",
    kind: ["わいわい"], // 一覧の分類（盤・サイコロ・カード・パズル・わいわい）
    origin: "小早川",
    description: "大きい数字が勝つ。でも、いちばん小さい人には「すけっと」が足される。どんぐりを賭けて大逆転！",
    howToPlay: "",
    online: true,
    start: function (area) {
      const token = {};
      area._sukeToken = token;
      Table.start(area, def, function () {
        return area.dataset.game === "sukette-shoubu" && area._sukeToken === token;
      });
    },
  });
})();
