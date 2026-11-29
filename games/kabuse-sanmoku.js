// games/kabuse-sanmoku.js - かぶせ三目（仮の名前）
//
// 大きいコマで小さいコマをかぶせられる三目並べ。
// ゲームの流れはいつも同じ:
//   クリックされる → 状態（state）を変える → render() で画面を全部描き直す

(function () {
  // (function () { ... })() は「このファイルの中だけの部屋」を作る書き方。
  // ここで作った変数は他のファイルから見えないので、別のゲームと名前がぶつからない。
  // Python ならファイルごとに名前が分かれる（モジュール）ので、こういう工夫はいらない。

  const PLAYER_NAMES = ["赤", "青"];
  const PLAYER_CLASSES = ["red", "blue"];
  const SIZE_NAMES = { 1: "小", 2: "中", 3: "大" };

  // 縦・横・斜めの8通りの並び。[行, 列] の組を3つずつ。
  const LINES = [
    [[0, 0], [0, 1], [0, 2]], // 横（上）
    [[1, 0], [1, 1], [1, 2]], // 横（まん中）
    [[2, 0], [2, 1], [2, 2]], // 横（下）
    [[0, 0], [1, 0], [2, 0]], // 縦（左）
    [[0, 1], [1, 1], [2, 1]], // 縦（まん中）
    [[0, 2], [1, 2], [2, 2]], // 縦（右）
    [[0, 0], [1, 1], [2, 2]], // 斜め（＼）
    [[0, 2], [1, 1], [2, 0]], // 斜め（／）
  ];

  let state; // ゲームの状態。newGame() で中身を作る
  let firstPlayer = 0; // 先手。「もう一回」のたびに交代する
  let area; // 遊ぶ場所の <div>

  // ---------- 状態を作る ----------

  // 新しいゲームの状態を作る。
  // Python で書くと:
  //   state = {
  //       "board": [[[] for c in range(3)] for r in range(3)],
  //       "hands": [[1, 1, 2, 2, 3, 3], [1, 1, 2, 2, 3, 3]],
  //       ...
  //   }
  function newGame() {
    state = {
      // board[行][列] はそのマスに重なっているコマのリスト（下から順）。
      // コマは { player: 0 か 1, size: 1〜3 }
      board: [
        [[], [], []],
        [[], [], []],
        [[], [], []],
      ],
      // 手元のコマの大きさ。0 が赤、1 が青
      hands: [
        [1, 1, 2, 2, 3, 3],
        [1, 1, 2, 2, 3, 3],
      ],
      current: firstPlayer, // 今だれの番か
      selected: null, // 選んでいるコマ。{ from: "hand", size } か { from: "board", row, col }
      winner: null, // 勝った人（0 か 1）。引き分けは "draw"
      winLine: null, // そろった並び（光らせる用）
      message: "", // 勝ち負けの理由
    };
  }

  // ---------- 小さな道具 ----------

  // マスのいちばん上のコマ。空なら null。
  // Python なら: return stack[-1] if stack else None
  function topPiece(row, col) {
    const stack = state.board[row][col];
    if (stack.length === 0) {
      return null;
    }
    return stack[stack.length - 1];
  }

  // そのマスに size のコマを置けるか（空か、上のコマが小さければ置ける）
  function canPlace(row, col, size) {
    const top = topPiece(row, col);
    return top === null || top.size < size;
  }

  // player の見えているコマが3つそろった並びを探す。なければ null
  function findLine(player) {
    for (const line of LINES) {
      let count = 0;
      for (const [row, col] of line) {
        const top = topPiece(row, col);
        if (top !== null && top.player === player) {
          count++;
        }
      }
      if (count === 3) {
        return line;
      }
    }
    return null;
  }

  function other(player) {
    return 1 - player;
  }

  function endGame(winner, line, message) {
    state.winner = winner;
    state.winLine = line;
    state.message = message;
    state.selected = null;
  }

  // ---------- クリックされたとき ----------

  // 手元のコマをクリックした
  function clickHand(player, size) {
    if (state.winner !== null || player !== state.current) {
      return;
    }
    const s = state.selected;
    if (s && s.from === "hand" && s.size === size) {
      state.selected = null; // もう一度押したら選ぶのをやめる
    } else {
      state.selected = { from: "hand", size: size };
    }
    render();
  }

  // 盤のマスをクリックした
  function clickCell(row, col) {
    if (state.winner !== null) {
      return;
    }
    const s = state.selected;
    const top = topPiece(row, col);

    // 1) まだ何も選んでいない → 自分のコマなら「動かすコマ」として選ぶ
    if (s === null) {
      if (top !== null && top.player === state.current) {
        state.selected = { from: "board", row: row, col: col };
      }
      render();
      return;
    }

    // 2) 選んでいる盤のコマをもう一度押した → 選ぶのをやめる
    if (s.from === "board" && s.row === row && s.col === col) {
      state.selected = null;
      render();
      return;
    }

    // 3) 置く場所として使う
    if (s.from === "hand") {
      placeFromHand(row, col, s.size);
    } else {
      moveOnBoard(s.row, s.col, row, col);
    }
    render();
  }

  // 手元のコマを置く（空いているマスか、小さいコマの上）
  function placeFromHand(row, col, size) {
    if (!canPlace(row, col, size)) {
      return; // 置けないマスは何もしない
    }
    const hand = state.hands[state.current];
    hand.splice(hand.indexOf(size), 1); // 手元から1つ取りのぞく（Python なら hand.remove(size)）
    state.board[row][col].push({ player: state.current, size: size }); // Python なら append
    afterMove();
  }

  // 盤のコマを別のマスへ動かす
  function moveOnBoard(fromRow, fromCol, toRow, toCol) {
    const piece = topPiece(fromRow, fromCol);
    if (!canPlace(toRow, toCol, piece.size)) {
      return;
    }
    state.board[fromRow][fromCol].pop(); // 持ち上げる（Python も pop）

    // 持ち上げた瞬間に、下から相手の列が出てきたら相手の勝ち
    const revealed = findLine(other(state.current));
    state.board[toRow][toCol].push(piece);
    if (revealed !== null) {
      endGame(other(state.current), revealed, "コマを動かしたら、下から相手の列が出てきた！");
      return;
    }
    afterMove();
  }

  // 置いた・動かしたあとの判定と、番の交代
  function afterMove() {
    // 自分の列がそろったら自分の勝ち（相手も同時にそろっていても、動かした人の勝ち）
    const myLine = findLine(state.current);
    if (myLine !== null) {
      endGame(state.current, myLine, "3つそろった！");
      return;
    }
    state.selected = null;
    state.current = other(state.current);
  }

  function resign() {
    const name = PLAYER_NAMES[state.current];
    if (confirm(name + "が投了（降参）しますか？")) {
      endGame(other(state.current), null, name + "が投了しました");
      render();
    }
  }

  function draw() {
    if (confirm("2人とも引き分けでいいですか？")) {
      endGame("draw", null, "");
      render();
    }
  }

  function playAgain() {
    firstPlayer = other(firstPlayer); // 先手を交代
    newGame();
    render();
  }

  // ---------- 画面を描く ----------

  // コマの丸を作る。<div class="piece red size-3"></div> のようになる
  function makePiece(piece) {
    return makeElement("div", "piece " + PLAYER_CLASSES[piece.player] + " size-" + piece.size);
  }

  // 並びの中にこのマスが入っているか（勝った列を光らせる用）
  function inLine(line, row, col) {
    if (line === null) {
      return false;
    }
    return line.some(function (cell) {
      return cell[0] === row && cell[1] === col;
    });
  }

  // 手元のコマの列を作る
  function renderHand(player) {
    const box = makeElement("div", "hand " + PLAYER_CLASSES[player]);
    if (player === state.current && state.winner === null) {
      box.classList.add("active");
    }
    box.appendChild(makeElement("div", "hand-label", PLAYER_NAMES[player] + "の手元"));

    const pieces = makeElement("div", "hand-pieces");
    for (const size of state.hands[player]) {
      const button = makeElement("button", "hand-slot");
      button.title = SIZE_NAMES[size];
      button.appendChild(makePiece({ player: player, size: size }));
      const s = state.selected;
      if (player === state.current && s && s.from === "hand" && s.size === size) {
        button.classList.add("selected");
      }
      button.addEventListener("click", function () {
        clickHand(player, size);
      });
      pieces.appendChild(button);
    }
    box.appendChild(pieces);
    return box;
  }

  // 盤を作る
  function renderBoard() {
    const board = makeElement("div", "board");
    for (let row = 0; row < 3; row++) {
      for (let col = 0; col < 3; col++) {
        const cell = makeElement("button", "cell");
        const top = topPiece(row, col);
        if (top !== null) {
          cell.appendChild(makePiece(top));
        }
        const s = state.selected;
        if (s && s.from === "board" && s.row === row && s.col === col) {
          cell.classList.add("selected");
        }
        if (inLine(state.winLine, row, col)) {
          cell.classList.add("win");
        }
        cell.addEventListener("click", function () {
          clickCell(row, col);
        });
        board.appendChild(cell);
      }
    }
    return board;
  }

  // 「〇の番です」や勝ち負けの表示
  function renderStatus() {
    const status = makeElement("p", "status");
    if (state.winner === "draw") {
      status.textContent = "引き分け！";
    } else if (state.winner !== null) {
      status.textContent = PLAYER_NAMES[state.winner] + "の勝ち！ " + state.message;
      status.classList.add(PLAYER_CLASSES[state.winner]);
    } else {
      let hint = "コマを選んでね";
      if (state.selected !== null) {
        hint = "置くマスを選んでね";
      }
      status.textContent = PLAYER_NAMES[state.current] + "の番です（" + hint + "）";
      status.classList.add(PLAYER_CLASSES[state.current]);
    }
    return status;
  }

  function renderButtons() {
    const buttons = makeElement("div", "buttons");
    if (state.winner === null) {
      const resignButton = makeElement("button", "small-button", "投了する");
      resignButton.addEventListener("click", resign);
      buttons.appendChild(resignButton);

      const drawButton = makeElement("button", "small-button", "引き分けにする");
      drawButton.addEventListener("click", draw);
      buttons.appendChild(drawButton);
    } else {
      const againButton = makeElement("button", "big-button", "もう一回あそぶ");
      againButton.addEventListener("click", playAgain);
      buttons.appendChild(againButton);
    }
    return buttons;
  }

  // 画面を全部消して、state のとおりに描き直す
  function render() {
    area.innerHTML = "";
    area.appendChild(renderStatus());
    area.appendChild(renderHand(1));
    area.appendChild(renderBoard());
    area.appendChild(renderHand(0));
    area.appendChild(renderButtons());

    const rules = makeElement("details", "how-to-play");
    rules.appendChild(makeElement("summary", "", "遊び方"));
    const body = makeElement("div");
    body.innerHTML = HOW_TO_PLAY;
    rules.appendChild(body);
    area.appendChild(rules);
  }

  const HOW_TO_PLAY = `
    <p>見えているコマを縦・横・斜めに3つそろえたら勝ち。</p>
    <p>コマは1人につき 大・中・小 が2つずつ。自分の番には、次のどれか1つをする。</p>
    <ol>
      <li>手元のコマを、空いているマスに置く</li>
      <li>手元のコマを、それより<strong>小さい</strong>コマの上にかぶせる（相手のコマにも自分のコマにもかぶせられる）</li>
      <li>盤の上の自分のコマ（いちばん上に見えているもの）を、別のマスへ動かす（動かした先でもかぶせられる）</li>
    </ol>
    <p>操作: コマを押して選ぶ → 置くマスを押す。選んだコマをもう一度押すと選ぶのをやめられる。</p>
    <p>細かい決まり</p>
    <ul>
      <li>コマを動かして下から相手の列が出てきたら、そのとき相手の勝ち（動かした先で自分がそろっても助からない）</li>
      <li>1手で自分と相手の列が同時にそろったら、動かした人の勝ち</li>
      <li>持ち上げたコマを同じマスにもどすことはできない</li>
      <li>引き分けは自動では決まらない。2人で決めたら「引き分けにする」を押す</li>
      <li>降参するときは「投了する」を押す。相手の勝ちになる</li>
      <li>先手は、1回目は赤。「もう一回あそぶ」のたびに交代する</li>
    </ul>
  `;

  // ---------- GAMES に登録する ----------
  GAMES.push({
    id: "kabuse-sanmoku",
    name: "かぶせ三目",
    players: 2,
    description: "大きいコマで小さいコマをかぶせられる三目並べ",
    howToPlay: HOW_TO_PLAY,
    start: function (gameArea) {
      area = gameArea;
      firstPlayer = 0;
      newGame();
      render();
    },
  });
})();
