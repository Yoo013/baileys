import express from 'express';
import cors from 'cors';
import bodyParser from 'body-parser';
import makeWASocket, { DisconnectReason, useMultiFileAuthState, delay } from '@whiskeysockets/baileys';
import pino from 'pino';
import qrcode from 'qrcode-terminal';

const app = express();
const PORT = 3333;
const HOST = '0.0.0.0'; // 👈 TAMBAH INI - Listen di semua network interface

app.use(cors());
app.use(bodyParser.json());

let sock;
let isReady = false;

const logger = pino({ level: 'silent' });

async function connectToWhatsApp() {
  try {
    const { state, saveCreds } = await useMultiFileAuthState('auth_baileys');
    
    sock = makeWASocket({
      auth: state,
      logger,
      browser: ['Absensi RFID', 'Chrome', '1.0.0'],
      generateHighQualityLinkPreview: false,
    });

    sock.ev.on('connection.update', async (update) => {
      const { connection, lastDisconnect, qr } = update;
      
      if (qr) {
        console.log('\n📱 SCAN QR CODE DI BAWAH INI:\n');
        qrcode.generate(qr, { small: true });
      }
      
      if (connection === 'close') {
        const shouldReconnect = lastDisconnect?.error?.output?.statusCode !== DisconnectReason.loggedOut;
        console.log('❌ Disconnected. Reconnect:', shouldReconnect);
        
        if (shouldReconnect) {
          await delay(5000);
          connectToWhatsApp();
        }
        isReady = false;
      } else if (connection === 'open') {
        console.log('✅ WhatsApp Connected Successfully!');
        isReady = true;
      }
    });

    sock.ev.on('creds.update', saveCreds);
    
  } catch (error) {
    console.error('❌ Connection error:', error.message);
    setTimeout(connectToWhatsApp, 5000);
  }
}

connectToWhatsApp();

app.get('/', (req, res) => {
  res.json({
    status: 'running',
    ready: isReady,
    message: 'Baileys WhatsApp API - FREE FOREVER'
  });
});

app.get('/api/:session/status', (req, res) => {
  res.json({
    status: 'success',
    connected: isReady
  });
});

app.post('/api/:session/send-text', async (req, res) => {
  try {
    if (!sock || !isReady) {
      return res.status(503).json({
        status: 'error',
        message: 'WhatsApp not ready'
      });
    }

    const { phone, message } = req.body;
    if (!phone || !message) {
      return res.status(400).json({
        status: 'error',
        message: 'Phone & message required'
      });
    }

    const jid = phone.includes('@s.whatsapp.net') ? phone : `${phone}@s.whatsapp.net`;
    await sock.sendMessage(jid, { text: message });

    console.log(`✅ Sent to ${phone}`);
    res.json({ status: 'success', message: 'Sent' });

  } catch (error) {
    console.error('❌ Error:', error.message);
    res.status(500).json({ status: 'error', message: error.message });
  }
});

app.post('/api/:session/logout', async (req, res) => {
  try {
    if (sock) {
      await sock.logout();
      isReady = false;
      res.json({ status: 'success', message: 'Logged out' });
    } else {
      res.status(404).json({ status: 'error', message: 'No session' });
    }
  } catch (error) {
    res.status(500).json({ status: 'error', message: error.message });
  }
});

// 👇 UBAH INI - Listen di semua network interface
app.listen(PORT, HOST, () => {
  console.log(`\n🚀 Server running on:`);
  console.log(`   - Local:   http://localhost:${PORT}`);
  console.log(`   - Network: http://192.168.x.x:${PORT}`); // Ganti dengan IP lokal kamu
  console.log('💚 FREE FOREVER - No limits, No subscriptions!\n');
});