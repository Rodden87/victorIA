import { google } from 'googleapis';
import { createAppointment as createDbAppointment, cancelAppointment as cancelDbAppointment, rescheduleAppointment as rescheduleDbAppointment, getAppointment } from './database.js';

const SCOPES = ['https://www.googleapis.com/auth/calendar'];

/**
 * Obtiene cliente autenticado de Google Calendar
 */
function getCalendarClient() {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  const refreshToken = process.env.GOOGLE_REFRESH_TOKEN;

  if (!clientId || !clientSecret || !refreshToken) {
    throw new Error('Faltan credenciales de Google. Configura GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET y GOOGLE_REFRESH_TOKEN');
  }

  const oauth2Client = new google.auth.OAuth2(clientId, clientSecret, 'https://developers.google.com/oauthplayground');
  oauth2Client.setCredentials({ refresh_token: refreshToken });

  return google.calendar({ version: 'v3', auth: oauth2Client });
}

/**
 * Verifica disponibilidad para una fecha y servicio
 * @param {string} date - Fecha en formato ISO (YYYY-MM-DD)
 * @param {string} service - Nombre del servicio
 * @returns {Promise<{available: boolean, slots?: string[], message: string}>}
 */
export async function checkAvailability(date, service) {
  try {
    const calendar = getCalendarClient();
    const calendarId = process.env.GOOGLE_CALENDAR_ID || 'primary';

    const startOfDay = new Date(date);
    startOfDay.setHours(9, 0, 0, 0); // 9:00 AM

    const endOfDay = new Date(date);
    endOfDay.setHours(20, 0, 0, 0); // 8:00 PM

    const response = await calendar.events.list({
      calendarId,
      timeMin: startOfDay.toISOString(),
      timeMax: endOfDay.toISOString(),
      singleEvents: true,
      orderBy: 'startTime',
    });

    const existingEvents = response.data.items || [];

    // Generar slots de 1 hora (9:00 - 19:00)
    const slots = [];
    for (let hour = 9; hour < 20; hour++) {
      const slotStart = new Date(date);
      slotStart.setHours(hour, 0, 0, 0);
      const slotEnd = new Date(slotStart);
      slotEnd.setHours(hour + 1, 0, 0, 0);

      const isOccupied = existingEvents.some((event) => {
        const eventStart = new Date(event.start.dateTime || event.start.date);
        const eventEnd = new Date(event.end.dateTime || event.end.date);
        return eventStart < slotEnd && eventEnd > slotStart;
      });

      if (!isOccupied) {
        slots.push(slotStart.toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit' }));
      }
    }

    return {
      available: slots.length > 0,
      slots,
      message: slots.length > 0
        ? `Hay ${slots.length} horarios disponibles: ${slots.join(', ')}`
        : 'No hay horarios disponibles para esa fecha.',
    };
  } catch (error) {
    console.error('Error en checkAvailability:', error);
    throw new Error('No se pudo verificar la disponibilidad del calendario');
  }
}

/**
 * Crea una cita en Google Calendar
 * @param {string} date - Fecha/hora en formato ISO
 * @param {string} service - Servicio solicitado
 * @param {string} name - Nombre del cliente
 * @param {string} phone - Teléfono del cliente
 */
export async function createAppointment(date, service, name, phone) {
  try {
    const calendar = getCalendarClient();
    const calendarId = process.env.GOOGLE_CALENDAR_ID || 'primary';

    const startTime = new Date(date);
    const endTime = new Date(startTime);
    endTime.setHours(endTime.getHours() + 1); // 1 hora por cita

    const event = {
      summary: `Cita: ${service} - ${name}`,
      description: `Cliente: ${name}\nTeléfono: ${phone}\nServicio: ${service}`,
      start: {
        dateTime: startTime.toISOString(),
        timeZone: 'America/Santiago',
      },
      end: {
        dateTime: endTime.toISOString(),
        timeZone: 'America/Santiago',
      },
    };

    const response = await calendar.events.insert({
      calendarId,
      requestBody: event,
    });

    const eventId = response.data.id;

    // Guardar en base de datos local (para cancelar/reagendar)
    const record = await createDbAppointment({
      googleEventId: eventId,
      date: startTime.toISOString(),
      service,
      name,
      phone,
    });

    return {
      success: true,
      id: record.id,
      googleEventId: eventId,
      message: `Cita agendada para ${startTime.toLocaleString('es-CL')} - ${service}. Tu número de reserva es: ${record.id}. Guárdalo para cancelar o reagendar.`,
    };
  } catch (error) {
    console.error('Error en createAppointment:', error);
    throw new Error('No se pudo crear la cita en el calendario');
  }
}

/**
 * Cancela una cita por ID
 * @param {string} id - ID del evento de Google Calendar o ID interno
 */
export async function cancelAppointment(id) {
  try {
    const calendar = getCalendarClient();
    const calendarId = process.env.GOOGLE_CALENDAR_ID || 'primary';

    let eventId = id;

    // Si es ID interno, obtener el googleEventId
    if (!id.startsWith('_') && !id.includes('@')) {
      const appointment = await getAppointment(id);
      if (appointment) {
        eventId = appointment.googleEventId;
      }
    }

    await calendar.events.delete({
      calendarId,
      eventId,
    });

    await cancelDbAppointment(id);

    return {
      success: true,
      message: 'Cita cancelada correctamente',
    };
  } catch (error) {
    if (error.code === 404) {
      await cancelDbAppointment(id);
      return { success: true, message: 'Cita cancelada' };
    }
    console.error('Error en cancelAppointment:', error);
    throw new Error('No se pudo cancelar la cita');
  }
}

/**
 * Reagenda una cita a una nueva fecha
 * @param {string} id - ID del evento
 * @param {string} newDate - Nueva fecha en formato ISO
 */
export async function rescheduleAppointment(id, newDate) {
  try {
    const calendar = getCalendarClient();
    const calendarId = process.env.GOOGLE_CALENDAR_ID || 'primary';

    const appointment = await getAppointment(id);
    if (!appointment) {
      throw new Error('No se encontró la cita');
    }

    const eventId = appointment.googleEventId || id;
    const startTime = new Date(newDate);
    const endTime = new Date(startTime);
    endTime.setHours(endTime.getHours() + 1);

    await calendar.events.patch({
      calendarId,
      eventId,
      requestBody: {
        start: {
          dateTime: startTime.toISOString(),
          timeZone: 'America/Santiago',
        },
        end: {
          dateTime: endTime.toISOString(),
          timeZone: 'America/Santiago',
        },
      },
    });

    await rescheduleDbAppointment(id, newDate);

    return {
      success: true,
      message: `Cita reagendada para ${startTime.toLocaleString('es-CL')}`,
    };
  } catch (error) {
    console.error('Error en rescheduleAppointment:', error);
    throw new Error('No se pudo reagendar la cita');
  }
}
