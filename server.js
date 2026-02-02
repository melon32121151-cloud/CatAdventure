const express = require('express'); // Import Express
const http = require('http'); // Import HTTP
const { Server } = require('socket.io'); // Import Socket.io
const path = require('path'); // Import Path

const app = express();
const server = http.createServer(app);
const io = new Server(server);

// Serve static files from the current directory
app.use(express.static(__dirname));

// Game State
let players = {};
// Store monster/boss state if we want server-authoritative, 
// strictly for this plan we are relaying mostly, but let's keep track of simple things if needed.

io.on('connection', (socket) => {
    console.log('User connected:', socket.id);

    // Create a new player object for this connection
    players[socket.id] = {
        id: socket.id,
        x: 400,
        y: 300,
        width: 64, // Added width
        height: 64, // Added height
        sprite: 'front', // front, back, left, right
        isAttacking: false,
        hp: 100,
        maxHp: 100,
        characterType: 'char1'
    };

    // Send the current list of players to the new player
    socket.emit('currentPlayers', players);

    // Broadcast to other players that a new player has connected
    socket.broadcast.emit('newPlayer', players[socket.id]);

    // Handle Player Joining with Name and Character
    socket.on('joinGame', (data) => {
        if (players[socket.id]) {
            players[socket.id].username = data.username || "Guest";
            players[socket.id].characterType = data.characterType || "char1";
            // Broadcast to all players that this player has a name and character now
            io.emit('playerMoved', players[socket.id]);
        }
    });

    // Handle Player Movement
    socket.on('playerMovement', (movementData) => {
        if (players[socket.id]) {
            players[socket.id].x = movementData.x;
            players[socket.id].y = movementData.y;
            players[socket.id].sprite = movementData.sprite;
            players[socket.id].isAttacking = movementData.isAttacking;
            players[socket.id].characterType = players[socket.id].characterType; // Keep it

            // Broadcast the movement to all OTHER players
            socket.broadcast.emit('playerMoved', players[socket.id]);
        }
    });

    // Handle Attack/Damage Events (Shared Boss/Monster damage)
    // Client sends "I hit the boss for X damage"
    socket.on('damageEvent', (data) => {
        // data = { target: 'boss'|'monster', damage: 10 }
        // Relay this to everyone else so they can show the hit/reduce HP locally
        socket.broadcast.emit('updateDamage', data);
    });

    // Handle Disconnect
    socket.on('disconnect', () => {
        console.log('User disconnected:', socket.id);
        delete players[socket.id];
        // Tell everyone to remove this player
        io.emit('playerDisconnected', socket.id);
    });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
    console.log(`Access the game at http://localhost:${PORT}`);
});
