import 'dotenv/config';
import express from 'express';
import { handleWebhook } from './whatsapp.js';

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Health check para Render/Railway
app.get('/', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'Salon Scheduling SaaS',
    version: '1.0.0',
  });
});

app.get('/health', (_req, res) => {
  res.json({ status: 'healthy', timestamp: new Date().toISOString() });
});

// Webhook GET - verificación de Meta/Facebook
app.get('/webhook', (req, res) => {
  try {
    const mode = req.query['hub.mode'];
    const token = req.query['hub.verify_token'];
    const challenge = req.query['hub.challenge'];

    const verifyToken = process.env.WEBHOOK_VERIFY_TOKEN || 'salon_verify_token';

    if (mode === 'subscribe' && token === verifyToken) {
      console.log('Webhook verificado correctamente');
      res.status(200).send(challenge);
    } else {
      res.status(403).send('Forbidden');
    }
  } catch (error) {
    console.error('Error en verificación webhook:', error);
    res.status(500).json({ error: 'Error interno del servidor' });
  }
});

// Webhook POST - mensajes de WhatsApp Cloud API
app.post('/webhook', async (req, res) => {
  try {
    // Responder inmediatamente para evitar timeouts de Meta
    res.status(200).send('EVENT_RECEIVED');

    await handleWebhook(req.body);
  } catch (error) {
    console.error('Error procesando webhook:', error);
    // Ya respondimos 200, así que no podemos cambiar el status
  }
});

// Error handler global
app.use((err, _req, res, _next) => {
  console.error('Error no manejado:', err);
  res.status(500).json({ error: 'Error interno del servidor' });
});

// Iniciar servidor
app.listen(PORT, () => {
  console.log(`🚀 Servidor corriendo en puerto ${PORT}`);
  console.log(`📍 Webhook: POST http://localhost:${PORT}/webhook`);
});
