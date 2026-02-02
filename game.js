const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
const scoreElement = document.getElementById('scoreValue');
const hpElement = document.getElementById('hpValue');
const maxHpElement = document.getElementById('maxHpValue');
const bossHpContainer = document.getElementById('boss-hp-container');
const bossHpBar = document.getElementById('boss-hp-bar');
const statDmg = document.getElementById('statDmg');
const statSpd = document.getElementById('statSpd');
const gameMsg = document.getElementById('game-msg');

let isShopOpen = false;
let isGameStarted = false;
let isConfirming = false;
let isDead = false;
let pendingRoomTransition = null;
let selectedCharacterType = 'char1'; // Default

// Achievements System
let achievements = JSON.parse(localStorage.getItem('catGameAchievements')) || {
    bossKilled: false,
    slimeKills: 0,
    maxScore: 0,
    cumulativeScore: 0,
    claimed: [] // IDs of claimed achievements
};

const ACHIEVEMENT_DEFS = [
    { id: 'boss', title: 'Boss Slayer', desc: 'Defeat the Ancient Guardian', goal: 1 },
    { id: 'score1k', title: 'Veteran Adventurer', desc: 'Reach 1,000 score in one run', goal: 1000 },
    { id: 'slimes', title: 'Slime Hunter', desc: 'Defeat 10 Slimes', goal: 10 },
    { id: 'score100k', title: 'Legendary Hero', desc: 'Reach 100,000 cumulative score', goal: 100000 }
];

// Skill System
let skills = [
    { id: 'skill1', img: '1.png', cd: 30, timer: 0, effect: 'dmg100' },
    { id: 'skill2', img: '2.png', cd: 20, timer: 0, effect: 'freeze' },
    { id: 'skill3', img: '3.png', cd: 10, timer: 0, effect: 'heal100' },
    { id: 'skill4', img: '4.png', cd: 20, timer: 0, effect: 'dmg50' }
];

let freezeTimer = 0;

// Sprite sets
const sprites = {
    char1: {
        front: new Image(),
        back: new Image(),
        left: new Image(),
        right: new Image()
    },
    char2: {
        front: new Image(),
        back: new Image(),
        left: new Image(),
        right: new Image()
    }
};

sprites.char1.front.src = 'catfront.png';
sprites.char1.back.src = 'catbehind.png';
sprites.char1.left.src = 'cat left-side.png';
sprites.char1.right.src = 'cat right-side.png';

sprites.char2.front.src = 'cat1F.png';
sprites.char2.back.src = 'cat1 B.png';
sprites.char2.left.src = 'cat1 L.png';
sprites.char2.right.src = 'cat1 R.png';

// Multiplayer Init
let socket;
const SERVER_IP = "192.168.55.221"; // Your PC's Local IP Address
if (typeof io !== 'undefined') {
    // If running on localhost, use default connection. 
    // Otherwise (e.g. in an App), connect to the PC's local IP.
    const socketUrl = (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')
        ? ''
        : `http://${SERVER_IP}:3000`;
    socket = io(socketUrl);
} else {
    console.warn("Socket.io not found. Running in offline mode.");
    socket = {
        id: "offline_" + Math.random().toString(36).substr(2, 4),
        on: function (event, callback) { console.log(`Offline: Ignoring listener for ${event}`); },
        emit: function (event, data) { console.log(`Offline: Ignoring emit for ${event}`); }
    };
}
let otherPlayers = {};

// Load images
const background = new Image();
background.src = 'background.png';

const catFront = sprites.char1.front;
const catBack = sprites.char1.back;
const catLeft = sprites.char1.left;
const catRight = sprites.char1.right;

const gemPi = new Image();
gemPi.src = 'gempi.png';
const gemEm = new Image();
gemEm.src = 'gemem.png';
const gemBu = new Image();
gemBu.src = 'gembu.png';

const doorMonsterImg = new Image();
doorMonsterImg.src = 'dormon.png';

const monsterRoomBg = new Image();
monsterRoomBg.src = 'monroom.png';

const slimeImg = new Image();
slimeImg.src = 'slime.png';

const attackEffectImg = new Image();
attackEffectImg.src = 'atk.png';

const doorBossImg = new Image();
doorBossImg.src = 'dorboss.png';

const bossRoomBg = new Image();
bossRoomBg.src = 'bossroom.png';

const bossImg = new Image();
bossImg.src = 'boss.png';

const boss1Img = new Image();
boss1Img.src = 'boss1.png';

// Game state
let player = {
    x: 400,
    y: 300,
    width: 64,
    height: 64,
    speed: 5,
    sprite: catFront,
    hp: 100,
    maxHp: 100,
    damage: 10,
    hasAoE: false,
    invulnerable: false,
    invulnerableTimer: 0,
    isAttacking: false,
    attackTimer: 0,
    username: "",
    characterType: 'char1',
    direction: 'front'
};

let score = 0;
let gems = [];
const MAX_GEMS = 5;
let currentBackground = background;
let isMonsterRoom = false;
let isBossRoom = false;

// Door positions
const doorMonster = {
    x: 924,
    y: 250,
    width: 100,
    height: 120,
    img: doorMonsterImg
};

const doorBoss = {
    x: 462,
    y: 0,
    width: 100,
    height: 120,
    img: doorBossImg
};

// Monsters
let mon1 = null;
let boss = null;

// Socket Listeners
socket.on('currentPlayers', (players) => {
    Object.keys(players).forEach((id) => {
        if (id !== socket.id) {
            otherPlayers[id] = players[id];
        }
    });
});

socket.on('newPlayer', (playerInfo) => {
    if (playerInfo.id !== socket.id) {
        otherPlayers[playerInfo.id] = playerInfo;
    }
});

socket.on('playerDisconnected', (id) => {
    delete otherPlayers[id];
});

socket.on('playerMoved', (playerInfo) => {
    if (playerInfo.id !== socket.id) {
        otherPlayers[playerInfo.id] = playerInfo;
    }
});

socket.on('updateDamage', (data) => {
    if (data.target === 'monster' && mon1) {
        mon1.hp -= data.damage;
        if (mon1.hp <= 0) handleMonsterDeath();
    } else if (data.target === 'boss' && boss) {
        boss.hp -= data.damage;
        updateBossUI();
        if (boss.hp <= 0) handleBossDeath();
    }
});

function getSpriteFromStr(str, charType = 'char1') {
    const set = sprites[charType] || sprites.char1;
    if (str === 'back') return set.back;
    if (str === 'left') return set.left;
    if (str === 'right') return set.right;
    return set.front;
}

function selectChar(type, element) {
    selectedCharacterType = type;
    document.querySelectorAll('.char-option').forEach(el => el.classList.remove('selected'));
    element.classList.add('selected');
}

// Gem definitions
const gemTypes = [
    { img: gemPi, value: 50, type: 'gempi' },
    { img: gemEm, value: 100, type: 'gemem' },
    { img: gemBu, value: 200, type: 'gembu' }
];

function spawnGem() {
    if (gems.length >= MAX_GEMS) return;

    const type = gemTypes[Math.floor(Math.random() * gemTypes.length)];
    const x = Math.random() * (canvas.width - 64);
    const y = Math.random() * (canvas.height - 64);

    gems.push({
        x: x,
        y: y,
        width: 64,
        height: 64,
        img: type.img,
        value: type.value
    });
}

setInterval(spawnGem, 2000);

// Input handling
const keys = {};
window.addEventListener('keydown', (e) => { keys[e.code] = true; keys[e.key] = true; });
window.addEventListener('keyup', (e) => { keys[e.code] = false; keys[e.key] = false; });

// Skill Input
window.addEventListener('keydown', (e) => {
    if (!isGameStarted || isDead) return;
    if (e.key === '1') useSkill(0);
    if (e.key === '2') useSkill(1);
    if (e.key === '3') useSkill(2);
    if (e.key === '4') useSkill(3);
});

function checkCollision(rect1, rect2) {
    return (
        rect1.x < rect2.x + rect2.width &&
        rect1.x + rect1.width > rect2.x &&
        rect1.y < rect2.y + rect2.height &&
        rect1.y + rect1.height > rect2.y
    );
}

// Helper Functions
function showMessage(msg) {
    gameMsg.innerText = msg;
    gameMsg.style.opacity = 1;
    setTimeout(() => { gameMsg.style.opacity = 0; }, 2000);
}

function updateUI() {
    scoreElement.innerText = score;
    hpElement.innerText = Math.max(0, player.hp);
    maxHpElement.innerText = player.maxHp;
    statDmg.innerText = player.damage;
    statSpd.innerText = player.speed;

    // Achievement Progress Sync
    if (score > achievements.maxScore) achievements.maxScore = score;
    saveAchievements();
}

function saveAchievements() {
    localStorage.setItem('catGameAchievements', JSON.stringify(achievements));
}

function hitMonster(m) {
    m.hp -= player.damage;
    if (m.x < player.x) m.x -= 20; else m.x += 20; // Knockback

    if (m.hp <= 0) {
        handleMonsterDeath();
        socket.emit('damageEvent', { target: 'monster', damage: player.damage });
    } else {
        socket.emit('damageEvent', { target: 'monster', damage: player.damage });
    }
}

function handleMonsterDeath() {
    mon1 = null;
    score += 100;
    achievements.slimeKills++;
    achievements.cumulativeScore += 100;
    updateUI();
    setTimeout(() => {
        if (isMonsterRoom) {
            mon1 = { x: Math.random() * (canvas.width - 64), y: Math.random() * (canvas.height - 64), width: 64, height: 64, speed: 2, img: slimeImg, hp: 50 };
        }
    }, 500);
}

function hitBoss(b) {
    b.hp -= player.damage;

    if (b.hp <= 0) {
        handleBossDeath();
        socket.emit('damageEvent', { target: 'boss', damage: player.damage });
    } else {
        updateBossUI();
        socket.emit('damageEvent', { target: 'boss', damage: player.damage });
    }
}

function updateBossUI() {
    if (!boss) return;
    let hpPercent = (boss.hp / boss.maxHp) * 100;
    bossHpBar.style.width = Math.max(0, hpPercent) + '%';

    if (boss.hp <= (boss.maxHp / 2) && boss.phase === 1) {
        boss.phase = 2;
        boss.img = boss1Img;
        boss.damage = 50;
        document.getElementById('boss-name').innerText = "ANCIENT GUARDIAN (ENRAGED)";
        showMessage("Boss Phase 2!");
    }
}

function handleBossDeath() {
    boss = null;
    achievements.bossKilled = true;
    achievements.cumulativeScore += 5000;
    bossHpContainer.style.display = 'none';
    showMessage("ชนะแล้ววว");
    updateUI();
}

function update() {
    if (!isGameStarted || isConfirming || isDead) return;

    let moving = false;

    // Attack Input
    if ((keys['Space'] || keys[' ']) && !player.isAttacking && !isShopOpen) {
        player.isAttacking = true;
        player.attackTimer = 10;

        if (player.hasAoE) {
            let aoeBox = { x: player.x - 32, y: player.y - 32, width: player.width + 64, height: player.height + 64 };
            if (isMonsterRoom && mon1 && checkCollision(aoeBox, mon1)) hitMonster(mon1);
            if (isBossRoom && boss && checkCollision(aoeBox, boss)) hitBoss(boss);
        } else {
            let attackBox = { x: player.x, y: player.y, width: 32, height: 32 };
            if (player.direction === 'front') { attackBox.x = player.x + 16; attackBox.y = player.y + player.height; }
            else if (player.direction === 'back') { attackBox.x = player.x + 16; attackBox.y = player.y - 32; }
            else if (player.direction === 'left') { attackBox.x = player.x - 32; attackBox.y = player.y + 16; }
            else if (player.direction === 'right') { attackBox.x = player.x + player.width; attackBox.y = player.y + 16; }

            if (isMonsterRoom && mon1 && checkCollision(attackBox, mon1)) hitMonster(mon1);
            if (isBossRoom && boss && checkCollision(attackBox, boss)) hitBoss(boss);
        }
    }

    if (player.attackTimer > 0) player.attackTimer--;
    else player.isAttacking = false;

    // Movement
    if (!isShopOpen) {
        if (keys['ArrowUp'] || keys['KeyW']) { player.y -= player.speed; player.direction = 'back'; player.sprite = getSpriteFromStr('back', player.characterType); moving = true; }
        if (keys['ArrowDown'] || keys['KeyS']) { player.y += player.speed; player.direction = 'front'; player.sprite = getSpriteFromStr('front', player.characterType); moving = true; }
        if (keys['ArrowLeft'] || keys['KeyA']) { player.x -= player.speed; player.direction = 'left'; player.sprite = getSpriteFromStr('left', player.characterType); moving = true; }
        if (keys['ArrowRight'] || keys['KeyD']) { player.x += player.speed; player.direction = 'right'; player.sprite = getSpriteFromStr('right', player.characterType); moving = true; }
    }

    if (moving) {
        socket.emit('playerMovement', {
            x: player.x,
            y: player.y,
            sprite: player.direction,
            isAttacking: player.isAttacking
        });
    }

    if (!moving) {
        player.sprite = getSpriteFromStr('front', player.characterType);
        player.direction = 'front';
    }


    // Bounds
    if (player.x < 0) player.x = 0;
    if (player.y < 0) player.y = 0;
    if (player.x + player.width > canvas.width) player.x = canvas.width - player.width;
    if (player.y + player.height > canvas.height) player.y = canvas.height - player.height;

    // Collision
    for (let i = gems.length - 1; i >= 0; i--) {
        if (checkCollision(player, gems[i])) {
            score += gems[i].value;
            gems.splice(i, 1);
            updateUI();
        }
    }

    // Doors
    if (!isMonsterRoom && !isBossRoom && checkCollision(player, doorMonster)) {
        if (score >= 500) {
            askToTransition('monster');
        }
    }

    if (isMonsterRoom && !isBossRoom && checkCollision(player, doorBoss)) {
        if (score >= 1000) {
            askToTransition('boss');
        }
    }

    // Monster Logic
    if (freezeTimer > 0) {
        freezeTimer--;
    } else {
        if (isMonsterRoom && mon1) {
            if (mon1.x < player.x) mon1.x += mon1.speed; else mon1.x -= mon1.speed;
            if (mon1.y < player.y) mon1.y += mon1.speed; else mon1.y -= mon1.speed;

            if (!player.invulnerable && checkCollision(player, mon1)) {
                player.hp -= 10;
                updateUI();
                player.invulnerable = true;
                setTimeout(() => { player.invulnerable = false; }, 1000);
                if (player.hp <= 0) { die(); }
            }
        }

        if (isBossRoom && boss) {
            if (!player.invulnerable && checkCollision(player, boss)) {
                player.hp -= boss.damage;
                updateUI();
                player.invulnerable = true;
                setTimeout(() => { player.invulnerable = false; }, 1000);
                if (player.hp <= 0) { die(); }
            }
        }
    }

    // Update Skills CD
    skills.forEach((s, idx) => {
        if (s.timer > 0) {
            s.timer -= 1 / 60; // Assuming 60fps
            const cdOverlay = document.getElementById(`cooldown-${idx + 1}`);
            if (cdOverlay) {
                const percent = (s.timer / s.cd) * 100;
                cdOverlay.style.height = percent + '%';
            }
        }
    });
}

function draw() {
    ctx.drawImage(currentBackground, 0, 0, canvas.width, canvas.height);

    if (!isMonsterRoom && !isBossRoom) {
        gems.forEach(gem => gem.img.complete && ctx.drawImage(gem.img, gem.x, gem.y, gem.width, gem.height));
        doorMonsterImg.complete && ctx.drawImage(doorMonsterImg, doorMonster.x, doorMonster.y, doorMonster.width, doorMonster.height);
    }

    if (isMonsterRoom) {
        if (mon1 && mon1.img.complete) ctx.drawImage(mon1.img, mon1.x, mon1.y, mon1.width, mon1.height);
        doorBossImg.complete && ctx.drawImage(doorBossImg, doorBoss.x, doorBoss.y, doorBoss.width, doorBoss.height);
    }

    if (isBossRoom) {
        gems.forEach(gem => gem.img.complete && ctx.drawImage(gem.img, gem.x, gem.y, gem.width, gem.height));
        if (boss && boss.img.complete) ctx.drawImage(boss.img, boss.x, boss.y, boss.width, boss.height);
    }

    if (player.sprite && player.sprite.complete) {
        if (!player.invulnerable || Math.floor(Date.now() / 100) % 2 === 0) {
            ctx.drawImage(player.sprite, player.x, player.y, player.width, player.height);
        }
    }

    // Draw Names helper
    function drawName(p, name) {
        ctx.fillStyle = "white";
        ctx.font = "bold 14px Prompt";
        ctx.textAlign = "center";
        // Use 64 as default width if property is missing to prevent NaN
        const px = p.x + (p.width || 64) / 2;
        const py = p.y - 10;
        ctx.fillText(name, px, py);
    }

    if (player.username) drawName(player, player.username);

    // Draw Other Players
    Object.keys(otherPlayers).forEach(id => {
        const op = otherPlayers[id];
        const opSprite = getSpriteFromStr(op.sprite, op.characterType);
        if (opSprite && opSprite.complete) {
            ctx.globalAlpha = 0.7; // Make others slightly transparent or just distinct
            ctx.drawImage(opSprite, op.x, op.y, player.width, player.height);
            ctx.globalAlpha = 1.0;
            if (op.username) drawName(op, op.username);
        }
    });

    if (player.isAttacking) {
        if (player.hasAoE) {
            ctx.strokeStyle = 'rgba(255, 215, 0, 0.5)';
            ctx.lineWidth = 5;
            ctx.beginPath();
            ctx.arc(player.x + player.width / 2, player.y + player.height / 2, 80, 0, Math.PI * 2);
            ctx.stroke();
        } else {
            let ax = player.x + 16, ay = player.y + 16;
            if (player.direction === 'back') ay -= 48;
            else if (player.direction === 'left') ax -= 48;
            else if (player.direction === 'right') ax += 48;
            else ay += 48; // Front default

            if (attackEffectImg.complete) ctx.drawImage(attackEffectImg, ax, ay, 32, 32);
        }
    }
}

function gameLoop() { update(); draw(); requestAnimationFrame(gameLoop); }
gameLoop();

function toggleShop() {
    isShopOpen = !isShopOpen;
    document.getElementById('shop-modal').style.display = isShopOpen ? 'block' : 'none';
}

function buyItem(type) {
    if (type === 'damage' && score >= 200) { score -= 200; player.damage += 10; showMessage("Damage +10!"); }
    else if (type === 'heal' && score >= 100) { score -= 100; player.hp = player.maxHp; showMessage("HP Restored!"); }
    else if (type === 'speed' && score >= 200) {
        if (player.speed < 10) {
            score -= 200;
            player.speed += 1;
            showMessage("Speed +1!");
        } else {
            showMessage("Speed reaches limit!");
        }
    }
    else if (type === 'maxHp' && score >= 500) { score -= 500; player.maxHp += 100; player.hp += 100; showMessage("Max HP +100!"); }
    else if (type === 'aoe' && score >= 1000) { score -= 1000; player.hasAoE = true; showMessage("Unlocked AoE Attack!"); }
    else showMessage("คะแนนไม่พอ!");
    updateUI();
}

function restartGame() {
    isDead = false;
    document.getElementById('death-overlay').style.display = 'none';

    // Reset player
    player.hp = player.maxHp;
    player.x = 400;
    player.y = 300;
    player.sprite = getSpriteFromStr('front', player.characterType);
    player.invulnerable = false;
    player.isAttacking = false;

    // Reset world state
    score = 0;
    gems = [];
    mon1 = null;
    boss = null;
    isMonsterRoom = false;
    isBossRoom = false;
    currentBackground = background;
    bossHpContainer.style.display = 'none';

    updateUI();
}

function die() {
    if (isDead) return;
    isDead = true;
    document.getElementById('death-overlay').style.display = 'flex';
}

function startGame() {
    const nameInput = document.getElementById('usernameInput');
    const socketId = socket && socket.id ? (typeof socket.id === 'string' ? socket.id : socket.id) : "Player";
    player.username = nameInput.value.trim() || "Cat_" + String(socketId).substr(0, 4);
    player.characterType = selectedCharacterType;
    player.direction = 'front';
    player.sprite = getSpriteFromStr('front', player.characterType);

    if (typeof io !== 'undefined' && socket.emit) {
        socket.emit('joinGame', {
            username: player.username,
            characterType: player.characterType
        });
    }

    isGameStarted = true;
    document.getElementById('start-overlay').style.display = 'none';
    document.getElementById('skill-bar').style.display = 'flex';
    updateUI();
}

function useSkill(idx) {
    if (!isGameStarted || isDead || isShopOpen) return;
    const s = skills[idx];
    if (s.timer > 0) return;

    if (s.effect === 'dmg100') {
        if (isMonsterRoom && mon1) { mon1.hp -= 100; if (mon1.hp <= 0) handleMonsterDeath(); showMessage("Skill: 100 DMG!"); }
        else if (isBossRoom && boss) { boss.hp -= 100; updateBossUI(); if (boss.hp <= 0) handleBossDeath(); showMessage("Skill: 100 DMG!"); }
        else { showMessage("ไม่พบเป้าหมาย!"); return; }
    } else if (s.effect === 'freeze') {
        if (isMonsterRoom || isBossRoom) { freezeTimer = 5 * 60; showMessage("Skill: Frozen!"); }
        else { showMessage("ไม่พบเป้าหมาย!"); return; }
    } else if (s.effect === 'heal100') {
        player.hp = Math.min(player.maxHp, player.hp + 100);
        showMessage("Skill: Healed 100 HP!");
        updateUI();
    } else if (s.effect === 'dmg50') {
        if (isMonsterRoom && mon1) { mon1.hp -= 50; if (mon1.hp <= 0) handleMonsterDeath(); showMessage("Skill: 50 DMG!"); }
        else if (isBossRoom && boss) { boss.hp -= 50; updateBossUI(); if (boss.hp <= 0) handleBossDeath(); showMessage("Skill: 50 DMG!"); }
        else { showMessage("ไม่พบเป้าหมาย!"); return; }
    }

    s.timer = s.cd;
}

function toggleAchievements() {
    const modal = document.getElementById('achievement-modal');
    const isOpening = modal.style.display !== 'block';
    modal.style.display = isOpening ? 'block' : 'none';
    if (isOpening) renderAchievements();
}

function renderAchievements() {
    const list = document.getElementById('achievementList');
    list.innerHTML = '';

    ACHIEVEMENT_DEFS.forEach(def => {
        let progress = 0;
        if (def.id === 'boss') progress = achievements.bossKilled ? 1 : 0;
        if (def.id === 'score1k') progress = achievements.maxScore;
        if (def.id === 'slimes') progress = achievements.slimeKills;
        if (def.id === 'score100k') progress = achievements.cumulativeScore;

        const isUnlocked = progress >= def.goal;
        const isClaimed = achievements.claimed.includes(def.id);

        const item = document.createElement('div');
        item.className = `achievement-item ${isClaimed ? 'claimed' : (isUnlocked ? 'unlocked' : 'locked')}`;

        item.innerHTML = `
            <div class="achievement-info">
                <span class="achievement-title">${def.title} ${isUnlocked ? '✅' : ''}</span>
                <span class="achievement-desc">${def.desc} (${Math.min(progress, def.goal)}/${def.goal})</span>
            </div>
            ${isClaimed ? '<span class="claimed-text">รับแล้ว</span>' :
                `<button class="claim-btn" onclick="claimAchievement('${def.id}')">รับรางวัล</button>`}
        `;
        list.appendChild(item);
    });
}

function claimAchievement(id) {
    if (achievements.claimed.includes(id)) return;

    achievements.claimed.push(id);
    saveAchievements();
    showMessage("ความสำเร็จเสร็จสิ้น! รับรางวัลแล้ว");
    renderAchievements();

    // Potential rewards logic
    if (id === 'boss') { player.damage += 5; showMessage("Reward: Permanent DMG +5!"); }
    if (id === 'score10k') { player.maxHp += 50; player.hp += 50; showMessage("Reward: Permanent MaxHP +50!"); }
    updateUI();
}

function askToTransition(roomType) {
    if (isConfirming) return;

    isConfirming = true;
    pendingRoomTransition = roomType;
    const overlay = document.getElementById('confirm-overlay');
    const text = document.getElementById('confirm-text');

    if (roomType === 'monster') {
        text.innerText = "ต้องการที่จะเข้าไปยัง Monster Room ใช่หรือไม่?";
    } else {
        text.innerText = "ต้องการที่จะเข้าไปยัง Boss Room ใช่หรือไม่?";
    }

    overlay.style.display = 'flex';
}

function confirmTransition(choice) {
    const overlay = document.getElementById('confirm-overlay');
    overlay.style.display = 'none';
    isConfirming = false;

    if (choice && pendingRoomTransition) {
        if (pendingRoomTransition === 'monster') {
            isMonsterRoom = true;
            currentBackground = monsterRoomBg;
            gems = [];
            player.x = 50; player.y = 300;
            mon1 = { x: 800, y: 300, width: 64, height: 64, speed: 2, img: slimeImg, hp: 50 };
        } else if (pendingRoomTransition === 'boss') {
            isBossRoom = true;
            isMonsterRoom = false;
            currentBackground = bossRoomBg;
            gems = [];
            mon1 = null;
            player.x = 480; player.y = 500;
            boss = { x: 387, y: 50, width: 250, height: 250, hp: 10000, maxHp: 10000, damage: 20, speed: 0, img: bossImg, phase: 1 };
            bossHpContainer.style.display = 'block';
            bossHpBar.style.width = '100%';
        }
    } else {
        // Move player slightly away from the door to prevent immediate re-trigger
        if (pendingRoomTransition === 'monster') player.x -= 20;
        else if (pendingRoomTransition === 'boss') player.y += 20;
    }

    pendingRoomTransition = null;
}
