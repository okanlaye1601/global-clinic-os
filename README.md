# Global Clinic OS

Fundacion tecnica de un SaaS multi-tenant para clinicas odontologicas.

Alcance actual: Fase 0 del Blueprint. No incluye Agenda, Pacientes clinicos, Odontograma, Tratamientos, Presupuestos, Pagos ni IA.

## Stack

- Next.js App Router
- TypeScript
- Prisma
- PostgreSQL
- Vitest
- ESLint

## Estructura

```text
src/app                 Presentacion y rutas
src/modules             Dominios del monolito modular
src/shared              Infraestructura compartida transversal
prisma/schema.prisma    Modelo fundacional PostgreSQL
prisma/seed.ts          Datos demo minimos
tests                   Pruebas automatizadas
```

Cada modulo usa las capas `presentation`, `api`, `application`, `domain` e `infrastructure`.

## Configuracion

1. Instalar dependencias:

```bash
npm install
```

2. Crear `.env` desde `.env.example`:

```bash
cp .env.example .env
```

3. Configurar PostgreSQL:

```env
DATABASE_URL="postgresql://postgres:postgres@localhost:5432/global_clinic_os?schema=public"
SESSION_SECRET="replace-with-a-minimum-32-character-secret"
APP_URL="http://localhost:3000"
LOG_LEVEL="info"
```

4. Ejecutar migraciones y seed:

```bash
npm run db:migrate
npm run db:seed
```

## Usuarios Demo

Todos usan la contrasena:

```text
Demo12345!
```

- `admin@globalclinic.test`
- `profesional@globalclinic.test`
- `recepcion@globalclinic.test`

## Desarrollo

```bash
npm run dev
```

Abrir:

```text
http://localhost:3000
```

## Verificacion

```bash
npm run lint
npm test
npm run build
```

## Seguridad Fase 0

- La sesion se guarda como cookie HTTP-only.
- El token completo nunca se persiste: solo se guarda hash SHA-256.
- El tenant activo se resuelve desde la sesion en backend.
- RBAC se evalua en backend por modulo, accion y alcance.
- Auditoria es append-only a nivel de aplicacion.
- Logs tecnicos registran request, usuario, tenant, modulo, duracion y resultado.
- No se registran contrasenas, tokens completos ni datos clinicos sensibles.

## Modulo Pacientes

Rutas administrativas implementadas:

- `/patients`
- `/patients/new`
- `/patients/[id]`
- `/patients/[id]/edit`

El modulo contiene solo datos administrativos: nombre, apellido, documento, telefono, email y estado. No incluye historia clinica, agenda, odontograma, tratamientos, pagos ni IA.

## Portal Del Paciente

Rutas separadas de la administracion:

- `/portal/login`
- `/portal/forgot-password`
- `/portal`

Credencial demo:

```text
paciente@globalclinic.test
Paciente12345!
```

El portal solo muestra datos administrativos propios y estados vacios para proxima cita, tratamientos, presupuestos, pagos y documentos.

## Modulo Agenda Y Citas

Rutas administrativas:

- `/schedule`
- `/schedule/new`
- `/schedule/[id]`
- `/schedule/[id]/edit`

El portal del paciente en `/portal` muestra la proxima cita real y listas de citas proximas/anteriores. El paciente no puede editar ni cancelar citas.

No incluye historia clinica, odontograma, tratamientos, presupuestos, pagos ni IA.

## Limites Intencionales

Los modulos clinicos y de IA existen solo como fronteras arquitectonicas reservadas. No tienen entidades ni logica de negocio hasta aprobar el Modelo de Datos Conceptual.
