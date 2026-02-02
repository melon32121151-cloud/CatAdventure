const CACHE_NAME = 'cat-adventure-v1';
const ASSETS = [
    './',
    './index.html',
    './game.js',
    './manifest.json',
    './background.png',
    './catfront.png',
    './catbehind.png',
    './cat left-side.png',
    './cat right-side.png',
    './atk.png',
    './boss.png',
    './boss1.png',
    './bossroom.png',
    './dor1.png',
    './dorboss.png',
    './dormon.png',
    './gem_blue.png',
    './gem_green.png',
    './gem_red.png',
    './gembu.png',
    './gemem.png',
    './gempi.png',
    './gob.png',
    './keyboss.png',
    './keymon.png',
    './mapboss.png',
    './monroom.png',
    './poi.png',
    './slime.png'
];

self.addEventListener('install', (e) => {
    e.waitUntil(
        caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS))
    );
});

self.addEventListener('fetch', (e) => {
    e.respondWith(
        caches.match(e.request).then((response) => response || fetch(e.request))
    );
});
