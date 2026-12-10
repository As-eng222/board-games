// games/hoshitobi.js - 星とび（仮の名前。昔からある「星形の盤でとびこえる」遊び）
//
// 星形の盤。自分の陣地（星の角）にある10個のコマを、向かい側の角へ全部移したら勝ち。
// 自分の番には、コマを1つ動かす。
//   ・となりの空いているマスへ1歩
//   ・となりのコマ（だれのでも）をとびこえて、その先の空きマスへ。とびこえは続けてできる

(function () {
  const COLORS = ["red", "blue", "green"];
  const NAMES = ["赤", "青", "緑"];

  // マスの位置は「3つの数 x, y, z（足すと0）」で表す（六角形のマス目でよく使う書き方）。
  // 星の盤 = 「x, y, z が全部4以下」の三角形 と 「全部 -4 以上」の三角形 を重ねた形。
  const DIRS = [[1, -1, 0], [1, 0, -1], [0, 1, -1], [-1, 1, 0], [-1, 0, 1], [0, -1, 1]];

  // 角（陣地）の決め方: [どの数か, 向き]。z が 4 より大きい所 = いちばん下の角
  const CORNERS = {
    bottom: [2, 1], top: [2, -1],
    upperRight: [0, 1], lowerLeft: [0, -1],
    upperLeft: [1, 1], lowerRight: [1, -1],
  };
  // 人数ごとの「スタートの角 → ゴールの角」
  const SEATS = {
    2: [["bottom", "top"], ["top", "bottom"]],
    3: [["bottom", "top"], ["upperRight", "lowerLeft"], ["upperLeft", "lowerRight"]],
  };

  function key(c) {
    return c.join(",");
  }

  function inCorner(cell, cornerName) {
    const [index, sign] = CORNERS[cornerName];
    return cell[index] * sign > 4;
  }

  // 盤の全部のマス（121個）
  const CELLS = [];
  for (let x = -8; x <= 8; x++) {
    for (let y = -8; y <= 8; y++) {
      const z = -x - y;
      const inTriangleA = x <= 4 && y <= 4 && z <= 4;
      const inTriangleB = x >= -4 && y >= -4 && z >= -4;
      if (Math.abs(z) <= 8 && (inTriangleA || inTriangleB)) {
        CELLS.push([x, y, z]);
      }
    }
  }
  const CELL_SET = new Set(CELLS.map(key));

  // ゴールの角のいちばん先（距離の計算に使う）
  function cornerTip(cornerName) {
    const [index, sign] = CORNERS[cornerName];
    let best = null;
    for (const c of CELLS) {
      if (best === null || c[index] * sign > best[index] * sign) best = c;
    }
    return best;
  }

  function distance(a, b) {
    return Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]), Math.abs(a[2] - b[2]));
  }

  // ---------- ルール ----------

  let area;
  let state;
  let setup = null; // { players: 2 か 3, cpu: true/false }
  let gameCount = 0;
  let firstPlayer = 0; // 先手（始める前に選ぶ）

  function newGame() {
    gameCount++;
    const pieces = {}; // pieces["x,y,z"] = プレイヤー番号。Python の辞書と同じ
    const seats = SEATS[setup.players];
    seats.forEach(function (seat, player) {
      for (const c of CELLS) {
        if (inCorner(c, seat[0])) pieces[key(c)] = player;
      }
    });
    state = { pieces: pieces, current: firstPlayer, selected: null, targets: [], winner: null, last: null, moves: 0 };
    scheduleCpu();
  }

  function isEmpty(pieces, c) {
    return CELL_SET.has(key(c)) && pieces[key(c)] === undefined;
  }

  // from から行けるマスを全部さがす（1歩 と とびこえの連続）
  function reachable(pieces, from) {
    const result = [];
    for (const d of DIRS) {
      const next = [from[0] + d[0], from[1] + d[1], from[2] + d[2]];
      if (isEmpty(pieces, next)) result.push(next);
    }
    // とびこえは、行ける所を順番に広げていく（幅優先探索）
    const seen = new Set([key(from)]);
    const queue = [from];
    while (queue.length > 0) {
      const cur = queue.shift(); // Python の queue.pop(0)
      for (const d of DIRS) {
        const over = [cur[0] + d[0], cur[1] + d[1], cur[2] + d[2]];
        const land = [cur[0] + 2 * d[0], cur[1] + 2 * d[1], cur[2] + 2 * d[2]];
        if (pieces[key(over)] !== undefined && isEmpty(pieces, land) && !seen.has(key(land))) {
          seen.add(key(land));
          result.push(land);
          queue.push(land);
        }
      }
    }
    return result;
  }

  function hasWon(pieces, player) {
    const goal = SEATS[setup.players][player][1];
    let count = 0;
    for (const k in pieces) {
      if (pieces[k] === player && inCorner(k.split(",").map(Number), goal)) count++;
    }
    return count === 10;
  }

  function doMove(from, to) {
    const p = state.pieces[key(from)];
    delete state.pieces[key(from)];
    state.pieces[key(to)] = p;
    state.last = [from, to];
    state.selected = null;
    state.targets = [];
    state.moves++;
    if (hasWon(state.pieces, p)) {
      state.winner = p;
      return;
    }
    state.current = (state.current + 1) % setup.players;
    scheduleCpu();
  }

  // ---------- CP（ゴールに一番近づく手を選ぶ） ----------

  const CPU_PLAYER = 1;

  function isCpuTurn() {
    return setup.cpu && state.winner === null && state.current === CPU_PLAYER;
  }

  function chooseCpuMove(player) {
    const goal = SEATS[setup.players][player][1];
    const goalTip = cornerTip(goal);
    let best = null;
    let bestScore = -Infinity;
    for (const k in state.pieces) {
      if (state.pieces[k] !== player) continue;
      const from = k.split(",").map(Number);
      for (const to of reachable(state.pieces, from)) {
        // どれだけゴールに近づくか。ゴールに入ったコマはなるべく奥へ
        let score = distance(from, goalTip) - distance(to, goalTip);
        if (inCorner(from, goal) && !inCorner(to, goal)) score -= 5;
        // 後ろに取り残されたコマを優先して動かす
        score += distance(from, goalTip) * 0.1;
        score += Math.random() * 0.3;
        if (score > bestScore) {
          bestScore = score;
          best = [from, to];
        }
      }
    }
    return best;
  }

  function scheduleCpu() {
    if (!isCpuTurn()) return;
    const thisGame = gameCount;
    setTimeout(function () {
      if (thisGame !== gameCount || !isCpuTurn()) return;
      const move = chooseCpuMove(CPU_PLAYER);
      if (move) doMove(move[0], move[1]);
      render();
    }, 1000);
  }

  // ---------- クリック ----------

  function clickCell(c) {
    if (state.winner !== null || isCpuTurn()) return;
    const k = key(c);
    if (state.selected !== null && state.targets.some(function (t) { return key(t) === k; })) {
      doMove(state.selected, c);
    } else if (state.pieces[k] === state.current) {
      state.selected = c;
      state.targets = reachable(state.pieces, c);
    } else {
      state.selected = null;
      state.targets = [];
    }
    render();
  }

  // ---------- 画面 ----------

  // マスの画面上の位置（%）
  function position(c) {
    const px = c[0] - c[1]; // 横
    const py = c[2]; // 縦
    return { left: 50 + px * 3.9, top: 50 + py * 5.87 };
  }

  function pickFirstAndStart() {
    gameCount++;
    const labels = setup.cpu ? ["あなた（赤）", "CP（青）"] : NAMES.slice(0, setup.players).map((n) => PlayerNames.label("hoshitobi", n));
    askFirstPlayer(area, labels, function (first) {
      firstPlayer = first;
      newGame();
      render();
    });
  }

  function label(player) {
    // 名前をつけていれば「はなこ（赤）」（common.js の PlayerNames）
    return PlayerNames.label("hoshitobi", NAMES[player], setup.cpu && player === CPU_PLAYER ? "cpu" : null);
  }

  function renderSetup() {
    area.appendChild(makeElement("p", "status", "どうやって遊ぶ？"));
    const box = makeElement("div", "mode-select");
    const options = [
      { label: "2人で遊ぶ", players: 2, cpu: false },
      { label: "3人で遊ぶ", players: 3, cpu: false },
      { label: "CP と遊ぶ", players: 2, cpu: true },
    ];
    for (const option of options) {
      const button = makeElement("button", "big-button", option.label);
      button.addEventListener("click", function () {
        setup = { players: option.players, cpu: option.cpu };
        pickFirstAndStart();
      });
      box.appendChild(button);
    }
    area.appendChild(box);
    area.appendChild(makeElement("p", "mode-note", "自分のコマを押すと、行けるマスに印が出ます。"));
  }

  function render() {
    area.innerHTML = "";
    if (setup === null) {
      renderSetup();
      return;
    }

    const status = makeElement("p", "status");
    if (state.winner !== null) {
      status.textContent = label(state.winner) + "の勝ち！";
      cheerOnce(state, status.textContent);
      status.classList.add(COLORS[state.winner]);
    } else if (isCpuTurn()) {
      status.textContent = label(CPU_PLAYER) + "が考え中…";
      status.classList.add(COLORS[CPU_PLAYER]);
    } else {
      status.textContent = label(state.current) + "の番です（向かいの角へ全部運ぼう）";
      status.classList.add(COLORS[state.current]);
    }
    area.appendChild(status);

    const board = makeElement("div", "star-board");
    const targetKeys = new Set(state.targets.map(key));
    const lastKeys = state.last ? state.last.map(key) : [];
    for (const c of CELLS) {
      const k = key(c);
      const hole = makeElement("button", "star-hole");
      const pos = position(c);
      hole.style.left = pos.left + "%";
      hole.style.top = pos.top + "%";
      // 陣地の角にうすく色をつける
      SEATS[setup.players].forEach(function (seat, player) {
        if (inCorner(c, seat[1])) hole.classList.add("goal-" + COLORS[player]);
      });
      const owner = state.pieces[k];
      if (owner !== undefined) {
        hole.appendChild(makeElement("div", "star-piece " + COLORS[owner]));
      }
      if (state.selected && key(state.selected) === k) hole.classList.add("selected");
      if (targetKeys.has(k)) hole.classList.add("target");
      if (lastKeys.includes(k)) hole.classList.add("last");
      hole.addEventListener("click", function () {
        clickCell(c);
      });
      board.appendChild(hole);
    }
    area.appendChild(board);

    const buttons = makeElement("div", "buttons");
    if (state.winner !== null) {
      const again = makeElement("button", "big-button", "もう一回あそぶ");
      again.addEventListener("click", pickFirstAndStart);
      buttons.appendChild(again);
    }
    const modeButton = makeElement("button", "small-button", "モードを変える");
    modeButton.addEventListener("click", function () {
      const change = function () {
        gameCount++;
        setup = null;
        render();
      };
      // ゲームの途中なら、ポップアップでたしかめてから
      if (state.winner === null) askConfirm("モードを変える？\n今のゲームはおしまいになるよ", change);
      else change();
    });
    buttons.appendChild(modeButton);
    area.appendChild(buttons);
    area.appendChild(makeElement("p", "mode-note", "色のついた角 = その色の人のゴール。となりへ1歩か、コマをとびこえて進む（とびこえは続けてOK）。"));
  }

  GAMES.push({
    id: "hoshitobi",
    name: "星とび",
    players: "2〜3",
    kind: ["盤"], // 一覧の分類（盤・サイコロ・カード・パズル・わいわい）
    sides: ["赤", "青", "緑"], // 色の呼び名（名前をつけられる）
    origin: "ダイヤモンドゲーム（チャイニーズチェッカー）",
    description: "星形の盤で、コマをとびこえながら向かいの角まで全部運ぶ",
    howToPlay:
      '<p>星形の盤で、自分の角にある10個のコマを、向かい側の角へ全部運んだら勝ち。2人か3人で遊ぶ（CPとも遊べる）。</p><ul><li>自分の番には、コマを1つ動かす</li><li>となりの空いているマスへ1歩すすめる</li><li>となりのコマ（だれのでもいい）をとびこえて、その先の空きマスへ行ける。とびこえは続けて何回でもできる</li><li>とびこえたコマは取られない。相手のコマも、はしごのように使おう</li></ul>',
    start: function (gameArea) {
      area = gameArea;
      gameCount++;
      setup = null;
      render();
    },
  });
})();
