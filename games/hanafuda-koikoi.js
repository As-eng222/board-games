// games/hanafuda-koikoi.js - 花札こいこい（日本に昔からある花札の遊び）
//
// 花札は12か月 × 4枚 = 48枚。同じ月の札を合わせて取り、取った札で「役」を作る。
// 役ができたら「あがる（点をもらって終わり）」か「こいこい（もっと大きい役をねらってつづける）」かを決める。
// こいこいしたあとに相手が先にあがると、相手の点が2倍になってしまう。
//
// 進め方は table.js にまかせる（この端末で交代 / オンライン / CPU）。ここにはルールだけ書く。
// 札の番号 id = (月 - 1) × 4 + k。KIND[id] が「光・タネ・短冊・カス」と、とくべつな絵の名前。

(function () {
  const MONTHS = [
    { name: "松", pic: "🌲", color: "#2f6b3a" },
    { name: "梅", pic: "🌺", color: "#b0304a" },
    { name: "桜", pic: "🌸", color: "#d77a9b" },
    { name: "藤", pic: "🍇", color: "#6a4a9c" },
    { name: "あやめ", pic: "🪻", color: "#3d5aa8" },
    { name: "ぼたん", pic: "🌹", color: "#a52a3a" },
    { name: "萩", pic: "🌿", color: "#7a3d5c" },
    { name: "すすき", pic: "🌾", color: "#8a6d2a" },
    { name: "菊", pic: "🌼", color: "#c08a14" },
    { name: "もみじ", pic: "🍁", color: "#b5461f" },
    { name: "柳", pic: "🌱", color: "#3f7d6b" },
    { name: "桐", pic: "🌳", color: "#55607a" },
  ];
  // L=光 T=タネ t=短冊 k=カス。: のあとは とくべつな絵
  const LAYOUT = [
    ["L:crane", "t:aka", "k", "k"],
    ["T:bird", "t:aka", "k", "k"],
    ["L:curtain", "t:aka", "k", "k"],
    ["T:cuckoo", "t:plain", "k", "k"],
    ["T:bridge", "t:plain", "k", "k"],
    ["T:butterfly", "t:ao", "k", "k"],
    ["T:boar", "t:plain", "k", "k"],
    ["L:moon", "T:geese", "k", "k"],
    ["T:sake", "t:ao", "k", "k"],
    ["T:deer", "t:ao", "k", "k"],
    ["L:rain", "T:swallow", "t:plain", "k"],
    ["L:phoenix", "k", "k", "k"],
  ];
  const SPECIAL = {
    crane: ["鶴", "🦢"],
    curtain: ["幕", "🏮"],
    moon: ["満月", "🌕"],
    rain: ["雨", "☂️"],
    phoenix: ["鳳凰", "🦚"],
    bird: ["うぐいす", "🐦"],
    cuckoo: ["ほととぎす", "🐦"],
    bridge: ["八橋", "🌉"],
    butterfly: ["蝶", "🦋"],
    boar: ["猪", "🐗"],
    geese: ["雁", "🦆"],
    sake: ["盃", "🍶"],
    deer: ["鹿", "🦌"],
    swallow: ["つばめ", "🐦"],
    aka: ["赤短", ""],
    ao: ["青短", ""],
    plain: ["短冊", ""],
  };
  const KIND_NAME = { L: "光", T: "タネ", t: "短", k: "カス" };
  const KIND = [];
  LAYOUT.forEach(function (row) {
    row.forEach(function (code) {
      const parts = code.split(":");
      KIND.push({ kind: parts[0], tag: parts[1] || "" });
    });
  });
  const month = (id) => Math.floor(id / 4);

  function shuffle(list) {
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  }

  // ---------- 役 ----------

  function yaku(ids) {
    const has = (tag) => ids.some((id) => KIND[id].tag === tag);
    const count = (k) => ids.filter((id) => KIND[id].kind === k).length;
    const list = [];
    const L = count("L");
    const rain = has("rain");
    if (L === 5) list.push({ name: "五光", pts: 10 });
    else if (L === 4) list.push(rain ? { name: "雨入り四光", pts: 7 } : { name: "四光", pts: 8 });
    else if (L === 3 && !rain) list.push({ name: "三光", pts: 5 });
    if (has("curtain") && has("sake")) list.push({ name: "花見で一杯", pts: 5 });
    if (has("moon") && has("sake")) list.push({ name: "月見で一杯", pts: 5 });
    const T = count("T");
    const t = count("t");
    if (has("boar") && has("deer") && has("butterfly")) list.push({ name: "猪鹿蝶", pts: 5 + (T - 3) });
    const aka = ids.filter((id) => KIND[id].tag === "aka").length === 3;
    const ao = ids.filter((id) => KIND[id].tag === "ao").length === 3;
    if (aka && ao) list.push({ name: "赤短・青短", pts: 10 + (t - 6) });
    else if (aka) list.push({ name: "赤短", pts: 5 + (t - 3) });
    else if (ao) list.push({ name: "青短", pts: 5 + (t - 3) });
    if (T >= 5) list.push({ name: "タネ", pts: 1 + (T - 5) });
    if (t >= 5) list.push({ name: "タン", pts: 1 + (t - 5) });
    const kasu = count("k") + (has("sake") ? 1 : 0); // 盃はカスにも数える
    if (kasu >= 10) list.push({ name: "カス", pts: 1 + (kasu - 10) });
    return list;
  }
  const total = (list) => list.reduce((a, y) => a + y.pts, 0);

  // ---------- 状態 ----------

  function setup(names, first, opts) {
    const s = {
      names: names,
      rounds: (opts && opts.rounds) || 6,
      round: 0,
      scores: [0, 0],
      oya: first,
      log: [],
      over: false,
      winner: -1,
    };
    newRound(s);
    return s;
  }

  function fourOfMonth(ids) {
    const c = {};
    return ids.some(function (id) {
      c[month(id)] = (c[month(id)] || 0) + 1;
      return c[month(id)] === 4;
    });
  }

  function newRound(s) {
    let deck;
    do {
      deck = shuffle(Array.from({ length: 48 }, (_, i) => i));
    } while (fourOfMonth(deck.slice(0, 8)) || fourOfMonth(deck.slice(8, 16)) || fourOfMonth(deck.slice(16, 24)));
    s.round++;
    s.field = deck.slice(0, 8);
    s.hands = [deck.slice(8, 16), deck.slice(16, 24)];
    s.hands.forEach((h) => h.sort((a, b) => a - b));
    s.deck = deck.slice(24);
    s.captured = [[], []];
    s.best = [0, 0];
    s.koi = [0, 0];
    s.current = s.oya;
    s.phase = "play";
    s.drawn = null;
    s.last = null;
    s.result = null;
    s.log.push("── " + s.round + "回目（親は " + s.names[s.oya] + "）──");
  }

  const matchesOf = (s, card) => s.field.filter((f) => month(f) === month(card));

  // card を場に合わせる。取れた場の札を返す（取れなければ場に置く）
  function take(s, p, card, target) {
    const m = matchesOf(s, card);
    let got = [];
    if (m.length === 0) {
      s.field.push(card);
      return got;
    }
    if (m.length === 2) got = [target];
    else got = m; // 1枚 or 3枚（3枚なら全部取れる）
    s.field = s.field.filter((f) => got.indexOf(f) < 0);
    s.captured[p].push(card);
    got.forEach((g) => s.captured[p].push(g));
    return got;
  }

  function afterDraw(s, p) {
    s.phase = "";
    const sc = total(yaku(s.captured[p]));
    if (sc > s.best[p]) {
      s.best[p] = sc;
      if (s.hands[p].length === 0) {
        roundEnd(s, p);
        return;
      }
      s.phase = "koi";
      return;
    }
    nextTurn(s);
  }

  function nextTurn(s) {
    if (s.hands[0].length === 0 && s.hands[1].length === 0) {
      roundEnd(s, -1);
      return;
    }
    s.current = 1 - s.current;
    s.phase = "play";
  }

  function roundEnd(s, w) {
    s.phase = "result";
    if (w < 0) {
      s.result = { winner: -1 };
      s.log.push("だれも あがれんかった（引き分け）");
    } else {
      const list = yaku(s.captured[w]);
      let pts = total(list);
      const notes = [];
      if (pts >= 7) {
        pts *= 2;
        notes.push("7点以上で2倍");
      }
      if (s.koi[1 - w]) {
        pts *= 2;
        notes.push("相手がこいこいしとったので2倍");
      }
      s.scores[w] += pts;
      s.result = { winner: w, list: list, pts: pts, notes: notes };
      s.log.push(s.names[w] + " があがり！ +" + pts + "点");
      s.oya = w;
    }
    if (s.round >= s.rounds) {
      s.over = true;
      s.winner = s.scores[0] === s.scores[1] ? -1 : s.scores[0] > s.scores[1] ? 0 : 1;
    }
  }

  function apply(s, a, seat) {
    if (s.over) return "もう終わったよ";
    if (s.phase === "result") {
      if (a.type !== "next") return "次へボタンを押してね";
      newRound(s);
      return null;
    }
    if (seat !== s.current) return "今は " + s.names[s.current] + " の番だよ";
    const p = seat;

    if (s.phase === "play") {
      if (a.type !== "play") return "手札から1枚出してね";
      const hand = s.hands[p];
      if (hand.indexOf(a.card) < 0) return "その札は持っとらんよ";
      const m = matchesOf(s, a.card);
      if (m.length === 2 && m.indexOf(a.target) < 0) return "どっちの札を取るか、えらんでね";
      s.hands[p] = hand.filter((c) => c !== a.card);
      const took = take(s, p, a.card, a.target);
      const drawn = s.deck.pop();
      s.last = { who: p, played: a.card, took: took, drawn: drawn, drawTook: null, at: s.log.length + 1 };
      s.log.push(s.names[p] + " が " + label(a.card) + " を出した" + (took.length ? "（" + took.length + "枚とった）" : ""));
      if (matchesOf(s, drawn).length === 2) {
        s.drawn = drawn;
        s.phase = "pick";
        return null;
      }
      s.last.drawTook = take(s, p, drawn, null);
      afterDraw(s, p);
      return null;
    }
    if (s.phase === "pick") {
      if (a.type !== "pick") return "めくった札で取る札をえらんでね";
      const m = matchesOf(s, s.drawn);
      if (m.indexOf(a.target) < 0) return "その札は取れんよ";
      s.last.drawTook = take(s, p, s.drawn, a.target);
      s.drawn = null;
      afterDraw(s, p);
      return null;
    }
    if (s.phase === "koi") {
      if (a.type === "koi") {
        s.koi[p]++;
        s.log.push(s.names[p] + "「こいこい！」");
        nextTurn(s);
        return null;
      }
      if (a.type === "stop") {
        roundEnd(s, p);
        return null;
      }
      return "こいこいか、あがりかを決めてね";
    }
    return "その操作はできんよ";
  }

  function label(id) {
    const k = KIND[id];
    return MONTHS[month(id)].name + "の" + (k.tag && SPECIAL[k.tag] ? SPECIAL[k.tag][0] : KIND_NAME[k.kind]);
  }

  function view(s, seat) {
    const show = s.phase === "result" || s.over;
    return {
      names: s.names,
      seat: seat,
      hands: s.hands.map((h, i) => (i === seat || show ? h.slice() : null)),
      handCounts: s.hands.map((h) => h.length),
      field: s.field.slice(),
      deckCount: s.deck.length,
      drawn: s.drawn,
      captured: s.captured.map((c) => c.slice()),
      yaku: s.captured.map((c) => yaku(c)),
      best: s.best.slice(),
      koi: s.koi.slice(),
      scores: s.scores.slice(),
      round: s.round,
      rounds: s.rounds,
      oya: s.oya,
      current: s.current,
      phase: s.phase,
      last: s.last ? Object.assign({}, s.last) : null,
      result: s.result,
      log: s.log,
      over: s.over,
      winner: s.winner,
    };
  }

  // ---------- 画面 ----------

  function cardEl(id, o) {
    o = o || {};
    const k = KIND[id];
    const mo = MONTHS[month(id)];
    const sp = k.tag ? SPECIAL[k.tag] : null;
    const c = makeElement(o.onClick ? "button" : "div", "hf-card hf-" + k.kind + (o.small ? " hf-small" : ""));
    c.style.setProperty("--hf", mo.color);
    c.appendChild(makeElement("span", "hf-m", month(id) + 1 + "月"));
    c.appendChild(makeElement("span", "hf-pic", sp && sp[1] ? sp[1] : mo.pic));
    if (k.kind === "t") c.appendChild(makeElement("span", "hf-ribbon hf-" + k.tag));
    c.appendChild(makeElement("span", "hf-kind", sp ? sp[0] : KIND_NAME[k.kind]));
    if (o.glow) c.classList.add("hf-glow");
    if (o.target) c.classList.add("hf-target");
    if (o.selected) c.classList.add("hf-sel");
    if (o.isNew) c.classList.add("hf-new");
    if (o.dim) c.classList.add("hf-dim");
    if (o.onClick) c.addEventListener("click", o.onClick);
    return c;
  }

  function backs(n) {
    const row = makeElement("div", "hf-backs");
    for (let i = 0; i < n; i++) row.appendChild(makeElement("span", "hf-back"));
    return row;
  }

  function capturedEl(ids) {
    const wrap = makeElement("div", "hf-captured");
    ["L", "T", "t", "k"].forEach(function (kd) {
      const g = ids.filter((id) => KIND[id].kind === kd).sort((a, b) => a - b);
      const grp = makeElement("div", "hf-group");
      grp.appendChild(makeElement("span", "hf-group-label", KIND_NAME[kd] + " " + g.length));
      const row = makeElement("div", "hf-stack");
      g.forEach((id) => row.appendChild(cardEl(id, { small: true })));
      grp.appendChild(row);
      wrap.appendChild(grp);
    });
    return wrap;
  }

  function yakuLine(list) {
    if (!list.length) return makeElement("p", "hf-yaku hf-none", "役はまだなし");
    return makeElement("p", "hf-yaku", list.map((y) => y.name + " " + y.pts + "点").join("・") + "（合計 " + total(list) + "点）");
  }

  function render(v, ctx) {
    const box = ctx.box;
    const ui = ctx.ui;
    const me = v.seat >= 0 ? v.seat : 0;
    const opp = 1 - me;
    const myTurn = v.seat === v.current && !v.over && v.phase !== "result";
    if (ui.key !== v.log.length + v.phase) {
      ui.key = v.log.length + v.phase;
      ui.sel = null;
    }
    function redraw() {
      ctx.box.innerHTML = "";
      render(v, ctx);
    }
    const fresh = v.last && v.last.at === v.log.length;

    let text;
    if (v.over) text = v.winner < 0 ? "引き分け！" : "🎉 " + v.names[v.winner] + " の勝ち！";
    else if (v.phase === "result") text = v.result.winner < 0 ? "この回は引き分け" : "🌸 " + v.names[v.result.winner] + " があがった！";
    else if (v.phase === "koi") text = v.names[v.current] + "：役ができた！こいこいする？";
    else if (v.phase === "pick") text = v.names[v.current] + "：めくった札で取る札をえらんでね";
    else text = v.names[v.current] + " の番" + (myTurn ? "：手札から1枚出してね" : "");
    box.appendChild(makeElement("p", "status", text));
    box.appendChild(
      makeElement(
        "p",
        "tb-label",
        v.round + " / " + v.rounds + " 回目　" + [0, 1].map((i) => (v.oya === i ? "👑" : "") + v.names[i] + " " + v.scores[i] + "点" + (v.koi[i] ? "（こいこい×" + v.koi[i] + "）" : "")).join("　")
      )
    );

    // 相手
    const top = makeElement("div", "hf-side hf-opp");
    top.appendChild(makeElement("p", "hf-name", v.names[opp] + (v.current === opp && !v.over ? " ⏳" : "")));
    if (v.hands[opp]) {
      const row = makeElement("div", "hf-hand hf-hand-open");
      v.hands[opp].forEach((id) => row.appendChild(cardEl(id, { small: true })));
      top.appendChild(row);
    } else top.appendChild(backs(v.handCounts[opp]));
    top.appendChild(capturedEl(v.captured[opp]));
    top.appendChild(yakuLine(v.yaku[opp]));
    box.appendChild(top);

    // 場
    const selMatches = ui.sel === null ? [] : v.field.filter((f) => month(f) === month(ui.sel));
    const pickMatches = v.phase === "pick" ? v.field.filter((f) => month(f) === month(v.drawn)) : [];
    const table = makeElement("div", "hf-table");
    const pile = makeElement("div", "hf-pile");
    pile.appendChild(makeElement("span", "hf-back hf-deck", String(v.deckCount)));
    if (v.phase === "pick") pile.appendChild(cardEl(v.drawn, { isNew: true, selected: true }));
    table.appendChild(pile);
    const field = makeElement("div", "hf-field");
    v.field.forEach(function (id) {
      const o = {};
      if (fresh && (id === v.last.played || id === v.last.drawn)) o.isNew = true;
      if (myTurn && v.phase === "pick" && pickMatches.indexOf(id) >= 0) {
        o.target = true;
        o.onClick = () => ctx.act({ type: "pick", target: id });
      } else if (myTurn && selMatches.indexOf(id) >= 0) {
        o.target = true;
        o.onClick = () => ctx.act({ type: "play", card: ui.sel, target: id });
      }
      field.appendChild(cardEl(id, o));
    });
    if (!v.field.length) field.appendChild(makeElement("span", "mode-note", "場に札はないよ"));
    table.appendChild(field);
    box.appendChild(table);

    // さっきの手
    if (v.last && v.phase !== "result") {
      const lastRow = makeElement("div", "hf-last");
      lastRow.appendChild(makeElement("span", "hf-last-who", v.names[v.last.who] + "："));
      lastRow.appendChild(cardEl(v.last.played, { small: true }));
      lastRow.appendChild(makeElement("span", "", v.last.took.length ? "→ 取った" : "→ 場へ"));
      v.last.took.forEach((id) => lastRow.appendChild(cardEl(id, { small: true })));
      lastRow.appendChild(makeElement("span", "hf-last-sep", "／めくり"));
      lastRow.appendChild(cardEl(v.last.drawn, { small: true }));
      if (v.last.drawTook) {
        lastRow.appendChild(makeElement("span", "", v.last.drawTook.length ? "→ 取った" : "→ 場へ"));
        v.last.drawTook.forEach((id) => lastRow.appendChild(cardEl(id, { small: true })));
      }
      box.appendChild(lastRow);
    }

    // あがり・こいこい
    if (v.phase === "koi") {
      const k = makeElement("div", "hf-koi");
      k.appendChild(makeElement("p", "hf-koi-title", "役：" + v.yaku[v.current].map((y) => y.name).join("・") + "　いま " + v.best[v.current] + "点"));
      if (myTurn) {
        const row = makeElement("div", "buttons");
        const stop = makeElement("button", "big-button", "🌸 あがる（" + v.best[v.current] + "点もらう）");
        stop.addEventListener("click", () => ctx.act({ type: "stop" }));
        const go = makeElement("button", "big-button hf-koi-btn", "🔥 こいこい！（つづける）");
        go.addEventListener("click", () => ctx.act({ type: "koi" }));
        row.appendChild(stop);
        row.appendChild(go);
        k.appendChild(row);
        k.appendChild(makeElement("p", "mode-note", "こいこいすると、もっと点がのびるかも。でも相手が先にあがると相手の点が2倍！"));
      }
      box.appendChild(k);
    }

    // 結果
    if (v.phase === "result" || v.over) {
      const r = makeElement("div", "hf-result");
      if (v.result && v.result.winner >= 0) {
        r.appendChild(makeElement("p", "hf-result-title", v.names[v.result.winner] + "：" + v.result.list.map((y) => y.name + " " + y.pts).join("・")));
        r.appendChild(makeElement("p", "hf-result-pts", "+" + v.result.pts + "点" + (v.result.notes.length ? "（" + v.result.notes.join("、") + "）" : "")));
      } else if (v.result) r.appendChild(makeElement("p", "hf-result-title", "だれも役ができんかった"));
      if (v.over) r.appendChild(makeElement("p", "hf-result-pts", "さいごの点数：" + v.names[0] + " " + v.scores[0] + "点 / " + v.names[1] + " " + v.scores[1] + "点"));
      else {
        const b = makeElement("button", "big-button", "次の回へ");
        b.addEventListener("click", () => ctx.act({ type: "next", as: v.current }));
        r.appendChild(b);
      }
      box.appendChild(r);
    }

    // 自分
    const bottom = makeElement("div", "hf-side hf-me");
    bottom.appendChild(makeElement("p", "hf-name", v.names[me] + (v.current === me && !v.over ? " ⏳" : "")));
    bottom.appendChild(yakuLine(v.yaku[me]));
    bottom.appendChild(capturedEl(v.captured[me]));
    if (v.hands[me]) {
      const row = makeElement("div", "hf-hand");
      v.hands[me].forEach(function (id) {
        const has = v.field.some((f) => month(f) === month(id));
        const o = { glow: myTurn && v.phase === "play" && has, selected: ui.sel === id, dim: myTurn && v.phase === "play" && !has && ui.sel !== id };
        if (myTurn && v.phase === "play") {
          o.onClick = function () {
            ui.sel = ui.sel === id ? null : id;
            redraw();
          };
        }
        row.appendChild(cardEl(id, o));
      });
      bottom.appendChild(row);
      if (myTurn && v.phase === "play") {
        if (ui.sel === null) bottom.appendChild(makeElement("p", "mode-note", "光っとる札は場の札と同じ月。タップしてえらんでね"));
        else if (selMatches.length === 2) bottom.appendChild(makeElement("p", "mode-note", "同じ月が2枚。取りたい場の札をタップ"));
        else {
          const b = makeElement("button", "big-button", selMatches.length ? "出して取る！" : "場に出す");
          b.addEventListener("click", () => ctx.act({ type: "play", card: ui.sel, target: null }));
          const row2 = makeElement("div", "buttons");
          row2.appendChild(b);
          bottom.appendChild(row2);
        }
      }
    } else bottom.appendChild(backs(v.handCounts[me]));
    box.appendChild(bottom);
    box.appendChild(Table.logBox(v.log, 3));
  }

  // ---------- CPU ----------

  const VALUE = { L: 20, T: 10, t: 6, k: 1 };
  function gain(s, p, cards) {
    const before = total(yaku(s.captured[p]));
    const after = total(yaku(s.captured[p].concat(cards)));
    return cards.reduce((a, id) => a + VALUE[KIND[id].kind], 0) + (after - before) * 15;
  }

  function bestTarget(s, p, card, m) {
    let best = m[0];
    m.forEach((x) => {
      if (gain(s, p, [card, x]) > gain(s, p, [card, best])) best = x;
    });
    return best;
  }

  function cpuMove(s, seat) {
    if (s.phase === "result") return { type: "next" };
    const p = seat;
    if (s.phase === "pick") {
      const m = matchesOf(s, s.drawn);
      return { type: "pick", target: bestTarget(s, p, s.drawn, m) };
    }
    if (s.phase === "koi") {
      const left = s.hands[p].length;
      const oppNow = total(yaku(s.captured[1 - p]));
      if (s.best[p] >= 5 || left <= 2 || oppNow > 0 || s.koi[p] || Math.random() < 0.4) return { type: "stop" };
      return { type: "koi" };
    }
    let best = null;
    let bestScore = -Infinity;
    s.hands[p].forEach(function (card) {
      const m = matchesOf(s, card);
      let target = null;
      let sc;
      if (m.length === 0) {
        sc = -VALUE[KIND[card].kind] - gain(s, 1 - p, [card]) * 0.3;
      } else {
        if (m.length === 2) target = bestTarget(s, p, card, m);
        const got = m.length === 2 ? [target] : m;
        sc = 5 + gain(s, p, [card].concat(got));
      }
      sc += Math.random();
      if (sc > bestScore) {
        bestScore = sc;
        best = { type: "play", card: card, target: target };
      }
    });
    return best;
  }

  const def = {
    name: "花札こいこい",
    min: 2,
    max: 2,
    hidden: true,
    cpu: true,
    cpuDelay: 1000,
    options: [
      {
        key: "rounds",
        label: "何回勝負",
        choices: [
          { label: "6回", value: 6 },
          { label: "3回", value: 3 },
          { label: "12回（1年）", value: 12 },
        ],
      },
    ],
    rules:
      "<p>花札は1月〜12月の花が4枚ずつ、全部で48枚。札には「光（20点札）・タネ（10点札）・短（たんざく）・カス」の種類があるよ。手札8枚、場に8枚で始める。</p>" +
      "<p><b>自分の番</b>：手札を1枚出して、場に<b>同じ月</b>の札があれば2枚とも取れる（なければ場に置く）。そのあと山から1枚めくって、同じように合わせる。</p>" +
      "<p><b>役</b>（取った札でつくる）</p><ul>" +
      "<li>五光 10点 / 四光 8点 / 雨入り四光 7点 / 三光 5点（光の札を集める。三光は雨ぬき）</li>" +
      "<li>花見で一杯・月見で一杯 5点（桜の幕 or 満月 ＋ 菊の盃）</li>" +
      "<li>猪鹿蝶 5点 / 赤短 5点 / 青短 5点（1枚ふえるごとに +1）</li>" +
      "<li>タネ5枚 1点 / 短5枚 1点 / カス10枚 1点（1枚ふえるごとに +1）</li></ul>" +
      "<p>役ができたら「<b>あがる</b>」か「<b>こいこい</b>」を決める。あがったら点をもらってその回は終わり。こいこいしたら続けて、もっと大きい役をねらう。ただし、こいこいしたあとで相手が先にあがると、<b>相手の点が2倍</b>。7点以上でも2倍。</p>" +
      "<p>手札がなくなるまでだれもあがらんかったら引き分け。決めた回数やって、点の多い人の勝ち。</p>",
    setup: setup,
    apply: apply,
    view: view,
    actors: (s) => (s.over || s.phase === "result" ? [] : [s.current]),
    isOver: (s) => s.over,
    publicPhase: (s) => s.phase === "result",
    render: render,
    cpuMove: cpuMove,
  };

  GAMES.push({
    id: "hanafuda-koikoi",
    name: "花札こいこい",
    players: "2",
    kind: ["カード"], // 一覧の分類（盤・サイコロ・カード・パズル・わいわい）
    description: "同じ月の花札を合わせて取って、役をつくる。あがるか、こいこいで欲ばるか！CP とも遊べる",
    howToPlay: "",
    online: true,
    start: function (area) {
      const token = {};
      area._hfToken = token;
      Table.start(area, def, function () {
        return area.dataset.game === "hanafuda-koikoi" && area._hfToken === token;
      });
    },
  });
})();
