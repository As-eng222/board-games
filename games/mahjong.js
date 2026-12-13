// games/mahjong.js - 麻雀（日本のリーチ麻雀）
//
// 4人で遊ぶ。牌は 34種類 × 4枚 = 136枚。
// 手牌 13枚に 1枚ツモって 14枚にし、「3枚のまとまり × 4 ＋ 同じ牌 2枚」ができたら あがり。
// あがるには「役」が1つ以上いる。点数は「翻（はん）」と「符（ふ）」で計算する。
//
// 牌の番号 id は 0〜135。種類 kind = id を 4 でわった数（0〜33）。
//   0〜8 = 萬子(1〜9)、9〜17 = 筒子(1〜9)、18〜26 = 索子(1〜9)、27〜30 = 東南西北、31〜33 = 白發中
// 赤ドラは 5萬・5筒・5索 の1枚ずつ（id 16・52・88）。
//
// 進め方は table.js にまかせる（CPU / オンライン）。ここにはルールと画面だけを書く。
// Python でいうと、牌は int、手牌は list[int]、「種類ごとの枚数」は list[int]（長さ34）で数える。

(function () {
  const HONORS = ["東", "南", "西", "北", "白", "發", "中"];
  const SUIT_CHAR = ["萬", "筒", "索"];
  const WIND = ["東", "南", "西", "北"];
  const AKA = [16, 52, 88];
  const DRAGONS = [31, 32, 33];
  const GREEN = [19, 20, 21, 23, 25, 32]; // 2・3・4・6・8索と發（緑一色）

  // ---------- 牌の小さな部品 ----------

  const kindOf = (id) => id >> 2; // 4でわる（小数を切りすてる）
  const isHonor = (k) => k >= 27;
  const isTerm = (k) => k < 27 && (k % 9 === 0 || k % 9 === 8);
  const isYaochu = (k) => isHonor(k) || isTerm(k); // 1・9・字牌
  const suitOf = (k) => (k < 27 ? Math.floor(k / 9) : 3);
  const numOf = (k) => (k % 9) + 1;

  function tileName(k) {
    if (k < 27) return numOf(k) + SUIT_CHAR[suitOf(k)];
    return HONORS[k - 27];
  }

  // ドラ表示牌の「次」がドラ
  function doraOf(k) {
    if (k < 27) return suitOf(k) * 9 + ((k % 9) + 1) % 9;
    if (k < 31) return 27 + ((k - 27 + 1) % 4);
    return 31 + ((k - 31 + 1) % 3);
  }

  function countsOf(ids) {
    const c = new Array(34).fill(0);
    ids.forEach((id) => c[kindOf(id)]++);
    return c;
  }

  function shuffle(a) {
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const t = a[i];
      a[i] = a[j];
      a[j] = t;
    }
    return a;
  }

  function sortIds(ids) {
    return ids.slice().sort((a, b) => a - b);
  }

  // ---------- あがりの形 ----------

  // 「同じ牌2枚（頭）＋ 3枚のまとまり」に分ける方法を全部さがす
  function decompose(c) {
    const out = [];
    for (let p = 0; p < 34; p++) {
      if (c[p] < 2) continue;
      c[p] -= 2;
      const groups = [];
      (function rec(i) {
        while (i < 34 && c[i] === 0) i++;
        if (i === 34) {
          out.push({ pair: p, groups: groups.slice() });
          return;
        }
        if (c[i] >= 3) {
          c[i] -= 3;
          groups.push({ t: "trip", k: i });
          rec(i);
          groups.pop();
          c[i] += 3;
        }
        if (i < 27 && i % 9 <= 6 && c[i + 1] > 0 && c[i + 2] > 0) {
          c[i]--;
          c[i + 1]--;
          c[i + 2]--;
          groups.push({ t: "seq", k: i });
          rec(i);
          groups.pop();
          c[i]++;
          c[i + 1]++;
          c[i + 2]++;
        }
      })(0);
      c[p] += 2;
    }
    return out;
  }

  function isChiitoi(c) {
    let pairs = 0;
    for (let k = 0; k < 34; k++) {
      if (c[k] === 2) pairs++;
      else if (c[k] !== 0) return false;
    }
    return pairs === 7;
  }

  const YAOCHU = [0, 8, 9, 17, 18, 26, 27, 28, 29, 30, 31, 32, 33];
  function isKokushi(c) {
    let total = 0;
    for (let k = 0; k < 34; k++) {
      if (c[k] && YAOCHU.indexOf(k) < 0) return false;
      total += c[k];
    }
    return total === 14 && YAOCHU.every((k) => c[k] >= 1);
  }

  // 形だけ見て、あがりか（役があるかは別）
  function isAgariShape(c, meldCount) {
    if (meldCount === 0 && (isChiitoi(c) || isKokushi(c))) return true;
    return decompose(c).length > 0;
  }

  // 13枚（鳴いていれば少ない）で待っている牌の種類
  function waitsOf(ids, meldCount) {
    const c = countsOf(ids);
    const w = [];
    for (let k = 0; k < 34; k++) {
      if (c[k] >= 4) continue;
      c[k]++;
      if (isAgariShape(c, meldCount)) w.push(k);
      c[k]--;
    }
    return w;
  }

  // ---------- シャンテン数（あと何枚でテンパイか。CPU が使う） ----------

  function shantenNormal(c, meldCount) {
    const need = 4 - meldCount;
    let best = 8;
    (function dfs(i, sets, taatsu, pair) {
      while (i < 34 && c[i] === 0) i++;
      if (i >= 34) {
        const t = Math.min(taatsu, need - sets);
        const sh = 2 * (need - sets) - t - pair;
        if (sh < best) best = sh;
        return;
      }
      if (c[i] >= 3) {
        c[i] -= 3;
        dfs(i, sets + 1, taatsu, pair);
        c[i] += 3;
      }
      if (i < 27 && i % 9 <= 6 && c[i + 1] && c[i + 2]) {
        c[i]--;
        c[i + 1]--;
        c[i + 2]--;
        dfs(i, sets + 1, taatsu, pair);
        c[i]++;
        c[i + 1]++;
        c[i + 2]++;
      }
      if (c[i] >= 2) {
        c[i] -= 2;
        if (!pair) dfs(i, sets, taatsu, 1);
        dfs(i, sets, taatsu + 1, pair);
        c[i] += 2;
      }
      if (i < 27 && i % 9 <= 7 && c[i + 1]) {
        c[i]--;
        c[i + 1]--;
        dfs(i, sets, taatsu + 1, pair);
        c[i]++;
        c[i + 1]++;
      }
      if (i < 27 && i % 9 <= 6 && c[i + 2]) {
        c[i]--;
        c[i + 2]--;
        dfs(i, sets, taatsu + 1, pair);
        c[i]++;
        c[i + 2]++;
      }
      c[i]--;
      dfs(i, sets, taatsu, pair);
      c[i]++;
    })(0, 0, 0, 0);
    return best;
  }

  function shanten(c, meldCount) {
    let s = shantenNormal(c, meldCount);
    if (meldCount === 0) {
      let pairs = 0;
      let kinds = 0;
      let yao = 0;
      let yaoPair = 0;
      for (let k = 0; k < 34; k++) {
        if (c[k] >= 1) kinds++;
        if (c[k] >= 2) pairs++;
        if (YAOCHU.indexOf(k) >= 0 && c[k] >= 1) {
          yao++;
          if (c[k] >= 2) yaoPair = 1;
        }
      }
      s = Math.min(s, 6 - pairs + Math.max(0, 7 - kinds), 13 - yao - yaoPair);
    }
    return s;
  }

  // ---------- 役と点数 ----------

  function seatWind(s, seat) {
    return 27 + ((seat - s.dealer + 4) % 4);
  }

  function isYakuhai(s, seat, k) {
    return DRAGONS.indexOf(k) >= 0 || k === seatWind(s, seat) || k === 27 + s.roundWind;
  }

  // 鳴いた面子を「まとまり」の形にする
  function meldGroups(melds) {
    return melds.map(function (m) {
      const k = kindOf(m.tiles[0]);
      if (m.type === "chi") {
        return { t: "seq", k: Math.min.apply(null, m.tiles.map(kindOf)), open: true };
      }
      return { t: "trip", k: k, open: m.type !== "ankan", kan: m.type !== "pon" };
    });
  }

  function limitName(base, han, yakuman) {
    if (yakuman >= 2) return yakuman + "倍役満";
    if (yakuman === 1) return "役満";
    if (han >= 13) return "数え役満";
    if (base >= 6000) return "三倍満";
    if (base >= 4000) return "倍満";
    if (base >= 3000) return "跳満";
    if (base >= 2000) return "満貫";
    return "";
  }

  function baseOf(han, fu, yakuman) {
    if (yakuman) return 8000 * yakuman;
    if (han >= 13) return 8000;
    if (han >= 11) return 6000;
    if (han >= 8) return 4000;
    if (han >= 6) return 3000;
    if (han >= 5) return 2000;
    return Math.min(2000, fu * Math.pow(2, han + 2));
  }

  const up100 = (n) => Math.ceil(n / 100) * 100;

  // 牌の状況でつく役（どの形でも同じ）
  function situationYaku(s, seat, ctx, menzen) {
    const y = [];
    if (s.riichi[seat] === 2) y.push(["ダブル立直", 2]);
    else if (s.riichi[seat]) y.push(["立直", 1]);
    if (s.riichi[seat] && s.ippatsu[seat]) y.push(["一発", 1]);
    if (menzen && ctx.tsumo) y.push(["門前清自摸和", 1]);
    if (ctx.haitei) y.push(["海底摸月", 1]);
    if (ctx.houtei) y.push(["河底撈魚", 1]);
    if (ctx.rinshan) y.push(["嶺上開花", 1]);
    if (ctx.chankan) y.push(["槍槓", 1]);
    return y;
  }

  function situationYakuman(s, seat, ctx) {
    const y = [];
    if (ctx.tsumo && s.firstGo[seat] && !s.callMade) {
      y.push(seat === s.dealer ? ["天和", 1] : ["地和", 1]);
    }
    return y;
  }

  // 1つの分け方（または七対子）の役を数える
  function scoreShape(s, seat, info) {
    const { groups, pair, wait, menzen, ctx, allKinds } = info;
    const yakuman = situationYakuman(s, seat, ctx);
    const yaku = [];
    const trips = groups.filter((g) => g.t === "trip");
    const seqs = groups.filter((g) => g.t === "seq");
    const closedTrips = trips.filter((g) => !g.open).length;
    const kans = trips.filter((g) => g.kan).length;
    const tripKinds = trips.map((g) => g.k);
    const hasTrip = (k) => tripKinds.indexOf(k) >= 0;
    const suits = {};
    allKinds.forEach((k) => (suits[suitOf(k)] = true));
    const numberSuits = [0, 1, 2].filter((x) => suits[x]);
    const hasHonor = !!suits[3];

    // 役満
    if (allKinds.every(isHonor)) yakuman.push(["字一色", 1]);
    if (allKinds.every((k) => GREEN.indexOf(k) >= 0)) yakuman.push(["緑一色", 1]);
    if (allKinds.every(isTerm)) yakuman.push(["清老頭", 1]);
    if (groups.length === 4) {
      if (closedTrips === 4) yakuman.push(["四暗刻", 1]);
      if (DRAGONS.every(hasTrip)) yakuman.push(["大三元", 1]);
      const windTrips = [27, 28, 29, 30].filter(hasTrip).length;
      if (windTrips === 4) yakuman.push(["大四喜", 1]);
      else if (windTrips === 3 && pair >= 27 && pair <= 30) yakuman.push(["小四喜", 1]);
      if (kans === 4) yakuman.push(["四槓子", 1]);
      if (menzen && numberSuits.length === 1 && !hasHonor) {
        const c = new Array(9).fill(0);
        allKinds.forEach((k) => c[k % 9]++);
        if (c[0] >= 3 && c[8] >= 3 && c.every((n) => n >= 1)) yakuman.push(["九蓮宝燈", 1]);
      }
    }
    if (yakuman.length) {
      const n = yakuman.reduce((a, y) => a + y[1], 0);
      return { yaku: yakuman, han: 0, fu: 0, yakuman: n, base: 8000 * n };
    }

    // ふつうの役
    situationYaku(s, seat, ctx, menzen).forEach((y) => yaku.push(y));
    if (allKinds.every((k) => !isYaochu(k))) yaku.push(["断幺九", 1]);
    const chiitoi = groups.length === 0;
    if (chiitoi) yaku.push(["七対子", 2]);

    let pinfu = false;
    if (!chiitoi) {
      pinfu = menzen && seqs.length === 4 && !isYakuhai(s, seat, pair) && wait === "ryanmen";
      if (pinfu) yaku.push(["平和", 1]);
      DRAGONS.forEach(function (k) {
        if (hasTrip(k)) yaku.push(["役牌 " + HONORS[k - 27], 1]);
      });
      if (hasTrip(seatWind(s, seat))) yaku.push(["自風 " + WIND[seatWind(s, seat) - 27], 1]);
      if (hasTrip(27 + s.roundWind)) yaku.push(["場風 " + WIND[s.roundWind], 1]);
      if (menzen) {
        const cnt = {};
        seqs.forEach((g) => (cnt[g.k] = (cnt[g.k] || 0) + 1));
        let peiko = 0;
        Object.keys(cnt).forEach((k) => (peiko += Math.floor(cnt[k] / 2)));
        if (peiko === 2) yaku.push(["二盃口", 3]);
        else if (peiko === 1) yaku.push(["一盃口", 1]);
      }
      const seqK = seqs.map((g) => g.k);
      for (let n = 0; n < 7; n++) {
        if (seqK.indexOf(n) >= 0 && seqK.indexOf(9 + n) >= 0 && seqK.indexOf(18 + n) >= 0) {
          yaku.push(["三色同順", menzen ? 2 : 1]);
          break;
        }
      }
      for (let n = 0; n < 9; n++) {
        if (hasTrip(n) && hasTrip(9 + n) && hasTrip(18 + n)) yaku.push(["三色同刻", 2]);
      }
      for (let su = 0; su < 3; su++) {
        if ([0, 3, 6].every((d) => seqK.indexOf(su * 9 + d) >= 0)) yaku.push(["一気通貫", menzen ? 2 : 1]);
      }
      if (trips.length === 4) yaku.push(["対々和", 2]);
      if (closedTrips === 3) yaku.push(["三暗刻", 2]);
      if (kans === 3) yaku.push(["三槓子", 2]);
      if (DRAGONS.filter(hasTrip).length === 2 && DRAGONS.indexOf(pair) >= 0) yaku.push(["小三元", 2]);
      const groupHasYao = (g) => (g.t === "seq" ? numOf(g.k) === 1 || numOf(g.k) === 7 : isYaochu(g.k));
      if (seqs.length && groups.every(groupHasYao) && isYaochu(pair)) {
        if (hasHonor) yaku.push(["混全帯幺九", menzen ? 2 : 1]);
        else yaku.push(["純全帯幺九", menzen ? 3 : 2]);
      }
    }
    if (allKinds.every(isYaochu) && !allKinds.every(isHonor)) yaku.push(["混老頭", 2]);
    if (numberSuits.length === 1) {
      if (hasHonor) yaku.push(["混一色", menzen ? 3 : 2]);
      else yaku.push(["清一色", menzen ? 6 : 5]);
    }
    if (yaku.length === 0) return null; // 役なし

    // 符
    let fu;
    if (chiitoi) fu = 25;
    else if (pinfu) fu = ctx.tsumo ? 20 : 30;
    else {
      fu = 20;
      if (menzen && !ctx.tsumo) fu += 10;
      if (ctx.tsumo) fu += 2;
      groups.forEach(function (g) {
        if (g.t !== "trip") return;
        let f = 2;
        if (isYaochu(g.k)) f *= 2;
        if (!g.open) f *= 2;
        if (g.kan) f *= 4;
        fu += f;
      });
      if (DRAGONS.indexOf(pair) >= 0) fu += 2;
      if (pair === seatWind(s, seat)) fu += 2;
      if (pair === 27 + s.roundWind) fu += 2;
      if (wait === "kanchan" || wait === "penchan" || wait === "tanki") fu += 2;
      fu = Math.ceil(fu / 10) * 10;
      if (fu === 20) fu = 30; // 鳴いた平和形
    }
    const han = yaku.reduce((a, y) => a + y[1], 0);
    return { yaku: yaku, han: han, fu: fu, yakuman: 0 };
  }

  // seat が winId であがったときの、いちばん高い点の数え方。あがれなければ null
  // ctx = { tsumo, haitei, houtei, rinshan, chankan }
  function evaluateWin(s, seat, winId, ctx) {
    const hand = ctx.tsumo ? s.hands[seat].slice() : s.hands[seat].concat([winId]);
    const melds = s.melds[seat];
    const c = countsOf(hand);
    const menzen = melds.every((m) => m.type === "ankan");
    const winK = kindOf(winId);
    const mg = meldGroups(melds);
    const meldKinds = [];
    melds.forEach((m) => m.tiles.forEach((id) => meldKinds.push(kindOf(id))));
    const handKinds = hand.map(kindOf);
    const allKinds = handKinds.concat(meldKinds);
    const cands = [];

    if (menzen && isKokushi(c)) {
      const y = situationYakuman(s, seat, ctx);
      y.push(["国士無双", 1]);
      const n = y.reduce((a, x) => a + x[1], 0);
      cands.push({ yaku: y, han: 0, fu: 0, yakuman: n });
    }
    if (menzen && melds.length === 0 && isChiitoi(c)) {
      const r = scoreShape(s, seat, { groups: [], pair: -1, wait: "tanki", menzen, ctx, allKinds });
      if (r) cands.push(r);
    }
    decompose(c).forEach(function (d) {
      // あがり牌がどのまとまりに入ったか（待ちの形）で、符や役が変わるので全部ためす
      const slots = [];
      if (d.pair === winK) slots.push({ wait: "tanki", idx: -1 });
      d.groups.forEach(function (g, i) {
        if (g.t === "trip" && g.k === winK) slots.push({ wait: "shanpon", idx: i });
        if (g.t === "seq" && winK >= g.k && winK <= g.k + 2) {
          const pos = winK - g.k;
          let w = "ryanmen";
          if (pos === 1) w = "kanchan";
          else if (pos === 0 && numOf(g.k) === 7) w = "penchan";
          else if (pos === 2 && numOf(g.k) === 1) w = "penchan";
          slots.push({ wait: w, idx: i });
        }
      });
      slots.forEach(function (sl) {
        const groups = d.groups.map(function (g, i) {
          // ロンで刻子ができたときは、その刻子は「明刻」あつかい
          return { t: g.t, k: g.k, open: g.t === "trip" && i === sl.idx && !ctx.tsumo, kan: false };
        });
        const all = groups.concat(mg);
        const r = scoreShape(s, seat, { groups: all, pair: d.pair, wait: sl.wait, menzen, ctx, allKinds });
        if (r) cands.push(r);
      });
    });
    if (!cands.length) return null;

    // ドラ（役ではないので、役がないとあがれない）
    const allIds = hand.slice();
    melds.forEach((m) => m.tiles.forEach((id) => allIds.push(id)));
    let dora = 0;
    let ura = 0;
    let aka = 0;
    doraIndicators(s).forEach(function (ind) {
      const d = doraOf(kindOf(ind));
      allIds.forEach((id) => kindOf(id) === d && dora++);
    });
    if (s.riichi[seat]) {
      uraIndicators(s).forEach(function (ind) {
        const d = doraOf(kindOf(ind));
        allIds.forEach((id) => kindOf(id) === d && ura++);
      });
    }
    if (s.aka) allIds.forEach((id) => AKA.indexOf(id) >= 0 && aka++);

    let best = null;
    cands.forEach(function (r) {
      const yaku = r.yaku.slice();
      let han = r.han;
      if (!r.yakuman) {
        if (dora) yaku.push(["ドラ", dora]);
        if (aka) yaku.push(["赤ドラ", aka]);
        if (ura) yaku.push(["裏ドラ", ura]);
        han += dora + aka + ura;
      }
      const base = baseOf(han, r.fu, r.yakuman);
      const x = { yaku, han, fu: r.fu, yakuman: r.yakuman, base };
      if (!best || base > best.base || (base === best.base && han > best.han)) best = x;
    });
    best.limit = limitName(best.base, best.han, best.yakuman);
    return best;
  }

  function doraIndicators(s) {
    const out = [];
    for (let i = 0; i < s.doraCount; i++) out.push(s.dead[4 + 2 * i]);
    return out;
  }

  function uraIndicators(s) {
    const out = [];
    for (let i = 0; i < s.doraCount; i++) out.push(s.dead[5 + 2 * i]);
    return out;
  }

  // ---------- 局の始まり ----------

  function setup(names, first, opts) {
    const s = {
      names: names,
      aka: !opts || opts.aka !== "off",
      length: (opts && opts.length) || "hanchan",
      scores: [25000, 25000, 25000, 25000],
      startDealer: first,
      dealer: first,
      roundWind: 0,
      kyoku: 0,
      honba: 0,
      kyotaku: 0,
      over: false,
      ranking: null,
      handNo: 0,
    };
    newHand(s);
    return s;
  }

  function newHand(s) {
    const ids = shuffle(Array.from({ length: 136 }, (_, i) => i));
    s.dead = ids.splice(0, 14); // 王牌（ドラ表示・嶺上牌）
    s.wall = ids;
    s.hands = [[], [], [], []];
    for (let r = 0; r < 13; r++) for (let p = 0; p < 4; p++) s.hands[(s.dealer + p) % 4].push(s.wall.shift());
    s.melds = [[], [], [], []];
    s.discards = [[], [], [], []];
    s.riichi = [0, 0, 0, 0];
    s.ippatsu = [false, false, false, false];
    s.furitenTemp = [false, false, false, false];
    s.furitenRiichi = [false, false, false, false];
    s.firstGo = [true, true, true, true];
    s.callMade = false;
    s.kanBy = [0, 0, 0, 0];
    s.doraCount = 1;
    s.pendingDora = 0;
    s.rinshanUsed = 0;
    s.riichiDeclare = -1;
    s.firstWinds = [];
    s.claim = null;
    s.result = null;
    s.lastDiscard = null;
    s.banned = [];
    s.handNo++;
    draw(s, s.dealer, false);
  }

  // 目立たせたい出来事（リーチ・ポン・チー・カン・ツモ・ロン）を覚えておく。画面で大きく出す
  function announce(s, seat, type) {
    s.evN = (s.evN || 0) + 1;
    s.event = { id: s.evN, seat: seat, type: type, step: s.step || 0 };
  }

  function kanCount(s) {
    return s.kanBy.reduce((a, b) => a + b, 0);
  }

  function draw(s, seat, rinshan) {
    let id;
    if (rinshan) {
      id = s.dead[s.rinshanUsed++];
      s.wall.pop(); // 王牌が14枚のままになるように、山の最後を1枚へらす
    } else id = s.wall.shift();
    s.hands[seat].push(id);
    s.drawn = id;
    s.rinshanDraw = !!rinshan;
    s.current = seat;
    s.phase = "turn";
    s.banned = [];
  }

  // ---------- 自分の番にできること ----------

  function canTsumo(s, seat) {
    if (s.drawn === null) return null;
    return evaluateWin(s, seat, s.drawn, {
      tsumo: true,
      haitei: s.wall.length === 0 && !s.rinshanDraw,
      rinshan: s.rinshanDraw,
    });
  }

  function canKyushu(s, seat) {
    if (!s.firstGo[seat] || s.callMade || s.drawn === null) return false;
    const c = countsOf(s.hands[seat]);
    return YAOCHU.filter((k) => c[k] > 0).length >= 9;
  }

  // リーチできるなら、切ってテンパイになる牌の id の配列
  function riichiDiscards(s, seat) {
    if (s.riichi[seat] || s.drawn === null) return [];
    if (!s.melds[seat].every((m) => m.type === "ankan")) return [];
    if (s.scores[seat] < 1000 || s.wall.length < 4) return [];
    const hand = s.hands[seat];
    const out = [];
    const seen = {};
    hand.forEach(function (id) {
      const k = kindOf(id);
      const rest = hand.filter((x) => x !== id);
      if (!(k in seen)) seen[k] = waitsOf(rest, s.melds[seat].length).length > 0;
      if (seen[k]) out.push(id);
    });
    return out;
  }

  function ankanKinds(s, seat) {
    if (s.drawn === null || s.wall.length === 0 || kanCount(s) >= 4) return [];
    const hand = s.hands[seat];
    const c = countsOf(hand);
    const out = [];
    for (let k = 0; k < 34; k++) {
      if (c[k] !== 4) continue;
      if (s.riichi[seat]) {
        // リーチ後は、ツモった牌で、待ちが変わらないときだけ
        if (kindOf(s.drawn) !== k) continue;
        const before = waitsOf(hand.filter((id) => id !== s.drawn), s.melds[seat].length).join();
        const after = waitsOf(hand.filter((id) => kindOf(id) !== k), s.melds[seat].length + 1).join();
        if (before !== after || !before) continue;
      }
      out.push(k);
    }
    return out;
  }

  function kakanKinds(s, seat) {
    if (s.drawn === null || s.riichi[seat] || s.wall.length === 0 || kanCount(s) >= 4) return [];
    const c = countsOf(s.hands[seat]);
    return s.melds[seat].filter((m) => m.type === "pon" && c[kindOf(m.tiles[0])] > 0).map((m) => kindOf(m.tiles[0]));
  }

  // ---------- 捨てた牌に対して、ほかの人ができること ----------

  function furiten(s, seat) {
    if (s.furitenTemp[seat] || s.furitenRiichi[seat]) return true;
    const w = waitsOf(s.hands[seat], s.melds[seat].length);
    return s.discards[seat].some((d) => w.indexOf(kindOf(d.id)) >= 0);
  }

  function canRon(s, seat, id, ctx) {
    const c = countsOf(s.hands[seat]);
    c[kindOf(id)]++;
    if (!isAgariShape(c, s.melds[seat].length)) return null;
    if (furiten(s, seat)) return null;
    return evaluateWin(s, seat, id, Object.assign({ tsumo: false }, ctx));
  }

  // 喰い替え（鳴いてすぐ同じ形を切る）でだめな牌の種類
  function bannedAfter(type, calledK, tileKinds) {
    if (type === "pon") return [calledK];
    const all = tileKinds.concat([calledK]).sort((a, b) => a - b);
    const out = [calledK];
    if (calledK === all[0] && numOf(calledK) <= 6) out.push(calledK + 3);
    if (calledK === all[2] && numOf(calledK) >= 4) out.push(calledK - 3);
    return out;
  }

  function pickTiles(hand, kinds) {
    const used = [];
    for (const k of kinds) {
      // 赤5はなるべく手に残す
      const cands = hand.filter((id) => kindOf(id) === k && used.indexOf(id) < 0).sort((a, b) => (AKA.indexOf(a) >= 0) - (AKA.indexOf(b) >= 0));
      if (!cands.length) return null;
      used.push(cands[0]);
    }
    return used;
  }

  function claimOptionsFor(s, p, from, id) {
    const k = kindOf(id);
    const last = s.wall.length === 0;
    const opts = [];
    const ron = canRon(s, p, id, { houtei: last });
    if (ron) opts.push({ type: "ron" });
    if (last || s.riichi[p]) return opts;
    const hand = s.hands[p];
    const c = countsOf(hand);
    const leftOk = (tiles, type) => {
      const rest = hand.filter((x) => tiles.indexOf(x) < 0);
      const ban = bannedAfter(type, k, tiles.map(kindOf));
      return rest.some((x) => ban.indexOf(kindOf(x)) < 0);
    };
    if (c[k] >= 2) {
      const t = pickTiles(hand, [k, k]);
      if (leftOk(t, "pon")) opts.push({ type: "pon", tiles: t });
    }
    if (c[k] >= 3 && kanCount(s) < 4) opts.push({ type: "minkan", tiles: pickTiles(hand, [k, k, k]) });
    if (p === (from + 1) % 4 && k < 27) {
      const n = k % 9;
      [
        [-2, -1],
        [-1, 1],
        [1, 2],
      ].forEach(function (d) {
        const a = n + d[0];
        const b = n + d[1];
        if (a < 0 || b > 8) return;
        const t = pickTiles(hand, [k + d[0], k + d[1]]);
        if (t && leftOk(t, "chi")) opts.push({ type: "chi", tiles: t });
      });
    }
    return opts;
  }

  // ---------- 牌を捨てる ----------

  function discardTile(s, seat, id, riichi) {
    const hand = s.hands[seat];
    hand.splice(hand.indexOf(id), 1);
    const tsumogiri = id === s.drawn;
    s.discards[seat].push({ id: id, riichi: riichi, called: false, tsumogiri: tsumogiri });
    if (riichi) {
      s.riichi[seat] = s.firstGo[seat] && !s.callMade ? 2 : 1;
      s.ippatsu[seat] = true;
      s.riichiDeclare = seat;
      announce(s, seat, "riichi");
    } else if (s.ippatsu[seat]) s.ippatsu[seat] = false;
    s.furitenTemp[seat] = false;
    if (s.firstGo[seat] && !s.callMade) s.firstWinds.push(kindOf(id));
    s.firstGo[seat] = false;
    s.drawn = null;
    s.banned = [];
    if (s.pendingDora) {
      s.doraCount += s.pendingDora;
      s.pendingDora = 0;
    }
    s.lastDiscard = { seat: seat, id: id };
    const options = {};
    let any = false;
    for (let d = 1; d < 4; d++) {
      const p = (seat + d) % 4;
      const o = claimOptionsFor(s, p, seat, id);
      if (o.length) {
        options[p] = o;
        any = true;
      }
    }
    if (any) {
      s.phase = "claim";
      s.claim = { options: options, responses: {}, from: seat, id: id };
    } else afterDiscard(s);
  }

  // だれも鳴かなかった / ロンしなかった
  function afterDiscard(s) {
    s.claim = null;
    if (s.riichiDeclare >= 0) {
      s.scores[s.riichiDeclare] -= 1000;
      s.kyotaku++;
      s.riichiDeclare = -1;
    }
    if (s.riichi.every(Boolean)) return abortive(s, "四家立直");
    if (s.firstWinds.length === 4 && !s.callMade && s.firstWinds.every((k) => k === s.firstWinds[0] && k >= 27 && k <= 30)) {
      return abortive(s, "四風連打");
    }
    if (kanCount(s) === 4 && s.kanBy.filter(Boolean).length > 1) return abortive(s, "四開槓");
    if (s.wall.length === 0) return exhaustive(s);
    draw(s, (s.lastDiscard.seat + 1) % 4, false);
    autoRiichiDiscard(s);
  }

  // リーチしていて、ツモもカンもできんときは、自動でツモ切り
  function autoRiichiDiscard(s) {
    const seat = s.current;
    if (s.phase !== "turn" || !s.riichi[seat]) return;
    if (canTsumo(s, seat) || ankanKinds(s, seat).length) return;
    discardTile(s, seat, s.drawn, false);
  }

  function breakIppatsu(s) {
    s.callMade = true;
    s.ippatsu = [false, false, false, false];
  }

  // ---------- 局の終わり ----------

  function finishHand(s, result, renchan, honbaUp) {
    s.result = result;
    s.result.renchan = renchan;
    s.nextHonba = honbaUp ? s.honba + 1 : 0;
    s.phase = "result";
    s.claim = null;
  }

  function resolveWin(s, seat, id, ctx, from) {
    const r = ctx.tsumo ? canTsumo(s, seat) : evaluateWin(s, seat, id, ctx);
    const deltas = [0, 0, 0, 0];
    const base = r.base;
    const isDealer = seat === s.dealer;
    announce(s, seat, ctx.tsumo ? "tsumo" : "ron");
    if (ctx.tsumo) {
      for (let p = 0; p < 4; p++) {
        if (p === seat) continue;
        const pay = (isDealer || p === s.dealer ? up100(base * 2) : up100(base)) + 100 * s.honba;
        deltas[p] -= pay;
        deltas[seat] += pay;
      }
    } else {
      const pay = up100(base * (isDealer ? 6 : 4)) + 300 * s.honba;
      deltas[from] -= pay;
      deltas[seat] += pay;
    }
    const points = deltas[seat];
    deltas[seat] += s.kyotaku * 1000;
    s.kyotaku = 0;
    for (let p = 0; p < 4; p++) s.scores[p] += deltas[p];
    const hand = ctx.tsumo ? s.hands[seat].filter((x) => x !== id) : s.hands[seat].slice();
    finishHand(
      s,
      {
        type: "win",
        seat: seat,
        from: ctx.tsumo ? -1 : from,
        tsumo: !!ctx.tsumo,
        winId: id,
        hand: sortIds(hand),
        melds: s.melds[seat],
        yaku: r.yaku,
        han: r.han,
        fu: r.fu,
        yakuman: r.yakuman,
        limit: r.limit,
        points: points,
        deltas: deltas,
        ura: s.riichi[seat] ? uraIndicators(s) : null,
      },
      isDealer,
      isDealer
    );
  }

  function abortive(s, name) {
    finishHand(s, { type: "abort", name: name, deltas: [0, 0, 0, 0] }, true, true);
  }

  function exhaustive(s) {
    const deltas = [0, 0, 0, 0];
    // 流し満貫：捨てた牌が全部 1・9・字牌で、1枚も鳴かれていない
    const nagashi = [0, 1, 2, 3].filter((p) => s.discards[p].length && s.discards[p].every((d) => isYaochu(kindOf(d.id)) && !d.called));
    const tenpai = [0, 1, 2, 3].filter((p) => waitsOf(s.hands[p], s.melds[p].length).length > 0);
    if (nagashi.length) {
      nagashi.forEach(function (seat) {
        for (let p = 0; p < 4; p++) {
          if (p === seat) continue;
          const pay = seat === s.dealer || p === s.dealer ? 4000 : 2000;
          deltas[p] -= pay;
          deltas[seat] += pay;
        }
      });
    } else if (tenpai.length > 0 && tenpai.length < 4) {
      const get = 3000 / tenpai.length;
      const pay = 3000 / (4 - tenpai.length);
      for (let p = 0; p < 4; p++) deltas[p] = tenpai.indexOf(p) >= 0 ? get : -pay;
    }
    for (let p = 0; p < 4; p++) s.scores[p] += deltas[p];
    const hands = [0, 1, 2, 3].map((p) => (tenpai.indexOf(p) >= 0 ? sortIds(s.hands[p]) : null));
    finishHand(
      s,
      { type: "draw", name: nagashi.length ? "流し満貫" : "流局", tenpai: tenpai, nagashi: nagashi, hands: hands, deltas: deltas },
      tenpai.indexOf(s.dealer) >= 0,
      true
    );
  }

  function lastRoundWind(s) {
    return s.length === "tonpu" ? 0 : 1;
  }

  function topSeat(s) {
    let best = -1;
    for (let d = 0; d < 4; d++) {
      const p = (s.startDealer + d) % 4; // 同点は最初の親に近い人が上
      if (best < 0 || s.scores[p] > s.scores[best]) best = p;
    }
    return best;
  }

  function endGame(s) {
    const top = topSeat(s);
    s.scores[top] += s.kyotaku * 1000;
    s.kyotaku = 0;
    const order = [0, 1, 2, 3].map((d) => (s.startDealer + d) % 4);
    s.ranking = order.slice().sort((a, b) => s.scores[b] - s.scores[a] || order.indexOf(a) - order.indexOf(b));
    s.over = true;
    s.phase = "over";
  }

  function nextHand(s) {
    const renchan = s.result.renchan;
    s.honba = s.nextHonba;
    if (s.scores.some((x) => x < 0)) return endGame(s); // だれかが0点より下（飛び）
    const allLast = s.roundWind === lastRoundWind(s) && s.kyoku === 3;
    if (renchan) {
      // オーラスで親がトップなら、そこで終わり（あがりやめ）
      if (allLast && topSeat(s) === s.dealer) return endGame(s);
    } else {
      s.kyoku++;
      if (s.kyoku === 4) {
        s.kyoku = 0;
        s.roundWind++;
      }
      if (s.roundWind > lastRoundWind(s)) return endGame(s);
      s.dealer = (s.startDealer + s.kyoku) % 4;
    }
    newHand(s);
  }

  // ---------- 操作 ----------

  function apply(s, a, seat) {
    if (s.over) return "もう終わったよ";
    if (s.phase === "result") {
      if (a.type !== "next") return "「次へ」を押してね";
      nextHand(s);
      return null;
    }
    if (s.phase === "claim") return applyClaim(s, a, seat);
    if (seat !== s.current) return "今はあなたの番じゃないよ";
    const hand = s.hands[seat];

    if (a.type === "tsumo") {
      if (!canTsumo(s, seat)) return "まだあがれんよ（役がないか、形ができとらん）";
      resolveWin(s, seat, s.drawn, { tsumo: true }, -1);
      return null;
    }
    if (a.type === "kyushu") {
      if (!canKyushu(s, seat)) return "九種九牌にはならんよ";
      abortive(s, "九種九牌");
      return null;
    }
    if (a.type === "ankan") {
      if (ankanKinds(s, seat).indexOf(a.k) < 0) return "そのカンはできんよ";
      const tiles = hand.filter((id) => kindOf(id) === a.k);
      s.hands[seat] = hand.filter((id) => kindOf(id) !== a.k);
      s.melds[seat].push({ type: "ankan", tiles: tiles, from: seat });
      announce(s, seat, "kan");
      s.kanBy[seat]++;
      s.doraCount++; // 暗槓はすぐ新しいドラ
      breakIppatsu(s);
      draw(s, seat, true);
      autoRiichiDiscard(s);
      return null;
    }
    if (a.type === "kakan") {
      if (kakanKinds(s, seat).indexOf(a.k) < 0) return "その加槓はできんよ";
      const id = pickTiles(hand, [a.k])[0];
      // 槍槓：ほかの人がその牌でロンできるか
      const options = {};
      let any = false;
      for (let d = 1; d < 4; d++) {
        const p = (seat + d) % 4;
        if (canRon(s, p, id, { chankan: true })) {
          options[p] = [{ type: "ron" }];
          any = true;
        }
      }
      if (any) {
        s.phase = "claim";
        s.claim = { options: options, responses: {}, from: seat, id: id, chankan: true };
        return null;
      }
      completeKakan(s, seat, id);
      return null;
    }
    if (a.type === "discard") {
      if (hand.indexOf(a.id) < 0) return "その牌は持っとらんよ";
      if (s.drawn === null && s.banned.indexOf(kindOf(a.id)) >= 0) return "鳴いたすぐあとに同じ形の牌は切れんよ（喰い替え）";
      if (s.riichi[seat] && a.id !== s.drawn) return "リーチ中はツモった牌を切ってね";
      if (a.riichi && riichiDiscards(s, seat).indexOf(a.id) < 0) return "その牌を切るとテンパイにならんよ";
      discardTile(s, seat, a.id, !!a.riichi);
      return null;
    }
    return "その操作はできんよ";
  }

  function completeKakan(s, seat, id) {
    const k = kindOf(id);
    s.hands[seat].splice(s.hands[seat].indexOf(id), 1);
    const m = s.melds[seat].find((x) => x.type === "pon" && kindOf(x.tiles[0]) === k);
    m.type = "kakan";
    announce(s, seat, "kan");
    m.tiles.push(id);
    s.kanBy[seat]++;
    s.pendingDora++; // 明槓・加槓のドラは、次に牌を捨てたあとにめくる
    breakIppatsu(s);
    draw(s, seat, true);
  }

  function applyClaim(s, a, seat) {
    const cl = s.claim;
    const opts = cl.options[seat];
    if (!opts || cl.responses[seat]) return "今は待っててね";
    if (a.type === "pass") {
      if (opts.some((o) => o.type === "ron")) {
        // ロンを見のがしたら、次に自分が捨てるまでロンできない（リーチ中はずっと）
        s.furitenTemp[seat] = true;
        if (s.riichi[seat]) s.furitenRiichi[seat] = true;
      }
      cl.responses[seat] = { type: "pass" };
    } else {
      const o = opts.find((x) => x.type === a.type && (a.type !== "chi" || x.tiles.join() === (a.tiles || []).join()));
      if (!o) return "それはできんよ";
      cl.responses[seat] = o;
    }
    const waiting = Object.keys(cl.options).filter((p) => !cl.responses[p]);
    if (waiting.length) return null;
    resolveClaims(s);
    return null;
  }

  function resolveClaims(s) {
    const cl = s.claim;
    const order = [1, 2, 3].map((d) => (cl.from + d) % 4);
    const resp = (p) => cl.responses[p] || { type: "pass" };
    // ロンは捨てた人に近い人が優先（頭ハネ）
    const ronner = order.find((p) => resp(p).type === "ron");
    if (ronner !== undefined) {
      if (cl.chankan) resolveWin(s, ronner, cl.id, { chankan: true }, cl.from);
      else resolveWin(s, ronner, cl.id, { houtei: s.wall.length === 0 }, cl.from);
      return;
    }
    if (cl.chankan) {
      s.claim = null;
      s.phase = "turn";
      completeKakan(s, cl.from, cl.id);
      autoRiichiDiscard(s);
      return;
    }
    let caller = order.find((p) => resp(p).type === "pon" || resp(p).type === "minkan");
    if (caller === undefined) caller = order.find((p) => resp(p).type === "chi");
    if (caller === undefined) return afterDiscard(s);

    const o = resp(caller);
    // 鳴きが成立したので、リーチ宣言の1000点はここで出す
    if (s.riichiDeclare >= 0) {
      s.scores[s.riichiDeclare] -= 1000;
      s.kyotaku++;
      s.riichiDeclare = -1;
    }
    const pile = s.discards[cl.from];
    pile[pile.length - 1].called = true;
    s.hands[caller] = s.hands[caller].filter((id) => o.tiles.indexOf(id) < 0);
    s.melds[caller].push({ type: o.type, tiles: o.tiles.concat([cl.id]), from: cl.from, called: cl.id });
    announce(s, caller, o.type === "minkan" ? "kan" : o.type);
    breakIppatsu(s);
    s.claim = null;
    if (o.type === "minkan") {
      s.kanBy[caller]++;
      s.pendingDora++;
      draw(s, caller, true);
      return;
    }
    s.current = caller;
    s.phase = "turn";
    s.drawn = null;
    s.rinshanDraw = false;
    s.banned = bannedAfter(o.type, kindOf(cl.id), o.tiles.map(kindOf));
  }

  // ---------- 見せる形 ----------

  function actors(s) {
    if (s.over || s.phase === "result") return [];
    if (s.phase === "claim") return Object.keys(s.claim.options).map(Number).filter((p) => !s.claim.responses[p]);
    return [s.current];
  }

  function view(s, seat) {
    const v = {
      names: s.names,
      scores: s.scores.slice(),
      dealer: s.dealer,
      roundWind: s.roundWind,
      kyoku: s.kyoku,
      honba: s.honba,
      kyotaku: s.kyotaku,
      wallLeft: s.wall.length,
      dora: doraIndicators(s),
      discards: s.discards,
      melds: s.melds,
      riichi: s.riichi.slice(),
      handCounts: s.hands.map((h) => h.length),
      current: s.current,
      phase: s.phase,
      me: seat,
      over: s.over,
      ranking: s.ranking,
      result: s.result,
      last: s.lastDiscard,
      aka: s.aka,
      handNo: s.handNo,
      event: s.event || null,
      waitingFor: actors(s),
    };
    if (seat >= 0) {
      v.hand = sortIds(s.hands[seat].filter((id) => id !== s.drawn || s.current !== seat));
      v.drawn = s.current === seat && s.phase === "turn" ? s.drawn : null;
      if (v.drawn === null) v.hand = sortIds(s.hands[seat]);
      if (s.phase === "turn" && s.current === seat) {
        v.turn = {
          tsumo: !!canTsumo(s, seat),
          riichi: riichiDiscards(s, seat),
          ankan: ankanKinds(s, seat),
          kakan: kakanKinds(s, seat),
          kyushu: canKyushu(s, seat),
          banned: s.drawn === null ? s.banned : [],
          inRiichi: !!s.riichi[seat],
        };
      }
      if (s.phase === "claim" && s.claim.options[seat] && !s.claim.responses[seat]) {
        v.claim = { options: s.claim.options[seat], id: s.claim.id, from: s.claim.from, chankan: !!s.claim.chankan };
      }
      if (s.riichi[seat] || (s.phase === "turn" && s.current === seat)) v.waits = s.riichi[seat] ? waitsOf(s.hands[seat].filter((id) => id !== s.drawn), s.melds[seat].length) : null;
    }
    return v;
  }

  // ---------- CPU ----------

  function visibleCounts(s, seat) {
    const c = countsOf(s.hands[seat]);
    s.discards.forEach((pile) => pile.forEach((d) => c[kindOf(d.id)]++));
    s.melds.forEach((ms) => ms.forEach((m) => m.tiles.forEach((id) => (m.from !== undefined ? c[kindOf(id)]++ : 0))));
    doraIndicators(s).forEach((id) => c[kindOf(id)]++);
    return c;
  }

  // 手牌 c（14枚相当）から1枚切ったあとの、シャンテン数と受け入れ枚数
  function evalDiscard(c, k, meldCount, seen, wantUkeire) {
    c[k]--;
    const sh = shanten(c, meldCount);
    let uke = 0;
    if (wantUkeire) {
      for (let x = 0; x < 34; x++) {
        if (seen[x] >= 4) continue;
        c[x]++;
        if (shanten(c, meldCount) < sh) uke += 4 - seen[x];
        c[x]--;
      }
    }
    c[k]++;
    return { sh, uke };
  }

  // riichi の人に対して、その牌がどれくらい危ないか（0 = 安全）
  function danger(s, k, p, seen) {
    const pile = s.discards[p];
    const ri = pile.findIndex((d) => d.riichi);
    if (pile.some((d) => kindOf(d.id) === k)) return 0; // 現物
    // リーチのあとにほかの人が捨てて、通った牌
    let passed = false;
    for (let q = 0; q < 4; q++) {
      if (q === p) continue;
      const len = s.discards[q].length;
      const from = Math.max(0, len - (pile.length - ri));
      for (let i = from; i < len; i++) if (kindOf(s.discards[q][i].id) === k) passed = true;
    }
    if (passed) return 0.5;
    if (isHonor(k)) return seen[k] >= 3 ? 1 : seen[k] === 2 ? 2 : 4;
    const n = numOf(k);
    const has = (m) => m >= 1 && m <= 9 && pile.some((d) => kindOf(d.id) === k - n + m);
    const suji = (n <= 3 ? has(n + 3) : true) && (n >= 7 ? has(n - 3) : true) && (n > 3 && n < 7 ? has(n - 3) && has(n + 3) : true);
    if (suji) return isTerm(k) ? 1.5 : 3;
    if (isTerm(k)) return 5;
    return n === 2 || n === 8 ? 6 : 8;
  }

  function tileValue(s, seat, k, c) {
    // 大事にしたい牌ほど大きく（同じシャンテンなら、小さい牌から切る）
    let v = 0;
    if (isYakuhai(s, seat, k) && c[k] >= 2) v += 5;
    doraIndicators(s).forEach((ind) => doraOf(kindOf(ind)) === k && (v += 3));
    if (!isHonor(k)) {
      v += 1;
      if (!isTerm(k)) v += 1;
      for (let d = -2; d <= 2; d++) if (d && suitOf(k + d) === suitOf(k) && k + d >= 0 && k + d < 27 && c[k + d]) v += 1;
    } else if (c[k] === 1) v -= 1;
    return v;
  }

  function chooseDiscard(s, seat, level) {
    const hand = s.hands[seat];
    const c = countsOf(hand);
    const mc = s.melds[seat].length;
    const seen = visibleCounts(s, seat);
    const banned = s.drawn === null ? s.banned : [];
    const kinds = [];
    for (let k = 0; k < 34; k++) if (c[k] && banned.indexOf(k) < 0) kinds.push(k);
    const cur = shanten(c, mc);
    const riichiOthers = [0, 1, 2, 3].filter((p) => p !== seat && s.riichi[p]);
    const fold = level !== "easy" && riichiOthers.length && (cur >= 2 || (level === "hard" && cur >= 1));
    let best = null;
    kinds.forEach(function (k) {
      const e = evalDiscard(c, k, mc, seen, level !== "easy");
      let score = -e.sh * 1000 + e.uke * 3 - tileValue(s, seat, k, c);
      if (riichiOthers.length && level !== "easy") {
        const dg = riichiOthers.reduce((a, p) => a + danger(s, k, p, seen), 0);
        score -= fold ? dg * 2000 : dg * (level === "hard" ? 25 : 12);
      }
      if (level === "easy") score += Math.random() * 6;
      if (!best || score > best.score) best = { k, score, sh: e.sh };
    });
    // 赤5は残す
    const ids = hand.filter((id) => kindOf(id) === best.k).sort((a, b) => (AKA.indexOf(a) >= 0) - (AKA.indexOf(b) >= 0));
    return { id: ids[0], sh: best.sh };
  }

  // 鳴いたあとに役がつきそうか（役牌を鳴いた / タンヤオでいける）
  function openHandOk(s, seat, extraKinds) {
    const ms = s.melds[seat];
    if (ms.some((m) => m.type !== "chi" && isYakuhai(s, seat, kindOf(m.tiles[0])))) return true;
    if (extraKinds.length === 3 && extraKinds[0] === extraKinds[1] && isYakuhai(s, seat, extraKinds[0])) return true;
    const kinds = s.hands[seat].map(kindOf).concat(extraKinds);
    ms.forEach((m) => m.tiles.forEach((id) => kinds.push(kindOf(id))));
    const yao = kinds.filter(isYaochu).length;
    if (yao <= 1 && !extraKinds.some(isYaochu) && ms.every((m) => m.tiles.every((id) => !isYaochu(kindOf(id))))) return true;
    // 混一色・清一色ねらい
    const suits = {};
    kinds.forEach((k) => (suits[suitOf(k)] = (suits[suitOf(k)] || 0) + 1));
    const main = Math.max(suits[0] || 0, suits[1] || 0, suits[2] || 0);
    return main + (suits[3] || 0) >= kinds.length - 1 && main >= 8;
  }

  function cpuClaim(s, seat, level) {
    const opts = s.claim.options[seat];
    if (opts.some((o) => o.type === "ron")) return { type: "ron" };
    if (level === "easy" && Math.random() < 0.5) return { type: "pass" };
    if (s.riichi.some((r, p) => r && p !== seat)) return { type: "pass" };
    const k = kindOf(s.claim.id);
    const c = countsOf(s.hands[seat]);
    const mc = s.melds[seat].length;
    const cur = shanten(c, mc);
    let pick = null;
    opts.forEach(function (o) {
      if (o.type === "minkan" || o.type === "ron") return;
      const rest = c.slice();
      o.tiles.forEach((id) => rest[kindOf(id)]--);
      const ban = bannedAfter(o.type, k, o.tiles.map(kindOf));
      let after = 9;
      for (let x = 0; x < 34; x++) {
        if (!rest[x] || ban.indexOf(x) >= 0) continue;
        rest[x]--;
        after = Math.min(after, shanten(rest, mc + 1));
        rest[x]++;
      }
      const kinds = o.tiles.map(kindOf).concat([k]);
      const yakuhaiPon = o.type === "pon" && isYakuhai(s, seat, k);
      if (!yakuhaiPon && !openHandOk(s, seat, kinds)) return;
      if (after < cur || (yakuhaiPon && after <= cur)) {
        if (!pick || after < pick.after) pick = { o, after };
      }
    });
    if (!pick) return { type: "pass" };
    return pick.o.type === "chi" ? { type: "chi", tiles: pick.o.tiles } : { type: pick.o.type };
  }

  function cpuMove(s, seat, level) {
    level = level || "normal";
    if (s.phase === "result") return { type: "next" };
    if (s.phase === "claim") return cpuClaim(s, seat, level);
    if (canTsumo(s, seat)) return { type: "tsumo" };
    if (canKyushu(s, seat) && level !== "easy") {
      const c = countsOf(s.hands[seat]);
      if (YAOCHU.filter((k) => c[k] > 0).length < 11) return { type: "kyushu" };
    }
    if (s.riichi[seat]) {
      const ak = ankanKinds(s, seat);
      if (ak.length) return { type: "ankan", k: ak[0] };
      return { type: "discard", id: s.drawn };
    }
    if (level !== "easy" && !s.riichi.some(Boolean)) {
      const c = countsOf(s.hands[seat]);
      const cur = shanten(c, s.melds[seat].length);
      for (const k of ankanKinds(s, seat)) {
        const rest = c.slice();
        rest[k] = 0;
        if (shanten(rest, s.melds[seat].length + 1) <= cur) return { type: "ankan", k: k };
      }
      const kk = kakanKinds(s, seat);
      if (kk.length) return { type: "kakan", k: kk[0] };
    }
    const d = chooseDiscard(s, seat, level);
    const ri = riichiDiscards(s, seat);
    if (d.sh === 0 && ri.indexOf(d.id) >= 0) return { type: "discard", id: d.id, riichi: true };
    return { type: "discard", id: d.id };
  }


  // ---------- ヒント（自分の画面だけで計算する） ----------

  function hintState(v) {
    const dead = new Array(14).fill(-1);
    v.dora.forEach((id, i) => (dead[4 + 2 * i] = id));
    return {
      dealer: v.dealer,
      roundWind: v.roundWind,
      riichi: [0, 0, 0, 0],
      ippatsu: [false, false, false, false],
      firstGo: [false, false, false, false],
      callMade: true,
      doraCount: v.dora.length,
      dead: dead,
      aka: v.aka,
      hands: [[], [], [], []],
      melds: v.melds,
      discards: v.discards,
    };
  }

  function seenFromView(v, handIds) {
    const c = countsOf(handIds);
    v.discards.forEach((pile) => pile.forEach((d) => c[kindOf(d.id)]++));
    v.melds.forEach((ms, p) => ms.forEach((m) => m.tiles.forEach((id) => p !== v.me && c[kindOf(id)]++)));
    v.melds[v.me].forEach((m) => m.tiles.forEach((id) => c[kindOf(id)]++));
    v.dora.forEach((id) => c[kindOf(id)]++);
    return c;
  }

  // 13枚の手で、待ちごとに「何点の手か」を調べる
  function waitInfo(v, me, hand13) {
    const fs = hintState(v);
    fs.hands[me] = hand13;
    const menzen = v.melds[me].every((m) => m.type === "ankan");
    const seen = seenFromView(v, hand13);
    return waitsOf(hand13, v.melds[me].length).map(function (k) {
      fs.riichi[me] = v.riichi[me] ? 1 : 0;
      const r = evaluateWin(fs, me, k * 4 + 3, { tsumo: false });
      const left = Math.max(0, 4 - seen[k]);
      let text;
      if (r) {
        const pts = up100(r.base * (me === v.dealer ? 6 : 4));
        text = r.yaku.filter((y) => y[1] || r.yakuman).map((y) => (/ドラ/.test(y[0]) ? y[0] + y[1] : y[0])).join("・") + " → ロン " + pts + "点";
        if (menzen && !v.riichi[me]) text += "（リーチでもっと高く）";
      } else text = menzen && !v.riichi[me] ? "役なし → リーチすればあがれる" : "役なし（このままじゃあがれん）";
      return { k: k, left: left, text: text };
    });
  }

  // 今の手で、ねらえそうな役（だいたいの目安）
  function yakuIdeas(v, me, handIds) {
    const ideas = [];
    const melds = v.melds[me];
    const menzen = melds.every((m) => m.type === "ankan");
    const kinds = handIds.map(kindOf);
    melds.forEach((m) => m.tiles.forEach((id) => kinds.push(kindOf(id))));
    const c = new Array(34).fill(0);
    kinds.forEach((k) => c[k]++);
    const fake = hintState(v);
    const n = kinds.length;
    const yao = kinds.filter(isYaochu).length;
    const meldYao = melds.some((m) => m.tiles.some((id) => isYaochu(kindOf(id))));
    if (!meldYao && yao <= 3) ideas.push(["断幺九（タンヤオ）", yao ? "1・9・字牌を あと" + yao + "枚 切る" : "今のまま 2〜8 だけでいける", 4 - yao]);
    for (let k = 27; k < 34; k++) {
      if (c[k] >= 2 && isYakuhai(fake, me, k)) ideas.push(["役牌 " + HONORS[k - 27], c[k] >= 3 ? "もうそろっとる！" : "2枚ある。もう1枚でそろう（ポンでも OK）", 5]);
    }
    if (menzen) {
      const pairs = c.filter((x) => x >= 2).length;
      if (pairs >= 4) ideas.push(["七対子（チートイツ）", "同じ牌2枚の組が " + pairs + "組（7組でできる）", pairs - 2]);
      const yaoKinds = YAOCHU.filter((k) => c[k]).length;
      if (yaoKinds >= 9) ideas.push(["国士無双（役満）", "1・9・字牌が " + yaoKinds + "種類（13種類でできる）", yaoKinds - 7]);
    }
    const suitCount = [0, 1, 2].map((su) => kinds.filter((k) => suitOf(k) === su).length);
    const honors = kinds.filter(isHonor).length;
    const main = Math.max.apply(null, suitCount);
    const mainSuit = suitCount.indexOf(main);
    if (main + honors >= n - 3 && main >= 7) {
      const other = n - main - honors;
      ideas.push([honors ? "混一色（ホンイツ）" : "清一色（チンイツ）", SUIT_CHAR[mainSuit] + "子 " + main + "枚" + (other ? "。ほかの色を あと" + other + "枚 切る" : ""), 6 - other]);
    }
    const sets = c.filter((x) => x >= 2).length;
    if (sets >= 4 && c.filter((x) => x >= 3).length >= 1) ideas.push(["対々和（トイトイ）", "同じ牌の組が " + sets + "組", sets - 1]);
    for (let su = 0; su < 3; su++) {
      let have = 0;
      for (let x = 0; x < 9; x++) if (c[su * 9 + x]) have++;
      if (have >= 7) ideas.push(["一気通貫（イッツー）", SUIT_CHAR[su] + "子の1〜9のうち " + have + "種類ある", have - 4]);
    }
    for (let x = 0; x < 7; x++) {
      let have = 0;
      for (let su = 0; su < 3; su++) for (let d = 0; d < 3; d++) if (c[su * 9 + x + d]) have++;
      if (have >= 7) {
        ideas.push(["三色同順（サンショク）", x + 1 + "-" + (x + 2) + "-" + (x + 3) + " を3色で（" + have + "/9枚）", have - 4]);
        break;
      }
    }
    if (menzen) {
      ideas.push(["立直（リーチ）", "鳴かずにテンパイしたら いつでもつく", 1]);
      if (c.slice(27).every((x, i) => x < 2 || !isYakuhai(fake, me, 27 + i)) && !kinds.some((k) => c[k] >= 3)) {
        ideas.push(["平和（ピンフ）", "順子（3・4・5 みたいな並び）だけで作って、両面待ちにする", 0]);
      }
    }
    return ideas.sort((a, b) => b[2] - a[2]).slice(0, 5);
  }

  function computeHint(v, me) {
    const handIds = (v.hand || []).concat(v.drawn !== null && v.drawn !== undefined ? [v.drawn] : []);
    const mc = v.melds[me].length;
    const c = countsOf(handIds);
    const seen = seenFromView(v, handIds);
    const h = { ideas: yakuIdeas(v, me, handIds), byKind: {}, best: [], waits: null };
    const fake = hintState(v);
    const riichiOthers = [0, 1, 2, 3].filter((p) => p !== me && v.riichi[p]);
    if (handIds.length % 3 === 2) {
      // 14枚：どれを切るか
      h.now = shanten(c, mc);
      const banned = v.turn ? v.turn.banned : [];
      let list = [];
      for (let k = 0; k < 34; k++) {
        if (!c[k] || banned.indexOf(k) >= 0) continue;
        const e = evalDiscard(c, k, mc, seen, true);
        const dg = riichiOthers.reduce((a, p) => a + danger(fake, k, p, seen), 0);
        h.byKind[k] = { sh: e.sh, uke: e.uke, danger: riichiOthers.length ? dg : null };
        list.push({ k: k, sh: e.sh, uke: e.uke });
      }
      list.sort((a, b) => a.sh - b.sh || b.uke - a.uke);
      h.list = list.slice(0, 3);
      const top = list[0];
      h.best = list.filter((x) => x.sh === top.sh && x.uke === top.uke).map((x) => x.k);
      if (top.sh === 0) {
        h.tenpaiCuts = list.filter((x) => x.sh === 0).slice(0, 3).map(function (x) {
          const id = handIds.find((i) => kindOf(i) === x.k);
          return { k: x.k, waits: waitInfo(v, me, handIds.filter((i) => i !== id)) };
        });
      }
    } else {
      h.now = shanten(c, mc);
      if (h.now === 0) h.waits = waitInfo(v, me, handIds);
    }
    return h;
  }

  function hintPanel(v, h) {
    const box = makeElement("div", "mj-hint");
    const line = (cls, text) => box.appendChild(makeElement("p", cls, text));
    line("mj-hint-now", h.now <= 0 ? "今：テンパイ！" : "今：" + h.now + "シャンテン（あと" + h.now + "枚 いい牌が来たらテンパイ）");
    if (h.list && h.list.length) {
      line(
        "",
        "おすすめ：" +
          h.list
            .map((x, i) => (i === 0 ? "★" : "") + tileName(x.k) + " を切る（" + (x.sh === 0 ? "テンパイ" : x.sh + "シャンテン") + "・待てる牌 " + x.uke + "枚）")
            .join("　")
      );
      const dangerous = Object.keys(h.byKind).filter((k) => h.byKind[k].danger !== null && h.byKind[k].danger >= 5);
      const safe = Object.keys(h.byKind).filter((k) => h.byKind[k].danger !== null && h.byKind[k].danger <= 0.5);
      if (dangerous.length) line("mj-hint-warn", "⚠ リーチの人に当たりやすい：" + dangerous.map((k) => tileName(+k)).join(" "));
      if (safe.length) line("mj-hint-safe", "🛡 守るなら（ほぼ安全）：" + safe.map((k) => tileName(+k)).join(" ") + " を切る");
      else if (dangerous.length) line("mj-hint-safe", "🛡 ほぼ安全な牌はないよ。字牌や、リーチの人が捨てた牌に近いもの（スジ）が少しまし");
    }
    (h.tenpaiCuts || []).forEach(function (t) {
      line("mj-hint-sub", tileName(t.k) + " を切ると テンパイ。待ち：");
      t.waits.forEach((w) => line("mj-hint-wait", "・" + tileName(w.k) + "（のこり" + w.left + "枚）" + w.text));
    });
    if (h.waits) {
      line("mj-hint-sub", "待ち：");
      h.waits.forEach((w) => line("mj-hint-wait", "・" + tileName(w.k) + "（のこり" + w.left + "枚）" + w.text));
    }
    if (h.ideas.length) {
      line("mj-hint-sub", "ねらえそうな役：");
      h.ideas.forEach((x) => line("mj-hint-wait", "・" + x[0] + "：" + x[1]));
    }
    return box;
  }

  function loadHintPref() {
    try {
      return localStorage.getItem("bg-mj-hint") === "1";
    } catch (e) {
      return false;
    }
  }

  // ---------- 画面 ----------

  function tileEl(id, opt) {
    opt = opt || {};
    const k = id === null || id === undefined ? -1 : kindOf(id);
    const t = makeElement(opt.onClick ? "button" : "span", "mj-tile");
    if (opt.back || k < 0) {
      t.classList.add("mj-back");
      return t;
    }
    if (k < 27) {
      t.classList.add("mj-s" + suitOf(k));
      t.appendChild(makeElement("span", "mj-num", String(numOf(k))));
      t.appendChild(makeElement("span", "mj-suit", SUIT_CHAR[suitOf(k)]));
      if (opt.aka && AKA.indexOf(id) >= 0) t.classList.add("mj-aka");
    } else {
      t.classList.add("mj-h" + (k - 27));
      t.appendChild(makeElement("span", "mj-honor", k === 31 ? "" : HONORS[k - 27]));
    }
    if (opt.side) t.classList.add("mj-side");
    if (opt.dim) t.classList.add("mj-dim");
    if (opt.cls) opt.cls.split(" ").forEach((c) => c && t.classList.add(c));
    if (opt.onClick) t.addEventListener("click", opt.onClick);
    t.title = tileName(k);
    return t;
  }

  function roundLabel(v) {
    return WIND[v.roundWind] + (v.kyoku + 1) + "局" + (v.honba ? " " + v.honba + "本場" : "");
  }

  function meldRow(v, m, owner) {
    const row = makeElement("span", "mj-meld");
    m.tiles.forEach(function (id, i) {
      const back = m.type === "ankan" && (i === 0 || i === 3);
      row.appendChild(tileEl(id, { aka: v.aka, back: back, cls: id === m.called ? "mj-called" : "" }));
    });
    return row;
  }

  const EV_WORD = { riichi: "リーチ", pon: "ポン", chi: "チー", kan: "カン", tsumo: "ツモ", ron: "ロン" };

  // 「リーチ！」「ロン！」などを卓のまん中に大きく出す（1.7秒）
  function showAnnounce(v, ui, table, me) {
    const ev = v.event;
    if (ui.evId === undefined) {
      // 途中から見はじめたときは、前の出来事は出さない
      ui.evId = ev ? ev.id : 0;
      ui.evAt = 0;
    }
    if (!ev) return;
    if (ui.evId !== ev.id) {
      ui.evId = ev.id;
      ui.evAt = Date.now();
      if (typeof Sound !== "undefined") {
        if (ev.type === "tsumo" || ev.type === "ron") {
          const loser = v.result && v.result.from;
          Sound.play(ev.seat === me ? "win" : loser === me ? "lose" : "goal");
        } else Sound.play(ev.type === "riichi" ? "goal" : "card");
      }
    }
    const passed = Date.now() - ui.evAt;
    if (passed > 1700) return;
    const d = (ev.seat - me + 4) % 4;
    const box = makeElement("div", "mj-announce mj-ev-" + ev.type + " mj-p" + d);
    box.style.animationDelay = -passed + "ms";
    box.appendChild(makeElement("div", "mj-ev-who", v.names[ev.seat]));
    box.appendChild(makeElement("div", "mj-ev-word", EV_WORD[ev.type] + "！"));
    table.appendChild(box);
    if (ev.type === "tsumo" || ev.type === "ron") table.classList.add("mj-shake");
  }

  function render(v, ctx) {
    const box = ctx.box;
    const ui = ctx.ui;
    const me = v.me >= 0 ? v.me : 0;
    if (ui.handNo !== v.handNo) {
      ui.handNo = v.handNo;
      ui.riichi = false;
      ui.sel = null;
      ui.resultKey = null;
    }

    // 上の一行
    let text;
    if (v.over) text = "🎉 " + v.names[v.ranking[0]] + " の優勝！";
    else if (v.phase === "result") {
      const r = v.result;
      if (r.type === "win") text = (r.tsumo ? "🀄 " : "🀄 ") + v.names[r.seat] + (r.tsumo ? " のツモ！" : " のロン！");
      else text = r.name === "流局" ? "流局（山がなくなった）" : "途中流局：" + r.name;
    } else if (v.claim) text = (v.claim.chankan ? "加槓の " : v.names[v.claim.from] + " が捨てた ") + tileName(kindOf(v.claim.id)) + " を…？";
    else if (v.phase === "claim") text = "ほかの人が考えよるよ…";
    else if (v.turn) text = v.turn.inRiichi ? "リーチ中：ツモ切りしてね" : ui.riichi ? "リーチ！切る牌を選んでね" : "あなたの番：切る牌を2回タップ";
    else text = v.names[v.current] + " の番";
    box.appendChild(makeElement("p", "status", text));

    // 卓
    const table = makeElement("div", "mj-table");
    const center = makeElement("div", "mj-center");
    center.appendChild(makeElement("div", "mj-round", roundLabel(v)));
    const info = makeElement("div", "mj-info", "のこり " + v.wallLeft + (v.kyotaku ? "　供託 " + v.kyotaku : ""));
    center.appendChild(info);
    const dora = makeElement("div", "mj-dora");
    dora.appendChild(makeElement("span", "mj-dora-label", "ドラ表示"));
    v.dora.forEach((id) => dora.appendChild(tileEl(id, { aka: v.aka })));
    center.appendChild(dora);
    table.appendChild(center);

    // 新しく捨てられた牌だけ、落ちてくる動きをつける
    const dropKey = v.handNo + ":" + v.discards.reduce((a, d) => a + d.length, 0);
    // 自分から見た位置: 0=下（自分）1=右 2=上 3=左。位置ごとに色を決めて、名札・捨て牌の場所・風を同じ色にする
    const ROT = [0, -90, 180, 90];
    const playing = !v.over && v.phase !== "result";
    for (let d = 0; d < 4; d++) {
      const p = (me + d) % 4;
      const wrap = makeElement("div", "mj-seat-wrap mj-p" + d + (p === v.current && playing ? " mj-turn" : ""));
      wrap.style.transform = "rotate(" + ROT[d] + "deg)";
      const river = makeElement("div", "mj-river");
      v.discards[p].forEach(function (x, i) {
        const isLast = v.last && v.last.seat === p && i === v.discards[p].length - 1 && v.phase !== "turn";
        river.appendChild(tileEl(x.id, { aka: v.aka, side: x.riichi, dim: x.called, cls: isLast ? "mj-last" + (dropKey !== ui.dropKey ? " mj-drop" : "") : "" }));
      });
      wrap.appendChild(river);
      // まん中の箱のふちに「風」。リーチしたら、その前に点棒を置く
      const tag = makeElement("div", "mj-wind");
      tag.appendChild(makeElement("b", "", WIND[(p - v.dealer + 4) % 4]));
      tag.appendChild(document.createTextNode(" " + v.scores[p]));
      wrap.appendChild(tag);
      if (v.riichi[p]) wrap.appendChild(makeElement("div", "mj-stick"));
      table.appendChild(wrap);
    }
    // 四すみの名札（文字は回さない）。自分は右下、右の人は右上、向かいは左上、左の人は左下
    const CORNER = ["mj-c-br", "mj-c-tr", "mj-c-tl", "mj-c-bl"];
    const PLACE = ["あなた", "右", "向かい", "左"];
    for (let d = 0; d < 4; d++) {
      const p = (me + d) % 4;
      const c = makeElement("div", "mj-corner mj-p" + d + " " + CORNER[d] + (p === v.current && playing ? " mj-now" : ""));
      const top = makeElement("div", "mj-plate-top");
      top.appendChild(makeElement("span", "mj-wind-badge", WIND[(p - v.dealer + 4) % 4]));
      if (p === v.dealer) top.appendChild(makeElement("span", "mj-oya", "親"));
      top.appendChild(makeElement("span", "mj-place", PLACE[d]));
      c.appendChild(top);
      c.appendChild(makeElement("div", "mj-name", v.names[p]));
      c.appendChild(makeElement("div", "mj-count", v.scores[p] + "点" + (d ? "・手牌" + v.handCounts[p] : "")));
      if (v.riichi[p]) c.appendChild(makeElement("div", "mj-ri-badge", "リーチ中"));
      if (d) {
        const ms = makeElement("div", "mj-melds-small");
        v.melds[p].forEach((m) => ms.appendChild(meldRow(v, m, p)));
        c.appendChild(ms);
      }
      table.appendChild(c);
    }
    ui.dropKey = dropKey;
    showAnnounce(v, ui, table, me);
    box.appendChild(table);

    if (v.phase === "result" || v.over) {
      renderResult(v, ctx);
      return;
    }

    // 自分の手牌
    const mine = makeElement("div", "mj-mine");
    const head = makeElement("div", "mj-mine-head");
    head.appendChild(makeElement("span", "", (me === v.dealer ? "親 " : "") + v.names[me] + "（" + WIND[(me - v.dealer + 4) % 4] + "）" + (v.riichi[me] ? " 🔸リーチ中" : "")));
    if (v.waits && v.waits.length) head.appendChild(makeElement("span", "mj-waits", "待ち: " + v.waits.map(tileName).join(" ")));
    if (ui.hint === undefined) ui.hint = loadHintPref();
    const hb = makeElement("button", "small-button mj-hint-btn" + (ui.hint ? " current" : ""), ui.hint ? "💡 ヒントを消す" : "💡 ヒント");
    hb.addEventListener("click", function () {
      ui.hint = !ui.hint;
      try {
        localStorage.setItem("bg-mj-hint", ui.hint ? "1" : "0");
      } catch (e) {
        /* 保存できなくてもよい */
      }
      ctx.act({ type: "noop" });
    });
    head.appendChild(hb);
    mine.appendChild(head);
    const hint = ui.hint && v.hand ? computeHint(v, me) : null;
    const handRow = makeElement("div", "mj-hand");
    const t = v.turn;
    const canPick = t && !t.inRiichi;
    function tileButton(id, extra) {
      const k = kindOf(id);
      let ok = canPick && t.banned.indexOf(k) < 0;
      if (ok && ui.riichi) ok = t.riichi.indexOf(id) >= 0;
      if (t && t.inRiichi) ok = id === v.drawn;
      let cls = (extra || "") + (ok && ui.riichi ? " mj-glow" : "") + (ui.sel === id ? " mj-sel" : "") + (t && !ok ? " mj-off" : "");
      if (hint && t && ok && !ui.riichi && hint.best.indexOf(k) >= 0) cls += " mj-best";
      if (hint && t && hint.byKind[k] && hint.byKind[k].danger !== null) cls += hint.byKind[k].danger >= 5 ? " mj-danger" : hint.byKind[k].danger <= 0.5 ? " mj-safe" : "";
      return tileEl(id, {
        aka: v.aka,
        cls: cls,
        onClick: t
          ? function () {
              if (!ok) return;
              if (ui.sel === id) {
                ui.sel = null;
                const r = ui.riichi;
                ui.riichi = false;
                ctx.act({ type: "discard", id: id, riichi: r });
              } else {
                ui.sel = id;
                ctx.act({ type: "noop" });
              }
            }
          : null,
      });
    }
    (v.hand || []).forEach((id) => handRow.appendChild(tileButton(id)));
    if (v.drawn !== null && v.drawn !== undefined) handRow.appendChild(tileButton(v.drawn, "mj-drawn"));
    v.melds[me].forEach((m) => handRow.appendChild(meldRow(v, m, me)));
    mine.appendChild(handRow);
    box.appendChild(mine);
    if (hint) box.appendChild(hintPanel(v, hint));

    // ボタン
    const row = makeElement("div", "buttons mj-actions");
    const btn = (label, cls, fn) => {
      const b = makeElement("button", cls, label);
      b.addEventListener("click", fn);
      row.appendChild(b);
    };
    if (t) {
      if (t.tsumo) btn("ツモ！", "big-button mj-win-btn", () => ctx.act({ type: "tsumo" }));
      if (t.riichi.length && !t.inRiichi) {
        btn(ui.riichi ? "リーチやめる" : "リーチ", "small-button" + (ui.riichi ? " current" : ""), function () {
          ui.riichi = !ui.riichi;
          ui.sel = null;
          ctx.act({ type: "noop" });
        });
      }
      t.ankan.forEach((k) => btn("カン " + tileName(k), "small-button", () => ctx.act({ type: "ankan", k: k })));
      t.kakan.forEach((k) => btn("加槓 " + tileName(k), "small-button", () => ctx.act({ type: "kakan", k: k })));
      if (t.kyushu) {
        btn("九種九牌で流す", "small-button", function () {
          askConfirm("九種九牌でこの局を流す？", "流す", () => ctx.act({ type: "kyushu" }));
        });
      }
      if (t.inRiichi && !t.tsumo) btn("ツモ切り", "small-button", () => ctx.act({ type: "discard", id: v.drawn }));
    }
    if (v.claim) {
      v.claim.options.forEach(function (o) {
        if (o.type === "ron") btn("ロン！", "big-button mj-win-btn", () => ctx.act({ type: "ron" }));
        if (o.type === "pon") btn("ポン", "small-button", () => ctx.act({ type: "pon" }));
        if (o.type === "minkan") btn("カン", "small-button", () => ctx.act({ type: "minkan" }));
        if (o.type === "chi") {
          const label = "チー " + o.tiles.map(kindOf).concat([kindOf(v.claim.id)]).sort((a, b) => a - b).map((k) => numOf(k)).join("") + SUIT_CHAR[suitOf(kindOf(v.claim.id))];
          btn(label, "small-button", () => ctx.act({ type: "chi", tiles: o.tiles }));
        }
      });
      btn("スキップ", "small-button", () => ctx.act({ type: "pass" }));
    }
    if (row.children.length) box.appendChild(row);
  }

  function renderResult(v, ctx) {
    const box = ctx.box;
    const r = v.result;
    const panel = makeElement("div", "mj-result" + (r && r.type === "win" && (r.yakuman || r.base >= 2000) ? " mj-big" : ""));
    // あがったときは「ロン！」の文字が出おわってから、結果を出す
    const waitMs = r && r.type === "win" ? Math.max(0, 1500 - (Date.now() - (ctx.ui.resultAt || 0))) : 0;
    panel.style.animationDelay = waitMs + "ms";
    if (!v.over && ctx.ui.resultKey !== v.handNo) {
      ctx.ui.resultKey = v.handNo;
      ctx.ui.resultAt = Date.now();
    }
    if (r && r.type === "win") {
      const hand = makeElement("div", "mj-hand mj-hand-result");
      r.hand.forEach((id) => hand.appendChild(tileEl(id, { aka: v.aka })));
      hand.appendChild(tileEl(r.winId, { aka: v.aka, cls: "mj-drawn mj-glow" }));
      r.melds.forEach((m) => hand.appendChild(meldRow(v, m, r.seat)));
      panel.appendChild(hand);
      if (r.ura) {
        const u = makeElement("div", "mj-dora");
        u.appendChild(makeElement("span", "mj-dora-label", "裏ドラ表示"));
        r.ura.forEach((id) => u.appendChild(tileEl(id, { aka: v.aka })));
        panel.appendChild(u);
      }
      const list = makeElement("ul", "mj-yaku");
      r.yaku.forEach(function (y) {
        if ((y[0] === "ドラ" || y[0] === "赤ドラ" || y[0] === "裏ドラ") && !y[1]) return;
        const li = makeElement("li", "", y[0] + (r.yakuman ? "" : "　" + y[1] + "翻"));
        li.style.animationDelay = waitMs + 350 + list.children.length * 220 + "ms";
        list.appendChild(li);
      });
      panel.appendChild(list);
      const sum = r.yakuman ? r.limit : (r.limit ? r.han + "翻 " + r.limit : r.fu + "符 " + r.han + "翻");
      const pts = makeElement("p", "mj-points mj-points-pop", sum + "　" + r.points + "点" + (r.tsumo ? "（ツモ）" : "（" + v.names[r.from] + " から）"));
      pts.style.animationDelay = waitMs + 450 + r.yaku.length * 220 + "ms";
      panel.appendChild(pts);
    } else if (r) {
      if (r.type === "draw" && r.name === "流局") {
        panel.appendChild(makeElement("p", "mj-points", r.tenpai.length ? "テンパイ: " + r.tenpai.map((p) => v.names[p]).join("・") : "全員ノーテン"));
        r.hands.forEach(function (h, p) {
          if (!h || p === v.me) return;
          const line = makeElement("div", "mj-hand mj-hand-result mj-hand-small");
          line.appendChild(makeElement("span", "mj-who", v.names[p]));
          h.forEach((id) => line.appendChild(tileEl(id, { aka: v.aka })));
          panel.appendChild(line);
        });
      } else if (r.type === "draw") {
        panel.appendChild(makeElement("p", "mj-points", "流し満貫: " + r.nagashi.map((p) => v.names[p]).join("・")));
      } else panel.appendChild(makeElement("p", "mj-points", r.name + "で、この局は流れたよ"));
    }
    if (r) {
      const d = makeElement("p", "mj-deltas");
      d.textContent = [0, 1, 2, 3]
        .map((p) => v.names[p] + " " + (r.deltas[p] > 0 ? "+" : "") + r.deltas[p])
        .join("　");
      panel.appendChild(d);
    }
    if (v.over) {
      const rank = makeElement("ol", "mj-rank");
      v.ranking.forEach((p) => rank.appendChild(makeElement("li", "", v.names[p] + "　" + v.scores[p] + "点")));
      panel.appendChild(rank);
    } else {
      const row = makeElement("div", "mode-select");
      const b = makeElement("button", "big-button", "次の局へ");
      b.addEventListener("click", () => ctx.act({ type: "next", as: v.me >= 0 ? v.me : 0 }));
      row.appendChild(b);
      panel.appendChild(row);
    }
    box.appendChild(panel);
  }

  // 「選んだだけ」の操作（画面を描き直すためだけ）は、state を変えずに通す
  const baseApply = apply;
  function applyWithNoop(s, a, seat) {
    if (a && a.type === "noop") return null;
    const err = baseApply(s, a, seat);
    if (!err) s.step = (s.step || 0) + 1;
    return err;
  }

  const RULES = `
    <p>日本のリーチ麻雀です。4人で遊びます（人が足りない席は CPU）。</p>
    <p><b>あがり</b>：14枚を「3枚のまとまり × 4 ＋ 同じ牌2枚」にする（七対子・国士無双も OK）。役が1つ以上いる。ドラは役ではないよ。</p>
    <p><b>自分の番</b>：牌を1枚ツモって、いらない牌を1枚捨てる。<b>捨てる牌は2回タップ</b>（1回目で少し上がる）。</p>
    <p><b>鳴き</b>：ほかの人の捨て牌で、ポン・チー（左の人＝上家からだけ）・カン・ロンができるときはボタンが出る。</p>
    <p><b>💡ヒント</b>：手牌の上の「💡 ヒント」を押すと、おすすめの捨て牌（★）・待てる牌の数・リーチの人に危ない牌（⚠）と安全な牌（安）・ねらえそうな役・テンパイしたときの待ちと点数が出るよ。</p>
    <p><b>リーチ</b>：鳴いていない手でテンパイしたら「リーチ」→光った牌から切る。1000点を出して、そのあとはツモ切り。</p>
    <p>ルール：赤ドラ（選べる）・喰いタンあり・後づけあり・喰い替えなし・頭ハネ・一発・裏ドラ・カンドラ・槍槓・嶺上開花・海底・河底・流し満貫・途中流局（九種九牌・四風連打・四家立直・四開槓）・ノーテン罰符 3000点・飛びで終了・オーラスの親がトップならあがりやめ。</p>
    <p>役満の責任払い（パオ）・西入・ダブロン／トリロン・数え役満以外の複合役満の数え方のちがい などは入れていません。</p>`;

  const def = {
    name: "麻雀",
    min: 4,
    max: 4,
    hidden: true,
    cpu: true,
    cpuLevels: true,
    // CPU の考える時間。リーチや鳴きのすぐあとは、演出が見えるように長めに待つ
    cpuDelay: function (s) {
      if (s.phase === "result" || s.over) return null;
      if (s.event && s.event.step === (s.step || 0) - 1) return 2000;
      return s.phase === "claim" ? 700 : 1150;
    },
    rules: RULES,
    options: [
      {
        key: "length",
        label: "長さ",
        choices: [
          { label: "半荘戦（東場＋南場）", value: "hanchan" },
          { label: "東風戦（東場だけ）", value: "tonpu" },
        ],
      },
      {
        key: "aka",
        label: "赤ドラ",
        choices: [
          { label: "あり（3枚）", value: "on" },
          { label: "なし", value: "off" },
        ],
      },
    ],
    setup: setup,
    apply: applyWithNoop,
    view: view,
    actors: actors,
    isOver: (s) => s.over,
    publicPhase: (s) => s.phase === "result",
    render: render,
    cpuMove: cpuMove,
  };

  // テストで使えるように、中の部品も見えるところに置いておく
  def._test = { evaluateWin, waitsOf, shanten, countsOf, decompose, computeHint };

  GAMES.push({
    id: "mahjong",
    name: "麻雀",
    players: "4",
    kind: ["カード"],
    description: "日本のリーチ麻雀。役・符・点数・リーチ・鳴き・ドラまで本格ルール。CPU と、またはオンラインで",
    howToPlay: "",
    online: true,
    start: function (area) {
      const token = {};
      area._mjToken = token;
      Table.start(area, def, function () {
        return area.dataset.game === "mahjong" && area._mjToken === token;
      });
    },
  });
})();
