// games/mayonaka-purin.js - 真夜中のプリン（このアプリのオリジナルの名前とお話）
//
// 冷蔵庫のプリンが、夜のあいだに1つなくなった！犯人はこの中にいる。
// みんなこっそりサイコロをふって、出た目の時間（1時〜6時）に目をさます。
// 夜のあいだに見たことをもとに朝話し合って、どろぼうを当てる「正体かくし」のゲーム。
//
// 進め方は table.js にまかせる（この端末で交代 / オンライン）。ここにはルールだけ書く。
// 役わり:
//   thief … プリンどろぼう（1人）
//   sleep … おやすみさん（ふつうの人）
//   help  … おてつだい（5人以上のとき、どろぼうと同じ時間に起きた人。どろぼうの味方になる）
//   show  … あやしがり（6人以上で「あり」にしたとき1人。いちばん票を集めたら1人勝ち）

(function () {
  const DICE = ["", "⚀", "⚁", "⚂", "⚃", "⚄", "⚅"];
  const ROLE = {
    thief: { name: "プリンどろぼう", icon: "🍮", text: "自分の時間にプリンを食べる。朝はばれんようにごまかそう。" },
    sleep: { name: "おやすみさん", icon: "😴", text: "夜に見たことをヒントに、どろぼうを見つけよう。" },
    help: { name: "おてつだい", icon: "🤫", text: "どろぼうが食べるところを見て、味方になった。どろぼうを守ろう。" },
    show: { name: "あやしがり", icon: "🎭", text: "いちばん多く票を集めたら、あなた1人の勝ち。わざとあやしくふるまおう。" },
  };

  // おてつだいになれる人数のさいだい（元の遊びと同じ）
  const HELP_CAP = { 4: 0, 5: 1, 6: 1, 7: 2, 8: 2 };

  function setup(names, first, opts) {
    const n = names.length;
    // 4人のときはサイコロ2つ（2回起きる）、5人以上は1つ
    const dice = names.map(() => {
      const list = [1 + Math.floor(Math.random() * 6)];
      if (n === 4) list.push(1 + Math.floor(Math.random() * 6));
      return list;
    });
    const roles = names.map(() => "sleep");
    const thief = Math.floor(Math.random() * n);
    roles[thief] = "thief";
    // 6人以上は「あやしがり」が1人入る（元の遊びと同じ。オプションで外せる）
    if (opts.show !== false && n >= 6) {
      const others = names.map((_, i) => i).filter((i) => i !== thief);
      roles[others[Math.floor(Math.random() * others.length)]] = "show";
    }
    const s = {
      names: names,
      dice: dice,
      roles: roles,
      thief: thief,
      peek: names.map(() => null), // だれのサイコロをのぞいたか
      ok: names.map(() => false), // 夜の確認がすんだか
      votes: names.map(() => -1),
      phase: "night", // (pick) / night / talk / vote / result
      witnesses: [],
      log: [],
    };
    s.eatAt = hours(s, thief)[0]; // どろぼうは（2回起きるときは早いほうの時間に）食べる
    // どろぼうが食べるところを見たおやすみさん
    s.witnesses = names.map((_, i) => i).filter((i) => roles[i] === "sleep" && hours(s, i).indexOf(s.eatAt) >= 0);
    const cap = HELP_CAP[n] || 0;
    if (s.witnesses.length > cap && cap > 0) {
      s.phase = "pick"; // 見た人が多いときは、どろぼうが味方にする人を選ぶ
    } else if (cap > 0) {
      s.witnesses.forEach((i) => (s.roles[i] = "help"));
    }
    return s;
  }

  function hours(s, i) {
    return Array.from(new Set(s.dice[i])).sort((a, b) => a - b);
  }

  function awakeWith(s, i, h) {
    return s.names.map((_, k) => k).filter((k) => k !== i && hours(s, k).indexOf(h) >= 0);
  }

  // ひとりで起きたおやすみさん（とあやしがり）は、だれか1人のサイコロをのぞける（5人以上のとき）
  function canPeek(s, i) {
    if (s.names.length < 5) return false;
    return s.roles[i] !== "thief" && s.roles[i] !== "help" && awakeWith(s, i, s.dice[i][0]).length === 0;
  }

  // 夜に見たこと（その人だけが知っていること）
  function notes(s, i) {
    const list = [];
    const T = s.eatAt;
    const hs = hours(s, i);
    list.push("あなたは " + hs.join("時と") + "時に目をさました。");
    hs.forEach(function (d) {
      const mates = awakeWith(s, i, d);
      const pre = hs.length > 1 ? d + "時：" : "";
      if (mates.length) list.push(pre + "いっしょに起きていたのは " + mates.map((k) => s.names[k]).join("・") + "。");
      else list.push(pre + "起きていたのは、あなた1人だった。");
      if (i === s.thief) {
        if (d === T) {
          list.push(pre + "あなたはプリンを食べた。😋");
          const seen = mates.filter((k) => s.roles[k] !== "thief");
          if (seen.length) list.push(seen.map((k) => s.names[k]).join("・") + " に見られた！");
          const helpers = s.roles.map((r, k) => k).filter((k) => s.roles[k] === "help");
          if (helpers.length) list.push("🤫 味方の「おてつだい」は " + helpers.map((k) => s.names[k]).join("・") + "。");
        } else list.push(pre + "（もう食べたあと）");
      } else if (d === T) {
        list.push(pre + "👀 " + s.names[s.thief] + " がプリンを食べるのを見た！");
      } else if (d < T) {
        list.push(pre + "冷蔵庫を見たら、プリンはまだあった。");
      } else {
        list.push(pre + "冷蔵庫を見たら、プリンはもうなかった！");
      }
    });
    if (s.roles[i] === "help") list.push("あなたは どろぼうの味方「おてつだい」になった。");
    if (s.peek[i] !== null) list.push("🔎 " + s.names[s.peek[i]] + " のサイコロをのぞいたら " + s.dice[s.peek[i]].join("・") + " だった。");
    return list;
  }

  function apply(s, a, seat) {
    if (s.phase === "pick") {
      if (seat !== s.thief || a.type !== "follow") return "どろぼうが味方を選ぶのを待ってね";
      const cap = HELP_CAP[s.names.length] || 0;
      const list = Array.isArray(a.targets) ? Array.from(new Set(a.targets)) : [];
      if (!list.length || list.length > cap || list.some((t) => s.witnesses.indexOf(t) < 0)) return cap + "人まで選んでね";
      list.forEach((t) => (s.roles[t] = "help"));
      s.phase = "night";
      return null;
    }
    if (s.phase === "night") {
      if (a.type === "peek") {
        if (!canPeek(s, seat)) return "あなたはのぞけんよ";
        if (s.peek[seat] !== null) return "のぞけるのは1人だけだよ";
        if (a.target === seat || !(a.target >= 0 && a.target < s.names.length)) return "ほかの人を選んでね";
        s.peek[seat] = a.target;
        return null;
      }
      if (a.type === "ok") {
        if (canPeek(s, seat) && s.peek[seat] === null) return "先にだれか1人のサイコロをのぞいてね";
        s.ok[seat] = true;
        if (s.ok.every(Boolean)) s.phase = "talk";
        return null;
      }
      return "今は夜だよ";
    }
    if (s.phase === "talk") {
      if (a.type !== "toVote") return "今は話し合いの時間だよ";
      s.phase = "vote";
      return null;
    }
    if (s.phase === "vote") {
      if (a.type !== "vote") return "今は投票の時間だよ";
      if (s.votes[seat] >= 0) return "もう投票したよ";
      if (a.target === seat || !(a.target >= 0 && a.target < s.names.length)) return "自分以外のだれかを選んでね";
      s.votes[seat] = a.target;
      if (s.votes.every((v) => v >= 0)) s.phase = "result";
      return null;
    }
    return "もう終わったよ";
  }

  function result(s) {
    const count = s.names.map(() => 0);
    s.votes.forEach((v) => count[v]++);
    const max = Math.max.apply(null, count);
    const top = s.names.map((_, i) => i).filter((i) => count[i] === max);
    const show = s.roles.indexOf("show");
    let winner;
    if (show >= 0 && top.indexOf(show) >= 0) winner = "show";
    else if (top.indexOf(s.thief) >= 0) winner = "sleep";
    else winner = "thief";
    return { count: count, top: top, winner: winner };
  }

  function view(s, seat) {
    const v = {
      names: s.names,
      phase: s.phase,
      okCount: s.ok.filter(Boolean).length,
      voteCount: s.votes.filter((x) => x >= 0).length,
      me: null,
    };
    if (seat >= 0) {
      v.me = {
        seat: seat,
        role: s.roles[seat],
        die: s.dice[seat].slice(),
        notes: notes(s, seat),
        canPeek: canPeek(s, seat) && s.peek[seat] === null,
        ok: s.ok[seat],
        voted: s.votes[seat] >= 0,
      };
    }
    if (s.phase === "pick" && seat === s.thief) {
      v.pick = { witnesses: s.witnesses.slice(), cap: HELP_CAP[s.names.length] };
    }
    if (s.phase === "result") {
      v.dice = s.dice;
      v.roles = s.roles;
      v.votes = s.votes;
      v.thief = s.thief;
      v.eatAt = s.eatAt;
      v.result = result(s);
    }
    return v;
  }

  function el(tag, cls, text) {
    return makeElement(tag, cls, text);
  }

  function btn(cls, text, onClick) {
    const b = el("button", cls, text);
    b.addEventListener("click", onClick);
    return b;
  }

  function myCard(me) {
    const r = ROLE[me.role];
    const card = el("div", "purin-card purin-" + me.role);
    card.appendChild(el("p", "purin-role", r.icon + " " + r.name));
    card.appendChild(el("p", "purin-role-text", r.text));
    card.appendChild(el("p", "purin-die", me.die.map((d) => DICE[d] + " " + d).join("　")));
    const ul = el("ul", "purin-notes");
    me.notes.forEach((t) => ul.appendChild(el("li", "", t)));
    card.appendChild(ul);
    return card;
  }

  function render(v, ctx) {
    const box = ctx.box;
    const me = v.me;

    if (v.phase === "pick") {
      box.appendChild(el("p", "status", "🌙 夜"));
      if (v.pick) {
        const ui = ctx.ui;
        ui.follow = ui.follow || [];
        box.appendChild(el("p", "purin-talk", "🍮 プリンを食べるところを " + v.pick.witnesses.map((i) => v.names[i]).join("・") + " に見られた！味方の「おてつだい」にする人を " + v.pick.cap + " 人まで選んでね（選ばれんかった人は、あなたがどろぼうだと知っとるおやすみさんのまま）"));
        const row = el("div", "buttons");
        v.pick.witnesses.forEach(function (i) {
          const on = ui.follow.indexOf(i) >= 0;
          row.appendChild(
            btn("small-button" + (on ? " current" : ""), (on ? "✅ " : "") + v.names[i], function () {
              if (on) ui.follow = ui.follow.filter((x) => x !== i);
              else if (ui.follow.length < v.pick.cap) ui.follow.push(i);
              ctx.box.innerHTML = "";
              render(v, ctx);
            })
          );
        });
        box.appendChild(row);
        const go = btn("big-button", "この人を味方にする", function () {
          ctx.act({ type: "follow", targets: ui.follow.slice() });
        });
        go.disabled = ui.follow.length === 0;
        box.appendChild(el("div", "mode-select")).appendChild(go);
      } else {
        box.appendChild(el("p", "mode-note", "どろぼうが何かしとるみたい…ちょっと待ってね"));
      }
      return;
    }

    if (v.phase === "night") {
      box.appendChild(el("p", "status", "🌙 夜"));
      if (me && !me.ok) {
        box.appendChild(myCard(me));
        if (me.canPeek) {
          box.appendChild(el("p", "tb-label", "1人で起きたので、だれか1人のサイコロをのぞけるよ"));
          const row = el("div", "buttons");
          v.names.forEach(function (n, i) {
            if (i === me.seat) return;
            row.appendChild(
              btn("small-button", n, function () {
                ctx.act({ type: "peek", target: i });
              })
            );
          });
          box.appendChild(row);
        } else {
          box.appendChild(el("div", "mode-select")).appendChild(
            btn("big-button", "覚えた！", function () {
              ctx.act({ type: "ok" });
            })
          );
        }
      } else {
        if (me) box.appendChild(myCard(me));
        box.appendChild(el("p", "mode-note", "みんなが確認するのを待っとるよ（" + v.okCount + "/" + v.names.length + "）"));
      }
      return;
    }

    if (v.phase === "talk") {
      box.appendChild(el("p", "status", "☀️ 朝！プリンがなくなっとる！"));
      box.appendChild(
        el("p", "purin-talk", "みんなで話し合って、どろぼうをさがそう。何時に起きた？プリンはあった？だれを見た？（うそをついてもいいよ）")
      );
      if (me) box.appendChild(myCard(me));
      else box.appendChild(el("p", "mode-note", "自分の夜のことは覚えとる？"));
      if (me || ctx.local) {
        box.appendChild(el("div", "mode-select")).appendChild(
          btn("big-button", "話し合いおわり。投票へ", function () {
            ctx.act({ type: "toVote", as: me ? me.seat : 0 });
          })
        );
      }
      return;
    }

    if (v.phase === "vote") {
      box.appendChild(el("p", "status", "🗳️ 投票"));
      if (me && !me.voted) {
        box.appendChild(el("p", "tb-label", "どろぼうだと思う人は？"));
        const row = el("div", "mode-select");
        v.names.forEach(function (n, i) {
          if (i === me.seat) return;
          row.appendChild(
            btn("big-button", n, function () {
              ctx.act({ type: "vote", target: i });
            })
          );
        });
        box.appendChild(row);
      } else {
        box.appendChild(el("p", "mode-note", "みんなの投票を待っとるよ（" + v.voteCount + "/" + v.names.length + "）"));
      }
      return;
    }

    // 結果
    const r = v.result;
    const words = {
      sleep: "😴 おやすみさんチームの勝ち！",
      thief: "🍮 どろぼうチームの勝ち！",
      show: "🎭 あやしがりの " + v.names[v.roles.indexOf("show")] + " の1人勝ち！",
    };
    box.appendChild(el("p", "status", words[r.winner]));
    box.appendChild(el("p", "purin-talk", "どろぼうは " + v.names[v.thief] + " でした！"));
    const table = el("div", "purin-result");
    v.names.forEach(function (n, i) {
      const line = el("div", "purin-line" + (r.top.indexOf(i) >= 0 ? " tb-now" : ""));
      line.textContent =
        ROLE[v.roles[i]].icon + " " + n + "（" + ROLE[v.roles[i]].name + "）" + v.dice[i].map((d) => DICE[d] + d).join("・") + "時　票 " + r.count[i] + "　→ " + v.names[v.votes[i]] + " に投票";
      table.appendChild(line);
    });
    box.appendChild(table);
    // 夜のできごとを時間順に
    const night = el("ul", "purin-notes");
    for (let h = 1; h <= 6; h++) {
      const up = v.names.filter((_, i) => v.dice[i].indexOf(h) >= 0);
      if (!up.length) continue;
      night.appendChild(el("li", "", h + "時: " + up.join("・") + " が起きた" + (v.eatAt === h ? "（ここでプリンが食べられた）" : "")));
    }
    box.appendChild(el("p", "tb-label", "夜のできごと"));
    box.appendChild(night);
  }

  const def = {
    name: "真夜中のプリン",
    min: 4,
    max: 8,
    hidden: true,
    cpu: false,
    options: [
      {
        key: "show",
        label: "あやしがり（6人以上のとき）",
        choices: [
          { label: "あり", value: true },
          { label: "なし", value: false },
        ],
      },
    ],
    rules:
      "<p>冷蔵庫のプリンが夜のあいだに1つなくなった！犯人（プリンどろぼう）は1人だけ。</p>" +
      "<p><b>夜</b>: みんなのサイコロ（1〜6）が自動でふられて、出た目の時間に目をさます（<b>4人のときはサイコロ2つで、2回起きる</b>）。自分の画面で、役わりと夜に見たことを確認しよう。</p>" +
      "<ul><li>どろぼうは自分の時間にプリンを食べる（2回起きるときは早いほう）。同じ時間に起きた人には見られる</li>" +
      "<li>どろぼうより前に起きた人は「プリンはまだあった」、後に起きた人は「もうなかった」とわかる</li>" +
      "<li>5人以上のとき、1人だけで起きた人は、だれか1人のサイコロの目をのぞける</li>" +
      "<li>5人以上のとき、どろぼうが食べるところを見た人は「おてつだい」になって、どろぼうの味方になる（5〜6人は1人まで、7〜8人は2人まで。多いときはどろぼうが選ぶ）</li>" +
      "<li>6人以上のときは「あやしがり」が1人まじる。いちばん票を集めたら、あやしがりの1人勝ち</li></ul>" +
      "<p><b>朝</b>: みんなで話し合う（うそもOK）。そのあと1人1票、どろぼうだと思う人に投票。</p>" +
      "<p><b>勝ち負け</b>: いちばん票が多い人（同じ数なら全員）の中にどろぼうがいたら、おやすみさんチームの勝ち。いなかったら、どろぼうとおてつだいの勝ち。</p>" +
      "<p>おすすめはオンライン（それぞれのスマホで確認・投票できる）。この端末で交代するときは、夜に見たことを覚えておいてね。</p>",
    setup: setup,
    apply: apply,
    view: view,
    actors: function (s) {
      const all = s.names.map((_, i) => i);
      if (s.phase === "pick") return [s.thief];
      if (s.phase === "night") return all.filter((i) => !s.ok[i]);
      if (s.phase === "vote") return all.filter((i) => s.votes[i] < 0);
      return [];
    },
    isOver: function (s) {
      return s.phase === "result";
    },
    render: render,
    cpuMove: function () {
      return null;
    },
  };

  GAMES.push({
    id: "mayonaka-purin",
    name: "真夜中のプリン",
    players: "4〜8",
    kind: ["わいわい"], // 一覧の分類（盤・サイコロ・カード・パズル・わいわい）
    origin: "チーズどろぼう",
    description: "夜にプリンを食べたのはだれ？サイコロの時間に目をさまして、朝に犯人さがし。オンライン向き",
    howToPlay: "",
    online: true,
    start: function (area) {
      const token = {};
      area._purinToken = token;
      Table.start(area, def, function () {
        return area.dataset.game === "mayonaka-purin" && area._purinToken === token;
      });
    },
  });
})();
