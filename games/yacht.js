// games/yacht.js - ヨット（昔からあるサイコロ5個の役づくり）
//
// 自分の番に、サイコロ5個を3回までふれる。残したいサイコロはタップしてキープ。
// ふり終わったら、点数表の「まだ使っていない役」を1つえらんで点を書く。
// 12回ずつ書いたら終わり。合計点がいちばん多い人の勝ち。
//
// 進め方は table.js にまかせる（この端末で交代 / オンライン / CPU）。ここにはルールだけ書く。

(function () {
  const CATS = [
    { key: "n1", name: "1の目", help: "1の目の合計" },
    { key: "n2", name: "2の目", help: "2の目の合計" },
    { key: "n3", name: "3の目", help: "3の目の合計" },
    { key: "n4", name: "4の目", help: "4の目の合計" },
    { key: "n5", name: "5の目", help: "5の目の合計" },
    { key: "n6", name: "6の目", help: "6の目の合計" },
    { key: "choice", name: "チョイス", help: "5個の合計（なんでもOK）" },
    { key: "four", name: "フォーダイス", help: "4個以上同じなら、5個の合計" },
    { key: "full", name: "フルハウス", help: "3個と2個が同じなら、5個の合計" },
    { key: "sst", name: "S.ストレート", help: "4つ続いた数（1234など）で 15点" },
    { key: "lst", name: "B.ストレート", help: "5つ続いた数（12345か23456）で 30点" },
    { key: "yacht", name: "ヨット", help: "5個全部同じで 50点" },
  ];
  const BONUS_LINE = 63;
  const BONUS = 35;

  function score(cat, dice) {
    const counts = [0, 0, 0, 0, 0, 0, 0];
    dice.forEach((d) => counts[d]++);
    const sum = dice.reduce((a, b) => a + b, 0);
    const has = (n) => counts.some((c) => c >= n);
    const run = function (len) {
      let best = 0;
      let cur = 0;
      for (let f = 1; f <= 6; f++) {
        cur = counts[f] ? cur + 1 : 0;
        best = Math.max(best, cur);
      }
      return best >= len;
    };
    if (cat[0] === "n") {
      const f = Number(cat[1]);
      return counts[f] * f;
    }
    if (cat === "choice") return sum;
    if (cat === "four") return has(4) ? sum : 0;
    if (cat === "full") {
      const sorted = counts.filter((c) => c > 0).sort();
      return (sorted.length === 2 && sorted[0] === 2 && sorted[1] === 3) || has(5) ? sum : 0;
    }
    if (cat === "sst") return run(4) ? 15 : 0;
    if (cat === "lst") return run(5) ? 30 : 0;
    if (cat === "yacht") return has(5) ? 50 : 0;
    return 0;
  }

  function upper(card) {
    return ["n1", "n2", "n3", "n4", "n5", "n6"].reduce((a, k) => a + (card[k] || 0), 0);
  }

  function total(card) {
    const all = CATS.reduce((a, c) => a + (card[c.key] || 0), 0);
    return all + (upper(card) >= BONUS_LINE ? BONUS : 0);
  }

  function rollDie() {
    return 1 + Math.floor(Math.random() * 6);
  }

  function setup(names, first) {
    return {
      names: names,
      cards: names.map(() => ({})),
      current: first,
      dice: [1, 2, 3, 4, 5],
      held: [false, false, false, false, false],
      rollsLeft: 3,
      rolled: [], // さっきふったサイコロ（ころがる動き用）
      rollNo: 0,
      turns: 0,
      log: [],
      over: false,
    };
  }

  function apply(s, a, seat) {
    if (s.over) return "もう終わったよ";
    if (seat !== s.current) return "今は " + s.names[s.current] + " の番だよ";
    if (a.type === "roll") {
      if (s.rollsLeft <= 0) return "もうふれんよ。役をえらんでね";
      const hold = s.rollsLeft === 3 ? [false, false, false, false, false] : (a.hold || []).map(Boolean);
      s.rolled = [];
      for (let i = 0; i < 5; i++) {
        s.held[i] = !!hold[i];
        if (!s.held[i]) {
          s.dice[i] = rollDie();
          s.rolled.push(i);
        }
      }
      if (s.rolled.length === 0) return "全部キープしとるよ。役をえらんでね";
      s.rollsLeft--;
      s.rollNo++;
      return null;
    }
    if (a.type === "score") {
      if (s.rollsLeft === 3) return "先にサイコロをふってね";
      const card = s.cards[seat];
      if (!CATS.some((c) => c.key === a.cat)) return "役をえらんでね";
      if (card[a.cat] !== undefined) return "その役はもう使ったよ";
      const pts = score(a.cat, s.dice);
      const before = upper(card);
      card[a.cat] = pts;
      const catName = CATS.find((c) => c.key === a.cat).name;
      s.log.push(s.names[seat] + " が「" + catName + "」に " + pts + " 点");
      if (before < BONUS_LINE && upper(card) >= BONUS_LINE) s.log.push("🎁 " + s.names[seat] + " がボーナス +" + BONUS + "！");
      s.turns++;
      s.rollsLeft = 3;
      s.held = [false, false, false, false, false];
      s.rolled = [];
      if (s.turns >= CATS.length * s.names.length) {
        s.over = true;
        return null;
      }
      s.current = (s.current + 1) % s.names.length;
      return null;
    }
    return "その操作はできんよ";
  }

  function view(s) {
    return {
      names: s.names,
      cards: s.cards.map((c) => Object.assign({}, c)),
      current: s.current,
      dice: s.dice.slice(),
      held: s.held.slice(),
      rollsLeft: s.rollsLeft,
      rolled: s.rolled.slice(),
      rollNo: s.rollNo,
      log: s.log,
      over: s.over,
    };
  }

  // ---------- 画面 ----------

  function render(v, ctx) {
    const box = ctx.box;
    const ui = ctx.ui;
    const myTurn = ctx.seat === v.current && !v.over;
    function redraw() {
      ctx.box.innerHTML = "";
      render(v, ctx);
    }
    // ふったあとは、親機が覚えているキープをそのまま使う
    if (ui.rollNo !== v.rollNo) {
      ui.rollNo = v.rollNo;
      ui.hold = v.held.slice();
    }
    const started = v.rollsLeft < 3;

    let text;
    if (v.over) {
      const totals = v.cards.map(total);
      const best = Math.max.apply(null, totals);
      text = "🎉 " + v.names.filter((_, i) => totals[i] === best).join("・") + " の勝ち！";
    } else if (myTurn) text = started ? "あと " + v.rollsLeft + " 回ふれるよ" : "サイコロをふってね";
    else text = v.names[v.current] + " の番";
    box.appendChild(makeElement("p", "status", text));

    // サイコロ
    if (!v.over) {
      const tray = makeElement("div", "yt-tray");
      // 新しくふったときだけ、ふったサイコロをころがす（キープを押して描き直したときは、ころがさない）
      const fresh = isNewKey("yacht", v.rollNo) && v.rollNo > 0 && v.rolled.length > 0;
      if (fresh) Sound.play("dice");
      v.dice.forEach(function (d, i) {
        const held = started && ui.hold[i];
        const die = makeElement("button", "yt-die" + (held ? " yt-held" : "") + (!started ? " yt-idle" : ""));
        die.appendChild(Dice3D.make(d, { roll: fresh && v.rolled.indexOf(i) >= 0, delay: i * 0.06, color: held ? "#fbefc4" : "" }));
        if (myTurn && started && v.rollsLeft > 0) {
          die.addEventListener("click", function () {
            ui.hold[i] = !ui.hold[i];
            redraw();
          });
        } else die.disabled = true;
        const wrap = makeElement("div", "yt-slot");
        wrap.appendChild(die);
        wrap.appendChild(makeElement("span", "yt-keep", held ? "キープ" : ""));
        tray.appendChild(wrap);
      });
      box.appendChild(tray);
      if (myTurn) {
        const row = makeElement("div", "buttons");
        const roll = makeElement("button", "big-button", "🎲 ふる（のこり " + v.rollsLeft + " 回）");
        roll.disabled = v.rollsLeft <= 0 || (started && ui.hold.every(Boolean));
        roll.addEventListener("click", function () {
          Sound.play("card");
          ctx.act({ type: "roll", hold: ui.hold });
        });
        row.appendChild(roll);
        box.appendChild(row);
        if (started) box.appendChild(makeElement("p", "mode-note", "残したいサイコロはタップしてキープ。点数表の光っとるところを押すと点を書くよ"));
      }
    }

    // 点数表
    const table = makeElement("table", "yt-sheet");
    const head = makeElement("tr");
    head.appendChild(makeElement("th", "", "役"));
    v.names.forEach((n, i) => head.appendChild(makeElement("th", i === v.current && !v.over ? "yt-now" : "", n)));
    table.appendChild(head);
    function line(label, cells, cls, help) {
      const tr = makeElement("tr", cls || "");
      const th = makeElement("th", "yt-cat", label);
      if (help) th.appendChild(makeElement("small", "yt-help", help));
      tr.appendChild(th);
      cells.forEach((td) => tr.appendChild(td));
      table.appendChild(tr);
    }
    CATS.forEach(function (c, k) {
      const cells = v.names.map(function (_, p) {
        const val = v.cards[p][c.key];
        if (val !== undefined) return makeElement("td", "yt-done", String(val));
        if (p === v.current && started && !v.over) {
          const pts = score(c.key, v.dice);
          const td = makeElement("td", "yt-maybe" + (pts > 0 ? " yt-good" : ""));
          if (myTurn) {
            const b = makeElement("button", "yt-pick", String(pts));
            b.addEventListener("click", function () {
              ctx.act({ type: "score", cat: c.key });
            });
            td.appendChild(b);
          } else td.textContent = String(pts);
          return td;
        }
        return makeElement("td", "", "");
      });
      line(c.name, cells, k === 6 ? "yt-gap" : "", c.help);
      if (k === 5) {
        line(
          "ボーナス",
          v.names.map(function (_, p) {
            const u = upper(v.cards[p]);
            return makeElement("td", "yt-bonus", u >= BONUS_LINE ? "+" + BONUS : u + "/" + BONUS_LINE);
          }),
          "yt-sub"
        );
      }
    });
    line(
      "合計",
      v.names.map((_, p) => makeElement("td", "yt-total", String(total(v.cards[p])))),
      "yt-sum"
    );
    box.appendChild(table);
    box.appendChild(makeElement("p", "mode-note", "1〜6の目の合計が " + BONUS_LINE + " 点以上なら、ボーナス +" + BONUS + " 点"));
    box.appendChild(Table.logBox(v.log, 2));
  }

  // ---------- CPU ----------

  // ふつう、その役でとれそうな点（これより高ければ「書きどき」）
  const BASE = { n1: 2, n2: 5, n3: 8, n4: 11, n5: 14, n6: 17, choice: 22, four: 14, full: 18, sst: 12, lst: 12, yacht: 12 };

  function bestCat(card, dice) {
    let best = null;
    let bestValue = -Infinity;
    CATS.forEach(function (c) {
      if (card[c.key] !== undefined) return;
      const value = score(c.key, dice) - BASE[c.key];
      if (value > bestValue) {
        bestValue = value;
        best = c.key;
      }
    });
    return { cat: best, value: bestValue };
  }

  function cpuMove(s, seat) {
    const card = s.cards[seat];
    if (s.rollsLeft === 3) return { type: "roll", hold: [] };
    const choice = bestCat(card, s.dice);
    if (s.rollsLeft === 0 || choice.value >= 15) return { type: "score", cat: choice.cat };
    // 何を残すか: ストレートねらい か 同じ目を集める
    const counts = [0, 0, 0, 0, 0, 0, 0];
    s.dice.forEach((d) => counts[d]++);
    let face = 6;
    for (let f = 6; f >= 1; f--) if (counts[f] > counts[face]) face = f;
    const distinct = counts.filter((c) => c > 0).length;
    const wantsStraight = (card.lst === undefined || card.sst === undefined) && distinct >= 4 && counts[face] <= 2;
    const hold = [false, false, false, false, false];
    if (wantsStraight) {
      const used = {};
      s.dice.forEach(function (d, i) {
        if (!used[d]) {
          used[d] = true;
          hold[i] = true;
        }
      });
      // 1 と 6 の両方があるときは、1 を捨てる
      if (used[1] && used[6]) hold[s.dice.indexOf(1)] = false;
    } else {
      s.dice.forEach(function (d, i) {
        hold[i] = d === face && counts[face] >= 2;
      });
    }
    if (hold.every(Boolean)) return { type: "score", cat: choice.cat };
    return { type: "roll", hold: hold };
  }

  const def = {
    name: "ヨット",
    min: 1,
    max: 6,
    hidden: false,
    cpu: true,
    cpuDelay: 1000,
    rules:
      "<p>自分の番に、サイコロ5個を<b>3回まで</b>ふれる。残したいサイコロはタップするとキープ（もう一度タップでやめる）。</p><p>ふり終わったら（3回ふらなくてもOK）、点数表のまだ書いていない役を1つえらんで点を書く。合わない役をえらぶと 0 点。</p><p>全員が12個の役を全部書いたら終わり。合計点がいちばん多い人の勝ち。役の点の数え方は、点数表の役の名前の下に書いてあるよ。</p>",
    setup: setup,
    apply: apply,
    view: view,
    actors: (s) => (s.over ? [] : [s.current]),
    isOver: (s) => s.over,
    render: render,
    cpuMove: cpuMove,
  };

  GAMES.push({
    id: "yacht",
    name: "ヨット",
    players: "1〜6",
    kind: ["サイコロ"], // 一覧の分類（盤・サイコロ・カード・パズル・わいわい）
    description: "サイコロ5個を3回までふって役をつくる。点数表をうめて合計点で勝負。CP とも遊べる",
    howToPlay: "",
    online: true,
    start: function (area) {
      const token = {};
      area._ytToken = token;
      Table.start(area, def, function () {
        return area.dataset.game === "yacht" && area._ytToken === token;
      });
    },
  });
})();
