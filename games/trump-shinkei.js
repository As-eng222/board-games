// games/trump-shinkei.js - 神経衰弱
// 裏向きのカードを2枚めくって、同じ数字ならもらえる。そろったらもう1回。

(function () {
  function setup(names, first, opts) {
    let cards = Cards.deck(0);
    if (opts.size === 24) {
      cards = cards.filter(function (c) {
        return Cards.rank(c) <= 6;
      });
    }
    Cards.shuffle(cards);
    return {
      names: names,
      cards: cards,
      gone: cards.map(function () {
        return false;
      }),
      up: [], // 今めくっている場所（最大2つ）
      seen: {}, // 1回でも表になった場所（CPU が覚える用。みんな見ているので、ずるではない）
      current: first,
      scores: names.map(function () {
        return 0;
      }),
      log: [],
      over: false,
    };
  }

  function apply(s, a, seat) {
    if (s.over) return "もう終わったよ";
    // CPU がめくった2枚は、見ている人が「つぎへ」を押して進める
    const cpuOk = a.type === "ok" && a.watch && s.up.length === 2;
    if (seat !== s.current && !cpuOk) return "今は " + s.names[s.current] + " の番だよ";
    if (a.type === "flip") {
      if (s.up.length >= 2) return "「つぎへ」を押してね";
      if (s.gone[a.i] || s.up.indexOf(a.i) >= 0 || a.i < 0 || a.i >= s.cards.length) return "そこはめくれんよ";
      s.up.push(a.i);
      s.seen[a.i] = true;
      return null;
    }
    if (a.type === "ok") {
      if (s.up.length < 2) return "2枚めくってね";
      const x = s.up[0];
      const y = s.up[1];
      if (Cards.rank(s.cards[x]) === Cards.rank(s.cards[y])) {
        s.gone[x] = true;
        s.gone[y] = true;
        s.scores[seat] += 1;
        s.log.push(s.names[seat] + " が " + Cards.label(s.cards[x]) + " と " + Cards.label(s.cards[y]) + " をそろえた");
        if (s.gone.every(Boolean)) s.over = true;
      } else {
        s.current = (s.current + 1) % s.names.length;
      }
      s.up = [];
      return null;
    }
    return "その操作はできんよ";
  }

  function view(s) {
    return {
      names: s.names,
      cards: s.cards.map(function (c, i) {
        return s.gone[i] ? "gone" : s.up.indexOf(i) >= 0 || s.over ? c : null;
      }),
      up: s.up.slice(),
      upCards: s.up.map(function (i) {
        return s.cards[i];
      }),
      current: s.current,
      scores: s.scores.slice(),
      log: s.log,
      over: s.over,
    };
  }

  function render(v, ctx) {
    const box = ctx.box;
    const myTurn = ctx.seat === v.current;
    let text;
    if (v.over) {
      const best = Math.max.apply(null, v.scores);
      const winners = v.names.filter(function (n, i) {
        return v.scores[i] === best;
      });
      text = "🎉 " + winners.join("・") + " の勝ち！";
    } else if (v.up.length === 2) {
      const same = Cards.rank(v.upCards[0]) === Cards.rank(v.upCards[1]);
      text = same ? "そろった！🎉" : "ざんねん…";
    } else {
      text = v.names[v.current] + " の番" + (myTurn ? "（2枚めくってね）" : "");
    }
    box.appendChild(makeElement("p", "status", text));

    const score = makeElement("p", "tb-scores");
    score.textContent = v.names
      .map(function (n, i) {
        return (i === v.current && !v.over ? "▶" : "") + n + " " + v.scores[i] + "組";
      })
      .join("　");
    box.appendChild(score);

    const grid = makeElement("div", "shinkei-grid");
    v.cards.forEach(function (c, i) {
      if (c === "gone") {
        grid.appendChild(Cards.el(null, { empty: true }));
        return;
      }
      const canFlip = myTurn && !v.over && v.up.length < 2 && c === null;
      grid.appendChild(
        Cards.el(c, {
          selected: v.up.indexOf(i) >= 0,
          onClick: function () {
            if (canFlip) ctx.act({ type: "flip", i: i });
          },
        })
      );
    });
    box.appendChild(grid);

    if (v.up.length === 2 && !v.over) {
      const row = makeElement("div", "mode-select");
      // 自分の番なら自分で。CPU の番なら、見ている人が覚えてから押す
      const b = makeElement("button", "big-button", myTurn ? "つぎへ" : "覚えた！つぎへ");
      b.addEventListener("click", function () {
        ctx.act({ type: "ok", watch: !myTurn, as: v.current });
      });
      row.appendChild(b);
      box.appendChild(row);
    }
    box.appendChild(Table.logBox(v.log, 2));
  }

  // CPU: 見たことのあるカードを、ときどき忘れながら覚えている
  function cpuMove(s) {
    if (s.up.length === 2) return { type: "ok" };
    const remember = function () {
      return Math.random() < 0.7;
    };
    const known = [];
    const unknown = [];
    s.cards.forEach(function (c, i) {
      if (s.gone[i] || s.up.indexOf(i) >= 0) return;
      if (s.seen[i] && remember()) known.push(i);
      else unknown.push(i);
    });
    const pick = function (list) {
      return list[Math.floor(Math.random() * list.length)];
    };
    if (s.up.length === 1) {
      const r = Cards.rank(s.cards[s.up[0]]);
      const match = known.find(function (i) {
        return Cards.rank(s.cards[i]) === r;
      });
      if (match !== undefined) return { type: "flip", i: match };
      return { type: "flip", i: pick(unknown.length ? unknown : known) };
    }
    // 1枚目: 覚えている中にペアがあればそれ
    for (let a = 0; a < known.length; a++) {
      for (let b = a + 1; b < known.length; b++) {
        if (Cards.rank(s.cards[known[a]]) === Cards.rank(s.cards[known[b]])) return { type: "flip", i: known[a] };
      }
    }
    return { type: "flip", i: pick(unknown.length ? unknown : known) };
  }

  TRUMP_GAMES.push({
    id: "shinkei",
    name: "神経衰弱",
    players: "1〜6人",
    description: "2枚めくって同じ数字ならゲット。覚えた者勝ち！",
    min: 1,
    max: 6,
    hidden: false,
    cpu: true,
    // CPU は1枚ずつゆっくりめくる。2枚めくったら、人が「つぎへ」を押すまで待つ
    cpuDelay: function (s) {
      return s.up.length === 2 ? null : 1100;
    },
    options: [
      {
        key: "size",
        label: "カードの枚数",
        choices: [
          { label: "全部（52枚）", value: 52 },
          { label: "少なめ（24枚）", value: 24 },
        ],
      },
    ],
    rules:
      "<p>カードを全部裏にして並べる。自分の番に2枚めくって、同じ数字ならもらえて、もう1回めくれる。ちがったら次の人の番。</p><p>全部なくなったとき、いちばん多くそろえた人の勝ち。</p>",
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
