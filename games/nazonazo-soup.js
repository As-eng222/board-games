// games/nazonazo-soup.js - なぞなぞスープ（仮の名前）
//
// 出題者が1人、ほかのみんなは解く人。
// 問題文だけでは「なんで？」と思う話を、解く人が「はい・いいえ」で答えられる質問をして、本当の理由を当てる。
// 出題者は、アプリの「答え」をこっそり見て、質問に「はい / いいえ / 関係ない」で答える。
// 問題は全部このアプリのオリジナル。

(function () {
  // 問題を足すときは、この形で1つ足すだけ
  const PUZZLES = [
    {
      title: "0点でほめられた",
      question: "たかしくんはテストで0点だったのに、先生にとてもほめられた。なぜ？",
      hints: ["ふつうのテストではない", "点数が少ないほどよい"],
      answer: "それは「わすれもの点数」のテストで、わすれものが1つもなかったから0点だった。",
    },
    {
      title: "だれもいない部屋",
      question: "ゆみさんは毎朝おなじ時間に、だれもいない部屋に向かって「おはよう」と言う。なぜ？",
      hints: ["部屋には人はいないが、何かはいる", "それはしゃべることができる"],
      answer: "部屋で飼っているインコに「おはよう」を覚えさせているところだった。",
    },
    {
      title: "冷凍庫の雪だるま",
      question: "女の子は、せっかく作った雪だるまを急いで冷凍庫に入れた。なぜ？",
      hints: ["雪だるまを見せたい人がいる", "その人に会えるのはずっと先"],
      answer: "雪のふらない町に住むいとこが夏休みに遊びに来るので、そのときまで残しておきたかった。",
    },
    {
      title: "1点も取れずに勝ち",
      question: "サッカーの試合で、Aチームは試合中に1点も取れなかったのに、勝った。なぜ？",
      hints: ["相手も点を取れなかった", "試合のあとに何かがあった"],
      answer: "0対0で引き分けて、PK戦で勝った。",
    },
    {
      title: "店の前のパン",
      question: "パン屋さんは毎朝、焼きたてのパンを1つだけ店の前に置いていく。売り物ではない。なぜ？",
      hints: ["決まった人のため", "その人は朝とても早く来る"],
      answer: "毎朝いちばんに通る新聞配達の人へのお礼だった。",
    },
    {
      title: "逆さまの切手",
      question: "男の人は手紙を書いたあと、わざと切手を逆さまに貼った。まちがいではない。なぜ？",
      hints: ["受け取る人だけに伝わる", "家族で決めていたこと"],
      answer: "家族とのあいだで「切手が逆さまなら『会いたい』の合図」と決めていた。",
    },
    {
      title: "急に字の練習",
      question: "妹が生まれたその日に、お兄ちゃんは急に字の練習をはじめた。なぜ？",
      hints: ["書きたいものが決まっている", "それは妹に関係がある"],
      answer: "妹の名前を自分で書いて、病室のベッドに貼ってあげたかった。",
    },
    {
      title: "大みそかのジャンプ",
      question: "ある家では毎年、大みそかの夜になると家族全員がいっせいにジャンプする。なぜ？",
      hints: ["時間が大事", "あとで言いたいことがある"],
      answer: "年が変わるしゅんかんにジャンプして「年をこすとき地面にいなかった」と言うのが、その家の楽しみだった。",
    },
    {
      title: "窓の外のケーキ",
      question: "冬のある日、お母さんは買ってきたケーキを冷蔵庫ではなく、窓の外に出した。なぜ？",
      hints: ["冷蔵庫は使えなかった", "家の中では、ほかにも使えないものがあった"],
      answer: "停電していて冷蔵庫が止まっていた。外のほうが寒くて、ケーキを冷やしておけた。",
    },
    {
      title: "時計を2つ",
      question: "おじいさんは、同じ部屋に時計を2つ置いて、片方をいつも5分すすめている。なぜ？",
      hints: ["2つの時計を見る人はちがう", "あわてんぼうの人がいる"],
      answer: "いつも遅刻しそうになる孫が見る時計だけ5分すすめて、早めに家を出られるようにしていた。",
    },
    {
      title: "空っぽのお弁当箱",
      question: "お父さんは、空っぽのお弁当箱を見て、とてもよろこんだ。なぜ？",
      hints: ["お弁当を作ったのはお父さん", "はじめてのことだった"],
      answer: "好ききらいの多い娘のために作ったお弁当を、はじめて全部食べてくれたから。",
    },
    {
      title: "かさを持たずに出かける",
      question: "天気予報は「一日中雨」なのに、さきちゃんは傘を持たずに出かけて、ちっともぬれなかった。なぜ？",
      hints: ["出かけた先が大事", "外を歩いたのはほんの少し"],
      answer: "家のとなりの駅から地下鉄に乗って、地下でつながった水族館に行ったから。",
    },
  ];

  let area;
  let order; // 出す順番（シャッフル）
  let index;
  let s; // 今の問題の状態

  function shuffle(list) {
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  }

  function newRound() {
    s = { yes: 0, no: 0, other: 0, hints: 0, showAnswer: false, solved: false };
  }

  function render() {
    area.innerHTML = "";
    const p = PUZZLES[order[index]];
    area.appendChild(makeElement("p", "mode-note", "第 " + (index + 1) + " 問 / " + PUZZLES.length + " 問　「" + p.title + "」"));

    const card = makeElement("div", "soup-card");
    card.appendChild(makeElement("p", "soup-question", p.question));
    for (let i = 0; i < s.hints; i++) {
      card.appendChild(makeElement("p", "soup-hint", "ヒント" + (i + 1) + ": " + p.hints[i]));
    }
    if (s.showAnswer) {
      card.appendChild(makeElement("p", "soup-answer", "答え: " + p.answer));
    }
    area.appendChild(card);

    // 出題者が使う「はい・いいえ」のカウンター
    const counter = makeElement("div", "buttons");
    const items = [
      ["yes", "はい"],
      ["no", "いいえ"],
      ["other", "関係ない"],
    ];
    for (const [k, label] of items) {
      const b = makeElement("button", "big-button soup-" + k, label + " " + s[k]);
      b.addEventListener("click", function () {
        s[k]++;
        render();
      });
      counter.appendChild(b);
    }
    area.appendChild(counter);
    area.appendChild(makeElement("p", "mode-note", "質問の数: " + (s.yes + s.no + s.other) + "（出題者は答えたらボタンを押してね）"));

    const tools = makeElement("div", "buttons");
    if (s.hints < p.hints.length) {
      const hint = makeElement("button", "small-button", "ヒントを出す");
      hint.addEventListener("click", function () {
        s.hints++;
        render();
      });
      tools.appendChild(hint);
    }
    const ans = makeElement("button", "small-button", s.showAnswer ? "答えをかくす" : "答えを見る（出題者）");
    ans.addEventListener("click", function () {
      const flip = function () {
        s.showAnswer = !s.showAnswer;
        render();
      };
      if (s.showAnswer) flip();
      else askConfirm("出題者だけ見てね。\n答えを出す？", flip, "答えを見る");
    });
    tools.appendChild(ans);
    const next = makeElement("button", "small-button", "次の問題");
    next.addEventListener("click", function () {
      index = (index + 1) % PUZZLES.length;
      newRound();
      render();
    });
    tools.appendChild(next);
    area.appendChild(tools);

    const rules = makeElement("details", "how-to-play");
    rules.appendChild(makeElement("summary", "", "遊び方"));
    const body = makeElement("div");
    body.innerHTML =
      "<ol><li>出題者を1人決める。出題者は「答えを見る」でこっそり答えを読む（ほかの人は見ない）</li>" +
      "<li>問題文をみんなで読む</li>" +
      "<li>解く人は「はい / いいえ」で答えられる質問をする（例:「その部屋には動物がいますか？」）</li>" +
      "<li>出題者は「はい / いいえ / 関係ない」で答えて、ボタンを押して数える</li>" +
      "<li>本当の理由が分かったら正解！ 困ったら「ヒントを出す」</li></ol>";
    rules.appendChild(body);
    area.appendChild(rules);
  }

  GAMES.push({
    id: "nazonazo-soup",
    name: "なぞなぞスープ",
    players: "3〜",
    kind: ["わいわい"], // 一覧の分類（盤・サイコロ・カード・パズル・わいわい）
    origin: "ウミガメのスープ",
    description: "ふしぎな話の理由を「はい・いいえ」の質問だけで当てる会話ゲーム",
    howToPlay: "",
    start: function (gameArea) {
      area = gameArea;
      order = shuffle(PUZZLES.map(function (_, i) { return i; }));
      index = 0;
      newRound();
      render();
    },
  });
})();
