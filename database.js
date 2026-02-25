/**
 * Base de datos en memoria para mapear IDs de citas.
 * En producción, reemplazar por PostgreSQL, MongoDB, etc.
 */

const appointments = new Map();
let nextId = 1;

export async function createAppointment(data) {
  const id = `apt_${nextId++}`;
  const record = {
    id,
    googleEventId: data.googleEventId,
    date: data.date,
    service: data.service,
    name: data.name,
    phone: data.phone,
    createdAt: new Date().toISOString(),
  };
  appointments.set(id, record);
  appointments.set(data.googleEventId, record);
  return record;
}

export async function getAppointment(id) {
  return appointments.get(id) || null;
}

export async function cancelAppointment(id) {
  const apt = appointments.get(id);
  if (apt) {
    appointments.delete(apt.id);
    if (apt.googleEventId) appointments.delete(apt.googleEventId);
  }
}

export async function rescheduleAppointment(id, newDate) {
  const apt = appointments.get(id);
  if (apt) {
    apt.date = newDate;
  }
}
