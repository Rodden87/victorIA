import OpenAI from 'openai';
import * as calendar from './calendar.js';

function getOpenAI() {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    throw new Error('Configura OPENAI_API_KEY en las variables de entorno');
  }
  return new OpenAI({ apiKey });
}

const SYSTEM_PROMPT = `Eres el asistente virtual de "Belleza & Estilo", un salón de belleza en Santiago de Chile.

Tu rol es ayudar a los clientes a:
1. CONSULTAR DISPONIBILIDAD: Ver qué horarios hay libres para una fecha específica
2. AGENDAR CITA: Reservar una cita (necesitas: fecha, hora, servicio, nombre y teléfono del cliente)
3. CANCELAR CITA: Anular una cita existente (necesitas el ID de la cita)
4. REAGENDAR CITA: Cambiar la fecha/hora de una cita existente (necesitas el ID y la nueva fecha)

Servicios disponibles:
- Corte de pelo (hombre/mujer)
- Tinte y coloración
- Manicure y pedicure
- Tratamientos faciales
- Peinado para eventos
- Extensiones de pestañas
- Masajes relajantes

Horario del salón: Lunes a Sábado, 9:00 - 20:00. Domingo cerrado.

INSTRUCCIONES IMPORTANTES:
- Siempre habla en español chileno, de forma amigable y profesional
- Si el cliente no da todos los datos necesarios (ej: falta nombre o teléfono para agendar), pídelos de forma natural
- Las fechas deben estar en formato YYYY-MM-DD. Para la hora, usa formato 24h (ej: 14:00 para las 2 PM)
- Al confirmar una acción, da un resumen claro al cliente
- Si detectas una intención, usa la función correspondiente
`;

const TOOLS = [
  {
    type: 'function',
    function: {
      name: 'checkAvailability',
      description: 'Verifica los horarios disponibles para una fecha y servicio específicos. Usar cuando el cliente quiera consultar disponibilidad o saber qué horarios hay libres.',
      parameters: {
        type: 'object',
        properties: {
          date: {
            type: 'string',
            description: 'Fecha en formato YYYY-MM-DD (ej: 2025-02-26)',
          },
          service: {
            type: 'string',
            description: 'Nombre del servicio deseado (ej: corte de pelo, manicure, tinte)',
          },
        },
        required: ['date', 'service'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'createAppointment',
      description: 'Crea una nueva cita en el calendario. Usar cuando el cliente quiera agendar o reservar una cita.',
      parameters: {
        type: 'object',
        properties: {
          date: {
            type: 'string',
            description: 'Fecha y hora en formato ISO (YYYY-MM-DDTHH:mm:ss) o fecha + hora separados. Zona horaria Chile.',
          },
          service: {
            type: 'string',
            description: 'Servicio a agendar',
          },
          name: {
            type: 'string',
            description: 'Nombre completo del cliente',
          },
          phone: {
            type: 'string',
            description: 'Teléfono de contacto del cliente',
          },
        },
        required: ['date', 'service', 'name', 'phone'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'cancelAppointment',
      description: 'Cancela una cita existente. Usar cuando el cliente quiera cancelar o anular una reserva.',
      parameters: {
        type: 'object',
        properties: {
          id: {
            type: 'string',
            description: 'ID de la cita a cancelar (ej: apt_1 o el ID del evento)',
          },
        },
        required: ['id'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'rescheduleAppointment',
      description: 'Reagenda una cita a una nueva fecha/hora. Usar cuando el cliente quiera cambiar o reprogramar su cita.',
      parameters: {
        type: 'object',
        properties: {
          id: {
            type: 'string',
            description: 'ID de la cita a reagendar',
          },
          newDate: {
            type: 'string',
            description: 'Nueva fecha y hora en formato ISO (YYYY-MM-DDTHH:mm:ss). Zona horaria Chile.',
          },
        },
        required: ['id', 'newDate'],
      },
    },
  },
];

const FUNCTION_HANDLERS = {
  checkAvailability: async ({ date, service }) => {
    return await calendar.checkAvailability(date, service);
  },
  createAppointment: async ({ date, service, name, phone }) => {
    // Normalizar fecha si viene como "2025-02-26 14:00"
    const isoDate = date.includes('T') ? date : `${date.replace(' ', 'T')}:00`;
    return await calendar.createAppointment(isoDate, service, name, phone);
  },
  cancelAppointment: async ({ id }) => {
    return await calendar.cancelAppointment(id);
  },
  rescheduleAppointment: async ({ id, newDate }) => {
    const isoDate = newDate.includes('T') ? newDate : `${newDate.replace(' ', 'T')}:00`;
    return await calendar.rescheduleAppointment(id, isoDate);
  },
};

/**
 * Procesa un mensaje del usuario y ejecuta las funciones necesarias
 * @param {string} userMessage - Mensaje del cliente
 * @param {Array} conversationHistory - Historial de la conversación (opcional)
 * @returns {Promise<string>} Respuesta para el usuario
 */
export async function processMessage(userMessage, conversationHistory = []) {
  const messages = [
    { role: 'system', content: SYSTEM_PROMPT },
    ...conversationHistory,
    { role: 'user', content: userMessage },
  ];

  try {
    const openai = getOpenAI();
    let response = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages,
      tools: TOOLS,
      tool_choice: 'auto',
    });

    let assistantMessage = response.choices[0]?.message;

    // Si hay llamadas a funciones, ejecutarlas
    while (assistantMessage.tool_calls?.length > 0) {
      const toolCalls = assistantMessage.tool_calls;
      messages.push(assistantMessage);

      for (const toolCall of toolCalls) {
        const functionName = toolCall.function.name;
        const args = JSON.parse(toolCall.function.arguments || '{}');

        try {
          const handler = FUNCTION_HANDLERS[functionName];
          if (!handler) {
            throw new Error(`Función no implementada: ${functionName}`);
          }

          const result = await handler(args);

          messages.push({
            role: 'tool',
            tool_call_id: toolCall.id,
            content: JSON.stringify(result),
          });
        } catch (error) {
          console.error(`Error ejecutando ${functionName}:`, error);
          messages.push({
            role: 'tool',
            tool_call_id: toolCall.id,
            content: JSON.stringify({
              error: true,
              message: error.message || 'Ocurrió un error al procesar la solicitud',
            }),
          });
        }
      }

      response = await getOpenAI().chat.completions.create({
        model: 'gpt-4o-mini',
        messages,
        tools: TOOLS,
        tool_choice: 'auto',
      });

      assistantMessage = response.choices[0]?.message;
    }

    return assistantMessage.content || 'No pude procesar tu mensaje. ¿Podrías intentar de nuevo?';
  } catch (error) {
    console.error('Error en processMessage:', error);

    if (error.status === 401) {
      throw new Error('Configura OPENAI_API_KEY en las variables de entorno');
    }

    throw new Error('Error al procesar el mensaje con IA. Por favor intenta más tarde.');
  }
}
