# Consola demo de Deriv API

App de muestra para **probar la API WebSocket clásica de Deriv** (`wss://ws.derivws.com/websockets/v3`) con operaciones básicas y **solo cuentas demo**.

## Qué incluye

- Conexión pública (ticks) o autorizada con token API
- Ping y hora del servidor
- Suscripción a símbolos sintéticos (`1HZ100V`, `R_100`, `R_75`, `R_50`)
- Cotización y compra Rise/Fall (`CALL` / `PUT`)
- Portafolio y venta anticipada
- **Bloqueo de cuentas reales**: si `is_virtual` no es 1, no se permite comprar ni vender
- **Simulador local** para probar la UI y el protocolo sin red ni credenciales

## Cómo usarla

### Opción A: archivo único, sin instalar nada

`npm run build:standalone` genera `dist-standalone/index.html`: un solo archivo con el HTML, el CSS y el JavaScript ya incrustados. Se abre con doble clic desde el disco (`file://`), sin Node ni servidor, y sirve tanto para el simulador como para conectar a Deriv.

### Opción B: servidor de desarrollo

```bash
npm install
npm test
npm run dev
```

Abre `http://localhost:5173`.

### Modo simulador

1. Elige *Simulador local*.
2. Conecta con un token como `demo-token` (cualquier valor válido de 8–128 caracteres).
3. Suscribe ticks, cotiza y compra. El saldo virtual empieza en 10 000 USD.
4. Un token que empiece por `real` simula una cuenta real y **bloquea** la compra, para verificar el guardrail.

### Modo Deriv en vivo (demo)

1. Crea o usa una cuenta **demo** en [Deriv](https://app.deriv.com).
2. Genera un token API en **Cuenta → Token API** con alcances de lectura y trading.
3. El App ID `1089` es el playground público de Deriv. Para una app propia, registra una en el dashboard de desarrolladores.
4. Pega el token en la consola y conecta. La app autoriza, pide saldo y portafolio, y solo habilita compra si la cuenta es virtual.

No subas tokens al repositorio. El campo es tipo password y los logs redactan `authorize` / `token`.

## Límites de esta muestra

- Solo contratos Rise/Fall de corta duración sobre índices sintéticos
- Stake entre 0.35 y 50
- El entorno de Cloud Agent de Cursor **no alcanza** `ws.derivws.com` (allowlist de red). Ahí usa el simulador; en tu máquina sí puedes apuntar a Deriv.

## Scripts

| Comando | Qué hace |
| --- | --- |
| `npm run dev` | Vite en el puerto 5173 |
| `npm test` | Tests del protocolo, validación y flujo demo |
| `npm run build` | Build de producción |
| `npm run build:standalone` | Archivo único `dist-standalone/index.html` para abrir con doble clic |
