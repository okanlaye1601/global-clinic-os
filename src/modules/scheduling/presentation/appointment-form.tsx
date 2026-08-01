import { Appointment, AppointmentStatus, Clinic, Patient, User } from "@prisma/client";
import { appointmentStatusHuman } from "@/modules/dashboard/domain/dashboard";

type AppointmentFormProps = {
  action: (formData: FormData) => void | Promise<void>;
  appointment?: Appointment;
  patients: Patient[];
  professionals: User[];
  clinic: Clinic;
  error?: string;
  submitLabel: string;
};

function formatLocalInput(date?: Date) {
  if (!date) return "";
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function AppointmentForm({ action, appointment, patients, professionals, clinic, error, submitLabel }: AppointmentFormProps) {
  return (
    <form action={action} className="form">
      {error ? <div className="form-error" role="alert">{error}</div> : null}
      <input type="hidden" name="clinicId" value={clinic.id} />
      <div className="grid grid-2">
        <label className="field">
          <span>Paciente</span>
          <select name="patientId" required defaultValue={appointment?.patientId}>
            <option value="">Seleccionar paciente</option>
            {patients.map((patient) => (
              <option key={patient.id} value={patient.id}>{patient.lastName}, {patient.firstName}</option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Profesional</span>
          <select name="professionalId" required defaultValue={appointment?.professionalId}>
            <option value="">Seleccionar profesional</option>
            {professionals.map((professional) => (
              <option key={professional.id} value={professional.id}>{professional.name}</option>
            ))}
          </select>
        </label>
      </div>
      <div className="grid grid-2">
        <label className="field">
          <span>Fecha y hora</span>
          <input name="startsAt" type="datetime-local" required defaultValue={formatLocalInput(appointment?.startsAt)} />
        </label>
        <label className="field">
          <span>Duracion minutos</span>
          <input name="durationMinutes" type="number" min={10} max={480} required defaultValue={appointment?.durationMinutes ?? 30} />
        </label>
      </div>
      <label className="field">
        <span>Estado</span>
        <select name="status" defaultValue={appointment?.status ?? "SCHEDULED"}>
          {Object.values(AppointmentStatus).map((status) => <option key={status} value={status}>{appointmentStatusHuman[status]}</option>)}
        </select>
      </label>
      <label className="field">
        <span>Motivo</span>
        <input name="reason" required minLength={2} maxLength={160} defaultValue={appointment?.reason} />
      </label>
      <label className="field">
        <span>Observaciones administrativas</span>
        <input name="administrativeNotes" maxLength={500} defaultValue={appointment?.administrativeNotes ?? ""} />
      </label>
      <button className="button" type="submit">{submitLabel}</button>
    </form>
  );
}
