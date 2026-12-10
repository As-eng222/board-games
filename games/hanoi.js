// games/hanoi.js - ハノイの塔（昔からあるパズル）
//
// 3本の棒と、大きさのちがう円盤。全部の円盤を左の棒から右の棒へ移す。
// 小さい円盤の上に大きい円盤はのせられない。1回に動かせるのは1枚だけ。

(function () {
  let area;
  let state;

  // pegs[棒の番号] は円盤の大きさのリスト（下から順）。
  // Python なら pegs = [[5, 4, 3, 2, 1], [], []]
  function newGame(count) {
    const first = [];
    for (let size = count; size >= 1; size--) {
      first.push(size);
    }
    state = {
      count: count,
      pegs: [first, [], []],
      selected: null, // 持ち上げている棒の番号
      moves: 0,
      done: false,
    };
  }

  function top(peg) {
    const list = state.pegs[peg];
    return list.length === 0 ? null : list[list.length - 1];
  }

  function clickPeg(peg) {
    if (state.done) {
      return;
    }
    if (state.selected === null) {
      if (top(peg) !== null) {
        state.selected = peg; // 持ち上げる
      }
    } else if (state.selected === peg) {
      state.selected = null; // やめる
    } else {
      const disk = top(state.selected);
      const under = top(peg);
      if (under === null || under > disk) {
        state.pegs[peg].push(state.pegs[state.selected].pop());
        state.moves++;
        state.selected = null;
        if (state.pegs[2].length === state.count) {
          state.done = true;
        }
      }
    }
    render();
  }

  function render() {
    area.innerHTML = "";
    const best = Math.pow(2, state.count) - 1; // いちばん少ない手数（2のn乗−1）

    let text = "手数: " + state.moves + "（いちばん少ないのは " + best + " 手）";
    if (state.done) {
      text = "クリア！ " + state.moves + " 手" + (state.moves === best ? "（最短！）" : "");
    }
    area.appendChild(makeElement("p", "status", text));
    if (state.done) cheerOnce(state, text);

    const board = makeElement("div", "hanoi");
    for (let peg = 0; peg < 3; peg++) {
      const column = makeElement("button", "hanoi-peg");
      if (state.selected === peg) {
        column.classList.add("selected");
      }
      column.appendChild(makeElement("div", "hanoi-pole"));
      for (const size of state.pegs[peg]) {
        const disk = makeElement("div", "hanoi-disk");
        disk.style.width = 20 + (size / state.count) * 75 + "%";
        disk.style.background = "hsl(" + size * 47 + ", 65%, 60%)";
        column.appendChild(disk);
      }
      column.addEventListener("click", function () {
        clickPeg(peg);
      });
      board.appendChild(column);
    }
    area.appendChild(board);
    area.appendChild(makeElement("p", "mode-note", "棒を押して円盤を持ち上げる → 移したい棒を押す"));

    const buttons = makeElement("div", "buttons");
    for (let count = 3; count <= 7; count++) {
      const button = makeElement("button", "small-button", count + "枚");
      if (count === state.count) {
        button.classList.add("current");
      }
      button.addEventListener("click", function () {
        newGame(count);
        render();
      });
      buttons.appendChild(button);
    }
    area.appendChild(buttons);
  }

  GAMES.push({
    id: "hanoi",
    name: "ハノイの塔",
    players: 1,
    kind: ["パズル"], // 一覧の分類（盤・サイコロ・カード・パズル・わいわい）
    description: "円盤を全部、右の棒へ。小さい円盤の上に大きい円盤はのせられない",
    howToPlay:
      '<p>全部の円盤を、左の棒から右の棒へ移したらクリア。</p><ul><li>1回に動かせるのは、いちばん上の円盤1枚だけ</li><li>小さい円盤の上に、大きい円盤はのせられない</li><li>まん中の棒は、置き場所として使っていい</li><li>動かしたい円盤の棒を押して、次に置きたい棒を押す。できるだけ少ない回数をめざそう</li></ul>',
    start: function (gameArea) {
      area = gameArea;
      newGame(4);
      render();
    },
  });
})();
