/**
 * Módulo para manejar mensajes de WhatsApp Cloud API
 */

import { processMessage } from './openai.js';

const WHATSAPP_API_URL = 'https://graph.facebook.com/v18.0';

/**
 * Envía un mensaje de texto por WhatsApp
 */
async function sendWhatsAppMessage(to, text) {
  const token = process.env.WHATSAPP_TOKEN;
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;

  if (!token || !phoneNumberId) {
    console.error('Faltan WHATSAPP_TOKEN o WHATSAPP_PHONE_NUMBER_ID');
    return;
  }

  try {
    const response = await fetch(`${WHATSAPP_API_URL}/${phoneNumberId}/messages`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to: to.replace(/\D/g, ''),
        type: 'text',
        text: { body: text },
      }),
    });

    if (!response.ok) {
      const error = await response.text();
      throw new Error(`WhatsApp API error: ${response.status} - ${error}`);
    }

    return await response.json();
  } catch (error) {
    console.error('Error enviando mensaje WhatsApp:', error);
  }
}

/**
 * Procesa el payload del webhook de WhatsApp
 */
export async function handleWebhook(body) {
  try {
    if (body.object !== 'whatsapp_business_account') {
      return;
    }

    for (const entry of body.entry || []) {
      for (const change of entry.changes || []) {
        if (change.field !== 'messages') continue;

        const value = change.value;
        const messages = value.messages || [];

        for (const message of messages) {
          if (message.type !== 'text') {
            await sendWhatsAppMessage(
              message.from,
              'Por ahora solo puedo responder mensajes de texto. ¿En qué puedo ayudarte?'
            );
            continue;
          }

          const userText = message.text?.body || '';
          if (!userText.trim()) continue;

          const senderId = message.from;

          try {
            const aiResponse = await processMessage(userText);
            await sendWhatsAppMessage(senderId, aiResponse);
          } catch (error) {
            console.error('Error procesando mensaje:', error);
            await sendWhatsAppMessage(
              senderId,
              'Disculpa, hubo un problema al procesar tu mensaje. Por favor intenta de nuevo en unos minutos.'
            );
          }
        }
      }
    }
  } catch (error) {
    console.error('Error en handleWebhook:', error);
    throw error;
  }
}
