// games/trump-daifugo.js - 大富豪
// 前の人より強いカードを、同じ枚数で出していく。早く手札がなくなった人が大富豪。
// 強さ: 3 < 4 < … < K < A < 2 < ジョーカー
// 入れているルール: 革命（4枚出し）・8切り・ジョーカー（何にでもなれる。1枚ならいちばん強い）

(function () {
  function power(c) {
    if (Cards.isJoker(c)) return 16;
    const r = Cards.rank(c);
    if (r === 1) return 14;
    if (r === 2) return 15;
    return r;
  }

  function sortHand(hand) {
    return hand.slice().sort(function (a, b) {
      return power(a) - power(b) || Cards.suit(a) - Cards.suit(b);
    });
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
      field: null, // { cards, power, n, by }
      passed: [],
      revolution: false,
      done: [],
      current: first,
      log: ["配ったよ。" + names[first] + " から"],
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

  // 出せるか調べる。出せるなら { power, n }、だめなら理由の文字列
  function check(s, cards) {
    if (!cards.length) return "カードを選んでね";
    const normal = cards.filter((c) => !Cards.isJoker(c));
    if (normal.some((c) => Cards.rank(c) !== Cards.rank(normal[0]))) return "同じ数字のカードだけいっしょに出せるよ";
    const p = normal.length ? power(normal[0]) : 16;
    const f = s.field;
    if (f) {
      if (cards.length !== f.n) return f.n + "枚で出してね";
      if (f.power === 16) return "ジョーカーには勝てんよ";
      if (p !== 16) {
        if (!s.revolution && p <= f.power) return "場より強いカードを出してね";
        if (s.revolution && p >= f.power) return "革命中は、場より弱いカードを出してね";
      }
    }
    return { power: p, n: cards.length };
  }

  // 今の場に出せるカード（光らせる用）。場がからっぽなら null（全部出せる）
  function playableCards(s, seat) {
    if (!s.field) return null;
    const hand = s.hands[seat];
    const jokers = hand.filter((c) => Cards.isJoker(c));
    const groups = {};
    hand.forEach(function (c) {
      if (!Cards.isJoker(c)) (groups[Cards.rank(c)] = groups[Cards.rank(c)] || []).push(c);
    });
    const n = s.field.n;
    const out = [];
    Object.keys(groups).forEach(function (r) {
      const g = groups[r];
      const k = Math.min(g.length, n);
      const j = n - k;
      if (j > jokers.length) return;
      if (typeof check(s, g.slice(0, k).concat(jokers.slice(0, j))) === "string") return;
      g.forEach((c) => out.push(c));
      if (j > 0) jokers.forEach((c) => out.indexOf(c) < 0 && out.push(c));
    });
    if (jokers.length >= n && typeof check(s, jokers.slice(0, n)) !== "string") jokers.forEach((c) => out.indexOf(c) < 0 && out.push(c));
    return out;
  }

  function clearField(s, leader) {
    s.field = null;
    s.passed = [];
    s.current = active(s, leader) ? leader : nextActive(s, leader);
  }

  // 次の人へ。みんなパスして場を出した人までもどったら、場を流す
  function nextTurn(s, from) {
    const n = s.names.length;
    for (let k = 1; k <= n; k++) {
      const i = (from + k) % n;
      if (!active(s, i)) continue;
      if (s.field && i === s.field.by) {
        s.log.push("みんなパスしたので場を流したよ");
        clearField(s, i);
        return;
      }
      if (s.passed.indexOf(i) >= 0) continue;
      s.current = i;
      return;
    }
    s.log.push("場を流したよ");
    clearField(s, nextActive(s, s.field ? s.field.by : from));
  }

  function finishCheck(s) {
    const left = s.names.map((_, i) => i).filter((i) => active(s, i));
    if (left.length <= 1) {
      if (left.length === 1) s.done.push(left[0]);
      s.over = true;
    }
  }

  function apply(s, a, seat) {
    if (s.over) return "もう終わったよ";
    if (seat !== s.current) return "今は " + s.names[s.current] + " の番だよ";
    const hand = s.hands[seat];
    if (a.type === "pass") {
      if (!s.field) return "親（最初に出す人）はパスできんよ";
      s.passed.push(seat);
      s.log.push(s.names[seat] + " はパス");
      nextTurn(s, seat);
      return null;
    }
    if (a.type !== "play" || !Array.isArray(a.cards)) return "その操作はできんよ";
    if (new Set(a.cards).size !== a.cards.length || a.cards.some((c) => hand.indexOf(c) < 0)) return "持っとらんカードがあるよ";
    const r = check(s, a.cards);
    if (typeof r === "string") return r;
    a.cards.forEach(function (c) {
      hand.splice(hand.indexOf(c), 1);
    });
    s.log.push(s.names[seat] + " が " + a.cards.map(Cards.label).join(" ") + " を出した");
    if (hand.length === 0) {
      s.done.push(seat);
      s.log.push(s.names[seat] + " があがり！（" + (s.done.length) + "番）");
    }
    if (r.n >= 4) {
      s.revolution = !s.revolution;
      s.log.push(s.revolution ? "⚡ 革命！強さが逆になった" : "⚡ 革命返し！強さが元にもどった");
    }
    finishCheck(s);
    if (s.over) return null;
    const eight = a.cards.some((c) => !Cards.isJoker(c) && Cards.rank(c) === 8);
    if (eight) {
      s.log.push("✂️ 8切り！場を流したよ");
      clearField(s, seat);
      return null;
    }
    s.field = { cards: a.cards.slice(), power: r.power, n: r.n, by: seat };
    nextTurn(s, seat);
    return null;
  }

  function title(place, n) {
    if (place === 0) return "大富豪";
    if (place === n - 1) return "大貧民";
    if (n >= 4 && place === 1) return "富豪";
    if (n >= 4 && place === n - 2) return "貧民";
    return "平民";
  }

  function view(s, seat) {
    return {
      names: s.names,
      me: seat,
      hand: seat >= 0 ? sortHand(s.hands[seat]) : null,
      counts: s.hands.map((h) => h.length),
      field: s.field,
      passed: s.passed.slice(),
      revolution: s.revolution,
      done: s.done.slice(),
      current: s.current,
      playable: seat >= 0 && seat === s.current && !s.over ? playableCards(s, seat) : null,
      log: s.log,
      over: s.over,
    };
  }

  function render(v, ctx) {
    const box = ctx.box;
    const myTurn = ctx.seat === v.current && !v.over;
    let text;
    if (v.over) text = "👑 大富豪は " + v.names[v.done[0]] + "！";
    else if (myTurn) text = v.field ? "あなたの番（出すかパス）" : "あなたが親！好きなカードを出してね";
    else text = v.names[v.current] + " の番";
    box.appendChild(makeElement("p", "status", text));
    if (v.revolution) box.appendChild(makeElement("p", "tb-flag", "⚡ 革命中（弱いほうが強い）"));

    const people = makeElement("div", "tb-people");
    v.names.forEach(function (n, i) {
      const p = makeElement("div", "tb-person" + (i === v.current && !v.over ? " tb-now" : ""));
      const place = v.done.indexOf(i);
      if (place >= 0) p.textContent = n + "：" + title(place, v.names.length);
      else p.textContent = n + "：" + v.counts[i] + "枚" + (v.passed.indexOf(i) >= 0 ? "（パス）" : "");
      people.appendChild(p);
    });
    box.appendChild(people);

    const field = makeElement("div", "tb-field");
    if (v.field) {
      field.appendChild(makeElement("p", "tb-label", v.names[v.field.by] + " が出したカード"));
      field.appendChild(Cards.row(v.field.cards, {}));
    } else {
      field.appendChild(makeElement("p", "tb-label", "場はからっぽ"));
    }
    box.appendChild(field);

    if (v.hand) {
      const ui = ctx.ui;
      ui.sel = (ui.sel || []).filter((c) => v.hand.indexOf(c) >= 0);
      box.appendChild(makeElement("p", "tb-label", "あなた（" + v.names[v.me] + "）の手札"));
      box.appendChild(
        Cards.row(v.hand, {
          each: function (c) {
            const ok = !v.playable || v.playable.indexOf(c) >= 0;
            return {
              selected: ui.sel.indexOf(c) >= 0,
              glow: myTurn && v.playable && ok && ui.sel.indexOf(c) < 0,
              dim: myTurn && !ok,
              onClick: function () {
                if (!myTurn) return;
                const k = ui.sel.indexOf(c);
                if (k >= 0) ui.sel.splice(k, 1);
                else ui.sel.push(c);
                ctx.box.innerHTML = "";
                render(v, ctx);
              },
            };
          },
        })
      );
      if (myTurn && v.playable && v.playable.length === 0) {
        box.appendChild(makeElement("p", "mode-note", "出せるカードがないけえ、パスしてね"));
      }
      if (myTurn) {
        const row = makeElement("div", "buttons");
        const play = makeElement("button", "big-button", "出す");
        play.disabled = ui.sel.length === 0;
        play.addEventListener("click", function () {
          const cards = ui.sel.slice();
          ui.sel = [];
          ctx.act({ type: "play", cards: cards });
        });
        row.appendChild(play);
        if (v.field) {
          const pass = makeElement("button", "small-button", "パス");
          pass.addEventListener("click", function () {
            ui.sel = [];
            ctx.act({ type: "pass" });
          });
          row.appendChild(pass);
        }
        box.appendChild(row);
      }
    }
    if (v.over) {
      box.appendChild(
        makeElement(
          "p",
          "tb-result",
          v.done.map((i, k) => title(k, v.names.length) + " " + v.names[i]).join("　")
        )
      );
    }
    box.appendChild(Table.logBox(v.log, 4));
  }

  // CPU: 出せる中でいちばん弱い組み合わせを出す。ジョーカーはなるべく取っておく
  function cpuMove(s, seat) {
    const hand = s.hands[seat];
    const jokers = hand.filter((c) => Cards.isJoker(c));
    const groups = {};
    hand.forEach(function (c) {
      if (Cards.isJoker(c)) return;
      const p = power(c);
      (groups[p] = groups[p] || []).push(c);
    });
    const powers = Object.keys(groups)
      .map(Number)
      .sort((a, b) => (s.revolution ? b - a : a - b)); // 弱い順
    if (!s.field) {
      if (powers.length === 0) return { type: "play", cards: jokers.slice(0, 1) };
      return { type: "play", cards: groups[powers[0]] };
    }
    const n = s.field.n;
    for (const p of powers) {
      if (groups[p].length >= n) {
        const cards = groups[p].slice(0, n);
        if (typeof check(s, cards) !== "string") return { type: "play", cards: cards };
      }
    }
    // ジョーカーを足せば出せるとき（手札が少ないときだけ）
    if (jokers.length && hand.length <= 6) {
      if (n === 1 && typeof check(s, [jokers[0]]) !== "string") return { type: "play", cards: [jokers[0]] };
      for (const p of powers) {
        if (groups[p].length === n - 1) {
          const cards = groups[p].concat([jokers[0]]);
          if (typeof check(s, cards) !== "string") return { type: "play", cards: cards };
        }
      }
    }
    return { type: "pass" };
  }

  TRUMP_GAMES.push({
    id: "daifugo",
    name: "大富豪",
    players: "3〜6人",
    description: "強いカードで上がりをめざす。革命・8切りあり",
    min: 3,
    max: 6,
    hidden: true,
    cpu: true,
    rules:
      "<p>ジョーカー1枚を入れて全部配る。親は好きなカードを出す（同じ数字なら何枚でも）。次の人からは、場と同じ枚数で、もっと強いカードを出すかパス。</p><p>強さ: 3 &lt; 4 &lt; … &lt; K &lt; A &lt; 2 &lt; ジョーカー。ジョーカーは何の数字の代わりにもなる。</p><p>パスした人は、場が流れるまで出せない。みんなパスしたら場を流して、最後に出した人が親になる。</p><p><b>8切り</b>: 8 を出したらすぐ場を流して、出した人が親。<br><b>革命</b>: 4枚いっしょに出すと、強さが逆になる。</p><p>早くあがった順に 大富豪・富豪・平民・貧民・大貧民。</p>",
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
