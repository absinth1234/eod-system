const express = require('express');
const cors = require('cors');
const multer = require('multer');
const path = require('path');
const http = require('http'); 
const { Server } = require('socket.io'); 
require('dotenv').config();

const authController = require('./controllers/authController');
const uploadController = require('./controllers/uploadController');
const customerController = require('./controllers/customerController');
const docController = require('./controllers/docController');
const { verifyToken } = require('./middleware/authMiddleware');

const app = express();
const server = http.createServer(app);

// Konfiguracja Socket.io
const io = new Server(server, {
    cors: {
        origin: "*", 
        methods: ["GET", "POST"]
    }
});

app.set('io', io);

io.on('connection', (socket) => {
    console.log(`[SOCKET] Połączono klienta: ${socket.id}`);

    // Rejestracja klienta w jego prywatnym pokoju do cichych powiadomień
    socket.on('join_user_room', (roomName) => {
        socket.join(roomName);
        console.log(`[SOCKET] Klient ${socket.id} dołączył do pokoju: ${roomName}`);
    });

    socket.on('disconnect', () => console.log('[SOCKET] Rozłączono klienta'));
});

// Konfiguracja Multer
const upload = multer({ dest: 'temp/' });

app.use(cors());
app.use(express.json());

// --- TRASY ---
app.post('/api/login', authController.login);
app.get('/api/refresh', verifyToken, authController.refreshToken);

// Klienci
app.get('/api/customers', verifyToken, customerController.getCustomers);
app.get('/api/customers/check/:nip', verifyToken, customerController.checkNipExists);
app.get('/api/customers/fetch-mf/:nip', verifyToken, customerController.fetchNipData);
app.post('/api/customers/add', verifyToken, customerController.addCustomer);
app.post('/api/customers/update-bank', verifyToken, customerController.updateBankAccount);

// Dokumenty
app.get('/api/docs/my-queue', verifyToken, docController.getMyQueue);
app.post('/api/docs/quick-upload', verifyToken, upload.single('file'), uploadController.quickUpload);
app.get('/api/docs/view/:id', verifyToken, uploadController.viewDocument);
app.get('/api/docs/view-temp', verifyToken, uploadController.viewDocument);
app.post('/api/docs/finalize-new', verifyToken, uploadController.finalizeDocument);

const PORT = process.env.PORT || 3200;

server.listen(PORT, () => {
    console.log(`Serwer EOD działa na porcie ${PORT} (z obsługą WebSockets)`);
});