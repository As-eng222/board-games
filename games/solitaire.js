// games/solitaire.js - ソリティア（昔からある1人用トランプ）
//
// 場の7列を使って、全部のカードをスート（♠♥♦♣）ごとに A→K の順で右上の4か所に集める。
// 場の列には「1つ小さい数で、色ちがい」のカードを重ねられる。空いた列には K だけ置ける。

(function () {
  const SUITS = ["♠", "♥", "♦", "♣"];
  const RANKS = ["", "A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"];

  let area;
  let state;
  let history = []; // 「1手もどす」用に、前の状態を取っておく

  function isRed(card) {
    return card.suit === 1 || card.suit === 2;
  }

  function shuffle(list) {
    // フィッシャー–イェーツのシャッフル（Python の random.shuffle と同じ働き）
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
  }

  function newGame() {
    const deck = [];
    for (let suit = 0; suit < 4; suit++) {
      for (let rank = 1; rank <= 13; rank++) {
        deck.push({ suit: suit, rank: rank, up: false });
      }
    }
    shuffle(deck);

    const tableau = [];
    for (let col = 0; col < 7; col++) {
      const pile = [];
      for (let i = 0; i <= col; i++) {
        pile.push(deck.pop());
      }
      pile[pile.length - 1].up = true; // いちばん上だけ表にする
      tableau.push(pile);
    }
    state = {
      stock: deck, // 山札（裏）
      waste: [], // めくった札
      foundations: [[], [], [], []], // 右上の4か所（スートごと）
      tableau: tableau, // 場の7列
      selected: null, // { from: "waste" } / { from: "tableau", col, index } / { from: "foundation", suit }
      moves: 0,
    };
    history = [];
  }

  function save() {
    // JSON にして戻すと、まるごとのコピーができる（Python の copy.deepcopy）
    history.push(JSON.stringify(state));
  }

  function undo() {
    if (history.length === 0) {
      return;
    }
    state = JSON.parse(history.pop());
    state.selected = null;
    render();
  }

  function last(list) {
    return list.length === 0 ? null : list[list.length - 1];
  }

  // 選んでいるカード（1枚 or 何枚か）を取り出さずに見る
  function selectedCards() {
    const s = state.selected;
    if (s === null) return [];
    if (s.from === "waste") return [last(state.waste)];
    if (s.from === "foundation") return [last(state.foundations[s.suit])];
    return state.tableau[s.col].slice(s.index);
  }

  // 選んでいるカードを元の場所から取りのぞく
  function removeSelected() {
    const s = state.selected;
    if (s.from === "waste") state.waste.pop();
    else if (s.from === "foundation") state.foundations[s.suit].pop();
    else state.tableau[s.col].splice(s.index);
  }

  function canPutOnFoundation(card, suit) {
    const top = last(state.foundations[suit]);
    return card.suit === suit && card.rank === (top === null ? 1 : top.rank + 1);
  }

  function canPutOnTableau(card, col) {
    const top = last(state.tableau[col]);
    if (top === null) return card.rank === 13; // 空いた列には K だけ
    return top.up && isRed(top) !== isRed(card) && top.rank === card.rank + 1;
  }

  // 移したあと、裏のカードが一番上に来たら表にする
  function flipTops() {
    for (const pile of state.tableau) {
      const top = last(pile);
      if (top !== null && !top.up) top.up = true;
    }
  }

  function finishMove() {
    flipTops();
    state.selected = null;
    state.moves++;
  }

  function moveSelectedTo(target) {
    const cards = selectedCards();
    if (cards.length === 0) return false;
    if (target.to === "foundation") {
      if (cards.length !== 1 || !canPutOnFoundation(cards[0], target.suit)) return false;
      save();
      removeSelected();
      state.foundations[target.suit].push(cards[0]);
    } else {
      if (state.selected.from === "tableau" && state.selected.col === target.col) return false;
      if (!canPutOnTableau(cards[0], target.col)) return false;
      save();
      removeSelected();
      state.tableau[target.col].push(...cards); // ...cards は Python の extend と同じ働き
    }
    finishMove();
    return true;
  }

  // ダブルクリックしたカードを、置けるなら右上へ
  function autoFoundation() {
    const cards = selectedCards();
    if (cards.length !== 1) return false;
    return moveSelectedTo({ to: "foundation", suit: cards[0].suit });
  }

  // ---------- クリック ----------

  function clickStock() {
    save();
    if (state.stock.length === 0) {
      // 山札がなくなったら、めくった札を裏にして山札にもどす
      state.stock = state.waste.reverse().map(function (c) {
        return { suit: c.suit, rank: c.rank, up: false };
      });
      state.waste = [];
    } else {
      const card = state.stock.pop();
      card.up = true;
      state.waste.push(card);
    }
    state.selected = null;
    render();
  }

  function select(sel) {
    const s = state.selected;
    if (s !== null && JSON.stringify(s) === JSON.stringify(sel)) {
      state.selected = null; // 同じカードをもう一度押したらやめる
    } else {
      state.selected = sel;
    }
    render();
  }

  function clickWaste() {
    if (state.waste.length > 0) select({ from: "waste" });
  }

  function clickFoundation(suit) {
    if (state.selected !== null) {
      if (moveSelectedTo({ to: "foundation", suit: suit })) {
        render();
        return;
      }
    }
    if (state.foundations[suit].length > 0) select({ from: "foundation", suit: suit });
  }

  function clickTableau(col, index) {
    const pile = state.tableau[col];
    if (state.selected !== null && moveSelectedTo({ to: "tableau", col: col })) {
      render();
      return;
    }
    if (index !== null && pile[index].up) {
      select({ from: "tableau", col: col, index: index });
    } else {
      state.selected = null;
      render();
    }
  }

  function doubleClick(sel) {
    state.selected = sel;
    if (!autoFoundation()) state.selected = null;
    render();
  }

  // ---------- 画面 ----------

  function isSelected(sel) {
    const s = state.selected;
    if (s === null) return false;
    if (s.from !== sel.from) return false;
    if (s.from === "tableau") return s.col === sel.col && sel.index >= s.index;
    if (s.from === "foundation") return s.suit === sel.suit;
    return true;
  }

  function makeCard(card, sel) {
    if (!card.up) {
      return makeElement("div", "card back");
    }
    const el = makeElement("div", "card" + (isRed(card) ? " red-card" : ""));
    el.appendChild(makeElement("span", "card-corner", RANKS[card.rank] + SUITS[card.suit]));
    el.appendChild(makeElement("span", "card-center", SUITS[card.suit]));
    if (sel && isSelected(sel)) el.classList.add("selected");
    return el;
  }

  function slot(text) {
    return makeElement("div", "card slot", text);
  }

  function render() {
    area.innerHTML = "";
    const done = state.foundations.every(function (f) {
      return f.length === 13;
    });
    area.appendChild(makeElement("p", "status", done ? "クリア！ おめでとう！ （" + state.moves + "手）" : "手数: " + state.moves));
    if (done) cheerOnce(state, "クリア！ おめでとう！");

    const table = makeElement("div", "solitaire");

    // 上の段: 山札・めくった札・右上の4か所
    const topRow = makeElement("div", "sol-top");
    const stock = makeElement("button", "sol-pile");
    stock.appendChild(state.stock.length > 0 ? makeElement("div", "card back") : slot("↺"));
    stock.addEventListener("click", clickStock);
    topRow.appendChild(stock);

    const waste = makeElement("button", "sol-pile");
    const wasteTop = last(state.waste);
    waste.appendChild(wasteTop ? makeCard(wasteTop, { from: "waste" }) : slot(""));
    waste.addEventListener("click", clickWaste);
    waste.addEventListener("dblclick", function () {
      doubleClick({ from: "waste" });
    });
    topRow.appendChild(waste);

    topRow.appendChild(makeElement("div", "sol-pile"));

    for (let suit = 0; suit < 4; suit++) {
      const f = makeElement("button", "sol-pile");
      const fTop = last(state.foundations[suit]);
      f.appendChild(fTop ? makeCard(fTop, { from: "foundation", suit: suit }) : slot(SUITS[suit]));
      f.addEventListener("click", function () {
        clickFoundation(suit);
      });
      topRow.appendChild(f);
    }
    table.appendChild(topRow);

    // 下の段: 場の7列
    const cols = makeElement("div", "sol-cols");
    for (let col = 0; col < 7; col++) {
      const column = makeElement("div", "sol-col");
      const pile = state.tableau[col];
      if (pile.length === 0) {
        const empty = makeElement("button", "sol-pile");
        empty.appendChild(slot("K"));
        empty.addEventListener("click", function () {
          clickTableau(col, null);
        });
        column.appendChild(empty);
      }
      pile.forEach(function (card, index) {
        const wrap = makeElement("button", "sol-stack-card");
        wrap.appendChild(makeCard(card, { from: "tableau", col: col, index: index }));
        wrap.addEventListener("click", function () {
          clickTableau(col, index);
        });
        wrap.addEventListener("dblclick", function () {
          if (index === pile.length - 1 && card.up) doubleClick({ from: "tableau", col: col, index: index });
        });
        column.appendChild(wrap);
      });
      cols.appendChild(column);
    }
    table.appendChild(cols);
    area.appendChild(table);

    area.appendChild(makeElement("p", "mode-note", "カードを押して選ぶ → 置きたい場所を押す。ダブルクリックで右上へ。山札を押すと1枚めくれる。"));

    const buttons = makeElement("div", "buttons");
    const undoButton = makeElement("button", "small-button", "1手もどす");
    undoButton.addEventListener("click", undo);
    buttons.appendChild(undoButton);
    const newButton = makeElement("button", "small-button", "新しく配る");
    newButton.addEventListener("click", function () {
      // 新しく配ると今のならびは消えるので、ポップアップでたしかめてから
      askConfirm("新しく配る？\n今のならびはおしまいになるよ", function () {
        newGame();
        render();
      });
    });
    buttons.appendChild(newButton);
    area.appendChild(buttons);
  }

  // トランプの中の遊びとして登録する（自分で画面を作るので start を持っている）
  TRUMP_GAMES.push({
    id: "solitaire",
    name: "ソリティア",
    players: "1人",
    description: "1人遊び。全部のカードをマークごとに A から K へ集める",
    howToPlay: "",
    rules:
      "<p>1人遊び。全部のカードを、マーク（♠♥♦♣）ごとに A→2→…→K の順で右上の4か所に集めたらクリア。</p><ul><li>場の7列は、いちばん下のカードに<b>1つ小さい数で、色ちがい</b>（赤と黒）のカードを重ねられる。重なったカードはまとめて動かせる</li><li>空いた列には K（とその下に重なったカード）だけ置ける</li><li>裏のカードは、上のカードがなくなったら表になる</li><li>山札を押すと1枚めくれる。山札がなくなったら、めくった札をもう一度山札にもどせる</li><li>カードを押して選ぶ → 置きたい場所を押す。ダブルクリックで右上へ送れる</li></ul>",
    start: function (gameArea) {
      area = gameArea;
      newGame();
      render();
    },
  });
})();
