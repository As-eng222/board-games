// games/hanabin-jiken.js - ねこの花びん事件（このアプリのオリジナルの名前とお話）
//
// 花びんが割れた！犯人は、まん中にならんだ3びきの「あやしいねこ」のどれか。
// ねこには番号（2〜8）がついていて、ふつうは番号がいちばん大きい（いちばんやんちゃな）ねこが犯人。
// でも 5 番の「さかさねこ」がまじっていたら反対で、番号がいちばん小さいねこが犯人になる。
// 白ねこ（番号なし）はアリバイがあるので、ぜったい犯人じゃない。
//
// みんなは3びきのうち2ひきだけこっそり見て、犯人だと思うねこの下に「肉球スタンプ」を置く。
// スタンプは上に重ねていける。まちがったねこの下のスタンプは、いちばん上に置いた人が全部引き取る。
// スタンプが 0 こ か 8 こ以上になった人の負け。
//
// 進め方は table.js にまかせる（この端末で交代 / オンライン / CPU）。ここにはルールだけ書く。

(function () {
  const LENGTHS = {
    normal: { start: 5, lose: 8 }, // 元の遊びのルール
    short: { start: 3, lose: 5 },
  };
  const COLORS = ["#e8505b", "#3b82f6", "#22a55a", "#f2a516"];
  const PAIRS = [
    [0, 1],
    [0, 2],
    [1, 2],
  ];
  const PLACE = ["左", "真ん中", "右"];

  function shuffle(list) {
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  }

  function allCats(n) {
    // 0 = 白ねこ（番号なし）。3人のときは 2 番を使わない
    return n === 3 ? [0, 3, 4, 5, 6, 7, 8] : [0, 2, 3, 4, 5, 6, 7, 8];
  }

  function catName(x) {
    if (x === 0) return "白ねこ";
    if (x === 5) return "5番 さかさねこ";
    return x + "番ねこ";
  }

  // 3びきの番号から、犯人が何番目かを返す
  function culpritOf(cats) {
    const idx = [0, 1, 2].filter((i) => cats[i] !== 0);
    const flip = cats.indexOf(5) >= 0;
    return idx.reduce((a, b) => ((flip ? cats[b] < cats[a] : cats[b] > cats[a]) ? b : a));
  }

  function setup(names, first, opts) {
    const len = LENGTHS[opts.length] || LENGTHS.normal;
    const s = {
      names: names,
      loseAt: len.lose,
      tokens: names.map(() => len.start),
      starter: first,
      roundNo: 0,
      log: [],
      over: false,
      losers: [],
    };
    deal(s);
    return s;
  }

  function deal(s) {
    const n = s.names.length;
    const cats = shuffle(allCats(n).slice());
    s.roundNo++;
    s.seen = cats.slice(0, n); // 最初に見たねこ
    s.held = s.names.map((_, i) => s.seen[(i - 1 + n) % n]); // 右どなりに回して、今持っているねこ
    s.suspects = cats.slice(n, n + 3);
    s.away = cats[n + 3]; // おるすばんのねこ（だれも見られない）
    s.stacks = [[], [], []];
    s.peeked = s.names.map(() => null);
    s.current = s.starter;
    s.placed = 0;
    s.phase = "turn";
    s.result = null;
  }

  function apply(s, a, seat) {
    if (s.over) return "もう終わったよ";
    if (s.phase === "reveal") {
      if (a.type !== "next") return "次へボタンを押してね";
      s.starter = (s.starter + 1) % s.names.length;
      deal(s);
      return null;
    }
    if (seat !== s.current) return "今は " + s.names[s.current] + " の番だよ";
    if (a.type === "peek") {
      if (s.peeked[seat]) return "もう見たよ";
      const pair = PAIRS[a.pair];
      if (!pair) return "見る2ひきを選んでね";
      s.peeked[seat] = pair;
      return null;
    }
    if (a.type === "place") {
      if (!s.peeked[seat]) return "先に2ひき見てね";
      if (!(a.target >= 0 && a.target < 3)) return "ねこを選んでね";
      if (s.tokens[seat] < 1) return "スタンプがないよ";
      s.tokens[seat]--;
      s.stacks[a.target].push(seat);
      s.log.push(s.names[seat] + " は " + PLACE[a.target] + " のねこにスタンプ");
      s.placed++;
      if (s.placed < s.names.length) s.current = (s.current + 1) % s.names.length;
      else reveal(s);
      return null;
    }
    return "その操作はできんよ";
  }

  function reveal(s) {
    const c = culpritOf(s.suspects);
    const moves = [];
    s.stacks.forEach(function (stack, k) {
      if (!stack.length) return;
      if (k === c) {
        stack.forEach((p) => s.tokens[p]++); // 当たり: 自分のスタンプがもどる
      } else {
        const top = stack[stack.length - 1];
        s.tokens[top] += stack.length; // はずれ: いちばん上の人が全部引き取る
        moves.push({ top: top, count: stack.length, at: k });
      }
    });
    s.phase = "reveal";
    s.result = { culprit: c, moves: moves };
    s.log.push("犯人は " + PLACE[c] + " の " + catName(s.suspects[c]) + "！");
    moves.forEach((m) => s.log.push(s.names[m.top] + " がはずれのスタンプ " + m.count + " こを引き取った"));
    s.losers = s.names.map((_, i) => i).filter((i) => s.tokens[i] <= 0 || s.tokens[i] >= s.loseAt);
    if (s.losers.length) s.over = true;
  }

  function view(s, seat) {
    const v = {
      names: s.names,
      tokens: s.tokens.slice(),
      loseAt: s.loseAt,
      stacks: s.stacks.map((x) => x.slice()),
      current: s.current,
      phase: s.phase,
      roundNo: s.roundNo,
      log: s.log,
      over: s.over,
      losers: s.losers.slice(),
      me: null,
    };
    if (seat >= 0) {
      const p = s.peeked[seat];
      v.me = {
        seat: seat,
        seen: s.seen[seat],
        held: s.held[seat],
        from: s.names[(seat - 1 + s.names.length) % s.names.length],
        to: s.names[(seat + 1) % s.names.length],
        peeked: p ? p.map((k) => ({ at: k, cat: s.suspects[k] })) : null,
        hasPeeked: !!s.peeked[seat],
      };
    }
    if (s.phase === "reveal") {
      v.suspects = s.suspects.slice();
      v.away = s.away;
      v.result = s.result;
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

  function catEl(x, extra) {
    const c = el("div", "hb-cat" + (x === 0 ? " hb-white" : "") + (x === 5 ? " hb-flip" : "") + (extra ? " " + extra : ""));
    c.appendChild(el("span", "hb-face", x === 5 ? "🙃" : "🐱"));
    c.appendChild(el("span", "hb-num", x === 0 ? "白" : String(x)));
    return c;
  }

  function hiddenCat() {
    const c = el("div", "hb-cat hb-hidden");
    c.appendChild(el("span", "hb-face", "❔"));
    return c;
  }

  function stamp(p) {
    const d = el("span", "hb-stamp", "🐾");
    d.style.background = COLORS[p];
    return d;
  }

  function render(v, ctx) {
    const box = ctx.box;
    const me = v.me;

    let text;
    if (v.over) {
      text = "😿 " + v.losers.map((i) => v.names[i]).join("・") + " の負け！";
    } else if (v.phase === "reveal") {
      text = "🔍 犯人がわかった！";
    } else if (me && me.seat === v.current) {
      text = me.hasPeeked ? "犯人だと思うねこにスタンプ" : "どの2ひきを見る？";
    } else {
      text = v.names[v.current] + " の番";
    }
    box.appendChild(el("p", "status", text));

    // スタンプの数
    const score = el("div", "hb-tokens");
    v.names.forEach(function (n, i) {
      const t = el("span", "hb-token" + (i === v.current && v.phase === "turn" ? " tb-now" : ""));
      t.appendChild(stamp(i));
      t.appendChild(document.createTextNode(" " + n + " " + v.tokens[i]));
      score.appendChild(t);
    });
    box.appendChild(score);
    box.appendChild(el("p", "tb-label", "スタンプが 0 こ か " + v.loseAt + " こ以上になったら負け"));

    // 3びきのあやしいねこ
    const row = el("div", "hb-suspects");
    for (let k = 0; k < 3; k++) {
      const col = el("div", "hb-col");
      let cat;
      if (v.suspects) cat = catEl(v.suspects[k], k === v.result.culprit ? "hb-guilty" : "");
      else {
        const known = me && me.peeked && me.peeked.find((p) => p.at === k);
        cat = known ? catEl(known.cat, "hb-peek") : hiddenCat();
      }
      col.appendChild(cat);
      col.appendChild(el("span", "tb-label", PLACE[k]));
      const st = el("div", "hb-stack");
      v.stacks[k].forEach((p) => st.appendChild(stamp(p)));
      col.appendChild(st);
      if (me && me.seat === v.current && me.hasPeeked && v.phase === "turn" && !v.over) {
        col.appendChild(btn("small-button", "ここに置く", () => ctx.act({ type: "place", target: k })));
      }
      row.appendChild(col);
    }
    box.appendChild(row);

    if (v.phase === "reveal") {
      box.appendChild(el("p", "mode-note", "おるすばんしてたのは " + catName(v.away) + "。" + (v.suspects.indexOf(5) >= 0 ? "さかさねこがいたので、いちばん小さい番号が犯人！" : "いちばん大きい番号が犯人！")));
    }

    // 自分のメモ
    if (me) {
      const memo = el("div", "hb-memo");
      memo.appendChild(el("p", "tb-label", "あなたが知っとること（ほかの人には見せんでね）"));
      const cats = el("div", "hb-row");
      const a = el("div", "hb-col");
      a.appendChild(catEl(me.seen, "hb-small"));
      a.appendChild(el("span", "tb-label", "最初に見て " + me.to + " に回した"));
      const b = el("div", "hb-col");
      b.appendChild(catEl(me.held, "hb-small"));
      b.appendChild(el("span", "tb-label", me.from + " から来た"));
      cats.appendChild(a);
      cats.appendChild(b);
      memo.appendChild(cats);
      memo.appendChild(el("p", "mode-note", "この2ひきは、あやしいねこの中にはおらんよ"));
      box.appendChild(memo);
    }

    // のぞくボタン
    if (me && me.seat === v.current && !me.hasPeeked && v.phase === "turn" && !v.over) {
      const pick = el("div", "buttons");
      PAIRS.forEach(function (pair, i) {
        pick.appendChild(btn("big-button", PLACE[pair[0]] + "と" + PLACE[pair[1]] + "を見る", () => ctx.act({ type: "peek", pair: i })));
      });
      box.appendChild(pick);
    }

    if (!v.over && v.phase === "reveal") {
      box.appendChild(el("div", "mode-select")).appendChild(
        btn("big-button", "次の事件へ", function () {
          ctx.act({ type: "next", as: v.current });
        })
      );
    }
    if (v.phase === "turn" && !v.over) {
      box.appendChild(el("p", "mode-note", "見たことは、ほんとのことを言ってもうそを言ってもいいよ"));
    }
    box.appendChild(Table.logBox(v.log, 3));
  }

  // ---------- CPU ----------

  function cpuMove(s, seat) {
    if (s.phase === "reveal") return { type: "next" };
    if (!s.peeked[seat]) return { type: "peek", pair: Math.floor(Math.random() * 3) };
    // 見たねこから、のこりの1ぴきの可能性を全部ためして、犯人になりやすいねこを選ぶ
    const pair = s.peeked[seat];
    const unknown = [0, 1, 2].find((k) => pair.indexOf(k) < 0);
    const known = [s.seen[seat], s.held[seat], s.suspects[pair[0]], s.suspects[pair[1]]];
    const pool = allCats(s.names.length).filter((x) => known.indexOf(x) < 0);
    const score = [0, 0, 0];
    pool.forEach(function (x) {
      const cats = s.suspects.slice();
      cats[unknown] = x;
      score[culpritOf(cats)]++;
    });
    // ほかの人のスタンプも少しだけ参考にする
    for (let k = 0; k < 3; k++) score[k] += s.stacks[k].length * 0.3 + Math.random() * 0.5;
    let best = 0;
    for (let k = 1; k < 3; k++) if (score[k] > score[best]) best = k;
    return { type: "place", target: best };
  }

  const def = {
    name: "ねこの花びん事件",
    min: 3,
    max: 4,
    hidden: true,
    cpu: true,
    options: [
      {
        key: "length",
        label: "長さ",
        choices: [
          { label: "ふつう（5こから・8こで負け）", value: "normal" },
          { label: "みじかめ（3こから・5こで負け）", value: "short" },
        ],
      },
    ],
    rules:
      "<p>花びんが割れた！犯人は、まん中の3びきの「あやしいねこ」のどれか。</p>" +
      "<p><b>犯人の決まり</b>: ねこには番号（2〜8）がある。ふつうは<b>番号がいちばん大きいねこ</b>が犯人。でも <b>5番の「さかさねこ」🙃</b> がまじっていたら反対で、<b>いちばん小さい番号</b>のねこが犯人。白ねこはぜったい犯人じゃない。</p>" +
      "<p><b>はじめに</b>: みんな1ぴきずつねこを見て、右どなりの人に回す（自動）。だから自分は2ひきのねこを知っとる。その2ひきは、あやしいねこではない。のこりの1ぴきは「おるすばん」で、だれも見られない。（3人のときは 2番ねこを使わない）</p>" +
      "<p><b>自分の番</b>: あやしいねこ3びきのうち2ひきをこっそり見て、犯人だと思うねこの下に肉球スタンプを1こ置く。前の人のスタンプの上に重ねてもいい。見たことを話すのは自由（うそもOK）。</p>" +
      "<p><b>答え合わせ</b>: 全員置いたら犯人を発表。当たったスタンプは持ち主にもどる。はずれたねこの下のスタンプは、<b>いちばん上に置いた人が全部引き取る</b>。</p>" +
      "<p>スタンプは1人 5 こから。<b>0 こ か 8 こ以上</b>になった人の負け（みじかめは 3 こから・5 こ以上で負け）。</p>",
    setup: setup,
    apply: apply,
    view: view,
    actors: function (s) {
      if (s.over || s.phase === "reveal") return [];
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
    id: "hanabin-jiken",
    name: "ねこの花びん事件",
    players: "3〜4",
    kind: ["わいわい"], // 一覧の分類（盤・サイコロ・カード・パズル・わいわい）
    origin: "藪の中",
    description: "花びんを割ったのはどのねこ？2ひきだけのぞいて推理。スタンプの重ね方がかけひき",
    howToPlay: "",
    online: true,
    start: function (area) {
      const token = {};
      area._hbToken = token;
      Table.start(area, def, function () {
        return area.dataset.game === "hanabin-jiken" && area._hbToken === token;
      });
    },
  });
})();
