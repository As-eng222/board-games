// games/kabuse-sanmoku.js - かぶせ三目（仮の名前）
//
// 大きいコマで小さいコマをかぶせられる三目並べ。
// ゲームの流れはいつも同じ:
//   クリックされる → 状態（state）を変える → render() で画面を全部描き直す
//
// このファイルは3つの部分に分かれている。
//   1. ルール   … 盤のデータだけを相手にする関数（画面のことは知らない）
//   2. CP       … ルールの関数を使って、コンピュータの手を決める
//   3. 画面     … クリックを受け取って、ルールを呼んで、描き直す

(function () {
  // (function () { ... })() は「このファイルの中だけの部屋」を作る書き方。
  // ここで作った変数は他のファイルから見えないので、別のゲームと名前がぶつからない。
  // Python ならファイルごとに名前が分かれる（モジュール）ので、こういう工夫はいらない。

  const PLAYER_NAMES = ["赤", "青"];
  const PLAYER_CLASSES = ["red", "blue"];
  const SIZE_NAMES = { 1: "小", 2: "中", 3: "大" };

  // 遊び方のモード。depth は CP が何手先まで読むか（0 はランダム）
  const MODES = {
    pvp: { label: "2人で遊ぶ", cpu: false },
    easy: { label: "CP 弱い", cpu: true, depth: 0 },
    normal: { label: "CP 普通", cpu: true, depth: 2 },
    hard: { label: "CP 強い", cpu: true, depth: 4 },
  };
  const CPU_PLAYER = 1; // CP は青。人は赤
  const CPU_WAIT = 2000; // CP が打つまで待つ時間（ミリ秒。2000 = 2秒）

  // 遊び方の種類（始める前に選ぶ）
  //   N    … 盤の大きさ（3 なら 3×3 で3つそろえる、4 なら 4×4 で4つそろえる）
  //   EACH … 大・中・小を何個ずつ持つか
  let N = 3;
  let EACH = 2;
  let LINES = makeLines(3);

  // 縦・横・斜めの並びを全部作る。[行, 列] の組を N 個ずつ。
  // 3×3 なら8通り、4×4 なら10通り。
  function makeLines(n) {
    const lines = [];
    for (let i = 0; i < n; i++) {
      const row = [];
      const col = [];
      for (let j = 0; j < n; j++) {
        row.push([i, j]); // 横
        col.push([j, i]); // 縦
      }
      lines.push(row, col);
    }
    const down = [];
    const up = [];
    for (let j = 0; j < n; j++) {
      down.push([j, j]); // 斜め（＼）
      up.push([j, n - 1 - j]); // 斜め（／）
    }
    lines.push(down, up);
    return lines;
  }

  // =====================================================================
  // 1. ルール
  //    「局面（pos）」= 盤・手元・だれの番か。
  //    ここの関数は pos を受け取るだけで、画面も state もさわらない。
  //    だから CP が「ためしに打ってみる」ときにも、そのまま使える。
  // =====================================================================

  // 最初の局面。
  // Python で書くと:
  //   {"board": [[[] for c in range(3)] for r in range(3)],
  //    "hands": [[1, 1, 2, 2, 3, 3], [1, 1, 2, 2, 3, 3]],
  //    "current": first}
  function newPosition(first) {
    const board = [];
    for (let r = 0; r < N; r++) {
      const row = [];
      for (let c = 0; c < N; c++) row.push([]);
      board.push(row);
    }
    const hand = [];
    for (let size = 1; size <= 3; size++) {
      for (let k = 0; k < EACH; k++) hand.push(size);
    }
    return {
      // board[行][列] はそのマスに重なっているコマのリスト（下から順）。
      // コマは { player: 0 か 1, size: 1〜3 }
      board: board,
      hands: [hand.slice(), hand.slice()],
      current: first, // 今だれの番か（0 が赤、1 が青）
    };
  }

  // 局面のコピーを作る。元の局面は書きかえない。
  // Python の copy.deepcopy(pos) と同じ役目。
  // コマ（{player, size}）は書きかえないので、リストだけ新しくすれば十分。
  function copyPosition(pos) {
    return {
      board: pos.board.map(function (row) {
        return row.map(function (stack) {
          return stack.slice(); // slice() = リストのコピー（Python の stack[:]）
        });
      }),
      hands: [pos.hands[0].slice(), pos.hands[1].slice()],
      current: pos.current,
    };
  }

  function other(player) {
    return 1 - player;
  }

  // マスのいちばん上のコマ。空なら null。
  // Python なら: return stack[-1] if stack else None
  function topPiece(pos, row, col) {
    const stack = pos.board[row][col];
    if (stack.length === 0) {
      return null;
    }
    return stack[stack.length - 1];
  }

  // そのマスに size のコマを置けるか（空か、上のコマが小さければ置ける）
  function canPlace(pos, row, col, size) {
    const top = topPiece(pos, row, col);
    return top === null || top.size < size;
  }

  // player の見えているコマが3つそろった並びを探す。なければ null
  function findLine(pos, player) {
    for (const line of LINES) {
      let count = 0;
      for (const [row, col] of line) {
        const top = topPiece(pos, row, col);
        if (top !== null && top.player === player) {
          count++;
        }
      }
      if (count === N) {
        return line;
      }
    }
    return null;
  }

  // 今の番の人が打てる手を全部リストにする。
  // 手の形:
  //   手元から置く  { type: "hand", size, row, col }
  //   盤で動かす    { type: "move", fromRow, fromCol, row, col }
  function listMoves(pos) {
    const me = pos.current;
    const moves = [];

    // 手元のコマ（同じ大きさは1回だけ調べればよい）
    // new Set(...) は Python の set(...) と同じ。重なりを消す
    const sizes = new Set(pos.hands[me]);
    for (const size of sizes) {
      for (let row = 0; row < N; row++) {
        for (let col = 0; col < N; col++) {
          if (canPlace(pos, row, col, size)) {
            moves.push({ type: "hand", size: size, row: row, col: col });
          }
        }
      }
    }

    // 盤の上の自分のコマ
    for (let fromRow = 0; fromRow < N; fromRow++) {
      for (let fromCol = 0; fromCol < N; fromCol++) {
        const top = topPiece(pos, fromRow, fromCol);
        if (top === null || top.player !== me) {
          continue;
        }
        for (let row = 0; row < N; row++) {
          for (let col = 0; col < N; col++) {
            const same = row === fromRow && col === fromCol;
            if (!same && canPlace(pos, row, col, top.size)) {
              moves.push({ type: "move", fromRow: fromRow, fromCol: fromCol, row: row, col: col });
            }
          }
        }
      }
    }
    return moves;
  }

  // 手を打った「結果」を返す。元の pos は書きかえない。
  // 返すもの:
  //   pos     … 打ったあとの局面
  //   winner  … 勝った人（0 か 1）。まだなら null
  //   line    … そろった並び
  //   reveal  … 下から相手の列が出てきて負けたら true
  function applyMove(pos, move) {
    const next = copyPosition(pos);
    const me = next.current;

    if (move.type === "hand") {
      const hand = next.hands[me];
      hand.splice(hand.indexOf(move.size), 1); // Python なら hand.remove(size)
      next.board[move.row][move.col].push({ player: me, size: move.size });
    } else {
      const piece = next.board[move.fromRow][move.fromCol].pop(); // 持ち上げる
      // 持ち上げた瞬間に、下から相手の列が出てきたら相手の勝ち
      const revealed = findLine(next, other(me));
      next.board[move.row][move.col].push(piece);
      if (revealed !== null) {
        return { pos: next, winner: other(me), line: revealed, reveal: true };
      }
    }

    // 自分の列がそろったら自分の勝ち（相手も同時にそろっていても、動かした人の勝ち）
    const myLine = findLine(next, me);
    if (myLine !== null) {
      return { pos: next, winner: me, line: myLine, reveal: false };
    }

    next.current = other(me);
    return { pos: next, winner: null, line: null, reveal: false };
  }

  // =====================================================================
  // 2. CP（コンピュータ）
  // =====================================================================

  const WIN_SCORE = 1000;

  // 勝負がついていない局面の「よさ」を点数にする（cpu から見て）。
  // 並びごとに、相手のコマがなく自分のコマだけがあればプラス、逆ならマイナス。
  // 2つそろいかけている並びは大きく数える（1個→1点、2個→4点）。
  function evaluate(pos, cpu) {
    let score = 0;
    for (const line of LINES) {
      let mine = 0;
      let theirs = 0;
      for (const [row, col] of line) {
        const top = topPiece(pos, row, col);
        if (top === null) {
          continue;
        }
        if (top.player === cpu) {
          mine++;
        } else {
          theirs++;
        }
      }
      if (theirs === 0) {
        score += mine * mine;
      }
      if (mine === 0) {
        score -= theirs * theirs;
      }
    }
    return score;
  }

  // ミニマックス法（アルファベータ法つき）。
  // 「CP は点数がいちばん高い手を、人はいちばん低い手を選ぶ」と考えて depth 手先まで読む。
  // 自分で自分を呼ぶ関数（再帰）。
  // alpha / beta は「これ以上読んでも結果が変わらない手」を省くための目印。
  function minimax(pos, depth, alpha, beta, cpu) {
    const moves = listMoves(pos);
    if (moves.length === 0) {
      // 打てる手がない人の負け
      return pos.current === cpu ? -WIN_SCORE : WIN_SCORE;
    }
    if (depth === 0) {
      return evaluate(pos, cpu);
    }

    const cpuTurn = pos.current === cpu;
    let best = cpuTurn ? -Infinity : Infinity;

    for (const move of moves) {
      const result = applyMove(pos, move);
      let score;
      if (result.winner !== null) {
        // 早く勝つほど・遅く負けるほどよい（depth が残っているほど早い）
        score = result.winner === cpu ? WIN_SCORE + depth : -WIN_SCORE - depth;
      } else {
        score = minimax(result.pos, depth - 1, alpha, beta, cpu);
      }

      if (cpuTurn) {
        best = Math.max(best, score); // Python の max(best, score)
        alpha = Math.max(alpha, best);
      } else {
        best = Math.min(best, score);
        beta = Math.min(beta, best);
      }
      if (alpha >= beta) {
        break; // この先は読まなくても結果が変わらない
      }
    }
    return best;
  }

  // リストからランダムに1つ選ぶ（Python の random.choice）
  function randomChoice(list) {
    return list[Math.floor(Math.random() * list.length)];
  }

  // CP の手を決める
  function chooseCpuMove(pos, depth) {
    const moves = listMoves(pos);
    if (depth === 0) {
      return randomChoice(moves);
    }

    // いちばん点数が高い手を集めて、その中からランダムに選ぶ（毎回同じ手にならないように）
    let bestScore = -Infinity;
    let bestMoves = [];
    for (const move of moves) {
      const result = applyMove(pos, move);
      let score;
      if (result.winner !== null) {
        score = result.winner === pos.current ? WIN_SCORE + depth : -WIN_SCORE - depth;
      } else {
        score = minimax(result.pos, depth - 1, -Infinity, Infinity, pos.current);
      }
      if (score > bestScore) {
        bestScore = score;
        bestMoves = [move];
      } else if (score === bestScore) {
        bestMoves.push(move);
      }
    }
    return randomChoice(bestMoves);
  }

  // =====================================================================
  // 3. 画面
  // =====================================================================

  let state; // 画面の状態。newGame() で中身を作る
  let modeKey = null; // 選んだモード（"pvp" / "easy" / "normal" / "hard"）。null ならモード選択画面
  let firstPlayer = 0; // 先手（始める前に選ぶ）
  let gameCount = 0; // 何回目のゲームか（古い CP の予約を無視するのに使う）
  let area; // 遊ぶ場所の <div>

  function newGame() {
    gameCount++;
    state = {
      pos: newPosition(firstPlayer), // 盤・手元・だれの番か
      selected: null, // 選んでいるコマ。{ from: "hand", size } か { from: "board", row, col }
      winner: null, // 勝った人（0 か 1）。引き分けは "draw"
      winLine: null, // そろった並び（光らせる用）
      message: "", // 勝ち負けの理由
      lastMove: null, // 最後に打たれた手（どこからどこへ動いたか見せる用）
    };
    scheduleCpu();
  }

  function isCpuTurn() {
    return MODES[modeKey].cpu && state.winner === null && state.pos.current === CPU_PLAYER;
  }

  // CP の番なら、2秒後に CP が打つように予約する。
  // setTimeout(関数, ミリ秒) は「あとでこれを動かして」という予約。
  // Python の time.sleep と違って、待っている間も画面は止まらない。
  function scheduleCpu() {
    if (!isCpuTurn()) {
      return;
    }
    const thisGame = gameCount;
    setTimeout(function () {
      // 待っている間に「もう一回」や「一覧にもどる」が押されていたら何もしない
      if (thisGame !== gameCount || !isCpuTurn()) {
        return;
      }
      // 4×4 は手の数が多くて考えるのに時間がかかるので、1手浅く読む
      const depth = MODES[modeKey].depth - (N === 4 && MODES[modeKey].depth > 0 ? 1 : 0);
      const move = chooseCpuMove(state.pos, depth);
      doMove(move);
      render();
    }, CPU_WAIT);
  }

  // 手を打って、画面の状態を進める（人も CP もここを通る）
  function doMove(move) {
    const result = applyMove(state.pos, move);
    state.pos = result.pos;
    state.selected = null;
    state.lastMove = move;
    state.fresh = true; // 次に描くとき、置いたコマをポンと動かす
    Sound.play("move");

    if (result.winner !== null) {
      let message = N + "つそろった！";
      if (result.reveal) {
        message = "コマを動かしたら、下から相手の列が出てきた！";
      }
      endGame(result.winner, result.line, message);
      return;
    }

    // 次の人が打てる手がなければ、その人の負け（めったにない）
    if (listMoves(state.pos).length === 0) {
      endGame(other(state.pos.current), null, "相手が打てる手がなくなった！");
      return;
    }
    scheduleCpu();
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
    if (state.winner !== null || isCpuTurn() || player !== state.pos.current) {
      return; // 勝負がついた・CP の番・自分のコマじゃない → 何もしない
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
    if (state.winner !== null || isCpuTurn()) {
      return;
    }
    const s = state.selected;
    const top = topPiece(state.pos, row, col);

    // 1) まだ何も選んでいない → 自分のコマなら「動かすコマ」として選ぶ
    if (s === null) {
      if (top !== null && top.player === state.pos.current) {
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

    // 3) 置く場所として使う。置けないマスなら何もしない
    let move;
    let size;
    if (s.from === "hand") {
      size = s.size;
      move = { type: "hand", size: size, row: row, col: col };
    } else {
      size = topPiece(state.pos, s.row, s.col).size;
      move = { type: "move", fromRow: s.row, fromCol: s.col, row: row, col: col };
    }
    if (canPlace(state.pos, row, col, size)) {
      doMove(move);
    }
    render();
  }

  function resign() {
    // CP 戦で投了するのは人（赤）
    let loser = state.pos.current;
    if (MODES[modeKey].cpu) {
      loser = other(CPU_PLAYER);
    }
    const name = PLAYER_NAMES[loser];
    askConfirm(name + "が投了（降参）する？", function () {
      endGame(other(loser), null, name + "が投了しました");
      render();
    }, "投了する");
  }

  function draw() {
    askConfirm("引き分けにする？", function () {
      endGame("draw", null, "");
      render();
    });
  }

  // 先手を選んでから始める
  function pickFirstAndStart() {
    gameCount++; // 予約中の CP の手を無効にする
    const labels = MODES[modeKey].cpu ? ["あなた（赤）", "CP（青）"] : PLAYER_NAMES.map((n) => PlayerNames.label("kabuse-sanmoku", n));
    askFirstPlayer(area, labels, function (first) {
      firstPlayer = first;
      newGame();
      render();
    });
  }

  function playAgain() {
    pickFirstAndStart();
  }

  function chooseMode(key) {
    modeKey = key;
    pickFirstAndStart();
  }

  function backToModes() {
    gameCount++; // 予約中の CP の手を無効にする
    modeKey = null;
    render();
  }

  // ---------- 画面を描く ----------

  // コマの丸を作る。<div class="piece red size-3"></div> のようになる
  function makePiece(piece) {
    return makeElement("div", "piece " + PLAYER_CLASSES[piece.player] + " size-" + piece.size);
  }

  // 並び（[行, 列] のリスト）の中にこのマスが入っているか
  function inLine(line, row, col) {
    if (line === null) {
      return false;
    }
    return line.some(function (cell) {
      return cell[0] === row && cell[1] === col;
    });
  }

  function playerLabel(player) {
    // 名前をつけていれば「はなこ（赤）」（common.js の PlayerNames）
    if (MODES[modeKey].cpu && player === CPU_PLAYER) return PlayerNames.label("kabuse-sanmoku", PLAYER_NAMES[player], "cpu");
    return PlayerNames.label("kabuse-sanmoku", PLAYER_NAMES[player]);
  }

  // 手元のコマの列を作る
  function renderHand(player) {
    const box = makeElement("div", "hand " + PLAYER_CLASSES[player]);
    if (player === state.pos.current && state.winner === null) {
      box.classList.add("active");
    }
    box.appendChild(makeElement("div", "hand-label", playerLabel(player) + "の手元"));

    const pieces = makeElement("div", "hand-pieces");
    for (const size of state.pos.hands[player]) {
      const button = makeElement("button", "hand-slot");
      button.title = SIZE_NAMES[size];
      button.appendChild(makePiece({ player: player, size: size }));
      const s = state.selected;
      if (player === state.pos.current && s && s.from === "hand" && s.size === size) {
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

  // 1つのマスを作る
  function renderCell(row, col) {
    const cell = makeElement("button", "cell");
    const stack = state.pos.board[row][col];

    if (state.winner !== null) {
      // 勝負がついたら、重なっている下のコマも全部見せる。
      // 大きいコマ（上）から先に描くと、小さいコマ（下）が内側に重なって的のように見える。
      // Python なら for piece in reversed(stack):
      for (let i = stack.length - 1; i >= 0; i--) {
        cell.appendChild(makePiece(stack[i]));
      }
      if (stack.length >= 2) {
        cell.appendChild(makeElement("span", "stack-count", stack.length + "個"));
      }
    } else if (stack.length > 0) {
      cell.appendChild(makePiece(stack[stack.length - 1]));
    }

    const s = state.selected;
    if (s && s.from === "board" && s.row === row && s.col === col) {
      cell.classList.add("selected");
    }
    if (inLine(state.winLine, row, col)) {
      cell.classList.add("win");
    }
    // 最後の手: 置いた・動かした先と、動かす前の場所に印をつける
    const last = state.lastMove;
    if (last !== null) {
      if (last.row === row && last.col === col) {
        cell.classList.add("last-to");
      }
      if (last.type === "move" && last.fromRow === row && last.fromCol === col) {
        cell.classList.add("last-from");
      }
    }

    cell.addEventListener("click", function () {
      clickCell(row, col);
    });
    return cell;
  }

  function renderBoard() {
    const board = makeElement("div", "board");
    if (state.winner !== null) {
      board.classList.add("finished");
    }
    if (state.fresh) {
      board.classList.add("anim");
      state.fresh = false;
    }
    board.style.gridTemplateColumns = "repeat(" + N + ", 1fr)";
    for (let row = 0; row < N; row++) {
      for (let col = 0; col < N; col++) {
        board.appendChild(renderCell(row, col));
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
      status.textContent = playerLabel(state.winner) + "の勝ち！ " + state.message;
      status.classList.add(PLAYER_CLASSES[state.winner]);
    } else if (isCpuTurn()) {
      status.textContent = playerLabel(CPU_PLAYER) + "が考え中…";
      status.classList.add(PLAYER_CLASSES[CPU_PLAYER]);
    } else {
      let hint = "コマを選んでね";
      if (state.selected !== null) {
        hint = "置くマスを選んでね";
      }
      status.textContent = playerLabel(state.pos.current) + "の番です（" + hint + "）";
      status.classList.add(PLAYER_CLASSES[state.pos.current]);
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
    const modeButton = makeElement("button", "small-button", "モードを変える");
    modeButton.addEventListener("click", function () {
      // ゲームの途中なら、ポップアップでたしかめてから
      if (state.winner === null) askConfirm("モードを変える？\n今のゲームはおしまいになるよ", backToModes);
      else backToModes();
    });
    buttons.appendChild(modeButton);
    return buttons;
  }

  // 始める前のモード選択画面
  // 盤の大きさ・コマの数を選ぶボタン
  function renderVariantSelect() {
    const box = makeElement("div", "variant-select");
    const choices = [
      { label: "盤", key: "N", values: [[3, "3×3（3つそろえる）"], [4, "4×4（4つそろえる）"]] },
      { label: "コマ", key: "EACH", values: [[2, "大中小 2つずつ"], [3, "大中小 3つずつ"]] },
    ];
    for (const choice of choices) {
      const row = makeElement("div", "buttons");
      row.appendChild(makeElement("span", "variant-label", choice.label));
      for (const [value, text] of choice.values) {
        const now = choice.key === "N" ? N : EACH;
        const button = makeElement("button", "small-button" + (now === value ? " current" : ""), text);
        button.addEventListener("click", function () {
          if (choice.key === "N") {
            N = value;
            LINES = makeLines(N);
          } else {
            EACH = value;
          }
          render();
        });
        row.appendChild(button);
      }
      box.appendChild(row);
    }
    return box;
  }

  function renderModeSelect() {
    area.appendChild(renderVariantSelect());
    area.appendChild(makeElement("p", "status", "どうやって遊ぶ？"));
    const box = makeElement("div", "mode-select");
    // Object.keys(MODES) は Python の MODES.keys()
    for (const key of Object.keys(MODES)) {
      const button = makeElement("button", "big-button", MODES[key].label);
      button.addEventListener("click", function () {
        chooseMode(key);
      });
      box.appendChild(button);
    }
    area.appendChild(box);
    area.appendChild(makeElement("p", "mode-note", "CP と遊ぶときは、あなたが赤・CP が青。次の画面で先手を選べます。"));
    // 遊び方は app.js がタイトルの下に出す（howToPlay に書いてある）
  }

  // 画面を全部消して、state のとおりに描き直す
  function render() {
    area.innerHTML = "";
    if (modeKey === null) {
      renderModeSelect();
      return;
    }
    const status = renderStatus();
    area.appendChild(status);
    area.appendChild(renderHand(1));
    area.appendChild(renderBoard());
    area.appendChild(renderHand(0));
    area.appendChild(renderButtons());
    // 遊び方は app.js がタイトルの下に出す（howToPlay に書いてある）
    // 勝負がついたら1回だけお祝い（CP に負けたときはざんねん）
    if (state.winner !== null && state.winner !== "draw" && !state.cheered) {
      state.cheered = true;
      celebrate(status.textContent, MODES[modeKey].cpu && state.winner === CPU_PLAYER);
    }
  }

  const HOW_TO_PLAY = `
    <p>見えているコマを縦・横・斜めに3つそろえたら勝ち（4×4 の盤なら4つ）。</p>
    <p>コマは1人につき 大・中・小 が2つずつ（始める前に3つずつにもできる）。自分の番には、次のどれか1つをする。</p>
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
      <li>打てる手がなくなったら負け（めったにない）</li>
      <li>引き分けは自動では決まらない。決めたら「引き分けにする」を押す</li>
      <li>降参するときは「投了する」を押す。相手の勝ちになる</li>
      <li>先手は、始める前に選ぶ（ランダムもOK）</li>
    </ul>
    <p>見方: 黄色い枠＝最後に置いた場所、点線＝最後に動かす前の場所。勝負がつくと、重なっていた下のコマも的のように見える。</p>
  `;

  // ---------- GAMES に登録する ----------
  GAMES.push({
    id: "kabuse-sanmoku",
    name: "かぶせ三目",
    players: 2,
    kind: ["盤"], // 一覧の分類（盤・サイコロ・カード・パズル・わいわい）
    sides: ["赤", "青"], // 色の呼び名（名前をつけられる）
    origin: "ゴブレットゴブラーズ",
    description: "大きいコマで小さいコマをかぶせられる三目並べ。CP とも遊べる",
    howToPlay: HOW_TO_PLAY,
    start: function (gameArea) {
      area = gameArea;
      backToModes(); // まずモード選択画面を出す
    },
  });
})();
