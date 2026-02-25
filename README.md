# Salon Scheduling SaaS - Backend

Backend en Node.js con Express para un SaaS de agendamiento de citas con IA, integrado con WhatsApp Cloud API, OpenAI y Google Calendar. Optimizado para salones de belleza en Chile.

## Características

- **Webhook WhatsApp**: Recibe mensajes de WhatsApp Cloud API
- **OpenAI Function Calling**: Detección de intenciones (agendar, cancelar, reagendar, consultar)
- **Google Calendar**: Crea eventos reales en el calendario
- **Funciones**: checkAvailability, createAppointment, cancelAppointment, rescheduleAppointment

## Estructura del proyecto

```
├── server.js      # Express, rutas y servidor
├── openai.js      # Integración OpenAI con function calling
├── calendar.js    # Integración Google Calendar API
├── whatsapp.js    # Manejo de mensajes WhatsApp
├── database.js    # Almacenamiento en memoria (reemplazar por DB real)
├── package.json
└── .env.example
```

## Requisitos previos

- Node.js 18+
- Cuenta en [OpenAI](https://platform.openai.com/)
- Cuenta en [Meta for Developers](https://developers.facebook.com/) (WhatsApp Business API)
- Proyecto en [Google Cloud Console](https://console.cloud.google.com/) con Calendar API habilitada

## Configuración paso a paso

### 1. Clonar e instalar dependencias

```bash
cd salon
npm install
```

### 2. Configurar variables de entorno

Copia el archivo de ejemplo y edita con tus credenciales:

```bash
cp .env.example .env
```

Completa las variables en `.env`:

| Variable | Descripción |
|----------|-------------|
| `OPENAI_API_KEY` | API Key de OpenAI (platform.openai.com) |
| `GOOGLE_CLIENT_ID` | Client ID de OAuth2 en Google Cloud |
| `GOOGLE_CLIENT_SECRET` | Client Secret de OAuth2 |
| `GOOGLE_REFRESH_TOKEN` | Refresh token (obtener con OAuth Playground) |
| `GOOGLE_CALENDAR_ID` | ID del calendario (por defecto: `primary`) |
| `WHATSAPP_TOKEN` | Token de acceso de WhatsApp Cloud API |
| `WHATSAPP_PHONE_NUMBER_ID` | ID del número de teléfono de WhatsApp Business |
| `WEBHOOK_VERIFY_TOKEN` | Token para verificar el webhook (elige uno secreto) |

### 3. Obtener credenciales de Google Calendar

1. Ve a [Google Cloud Console](https://console.cloud.google.com/)
2. Crea un proyecto y habilita **Google Calendar API**
3. Crea credenciales OAuth 2.0 (tipo "Aplicación de escritorio")
4. Usa [OAuth 2.0 Playground](https://developers.google.com/oauthplayground/) para obtener el `refresh_token`:
   - Autoriza con el scope `https://www.googleapis.com/auth/calendar`
   - Intercambia el código por tokens
   - Copia el `refresh_token`

### 4. Configurar WhatsApp Cloud API

1. Ve a [Meta for Developers](https://developers.facebook.com/)
2. Crea una app y añade el producto "WhatsApp"
3. Obtén el Token de acceso temporal (o configura uno permanente)
4. Anota el **Phone Number ID** de tu número de prueba o producción
5. Configura el webhook con la URL de tu servidor: `https://tu-dominio.com/webhook`
6. El Verify Token debe coincidir con `WEBHOOK_VERIFY_TOKEN` en tu `.env`

## Ejecución local

```bash
# Desarrollo (con recarga automática)
npm run dev

# Producción
npm start
```

El servidor corre en `http://localhost:3000`.

**Probar localmente con webhooks**: Usa [ngrok](https://ngrok.com/) para exponer tu localhost:

```bash
ngrok http 3000
```

Luego usa la URL de ngrok (ej: `https://abc123.ngrok.io/webhook`) como Callback URL en Meta.

## Despliegue en Render

1. Crea una cuenta en [Render](https://render.com/)
2. "New" → "Web Service"
3. Conecta tu repositorio Git (o sube el código)
4. Configuración:
   - **Build Command**: `npm install`
   - **Start Command**: `npm start`
   - **Environment Variables**: Añade todas las variables de `.env`
5. Deploy. Render te dará una URL tipo `https://tu-app.onrender.com`
6. En Meta, usa `https://tu-app.onrender.com/webhook` como Callback URL

## Despliegue en Railway

1. Crea cuenta en [Railway](https://railway.app/)
2. "New Project" → "Deploy from GitHub" (o CLI)
3. Añade variables de entorno en Settings → Variables
4. Railway detecta automáticamente Node.js y ejecuta `npm start`
5. Obtén la URL pública y configúrala como webhook en Meta

## Endpoints

| Método | Ruta | Descripción |
|--------|------|-------------|
| GET | `/` | Info del servicio |
| GET | `/health` | Health check |
| GET | `/webhook` | Verificación webhook (Meta) |
| POST | `/webhook` | Mensajes entrantes de WhatsApp |

## Intenciones detectadas

- **consultar_disponibilidad**: "¿Qué horarios tienen libre el viernes para corte?"
- **agendar_cita**: "Quiero agendar un corte de pelo para el lunes a las 10"
- **cancelar_cita**: "Necesito cancelar mi cita"
- **reagendar_cita**: "¿Puedo cambiar mi cita al martes?"

## Licencia

MIT
