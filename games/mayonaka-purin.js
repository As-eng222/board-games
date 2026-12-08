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

  function setup(names, first, opts) {
    const n = names.length;
    const dice = names.map(() => 1 + Math.floor(Math.random() * 6));
    const roles = names.map(() => "sleep");
    const thief = Math.floor(Math.random() * n);
    roles[thief] = "thief";
    if (opts.show && n >= 6) {
      const others = names.map((_, i) => i).filter((i) => i !== thief);
      roles[others[Math.floor(Math.random() * others.length)]] = "show";
    }
    // 5人以上: どろぼうと同じ時間に起きたおやすみさんは「おてつだい」になる
    if (n >= 5) {
      roles.forEach(function (r, i) {
        if (r === "sleep" && dice[i] === dice[thief]) roles[i] = "help";
      });
    }
    return {
      names: names,
      dice: dice,
      roles: roles,
      thief: thief,
      peek: names.map(() => null), // だれのサイコロをのぞいたか
      ok: names.map(() => false), // 夜の確認がすんだか
      votes: names.map(() => -1),
      phase: "night", // night / talk / vote / result
      log: [],
    };
  }

  function awakeWith(s, i) {
    return s.names.map((_, k) => k).filter((k) => k !== i && s.dice[k] === s.dice[i]);
  }

  // ひとりで起きたおやすみさん（とあやしがり）は、だれか1人のサイコロをのぞける
  function canPeek(s, i) {
    return s.roles[i] !== "thief" && s.roles[i] !== "help" && awakeWith(s, i).length === 0;
  }

  // 夜に見たこと（その人だけが知っていること）
  function notes(s, i) {
    const list = [];
    const d = s.dice[i];
    const td = s.dice[s.thief];
    const mates = awakeWith(s, i);
    list.push("あなたは " + d + " 時に目をさました。");
    if (mates.length) list.push("いっしょに起きていたのは " + mates.map((k) => s.names[k]).join("・") + "。");
    else list.push("起きていたのは、あなた1人だった。");
    if (i === s.thief) {
      list.push("あなたはプリンを食べた。😋");
      if (mates.length) list.push(mates.map((k) => s.names[k]).join("・") + " に見られた！" + (s.names.length >= 5 ? "（その人はあなたの味方「おてつだい」になった）" : ""));
    } else if (d === td) {
      list.push("👀 " + s.names[s.thief] + " がプリンを食べるのを見た！");
    } else if (d < td) {
      list.push("冷蔵庫を見たら、プリンはまだあった。");
    } else {
      list.push("冷蔵庫を見たら、プリンはもうなかった！");
    }
    if (s.peek[i] !== null) list.push("🔎 " + s.names[s.peek[i]] + " のサイコロをのぞいたら " + s.dice[s.peek[i]] + " だった。");
    return list;
  }

  function apply(s, a, seat) {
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
        die: s.dice[seat],
        notes: notes(s, seat),
        canPeek: canPeek(s, seat) && s.peek[seat] === null,
        ok: s.ok[seat],
        voted: s.votes[seat] >= 0,
      };
    }
    if (s.phase === "result") {
      v.dice = s.dice;
      v.roles = s.roles;
      v.votes = s.votes;
      v.thief = s.thief;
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
    card.appendChild(el("p", "purin-die", DICE[me.die] + " " + me.die));
    const ul = el("ul", "purin-notes");
    me.notes.forEach((t) => ul.appendChild(el("li", "", t)));
    card.appendChild(ul);
    return card;
  }

  function render(v, ctx) {
    const box = ctx.box;
    const me = v.me;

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
        ROLE[v.roles[i]].icon + " " + n + "（" + ROLE[v.roles[i]].name + "）" + DICE[v.dice[i]] + v.dice[i] + "時　票 " + r.count[i] + "　→ " + v.names[v.votes[i]] + " に投票";
      table.appendChild(line);
    });
    box.appendChild(table);
    // 夜のできごとを時間順に
    const night = el("ul", "purin-notes");
    for (let h = 1; h <= 6; h++) {
      const up = v.names.filter((_, i) => v.dice[i] === h);
      if (!up.length) continue;
      night.appendChild(el("li", "", h + "時: " + up.join("・") + " が起きた" + (v.dice[v.thief] === h ? "（ここでプリンが食べられた）" : "")));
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
          { label: "なし", value: false },
          { label: "あり", value: true },
        ],
      },
    ],
    rules:
      "<p>冷蔵庫のプリンが夜のあいだに1つなくなった！犯人（プリンどろぼう）は1人だけ。</p>" +
      "<p><b>夜</b>: みんなのサイコロ（1〜6）が自動でふられて、出た目の時間に目をさます。自分の画面で、役わりと夜に見たことを確認しよう。</p>" +
      "<ul><li>どろぼうは自分の時間にプリンを食べる。同じ時間に起きた人には見られる</li>" +
      "<li>どろぼうより前に起きた人は「プリンはまだあった」、後に起きた人は「もうなかった」とわかる</li>" +
      "<li>1人だけで起きた人は、だれか1人のサイコロの目をのぞける</li>" +
      "<li>5人以上のとき、どろぼうが食べるところを見た人は「おてつだい」になって、どろぼうの味方になる</li></ul>" +
      "<p><b>朝</b>: みんなで話し合う（うそもOK）。そのあと1人1票、どろぼうだと思う人に投票。</p>" +
      "<p><b>勝ち負け</b>: いちばん票が多い人（同じ数なら全員）の中にどろぼうがいたら、おやすみさんチームの勝ち。いなかったら、どろぼうとおてつだいの勝ち。<br>" +
      "「あやしがり」ありのときは、あやしがりがいちばん票を集めたら、あやしがりの1人勝ち。</p>" +
      "<p>おすすめはオンライン（それぞれのスマホで確認・投票できる）。この端末で交代するときは、夜に見たことを覚えておいてね。</p>",
    setup: setup,
    apply: apply,
    view: view,
    actors: function (s) {
      const all = s.names.map((_, i) => i);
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
