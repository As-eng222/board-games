// games/kururin-koushin.js - くるりん行進（このアプリのオリジナルの名前とお話）
//
// どうぶつのパレード！カードには上と下に2つの数字があって、くるっと回すと数字が入れかわる。
// 手札の順番は入れかえられない。となりあったカードをまとめて出して、場の列より強ければ勝ち。
// 出せないときは、場の列のはしっこから1枚もらって、好きなところに入れる（スカウト）。
//
// 進め方は table.js にまかせる（この端末で交代 / オンライン / CPU）。ここにはルールだけ書く。
// 1ラウンドの流れ:
//   flip … 最初に1回だけ、手札をまるごと上下さかさまにするか決める（全員）
//   play … 順番に「出す」か「もらう」か「もらって出す（1ラウンド1回）」

(function () {
  const ANIMALS = ["", "🐭", "🐰", "🐱", "🐶", "🦊", "🐼", "🐯", "🦁", "🐘", "🦒"];

  function shuffle(list) {
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  }

  // カードは [上の数字, 下の数字]
  function makeDeck(n) {
    const deck = [];
    for (let a = 1; a <= 10; a++) {
      for (let b = a + 1; b <= 10; b++) {
        if (n === 3 && b === 10) continue; // 3人: 10 のカードを全部ぬく
        if (n === 4 && a === 9 && b === 10) continue; // 4人: 9/10 だけぬく
        deck.push(Math.random() < 0.5 ? [a, b] : [b, a]);
      }
    }
    return shuffle(deck);
  }

  function setup(names, first) {
    const s = {
      names: names,
      totals: names.map(() => 0),
      round: 0,
      starter: first,
      log: [],
      over: false,
      history: [], // ラウンドごとの点
    };
    deal(s);
    return s;
  }

  function deal(s) {
    const n = s.names.length;
    const deck = makeDeck(n);
    const each = deck.length / n;
    s.round++;
    s.hands = s.names.map((_, i) => deck.slice(i * each, (i + 1) * each));
    s.flipped = s.names.map(() => null); // 最初に手札をさかさにしたか（null はまだ決めていない）
    s.won = s.names.map(() => 0); // 勝ってもらったカードの数
    s.chips = s.names.map(() => 0); // もらわれたときにもらえるチップ
    s.combo = s.names.map(() => true); // 「もらって出す」がまだ使えるか
    s.show = null; // { cards, owner }
    s.current = s.starter;
    s.phase = "flip";
    s.mustShow = -1; // 「もらって出す」でもらったあと、出さないといけない人
    s.roundResult = null;
  }

  // ---------- 出せるかどうか ----------

  function values(cards) {
    return cards.map((c) => c[0]);
  }

  // 出せる形なら { kind: "same" / "step", len, low }、だめなら null
  function shape(cards) {
    const v = values(cards);
    if (!v.length) return null;
    const low = Math.min.apply(null, v);
    if (v.every((x) => x === v[0])) return { kind: "same", len: v.length, low: low };
    const up = v.every((x, i) => i === 0 || x === v[i - 1] + 1);
    const down = v.every((x, i) => i === 0 || x === v[i - 1] - 1);
    if (up || down) return { kind: "step", len: v.length, low: low };
    return null;
  }

  // a が b より強いか（枚数 → 同じ数字 ＞ れんばん → いちばん小さい数字）
  function stronger(a, b) {
    if (!b) return true;
    if (a.len !== b.len) return a.len > b.len;
    if (a.kind !== b.kind) return a.kind === "same";
    return a.low > b.low;
  }

  function canShow(s, seat, start, len) {
    const hand = s.hands[seat];
    if (!(start >= 0 && len >= 1 && start + len <= hand.length)) return false;
    const sh = shape(hand.slice(start, start + len));
    return !!sh && stronger(sh, s.show ? shape(s.show.cards) : null);
  }

  function allShows(s, seat) {
    const list = [];
    const hand = s.hands[seat];
    for (let i = 0; i < hand.length; i++) {
      for (let len = 1; i + len <= hand.length; len++) {
        if (canShow(s, seat, i, len)) list.push({ start: i, len: len });
      }
    }
    return list;
  }

  // ---------- 進める ----------

  function nextTurn(s) {
    s.current = (s.current + 1) % s.names.length;
    // ほかの全員がもらうだけで、出した人に番がもどってきたらラウンド終わり
    if (s.show && s.show.owner === s.current) endRound(s, s.current);
  }

  function endRound(s, safe) {
    const pts = s.names.map((_, i) => s.won[i] + s.chips[i] - (i === safe ? 0 : s.hands[i].length));
    pts.forEach((p, i) => (s.totals[i] += p));
    s.history.push(pts);
    s.roundResult = { pts: pts, safe: safe };
    s.phase = "result";
    s.log.push("ラウンド " + s.round + " おわり");
    if (s.round >= s.names.length) s.over = true;
  }

  function doShow(s, seat, start, len) {
    const hand = s.hands[seat];
    const cards = hand.splice(start, len);
    if (s.show) s.won[seat] += s.show.cards.length;
    s.log.push(s.names[seat] + " が " + values(cards).join("・") + " を出した" + (s.show ? "（" + s.show.cards.length + "枚もらった）" : ""));
    s.show = { cards: cards, owner: seat };
    s.mustShow = -1;
    if (hand.length === 0) endRound(s, seat);
    else nextTurn(s);
  }

  function apply(s, a, seat) {
    if (s.over) return "もう終わったよ";
    if (s.phase === "result") {
      if (a.type !== "next") return "次のラウンドボタンを押してね";
      s.starter = (s.starter + 1) % s.names.length;
      deal(s);
      return null;
    }
    if (s.phase === "flip") {
      if (a.type !== "flip") return "手札をさかさにするか決めてね";
      if (s.flipped[seat] !== null) return "もう決めたよ";
      s.flipped[seat] = !!a.yes;
      if (a.yes) s.hands[seat] = s.hands[seat].reverse().map((c) => [c[1], c[0]]);
      if (s.flipped.every((x) => x !== null)) {
        s.phase = "play";
        s.log.push("ラウンド " + s.round + " スタート！");
      }
      return null;
    }
    if (seat !== s.current) return "今は " + s.names[s.current] + " の番だよ";

    if (a.type === "show") {
      if (!canShow(s, seat, a.start, a.len)) return s.show ? "場の列より強くないと出せんよ" : "となりどうしで、同じ数字か、れんばんにしてね";
      doShow(s, seat, a.start, a.len);
      return null;
    }
    if (a.type === "scout") {
      if (s.mustShow === seat) return "もらったあとは出す番だよ";
      if (!s.show) return "場にカードがないけえ、出してね";
      if (s.show.owner === seat) return "自分の列からはもらえんよ";
      if (a.combo && !s.combo[seat]) return "「もらって出す」はもう使ったよ";
      const hand = s.hands[seat];
      if (!(a.pos >= 0 && a.pos <= hand.length)) return "入れる場所を選んでね";
      const cards = s.show.cards;
      let card = a.end === "right" ? cards.pop() : cards.shift();
      if (a.flip) card = [card[1], card[0]];
      hand.splice(a.pos, 0, card);
      s.chips[s.show.owner]++;
      s.log.push(s.names[seat] + " が " + s.names[s.show.owner] + " の列から1枚もらった" + (a.combo ? "（もらって出す！）" : ""));
      if (cards.length === 0) s.show = null;
      if (a.combo) {
        s.combo[seat] = false;
        if (allShows(s, seat).length) {
          s.mustShow = seat;
          return null;
        }
        s.log.push(s.names[seat] + " は出せるカードがなかった");
      }
      nextTurn(s);
      return null;
    }
    return "その操作はできんよ";
  }

  function view(s, seat) {
    const v = {
      names: s.names,
      round: s.round,
      phase: s.phase,
      current: s.current,
      show: s.show ? { cards: s.show.cards.map((c) => c.slice()), owner: s.show.owner } : null,
      counts: s.hands.map((h) => h.length),
      won: s.won.slice(),
      chips: s.chips.slice(),
      combo: s.combo.slice(),
      totals: s.totals.slice(),
      decided: s.flipped.map((x) => x !== null),
      mustShow: s.mustShow,
      log: s.log,
      over: s.over,
      result: s.roundResult,
      me: null,
    };
    if (seat >= 0) v.me = { seat: seat, hand: s.hands[seat].map((c) => c.slice()), decided: s.flipped[seat] !== null };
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

  function cardEl(c, extra) {
    const d = el("div", "kr-card kr-n" + c[0] + (extra ? " " + extra : ""));
    d.appendChild(el("span", "kr-top", String(c[0])));
    d.appendChild(el("span", "kr-animal", ANIMALS[c[0]]));
    d.appendChild(el("span", "kr-bottom", String(c[1])));
    return d;
  }

  function render(v, ctx) {
    const box = ctx.box;
    const me = v.me;
    const ui = ctx.ui;
    function redraw() {
      ctx.box.innerHTML = "";
      render(v, ctx);
    }
    if (ui.round !== v.round || ui.turnKey !== v.current + "-" + v.log.length) {
      ui.round = v.round;
      ui.turnKey = v.current + "-" + v.log.length;
      ui.sel = [];
      ui.scout = null;
    }
    const myTurn = me && me.seat === v.current && v.phase === "play" && !v.over;

    // 上の文字
    let text;
    if (v.over) {
      const best = Math.max.apply(null, v.totals);
      text = "🎉 " + v.names.filter((_, i) => v.totals[i] === best).join("・") + " の勝ち！";
    } else if (v.phase === "result") text = "ラウンド " + v.round + " おわり！";
    else if (v.phase === "flip") text = "手札をさかさにする？";
    else if (myTurn) text = v.mustShow === me.seat ? "もらったので、出してね" : "出す？もらう？";
    else text = v.names[v.current] + " の番";
    box.appendChild(el("p", "status", text));
    box.appendChild(el("p", "tb-label", "ラウンド " + v.round + " / " + v.names.length));

    // みんなの様子
    const people = el("div", "kr-people");
    v.names.forEach(function (n, i) {
      const p = el("div", "kr-person" + (i === v.current && v.phase === "play" ? " tb-now" : ""));
      p.textContent = n + "　手札" + v.counts[i] + "　🃏" + v.won[i] + "　⭐" + v.chips[i] + (v.combo[i] ? "　🔁" : "") + "　計" + v.totals[i];
      people.appendChild(p);
    });
    box.appendChild(people);

    // 場の列
    const field = el("div", "kr-field");
    if (v.show) {
      field.appendChild(el("span", "tb-label", v.names[v.show.owner] + " の列"));
      const row = el("div", "kr-row");
      v.show.cards.forEach(function (c, i) {
        const isEnd = i === 0 || i === v.show.cards.length - 1;
        const picked = ui.scout && ((ui.scout.end === "left" && i === 0) || (ui.scout.end === "right" && i === v.show.cards.length - 1));
        const card = cardEl(c, picked ? "kr-picked" : "");
        if (myTurn && isEnd && v.mustShow !== me.seat && v.show.owner !== me.seat) {
          card.classList.add("kr-can");
          card.addEventListener("click", function () {
            const end = i === 0 ? "left" : "right";
            ui.scout = { end: end, flip: false, combo: ui.scout ? ui.scout.combo : false };
            ui.sel = [];
            redraw();
          });
        }
        row.appendChild(card);
      });
      field.appendChild(row);
    } else {
      field.appendChild(el("span", "tb-label", "場にはまだ何もない"));
    }
    box.appendChild(field);

    // 結果
    if (v.phase === "result" && v.result) {
      const ul = el("ul", "kr-result");
      v.names.forEach(function (n, i) {
        const p = v.result.pts[i];
        ul.appendChild(el("li", "", n + ": " + (p >= 0 ? "+" : "") + p + "点" + (i === v.result.safe ? "（手札マイナスなし）" : "") + " → 合計 " + v.totals[i]));
      });
      box.appendChild(ul);
      if (!v.over) {
        box.appendChild(el("div", "mode-select")).appendChild(btn("big-button", "次のラウンドへ", () => ctx.act({ type: "next", as: v.current })));
      }
    }

    // 自分の手札
    if (me && v.phase !== "result") {
      box.appendChild(el("p", "tb-label", "あなたの手札（順番は入れかえられんよ）"));
      const hand = el("div", "kr-hand");
      me.hand.forEach(function (c, i) {
        if (ui.scout) hand.appendChild(slot(i));
        const card = cardEl(c, ui.sel.indexOf(i) >= 0 ? "kr-sel" : "");
        if (myTurn && !ui.scout) {
          card.addEventListener("click", function () {
            const k = ui.sel.indexOf(i);
            if (k >= 0) ui.sel.splice(k, 1);
            else ui.sel.push(i);
            redraw();
          });
        }
        hand.appendChild(card);
      });
      if (ui.scout) hand.appendChild(slot(me.hand.length));
      box.appendChild(hand);

      function slot(pos) {
        const s = btn("kr-slot", "⬇", function () {
          ctx.act({ type: "scout", end: ui.scout.end, flip: ui.scout.flip, pos: pos, combo: ui.scout.combo });
        });
        return s;
      }
    }

    // ボタン
    if (v.phase === "flip" && me && !me.decided) {
      const row = el("div", "buttons");
      row.appendChild(btn("big-button", "このまま", () => ctx.act({ type: "flip", yes: false })));
      row.appendChild(btn("big-button", "🔄 さかさにする", () => ctx.act({ type: "flip", yes: true })));
      box.appendChild(row);
      box.appendChild(el("p", "mode-note", "さかさにすると、全部のカードの上と下の数字が入れかわって、順番も反対になるよ"));
    } else if (v.phase === "flip") {
      box.appendChild(el("p", "mode-note", "みんなが決めるのを待っとるよ（" + v.decided.filter(Boolean).length + "/" + v.names.length + "）"));
    }

    if (myTurn) {
      const row = el("div", "buttons");
      if (ui.scout) {
        const pick = v.show.cards[ui.scout.end === "left" ? 0 : v.show.cards.length - 1];
        const now = ui.scout.flip ? [pick[1], pick[0]] : pick;
        box.appendChild(el("p", "tb-label", "もらうカード: " + now[0] + "（下は " + now[1] + "）。手札の ⬇ のところに入れるよ"));
        row.appendChild(
          btn("small-button", "🔄 回す", function () {
            ui.scout.flip = !ui.scout.flip;
            redraw();
          })
        );
        if (v.combo[me.seat]) {
          row.appendChild(
            btn("small-button", ui.scout.combo ? "✅ もらって出す" : "もらって出す（1回だけ）", function () {
              ui.scout.combo = !ui.scout.combo;
              redraw();
            })
          );
        }
        row.appendChild(
          btn("small-button", "やめる", function () {
            ui.scout = null;
            redraw();
          })
        );
      } else {
        const sel = ui.sel.slice().sort((x, y) => x - y);
        const ok = sel.length > 0 && sel.every((x, k) => k === 0 || x === sel[k - 1] + 1);
        const b = btn("big-button", "出す（" + sel.length + "枚）", function () {
          if (!ok) return;
          ctx.act({ type: "show", start: sel[0], len: sel.length });
        });
        if (!ok) b.disabled = true;
        row.appendChild(b);
        if (v.show && v.mustShow !== me.seat && v.show.owner !== me.seat) {
          box.appendChild(el("p", "mode-note", "もらうときは、場の列のはしのカードをタップしてね"));
        }
      }
      box.appendChild(row);
    }
    box.appendChild(Table.logBox(v.log, 3));
  }

  // ---------- CPU ----------

  // 手札のまとまりやすさ（となりが同じ数字・れんばんなら点）
  function handScore(hand) {
    let score = 0;
    for (let i = 1; i < hand.length; i++) {
      const d = Math.abs(hand[i][0] - hand[i - 1][0]);
      if (d === 0) score += 3;
      else if (d === 1) score += 2;
    }
    return score;
  }

  function cpuMove(s, seat) {
    if (s.phase === "result") return { type: "next" };
    if (s.phase === "flip") {
      const turned = s.hands[seat].slice().reverse().map((c) => [c[1], c[0]]);
      return { type: "flip", yes: handScore(turned) > handScore(s.hands[seat]) };
    }
    const shows = allShows(s, seat);
    // いちばん枚数が多い出し方。同じなら弱いほう（強いのは取っておく）
    if (shows.length) {
      shows.sort(function (a, b) {
        if (a.len !== b.len) return b.len - a.len;
        const sa = shape(s.hands[seat].slice(a.start, a.start + a.len));
        const sb = shape(s.hands[seat].slice(b.start, b.start + b.len));
        return sa.low - sb.low;
      });
      const best = shows[0];
      // 1枚だけで勝てるときでも、場が大きくて手札がまだ多いときはもらうことも
      const takeInstead = s.show && best.len === 1 && s.show.cards.length >= 3 && Math.random() < 0.3 && s.mustShow !== seat;
      if (!takeInstead || s.show.owner === seat) return { type: "show", start: best.start, len: best.len };
    }
    if (!s.show || s.show.owner === seat || s.mustShow === seat) {
      // 出すしかない（ここに来るのは出せるときだけ）
      return { type: "show", start: 0, len: 1 };
    }
    // もらう: どちらのはし・回すか・どこに入れるかを全部ためして、まとまりがいちばんよくなるところ
    let bestMove = null;
    let bestScore = -Infinity;
    const cards = s.show.cards;
    ["left", "right"].forEach(function (end) {
      const c = end === "left" ? cards[0] : cards[cards.length - 1];
      [false, true].forEach(function (flip) {
        const card = flip ? [c[1], c[0]] : c;
        for (let pos = 0; pos <= s.hands[seat].length; pos++) {
          const h = s.hands[seat].slice();
          h.splice(pos, 0, card);
          const sc = handScore(h) + Math.random() * 0.5;
          if (sc > bestScore) {
            bestScore = sc;
            bestMove = { type: "scout", end: end, flip: flip, pos: pos };
          }
        }
      });
    });
    return bestMove;
  }

  const def = {
    name: "くるりん行進",
    min: 3,
    max: 5,
    hidden: true,
    cpu: true,
    rules:
      "<p>どうぶつのパレード！カードには上と下に数字が1つずつ。使うのは<b>上の数字</b>。手札の順番は入れかえられない。</p>" +
      "<p><b>はじめに</b>: 手札をまるごと「さかさ」にするか1回だけ決める（全部のカードの上と下が入れかわって、順番も反対になる）。</p>" +
      "<p><b>自分の番</b>: どれか1つをする。</p>" +
      "<ul><li><b>出す</b>: 手札の<b>となりあった</b>カードを出す。全部同じ数字か、れんばん（3・4・5 や 7・6・5）。場の列より強くないとだめ。勝ったら場の列のカードをもらって点にする</li>" +
      "<li><b>もらう</b>: 場の列の<b>はし</b>から1枚もらって、回してもいいので手札の好きなところに入れる。列を出した人は ⭐ を1つもらう</li>" +
      "<li><b>もらって出す</b>（1ラウンドに1回 🔁）: もらってから、すぐ出す</li></ul>" +
      "<p><b>強さ</b>: 枚数が多いほうが強い → 同じ枚数なら「同じ数字」が「れんばん」より強い → それも同じなら、いちばん小さい数字が大きいほうが強い。</p>" +
      "<p><b>ラウンドの終わり</b>: だれかの手札がなくなったとき。または、ほかの全員がもらうだけで出した人に番がもどってきたとき（その人は手札のマイナスなし）。</p>" +
      "<p><b>点</b>: もらったカード🃏1枚 +1、⭐1つ +1、のこった手札1枚 −1。人数と同じ回数ラウンドをして、合計がいちばん多い人の勝ち。</p>",
    setup: setup,
    apply: apply,
    view: view,
    actors: function (s) {
      if (s.over || s.phase === "result") return [];
      if (s.phase === "flip") return s.names.map((_, i) => i).filter((i) => s.flipped[i] === null);
      return [s.current];
    },
    isOver: function (s) {
      return s.over;
    },
    publicPhase: function (s) {
      return s.phase === "result";
    },
    render: render,
    cpuMove: cpuMove,
  };

  GAMES.push({
    id: "kururin-koushin",
    name: "くるりん行進",
    players: "3〜5",
    kind: ["わいわい"], // 一覧の分類（盤・サイコロ・カード・パズル・わいわい）
    origin: "スカウト",
    description: "手札の順番は変えられん！カードをくるっと回して、となりどうしをまとめて出す。どうぶつパレードのカードゲーム",
    howToPlay: "",
    online: true,
    start: function (area) {
      const token = {};
      area._krToken = token;
      Table.start(area, def, function () {
        return area.dataset.game === "kururin-koushin" && area._krToken === token;
      });
    },
  });
})();
