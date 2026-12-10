// games/trump.js - トランプ（いろんな遊びをまとめた入口）
//
// 一覧には「トランプ」1つだけを出して、中で遊びを選ぶ。
// それぞれの遊びは games/trump-〇〇.js に1つずつ分けて、TRUMP_GAMES.push({...}) で登録する。
// （アプリ全体の GAMES と同じしくみを、トランプの中でもう1回使っている）
//
// カードは "s1"（スペードのA）〜 "c13"（クラブのK）のような短い文字で表す。ジョーカーは "x0"。
//   1文字目: s=♠ h=♥ d=♦ c=♣ x=ジョーカー
//   2文字目から: 数字（1=A, 11=J, 12=Q, 13=K）
// 文字にしておくと、オンラインで送るのも、比べるのもかんたん。

const TRUMP_GAMES = [];

const Cards = (function () {
  const SUITS = "shdc";
  const MARKS = ["♠", "♥", "♦", "♣"];
  const RANKS = ["", "A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"];

  // 52枚（＋ジョーカー jokers 枚）の山を作る
  function deck(jokers) {
    const list = [];
    for (const s of SUITS) {
      for (let r = 1; r <= 13; r++) list.push(s + r);
    }
    for (let i = 0; i < (jokers || 0); i++) list.push("x" + i);
    return list;
  }

  // 配列をまぜる（Python の random.shuffle と同じ）
  function shuffle(list) {
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const t = list[i];
      list[i] = list[j];
      list[j] = t;
    }
    return list;
  }

  function suit(card) {
    return card[0] === "x" ? 4 : SUITS.indexOf(card[0]);
  }

  function rank(card) {
    return card[0] === "x" ? 0 : Number(card.slice(1));
  }

  function isJoker(card) {
    return card[0] === "x";
  }

  function mark(s) {
    return MARKS[s];
  }

  function rankLabel(r) {
    return RANKS[r];
  }

  function label(card) {
    if (isJoker(card)) return "🃏";
    return MARKS[suit(card)] + RANKS[rank(card)];
  }

  // ♠♥♦♣ の順、同じマークは数字の順に並べる
  function sortBySuit(hand) {
    return hand.slice().sort(function (a, b) {
      return suit(a) - suit(b) || rank(a) - rank(b);
    });
  }

  // 数字の順（A,2,…K）に並べる
  function sortByRank(hand) {
    return hand.slice().sort(function (a, b) {
      return (rank(a) || 99) - (rank(b) || 99) || suit(a) - suit(b);
    });
  }

  // カード1枚の見た目を作る。card が null なら裏向き。
  //   o.onClick … 押したとき  o.selected … 選んだ印  o.dim … うすくする  o.small … 小さく
  //   o.glow … 出せるカードを光らせる  o.pair … そろったペアの色（数字。同じ数字なら同じ色）
  //   o.isNew … 今来たばかり（くるっとめくれる動き）
  function el(card, o) {
    o = o || {};
    const b = makeElement(o.onClick ? "button" : "div", "tc");
    if (!card) {
      b.classList.add("tc-back");
    } else {
      const s = suit(card);
      if (s === 1 || s === 2) b.classList.add("tc-red");
      if (isJoker(card)) {
        b.classList.add("tc-joker");
        b.textContent = "🃏";
      } else {
        b.appendChild(makeElement("span", "tc-rank", RANKS[rank(card)]));
        b.appendChild(makeElement("span", "tc-suit", MARKS[s]));
      }
    }
    if (o.selected) b.classList.add("tc-selected");
    if (o.dim) b.classList.add("tc-dim");
    if (o.small) b.classList.add("tc-small");
    if (o.empty) b.classList.add("tc-empty");
    if (o.glow) b.classList.add("tc-glow");
    if (o.pair) {
      b.classList.add("tc-pair");
      b.style.setProperty("--pair", String((o.pair * 47) % 360));
    }
    if (o.isNew) b.classList.add("tc-new");
    if (o.onClick) {
      b.addEventListener("click", o.onClick);
      if (o.disabled) b.disabled = true;
    }
    return b;
  }

  // カードを横に並べる箱
  function row(cards, o) {
    const box = makeElement("div", "tc-row" + (o && o.cls ? " " + o.cls : ""));
    cards.forEach(function (c, i) {
      box.appendChild(el(c, o && o.each ? o.each(c, i) : o));
    });
    return box;
  }

  // テーブルのまわりの人たち。自分以外の手札は裏向きで、枚数ぶん並べる
  //   names, counts … 名前と手札の枚数
  //   o.me … 自分の席（-1 ならみんな裏）  o.now(i) … 今の番か
  //   o.tag(i) … 名前の横に出す小さな文字（「パス」「1番あがり」など）  o.gone(i) … 手札がもうない（あがり）
  //   o.mark(i) … 目立たせる文字（「← 引く相手」など）
  function seats(names, counts, o) {
    o = o || {};
    const box = makeElement("div", "tb-seats");
    names.forEach(function (n, i) {
      const now = o.now ? o.now(i) : false;
      const isMe = o.me === i;
      const seat = makeElement("div", "tb-seat" + (now ? " tb-seat-now" : "") + (isMe ? " tb-seat-me" : ""));
      const head = makeElement("div", "tb-seat-head");
      head.appendChild(makeElement("span", "tb-seat-name", (now ? "▶ " : "") + n + (isMe ? "（あなた）" : "")));
      head.appendChild(makeElement("span", "tb-seat-count", counts[i] + "枚"));
      seat.appendChild(head);
      const tag = o.tag ? o.tag(i) : "";
      const gone = o.gone ? o.gone(i) : false;
      if (gone) {
        seat.appendChild(makeElement("div", "tb-seat-gone", tag || "あがり"));
      } else {
        if (!isMe) {
          const backs = makeElement("div", "tb-backs");
          for (let k = 0; k < counts[i]; k++) backs.appendChild(makeElement("span", "tb-mini"));
          seat.appendChild(backs);
        }
        if (tag) seat.appendChild(makeElement("span", "tb-seat-tag", tag));
      }
      const mark = o.mark ? o.mark(i) : "";
      if (mark) seat.appendChild(makeElement("span", "tb-seat-mark", mark));
      box.appendChild(seat);
    });
    return box;
  }

  return {
    seats: seats,
    deck: deck,
    shuffle: shuffle,
    suit: suit,
    rank: rank,
    isJoker: isJoker,
    mark: mark,
    rankLabel: rankLabel,
    label: label,
    sortBySuit: sortBySuit,
    sortByRank: sortByRank,
    el: el,
    row: row,
  };
})();

(function () {
  let running = null;

  function showList(area) {
    if (typeof markFirstScreen === "function") markFirstScreen({}); // 一覧が最初の画面
    if (running) running.stop();
    running = null;
    area._trumpToken = null;
    area.innerHTML = "";
    if (typeof Room !== "undefined" && Room.role === "host") Room.openGame("trump", null); // 子機も遊びの一覧へ
    area.appendChild(makeElement("p", "status", "どの遊びにする？"));
    const list = makeElement("ul", "trump-list");
    TRUMP_GAMES.forEach(function (game) {
      const item = makeElement("li", "trump-item");
      const b = makeElement("button", "trump-pick");
      b.appendChild(makeElement("span", "trump-name", game.name));
      b.appendChild(makeElement("span", "trump-players", game.players));
      b.appendChild(makeElement("span", "trump-desc", game.description));
      b.addEventListener("click", function () {
        playOne(area, game);
      });
      item.appendChild(b);
      list.appendChild(item);
    });
    area.appendChild(list);
  }

  function playOne(area, game) {
    if (running) running.stop();
    running = null;
    // ここがこの遊びの最初の画面（「ひとつ前にもどる」でここにもどれるように知らせる）
    if (typeof markFirstScreen === "function") markFirstScreen({ sub: game.id });
    if (typeof Room !== "undefined" && Room.role === "host") Room.openGame("trump", game.id); // 子機も同じ遊びへ
    area.innerHTML = "";
    const top = makeElement("div", "trump-top");
    const back = makeElement("button", "small-button", "← トランプの遊び一覧");
    back.addEventListener("click", function () {
      showList(area);
    });
    top.appendChild(back);
    top.appendChild(makeElement("h3", "trump-title", game.name));
    area.appendChild(top);
    const box = makeElement("div");
    area.appendChild(box);
    const token = {};
    area._trumpToken = token;
    if (game.start) {
      // ソリティアのように、自分で画面を作る遊び（遊び方は rules に書いてあれば出す）
      if (game.rules) {
        const d = makeElement("details", "how-to-play");
        d.appendChild(makeElement("summary", "", "遊び方"));
        const body = makeElement("div");
        body.innerHTML = game.rules;
        d.appendChild(body);
        area.insertBefore(d, box);
      }
      game.start(box);
      return;
    }
    running = Table.start(box, game, function () {
      return area.dataset.game === "trump" && area._trumpToken === token;
    });
  }

  // sub が遊びの id ならその遊びを、null なら遊びの一覧を開く
  function openSub(area, sub) {
    const game = sub && TRUMP_GAMES.find((g) => g.id === sub);
    if (game) playOne(area, game);
    else showList(area);
  }

  GAMES.push({
    id: "trump",
    name: "トランプ",
    players: "1〜6",
    kind: ["カード"], // 一覧の分類（盤・サイコロ・カード・パズル・わいわい）
    description: "神経衰弱・ババ抜き・七並べ・大富豪 など、いろんなトランプ遊び。CPU やオンラインでも遊べる",
    howToPlay: "",
    online: true, // みんなの部屋で、子機も一緒に開く
    start: function (area, options) {
      area._trumpToken = null;
      openSub(area, options && options.sub);
    },
    openSub: openSub,
  });
})();
