// games/trump-highlow.js - ハイ＆ロー
// 次のカードが今のカードより「上」か「下」かを当てる。当たったら1点で続けられる。はずれたら次の人。

(function () {
  function setup(names, first) {
    const deck = Cards.shuffle(Cards.deck(0));
    return {
      names: names,
      deck: deck,
      card: deck.pop(),
      current: first,
      scores: names.map(() => 0),
      last: null, // { before, after, guess, result }
      log: [],
      over: false,
    };
  }

  function apply(s, a, seat) {
    if (s.over) return "もう終わったよ";
    if (seat !== s.current) return "今は " + s.names[s.current] + " の番だよ";
    if (a.type !== "guess" || (a.dir !== "high" && a.dir !== "low")) return "その操作はできんよ";
    const before = s.card;
    const after = s.deck.pop();
    const b = Cards.rank(before);
    const n = Cards.rank(after);
    let result;
    if (n === b) result = "same";
    else if ((n > b) === (a.dir === "high")) result = "hit";
    else result = "miss";
    s.last = { before: before, after: after, guess: a.dir, result: result, who: seat };
    s.card = after;
    if (result === "hit") {
      s.scores[seat]++;
      s.log.push(s.names[seat] + " 当たり！（" + Cards.label(before) + " → " + Cards.label(after) + "）");
    } else if (result === "miss") {
      s.log.push(s.names[seat] + " はずれ…（" + Cards.label(before) + " → " + Cards.label(after) + "）");
      s.current = (s.current + 1) % s.names.length;
    } else {
      s.log.push("同じ数字！セーフ");
    }
    if (s.deck.length === 0) s.over = true;
    return null;
  }

  function view(s) {
    return {
      names: s.names,
      card: s.card,
      left: s.deck.length,
      current: s.current,
      scores: s.scores.slice(),
      last: s.last,
      log: s.log,
      over: s.over,
    };
  }

  function render(v, ctx) {
    const box = ctx.box;
    let text;
    if (v.over) {
      const best = Math.max.apply(null, v.scores);
      text = "🎉 " + v.names.filter((n, i) => v.scores[i] === best).join("・") + " の勝ち！";
    } else if (ctx.seat === v.current) text = "次は上？下？";
    else text = v.names[v.current] + " の番";
    box.appendChild(makeElement("p", "status", text));

    const score = makeElement("p", "tb-scores");
    score.textContent = v.names.map((n, i) => (i === v.current && !v.over ? "▶" : "") + n + " " + v.scores[i] + "点").join("　");
    box.appendChild(score);

    const field = makeElement("div", "tb-field highlow-field");
    field.appendChild(Cards.el(v.card));
    field.appendChild(makeElement("span", "tb-label", "のこり " + v.left + " 枚"));
    box.appendChild(field);

    if (v.last) {
      const words = { hit: "当たり！⭕", miss: "はずれ ❌", same: "同じ数字でセーフ" };
      box.appendChild(
        makeElement(
          "p",
          "tb-label",
          "さっき: " + Cards.label(v.last.before) + " → " + Cards.label(v.last.after) + "（" + (v.last.guess === "high" ? "上" : "下") + "）" + words[v.last.result]
        )
      );
    }

    if (!v.over && ctx.seat === v.current) {
      const row = makeElement("div", "buttons");
      const hi = makeElement("button", "big-button", "⬆ 上");
      hi.addEventListener("click", function () {
        ctx.act({ type: "guess", dir: "high" });
      });
      const lo = makeElement("button", "big-button", "⬇ 下");
      lo.addEventListener("click", function () {
        ctx.act({ type: "guess", dir: "low" });
      });
      row.appendChild(hi);
      row.appendChild(lo);
      box.appendChild(row);
    }
    box.appendChild(Table.logBox(v.log, 3));
  }

  TRUMP_GAMES.push({
    id: "highlow",
    name: "ハイ＆ロー",
    players: "1〜6人",
    description: "次のカードは上か下か？当て続けて点をかせごう",
    min: 1,
    max: 6,
    hidden: false,
    cpu: true,
    rules:
      "<p>めくってあるカードより、次のカードの数字が「上」か「下」かを当てる（A がいちばん下、K がいちばん上）。</p><p>当たったら1点で、もう1回。はずれたら次の人。同じ数字はセーフ。</p><p>山がなくなったとき、点がいちばん多い人の勝ち。</p>",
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
      const r = Cards.rank(s.card);
      return { type: "guess", dir: r < 7 ? "high" : r > 7 ? "low" : Math.random() < 0.5 ? "high" : "low" };
    },
  });
})();
