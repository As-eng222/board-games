// sw.js - サービスワーカー（ブラウザの裏で動いて、ファイルを保存しておく係）
//
// これがあると、ホーム画面に置いたアプリを、電波がないところでも開ける。
// やりかた: まずネットから新しいファイルを取りにいく → 取れたら保存して使う → 取れなかったら（電波がない）保存しておいたものを使う。
// だから、ネットにつながっていれば、いつも新しいゲームになる。
// ※ index.html をファイルとして直接開いたとき（file://）は、ブラウザのきまりで動かない。GitHub Pages などで開いたときだけ動く。

const CACHE = "board-games-v1";
const FILES = [
    "./",
    "index.html",
    "style.css",
    "manifest.json",
    "icons/icon-192.png",
    "icons/icon-512.png",
    "icons/apple-touch-icon.png",
    "common.js",
    "online.js",
    "room.js",
    "table.js",
    "games/kabuse-sanmoku.js",
    "games/otimono-yonmoku.js",
    "games/hanoi.js",
    "games/hoshitobi.js",
    "games/kadotsunagi.js",
    "games/sukima-puzzle.js",
    "games/doukutsu-tanken.js",
    "games/nazonazo-soup.js",
    "games/shima-murazukuri.js",
    "games/reversi.js",
    "games/chess.js",
    "games/shogi.js",
    "games/trump.js",
    "games/trump-shinkei.js",
    "games/trump-babanuki.js",
    "games/trump-shichinarabe.js",
    "games/trump-daifugo.js",
    "games/trump-doubt.js",
    "games/trump-pageone.js",
    "games/trump-blackjack.js",
    "games/trump-highlow.js",
    "games/trump-holdem.js",
    "games/trump-rummy.js",
    "games/solitaire.js",
    "games/mayonaka-purin.js",
    "games/sukette-shoubu.js",
    "games/hanabin-jiken.js",
    "games/kururin-koushin.js",
    "games/dot-box.js",
    "games/gomoku.js",
    "games/mancala.js",
    "games/yacht.js",
    "games/hit-blow.js",
    "games/mills.js",
    "games/usagi-ryouken.js",
    "games/ludo.js",
    "games/backgammon.js",
    "games/hanafuda-koikoi.js",
    "games/mahjong.js",
    "games/domino.js",
    "games/hasami-shogi.js",
    "games/hebi-hashigo.js",
    "games/checkers.js",
    "games/kaisen.js",
    "games/igo.js",
    "app.js",
];

// はじめて入ったとき: 全部のファイルを保存しておく
self.addEventListener("install", function (event) {
  event.waitUntil(
    caches.open(CACHE).then(function (cache) {
      return cache.addAll(FILES);
    })
  );
  self.skipWaiting();
});

// 新しい版になったとき: 古い保存をすてる
self.addEventListener("activate", function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(
        keys.filter(function (k) {
          return k !== CACHE;
        }).map(function (k) {
          return caches.delete(k);
        })
      );
    })
  );
  self.clients.claim();
});

// ファイルを取りにいくとき: ネット → だめなら保存したもの
self.addEventListener("fetch", function (event) {
  const req = event.request;
  // 同じサイトのファイルだけあつかう（オンライン対戦の通信などはそのまま通す）
  if (req.method !== "GET" || new URL(req.url).origin !== self.location.origin) return;
  event.respondWith(
    fetch(req)
      .then(function (res) {
        const copy = res.clone();
        caches.open(CACHE).then(function (cache) {
          cache.put(req, copy);
        });
        return res;
      })
      .catch(function () {
        return caches.match(req, { ignoreSearch: true }).then(function (hit) {
          return hit || caches.match("index.html");
        });
      })
  );
});
