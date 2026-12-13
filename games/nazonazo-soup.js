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

    // ---------- むずかしい問題（質問しないと分からない） ----------
    // points = 正解にいるポイント。出題者は、これが言えたら正解にしてね
    {
      level: "hard",
      title: "電話に出ないので安心",
      question: "おばあちゃんは、何度電話をかけても孫が出ないので、ほっとした。なぜ？",
      hints: ["孫にとって、今日は大事な日だった", "電話に出られない場所にいるほうが安心だった", "そこでは「電源を切ってください」と言われる"],
      answer: "孫はその日が受験の日だった。試験中は電話の電源を切る決まりなので、電話がつながらないのは、ちゃんと試験会場に着いて試験を受けているしるしだった。",
      points: ["受験（試験）の日", "電話がつながらない＝ちゃんと会場にいる"],
    },
    {
      level: "hard",
      title: "晴れの日に家の中で傘",
      question: "よく晴れた日、男の人は家の中で傘をひらいて、じっと立っていた。困っていることは何もない。なぜ？",
      hints: ["雨とは関係ない", "それは男の人の仕事", "その傘は、光をはね返すためのもの"],
      answer: "男の人は写真屋さんで、家の中のスタジオで写真をとっていた。傘は、雨よけではなく、ライトの光をはね返してやわらかくするための撮影用の傘だった。",
      points: ["写真をとる仕事", "傘はライトの光をはね返す道具"],
    },
    {
      level: "hard",
      title: "同じ服を5着",
      question: "女の子は、まったく同じ服を5着も買ってもらった。気に入ったから、ではない。なぜ？",
      hints: ["自分がふだん着るためではない", "服がよごれることが、はじめから分かっていた", "テレビに関係がある"],
      answer: "女の子はドラマに出る子役で、泥んこになる場面を何回もとり直すことになっていた。とり直すたびにきれいな同じ服に着がえる必要があった。",
      points: ["ドラマ（撮影）に出る", "よごれる場面をとり直すたびに着がえる"],
    },
    {
      level: "hard",
      title: "後ろ向きで歩く",
      question: "雪の日、男の子は家から公園まで、ずっと後ろ向きで歩いた。なぜ？",
      hints: ["遊んでいる最中だった", "雪の上には何かが残る", "その向きを見て、だまされる人がいる"],
      answer: "雪の中のかくれんぼをしていた。後ろ向きに歩くと、足あとが「公園から家へ帰った」ように見えるので、鬼に家のほうをさがさせて、自分は公園にかくれた。",
      points: ["かくれんぼ（鬼ごっこ）", "足あとの向きで、鬼をだます"],
    },
    {
      level: "hard",
      title: "カギをかけずに安心",
      question: "おばあさんは旅行に出かけるとき、わざと玄関のカギをかけなかった。そのほうが安心だった。なぜ？",
      hints: ["家の中には、世話がいるものがいた", "となりの人がかかわっている", "となりの人は、家のカギを持っていない"],
      answer: "飼っているネコのえさやりを、となりの人にたのんでいた。カギをわたしわすれたので、となりの人が入れるように、カギをあけておいた。",
      points: ["ペット（生き物）の世話", "となりの人が入れるように"],
    },
    {
      level: "hard",
      title: "わざとこがした",
      question: "料理の上手なお父さんが、ホットケーキをわざとまっ黒にこがした。なぜ？",
      hints: ["お父さんが、こげたのを食べたかったわけではない", "家族のだれかが落ちこんでいた", "同じにしたかった"],
      answer: "はじめてホットケーキを作った娘が、こがしてしまって落ちこんでいた。お父さんは自分のもこがして、「こげたのもおいしいね」と2人で同じのを食べた。",
      points: ["子どもがこがして落ちこんでいた", "同じにして元気づけるため"],
    },
    {
      level: "hard",
      title: "さかさまのほうき",
      question: "お客さんが来ているあいだ、お母さんは台所でほうきをさかさまに立てておいた。そうじはしていない。なぜ？",
      hints: ["昔からある、おまじない", "お客さんに関係がある", "お客さんがなかなか帰らない"],
      answer: "長くいるお客さんに早く帰ってほしいときの、昔からの「ほうきをさかさまに立てる」おまじないをしていた。",
      points: ["おまじない", "お客さんに早く帰ってほしい"],
    },
    {
      level: "hard",
      title: "同じ本を2冊",
      question: "男の人は、同じ本を2冊買って、1冊はすぐにページを切りはなしてしまった。なぜ？",
      hints: ["読むためではない", "かべに関係がある", "紙には表と裏がある"],
      answer: "本の中の大きな地図を、かべにはりたかった。1冊だと紙の裏側のページがはれないので、2冊買って表側と裏側の両方のページを切りとってならべた。",
      points: ["かべにはる（地図や絵）", "裏のページもはるために2冊"],
    },
    {
      level: "hard",
      title: "新しい消しゴムを半分",
      question: "テストの日の朝、男の子は買ったばかりの消しゴムをカッターで半分に切った。なぜ？",
      hints: ["自分が使いやすくするためではない", "教室のだれかが困っていた", "半分は自分のものではなくなった"],
      answer: "となりの席の子が消しゴムをわすれて困っていたので、半分に切って分けてあげた。",
      points: ["だれかが消しゴムをわすれた", "半分あげた"],
    },
    {
      level: "hard",
      title: "水族館で床ばかり",
      question: "男の人は水族館で、水そうではなく、ずっと床ばかり見ていた。それでも魚をたくさん見られて大満足だった。なぜ？",
      hints: ["魚を見ていなかったわけではない", "見る向きがちがう", "足の下"],
      answer: "その水族館には、床がガラスになっていて、下の水そうを上から見られる通路があった。男の人は足の下を泳ぐエイや魚を見ていた。",
      points: ["床がガラス", "足の下の水そうを見ていた"],
    },
    {
      level: "hard",
      title: "白い紙だけの手紙",
      question: "女の子は毎月、何も書いていない白い紙だけの手紙を、おじいちゃんに送っている。おじいちゃんはそれを楽しみにしている。なぜ？",
      hints: ["本当は何か書いてある", "そのままでは見えない", "火（あたため）を使うと…"],
      answer: "レモン汁で書いた「あぶり出し」の手紙だった。おじいちゃんがあたためると字がうかび上がる、2人だけのひみつの遊びだった。",
      points: ["見えない字（あぶり出し）", "あたためると読める"],
    },
    {
      level: "hard",
      title: "入場券を買って帰る",
      question: "男の人は動物園の入場券を買ったのに、中に入らずに帰った。とても満足していた。なぜ？",
      hints: ["動物を見に来たのではない", "ほしかったのは入場券そのもの", "その日だけのもの"],
      answer: "その日は動物園の記念日で、その日だけの特別なデザインの入場券が売られていた。男の人は入場券を集めていて、券を手に入れるのが目的だった。",
      points: ["入場券がほしかった（集めている）", "その日だけの特別な券"],
    },
  ];

  // level がない問題は「やさしい」
  PUZZLES.forEach(function (p) {
    if (!p.level) p.level = "easy";
  });
  const LEVELS = [
    ["hard", "むずかしい"],
    ["easy", "やさしい"],
    ["all", "ぜんぶ"],
  ];

  let area;
  let level = loadLevel();
  let list; // 今の むずかしさの問題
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

  function loadLevel() {
    try {
      return localStorage.getItem("bg-soup-level") || "hard";
    } catch (e) {
      return "hard";
    }
  }

  function chooseLevel(l) {
    level = l;
    try {
      localStorage.setItem("bg-soup-level", l);
    } catch (e) {
      /* 保存できなくても遊べる */
    }
    list = PUZZLES.filter((p) => level === "all" || p.level === level);
    order = shuffle(list.map(function (_, i) { return i; }));
    index = 0;
    newRound();
  }

  function newRound() {
    s = { yes: 0, no: 0, other: 0, hints: 0, showAnswer: false, solved: false };
  }

  function render() {
    area.innerHTML = "";
    const lv = makeElement("div", "buttons");
    LEVELS.forEach(function (x) {
      const b = makeElement("button", "small-button" + (level === x[0] ? " current" : ""), x[1]);
      b.addEventListener("click", function () {
        chooseLevel(x[0]);
        render();
      });
      lv.appendChild(b);
    });
    area.appendChild(lv);
    const p = list[order[index]];
    area.appendChild(makeElement("p", "mode-note", "第 " + (index + 1) + " 問 / " + list.length + " 問　「" + p.title + "」" + (p.level === "hard" ? "（むずかしい）" : "")));

    const card = makeElement("div", "soup-card");
    card.appendChild(makeElement("p", "soup-question", p.question));
    for (let i = 0; i < s.hints; i++) {
      card.appendChild(makeElement("p", "soup-hint", "ヒント" + (i + 1) + ": " + p.hints[i]));
    }
    if (s.showAnswer) {
      card.appendChild(makeElement("p", "soup-answer", "答え: " + p.answer));
      if (p.points) card.appendChild(makeElement("p", "soup-points", "正解にするポイント: " + p.points.join(" ／ ")));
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
      index = (index + 1) % list.length;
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
      chooseLevel(level);
      render();
    },
  });
})();
