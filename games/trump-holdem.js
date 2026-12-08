// games/trump-holdem.js - テキサスホールデム（世界でいちばん遊ばれているポーカー）
//
// 手札2枚 ＋ みんなで使う場のカード5枚のうち、いちばん強い5枚で勝負する。
// チップを賭けて、最後まで残るか、強い役で勝つと場のチップ（ポット）がもらえる。
//
// 流れ: ①手札2枚 → 賭け → ②場に3枚（フロップ）→ 賭け → ③1枚（ターン）→ 賭け → ④1枚（リバー）→ 賭け → 見せ合い
// 賭けでできること: フォールド（おりる）/ チェック（そのまま）/ コール（同じだけ出す）/ レイズ（上乗せ）
//
// 進め方は table.js にまかせる（この端末で交代 / オンライン / CPU）。ここにはルールだけ書く。

(function () {
  const HAND_NAMES = ["役なし", "ワンペア", "ツーペア", "スリーカード", "ストレート", "フラッシュ", "フルハウス", "フォーカード", "ストレートフラッシュ"];
  const STREET_NAMES = ["配られた2枚", "フロップ", "ターン", "リバー"];
  const SB = 5;
  const BB = 10;

  const val = (c) => (Cards.rank(c) === 1 ? 14 : Cards.rank(c));

  // ---------- 役の強さ ----------

  // 5枚の強さを [役, 比べる数字...] で返す（配列を前から比べて大きいほうが強い）
  function eval5(cards) {
    const vs = cards.map(val).sort((a, b) => b - a);
    const flush = cards.every((c) => c[0] === cards[0][0]);
    const uniq = Array.from(new Set(vs));
    let straightTop = 0;
    if (uniq.length === 5) {
      if (vs[0] - vs[4] === 4) straightTop = vs[0];
      else if (vs[0] === 14 && vs[1] === 5) straightTop = 5; // A-2-3-4-5
    }
    const cnt = {};
    vs.forEach((v) => (cnt[v] = (cnt[v] || 0) + 1));
    const groups = Object.keys(cnt)
      .map(Number)
      .sort((a, b) => cnt[b] - cnt[a] || b - a);
    const shape = groups.map((g) => cnt[g]).join("");
    if (straightTop && flush) return [8, straightTop];
    if (shape === "41") return [7].concat(groups);
    if (shape === "32") return [6].concat(groups);
    if (flush) return [5].concat(vs);
    if (straightTop) return [4, straightTop];
    if (shape === "311") return [3].concat(groups);
    if (shape === "221") return [2].concat(groups);
    if (shape === "2111") return [1].concat(groups);
    return [0].concat(vs);
  }

  function cmp(a, b) {
    for (let i = 0; i < Math.max(a.length, b.length); i++) {
      const d = (a[i] || 0) - (b[i] || 0);
      if (d) return d;
    }
    return 0;
  }

  // 7枚（か、それより少ない枚数）から いちばん強い5枚
  function best(cards) {
    let top = null;
    let topCards = null;
    const n = cards.length;
    if (n < 5) return { score: [-1], cards: [] };
    for (let a = 0; a < n; a++)
      for (let b = a + 1; b < n; b++)
        for (let c = b + 1; c < n; c++)
          for (let d = c + 1; d < n; d++)
            for (let e = d + 1; e < n; e++) {
              const five = [cards[a], cards[b], cards[c], cards[d], cards[e]];
              const sc = eval5(five);
              if (!top || cmp(sc, top) > 0) {
                top = sc;
                topCards = five;
              }
            }
    return { score: top, cards: topCards };
  }

  function handName(score) {
    if (score[0] < 0) return "";
    if (score[0] === 8 && score[1] === 14) return "ロイヤルストレートフラッシュ";
    return HAND_NAMES[score[0]];
  }

  // ---------- 状態 ----------

  function setup(names, first, opts) {
    const n = names.length;
    const chips = (opts && opts.chips) || 200;
    const s = {
      names: names,
      stacks: new Array(n).fill(chips),
      maxHands: opts && opts.hands !== undefined ? opts.hands : 10,
      handNo: 0,
      dealer: (first + n - 1) % n, // 最初の手で first がディーラーの次になるように
      log: [],
      over: false,
      winner: -1,
    };
    newHand(s);
    return s;
  }

  const nextFrom = (s, i, ok) => {
    const n = s.names.length;
    for (let k = 1; k <= n; k++) {
      const j = (i + k) % n;
      if (ok(j)) return j;
    }
    return -1;
  };

  function newHand(s) {
    const n = s.names.length;
    s.handNo++;
    s.out = s.stacks.map((c) => c <= 0);
    s.dealer = nextFrom(s, s.dealer, (j) => !s.out[j]);
    const deck = Cards.shuffle(Cards.deck(0));
    s.hole = s.names.map((_, i) => (s.out[i] ? [] : [deck.pop(), deck.pop()]));
    s.deck = deck;
    s.board = [];
    s.street = 0;
    s.folded = s.out.slice();
    s.bets = new Array(n).fill(0);
    s.contrib = new Array(n).fill(0);
    s.acted = new Array(n).fill(false);
    s.said = new Array(n).fill("");
    s.result = null;
    s.phase = "bet";
    s.dealAt = -1;
    const alive = s.names.map((_, i) => i).filter((i) => !s.out[i]);
    let sb, bb;
    if (alive.length === 2) {
      sb = s.dealer;
      bb = nextFrom(s, sb, (j) => !s.out[j]);
    } else {
      sb = nextFrom(s, s.dealer, (j) => !s.out[j]);
      bb = nextFrom(s, sb, (j) => !s.out[j]);
    }
    s.sb = sb;
    s.bb = bb;
    s.log.push("── 第" + s.handNo + "ゲーム（ディーラー " + s.names[s.dealer] + "）──");
    put(s, sb, SB);
    put(s, bb, BB);
    s.said[sb] = "SB " + s.bets[sb];
    s.said[bb] = "BB " + s.bets[bb];
    s.currentBet = Math.max(s.bets[sb], s.bets[bb]);
    s.minRaise = BB;
    s.current = nextFrom(s, bb, (j) => canBet(s, j));
    if (s.current < 0 || roundDone(s)) advance(s);
  }

  function put(s, i, amount) {
    const a = Math.min(amount, s.stacks[i]);
    s.stacks[i] -= a;
    s.bets[i] += a;
    s.contrib[i] += a;
    return a;
  }

  const inHand = (s) => s.names.map((_, i) => i).filter((i) => !s.folded[i]);
  const canBet = (s, i) => !s.folded[i] && s.stacks[i] > 0;
  const pot = (s) => s.contrib.reduce((a, b) => a + b, 0);

  function roundDone(s) {
    const bettors = inHand(s).filter((i) => s.stacks[i] > 0);
    return bettors.every((i) => s.acted[i] && s.bets[i] === s.currentBet) || (bettors.length === 1 && s.bets[bettors[0]] >= s.currentBet) || bettors.length === 0;
  }

  // 賭けのラウンドが終わったら、次のカードを開く（賭けられる人がいなければ最後まで）
  function advance(s) {
    while (true) {
      if (inHand(s).length === 1) return finish(s);
      if (!roundDone(s)) return;
      if (s.street === 3) return finish(s);
      s.street++;
      const before = s.board.length;
      s.deck.pop(); // 1枚すてる
      const add = s.street === 1 ? 3 : 1;
      for (let k = 0; k < add; k++) s.board.push(s.deck.pop());
      s.newFrom = before;
      s.dealAt = s.log.length + 1;
      s.log.push(STREET_NAMES[s.street] + "：" + s.board.slice(before).map(Cards.label).join(" "));
      s.bets.fill(0);
      s.acted.fill(false);
      s.said = s.said.map((t, i) => (s.folded[i] ? t : s.stacks[i] === 0 ? "オールイン" : ""));
      s.currentBet = 0;
      s.minRaise = BB;
      const bettors = inHand(s).filter((i) => s.stacks[i] > 0);
      if (bettors.length >= 2) {
        s.current = nextFrom(s, s.dealer, (j) => canBet(s, j));
        return;
      }
      // 1人以下しか賭けられないので、そのまま次へ
    }
  }

  function finish(s) {
    s.phase = "show";
    const players = inHand(s);
    const res = { showdown: players.length > 1, wins: new Array(s.names.length).fill(0), hands: {}, best: {} };
    if (!res.showdown) {
      const w = players[0];
      res.wins[w] = pot(s);
      s.stacks[w] += pot(s);
      s.log.push(s.names[w] + " が " + pot(s) + " もらった（みんなおりた）");
    } else {
      players.forEach(function (i) {
        const b = best(s.hole[i].concat(s.board));
        res.hands[i] = handName(b.score);
        res.best[i] = b;
      });
      // サイドポットも考えて分ける
      const c = s.contrib.slice();
      const levels = Array.from(new Set(players.map((i) => c[i]))).sort((a, b) => a - b);
      let prev = 0;
      let paid = 0;
      let lastWinners = [];
      levels.forEach(function (L) {
        let amount = 0;
        c.forEach((x) => (amount += Math.min(x, L) - Math.min(x, prev)));
        const eligible = players.filter((i) => c[i] >= L);
        let top = null;
        let winners = [];
        eligible.forEach(function (i) {
          const sc = res.best[i].score;
          const d = top ? cmp(sc, top) : 1;
          if (d > 0) {
            top = sc;
            winners = [i];
          } else if (d === 0) winners.push(i);
        });
        share(res, winners, amount, s);
        paid += amount;
        lastWinners = winners;
        prev = L;
      });
      const rest = pot(s) - paid; // おりた人が多く出していた分
      if (rest > 0) share(res, lastWinners, rest, s);
      res.wins.forEach(function (w, i) {
        s.stacks[i] += w;
        if (w) s.log.push(s.names[i] + " が " + w + " もらった（" + res.hands[i] + "）");
      });
    }
    s.result = res;
    s.current = -1;
    const alive = s.stacks.filter((x) => x > 0).length;
    if (alive <= 1 || (s.maxHands && s.handNo >= s.maxHands)) {
      s.over = true;
      const top = Math.max.apply(null, s.stacks);
      const tops = s.stacks.map((x, i) => i).filter((i) => s.stacks[i] === top);
      s.winner = tops.length === 1 ? tops[0] : -1;
    }
  }

  function share(res, winners, amount, s) {
    if (!winners.length) return;
    const each = Math.floor(amount / winners.length);
    let extra = amount - each * winners.length;
    // あまりはディーラーの左どなりから
    const order = winners.slice().sort((a, b) => ((a - s.dealer + s.names.length) % s.names.length) - ((b - s.dealer + s.names.length) % s.names.length));
    order.forEach(function (i) {
      res.wins[i] += each + (extra > 0 ? 1 : 0);
      if (extra > 0) extra--;
    });
  }

  function apply(s, a, seat) {
    if (s.over) return "もう終わったよ";
    if (s.phase === "show") {
      if (a.type !== "next") return "次へボタンを押してね";
      newHand(s);
      return null;
    }
    if (seat !== s.current) return "今は " + s.names[s.current] + " の番だよ";
    const p = seat;
    const toCall = s.currentBet - s.bets[p];
    if (a.type === "fold") {
      s.folded[p] = true;
      s.said[p] = "フォールド";
      s.log.push(s.names[p] + "：フォールド");
    } else if (a.type === "call") {
      if (toCall <= 0) {
        s.said[p] = "チェック";
        s.log.push(s.names[p] + "：チェック");
      } else {
        const got = put(s, p, toCall);
        s.said[p] = s.stacks[p] === 0 ? "オールイン" : "コール";
        s.log.push(s.names[p] + "：コール " + got);
      }
    } else if (a.type === "raise") {
      const to = Math.floor(a.to);
      const maxTo = s.bets[p] + s.stacks[p];
      if (!(to > s.currentBet) || to > maxTo) return "その額は出せんよ";
      if (to - s.currentBet < s.minRaise && to !== maxTo) return "レイズは " + (s.currentBet + s.minRaise) + " 以上にしてね";
      s.minRaise = Math.max(s.minRaise, to - s.currentBet);
      put(s, p, to - s.bets[p]);
      s.currentBet = to;
      s.acted.fill(false);
      s.said[p] = s.stacks[p] === 0 ? "オールイン " + to : "レイズ " + to;
      s.log.push(s.names[p] + "：" + s.said[p]);
    } else return "その操作はできんよ";
    s.acted[p] = true;
    if (inHand(s).length > 1 && !roundDone(s)) {
      s.current = nextFrom(s, p, (j) => canBet(s, j) && (!s.acted[j] || s.bets[j] < s.currentBet));
      return null;
    }
    advance(s);
    return null;
  }

  function view(s, seat) {
    const show = s.phase === "show" && s.result && s.result.showdown;
    const r = s.result;
    return {
      names: s.names,
      seat: seat,
      stacks: s.stacks.slice(),
      bets: s.bets.slice(),
      said: s.said.slice(),
      folded: s.folded.slice(),
      out: s.out.slice(),
      dealer: s.dealer,
      sb: s.sb,
      bb: s.bb,
      hole: s.hole.map((h, i) => (i === seat || (show && !s.folded[i]) ? h.slice() : null)),
      board: s.board.slice(),
      newFrom: s.newFrom,
      dealAt: s.dealAt,
      pot: pot(s),
      currentBet: s.currentBet,
      minRaise: s.minRaise,
      current: s.current,
      phase: s.phase,
      street: s.street,
      handNo: s.handNo,
      maxHands: s.maxHands,
      result: r ? { showdown: r.showdown, wins: r.wins.slice(), hands: Object.assign({}, r.hands), best: Object.keys(r.best).reduce((o, k) => ((o[k] = r.best[k].cards.slice()), o), {}) } : null,
      log: s.log,
      over: s.over,
      winner: s.winner,
    };
  }

  // ---------- 画面 ----------

  function render(v, ctx) {
    const box = ctx.box;
    const me = v.seat;
    const myTurn = me >= 0 && me === v.current && v.phase === "bet" && !v.over;
    const fresh = v.dealAt === v.log.length;
    const winCards = new Set();
    if (v.result && v.result.showdown) {
      v.result.wins.forEach(function (w, i) {
        if (w && v.result.best[i]) v.result.best[i].forEach((c) => winCards.add(c));
      });
    }

    let text;
    if (v.over) text = v.winner >= 0 ? "🎉 " + v.names[v.winner] + " の勝ち！（チップ " + v.stacks[v.winner] + "）" : "引き分け！";
    else if (v.phase === "show") text = "第" + v.handNo + "ゲームの結果";
    else text = v.names[v.current] + " の番" + (myTurn ? "：どうする？" : "");
    box.appendChild(makeElement("p", "status", text));
    box.appendChild(makeElement("p", "tb-label", "第" + v.handNo + "ゲーム" + (v.maxHands ? " / " + v.maxHands : "") + "　ブラインド " + SB + "/" + BB));

    // みんなの席
    const seats = makeElement("div", "ph-seats");
    v.names.forEach(function (n, i) {
      const now = i === v.current && v.phase === "bet";
      const st = makeElement("div", "ph-seat" + (now ? " ph-now" : "") + (i === me ? " ph-me" : "") + (v.folded[i] ? " ph-folded" : "") + (v.result && v.result.wins[i] ? " ph-win" : ""));
      const head = makeElement("div", "ph-head");
      head.appendChild(makeElement("span", "ph-name", (now ? "▶ " : "") + n));
      if (i === v.dealer) head.appendChild(makeElement("span", "ph-btn", "D"));
      st.appendChild(head);
      st.appendChild(makeElement("div", "ph-stack", v.out[i] ? "もうチップなし" : "🪙 " + v.stacks[i]));
      if (!v.out[i]) {
        const cards = makeElement("div", "ph-cards");
        if (v.hole[i] && i !== me) v.hole[i].forEach((c) => cards.appendChild(Cards.el(c, { small: true, glow: winCards.has(c) })));
        else if (!v.folded[i] && i !== me) cards.appendChild(makeElement("span", "tb-mini")), cards.appendChild(makeElement("span", "tb-mini"));
        st.appendChild(cards);
      }
      const tag = v.result && v.result.wins[i] ? "+" + v.result.wins[i] + (v.result.hands[i] ? " " + v.result.hands[i] : "") : v.result && v.result.hands[i] ? v.result.hands[i] : v.said[i];
      if (tag) st.appendChild(makeElement("span", "ph-said", tag));
      if (v.bets[i] && v.phase === "bet") st.appendChild(makeElement("span", "ph-bet", "🪙" + v.bets[i]));
      seats.appendChild(st);
    });
    box.appendChild(seats);

    // テーブル
    const table = makeElement("div", "ph-table");
    table.appendChild(makeElement("p", "ph-pot", "ポット 🪙 " + v.pot));
    const board = makeElement("div", "ph-board");
    for (let k = 0; k < 5; k++) {
      const c = v.board[k];
      if (c) board.appendChild(Cards.el(c, { isNew: fresh && k >= v.newFrom, glow: winCards.has(c) }));
      else board.appendChild(Cards.el(null, { empty: true }));
    }
    table.appendChild(board);
    box.appendChild(table);

    // 自分の手札
    if (me >= 0 && v.hole[me] && v.hole[me].length) {
      const mine = makeElement("div", "ph-mine");
      mine.appendChild(makeElement("span", "tb-label", "あなたの手札"));
      const row = makeElement("div", "tc-row");
      v.hole[me].forEach((c) => row.appendChild(Cards.el(c, { glow: winCards.has(c), dim: v.folded[me] })));
      mine.appendChild(row);
      const b = best(v.hole[me].concat(v.board));
      if (v.board.length >= 3) mine.appendChild(makeElement("span", "ph-hand-name", "いまの役：" + handName(b.score)));
      else if (val(v.hole[me][0]) === val(v.hole[me][1])) mine.appendChild(makeElement("span", "ph-hand-name", "いまの役：ワンペア"));
      box.appendChild(mine);
    }

    // ボタン
    if (myTurn) {
      const toCall = v.currentBet - v.bets[me];
      const stack = v.stacks[me];
      const row = makeElement("div", "buttons ph-actions");
      const fold = makeElement("button", "small-button", "おりる");
      fold.addEventListener("click", () => ctx.act({ type: "fold" }));
      row.appendChild(fold);
      const call = makeElement("button", "big-button", toCall <= 0 ? "チェック" : toCall >= stack ? "オールイン（" + stack + "）" : "コール（" + toCall + "）");
      call.addEventListener("click", () => ctx.act({ type: "call" }));
      row.appendChild(call);
      const maxTo = v.bets[me] + stack;
      if (maxTo > v.currentBet) {
        const minTo = Math.min(maxTo, v.currentBet + v.minRaise);
        const potTo = v.currentBet + Math.max(v.minRaise, v.pot + toCall);
        const choices = [minTo, Math.min(maxTo, v.currentBet + Math.max(v.minRaise, Math.round((v.pot + toCall) / 2))), Math.min(maxTo, potTo), maxTo];
        Array.from(new Set(choices))
          .sort((a, b) => a - b)
          .forEach(function (to) {
            const label = to === maxTo ? "オールイン（" + to + "）" : (v.currentBet ? "レイズ " : "ベット ") + to;
            const b = makeElement("button", "big-button ph-raise", label);
            b.addEventListener("click", () => ctx.act({ type: "raise", to: to }));
            row.appendChild(b);
          });
      }
      box.appendChild(row);
      if (toCall > 0) box.appendChild(makeElement("p", "mode-note", "コール＝同じだけ出す。レイズの数字は「この回に出す合計」だよ"));
    }
    if (v.phase === "show" && !v.over) {
      const row = makeElement("div", "mode-select");
      const b = makeElement("button", "big-button", "次のゲームへ");
      b.addEventListener("click", () => ctx.act({ type: "next", as: v.dealer }));
      row.appendChild(b);
      box.appendChild(row);
    }
    box.appendChild(Table.logBox(v.log, 4));
  }

  // ---------- CPU ----------

  function preflopStrength(h) {
    const a = val(h[0]);
    const b = val(h[1]);
    const hi = Math.max(a, b);
    const lo = Math.min(a, b);
    let sc = (hi + lo) / 28; // 0.15〜1
    if (a === b) sc += 0.35 + a / 60;
    if (h[0][0] === h[1][0]) sc += 0.06;
    if (hi - lo === 1) sc += 0.04;
    return Math.min(1, sc);
  }

  // 何回かためしに最後まで配って、勝てそうな割合を出す
  function equity(s, p, trials) {
    const others = inHand(s).filter((i) => i !== p).length;
    const known = new Set(s.hole[p].concat(s.board));
    const rest = Cards.deck(0).filter((c) => !known.has(c));
    let win = 0;
    for (let t = 0; t < trials; t++) {
      const d = Cards.shuffle(rest.slice());
      const board = s.board.concat(d.splice(0, 5 - s.board.length));
      const mine = best(s.hole[p].concat(board)).score;
      let ok = 1;
      for (let o = 0; o < others && ok > 0; o++) {
        const sc = best([d.pop(), d.pop()].concat(board)).score;
        const c = cmp(mine, sc);
        if (c < 0) ok = 0;
        else if (c === 0) ok = 0.5;
      }
      win += ok;
    }
    return win / trials;
  }

  function cpuMove(s, seat) {
    if (s.phase === "show") return { type: "next" };
    const p = seat;
    const toCall = s.currentBet - s.bets[p];
    const stack = s.stacks[p];
    const others = inHand(s).length - 1;
    let eq;
    if (s.street === 0) eq = Math.pow(preflopStrength(s.hole[p]), Math.max(1, others * 0.6));
    else eq = equity(s, p, others > 2 ? 80 : 150);
    const potNow = pot(s);
    const odds = toCall / (potNow + toCall || 1);
    const r = Math.random();
    const maxTo = s.bets[p] + stack;
    const raiseTo = (k) => Math.min(maxTo, s.currentBet + Math.max(s.minRaise, Math.round(potNow * k)));
    if ((eq > 0.72 || (r < 0.06 && toCall === 0)) && maxTo > s.currentBet) {
      return { type: "raise", to: raiseTo(eq > 0.85 ? 1 : 0.5) };
    }
    if (toCall <= 0) return { type: "call" };
    if (eq > odds + 0.08 || (toCall <= BB && eq > 0.2)) return { type: "call" };
    return { type: "fold" };
  }

  TRUMP_GAMES.push({
    id: "holdem",
    name: "テキサスホールデム",
    players: "2〜6人",
    description: "手札2枚と場の5枚で役をつくるポーカー。チップをかけて、おりるか勝負するか！",
    min: 2,
    max: 6,
    hidden: true,
    cpu: true,
    cpuDelay: 900,
    options: [
      {
        key: "hands",
        label: "ゲーム数",
        choices: [
          { label: "10ゲーム", value: 10 },
          { label: "20ゲーム", value: 20 },
          { label: "1人になるまで", value: 0 },
        ],
      },
      {
        key: "chips",
        label: "最初のチップ",
        choices: [
          { label: "200", value: 200 },
          { label: "100", value: 100 },
          { label: "500", value: 500 },
        ],
      },
    ],
    rules:
      "<p>みんなに手札が2枚ずつ（自分だけ見える）。場には、みんなで使えるカードが順番に5枚まで開く。手札2枚と場の5枚、合わせて7枚のうち<b>いちばん強い5枚</b>の役で勝負するよ。</p>" +
      "<p>カードが開くたびに、順番に賭ける。<b>チェック</b>（何も出さずに回す）、<b>ベット・レイズ</b>（チップを上乗せ）、<b>コール</b>（前の人と同じだけ出す）、<b>おりる</b>（この回はあきらめる）。ディーラー（D）の次の2人は、最初に少しだけ出す決まり（5と10）。</p>" +
      "<p>最後まで残った人で手札を見せ合って、役がいちばん強い人がポットを全部もらう。ほかの人がみんなおりたら、見せずに勝ち。</p>" +
      "<p>役の強さ（弱い→強い）：役なし → ワンペア → ツーペア → スリーカード → ストレート（5つ連続）→ フラッシュ（5枚同じマーク）→ フルハウス（3枚＋2枚）→ フォーカード → ストレートフラッシュ。</p>" +
      "<p>決めたゲーム数が終わったとき、チップがいちばん多い人の勝ち。</p>",
    setup: setup,
    apply: apply,
    view: view,
    actors: (s) => (s.over || s.phase !== "bet" ? [] : [s.current]),
    isOver: (s) => s.over,
    publicPhase: (s) => s.phase === "show",
    render: render,
    cpuMove: cpuMove,
  });
})();
