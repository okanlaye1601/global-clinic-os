import type { Patient } from "@prisma/client";

type PatientFormProps = {
  action: (formData: FormData) => void | Promise<void>;
  patient?: Patient;
  submitLabel: string;
};

export function PatientForm({ action, patient, submitLabel }: PatientFormProps) {
  return (
    <form action={action} className="form">
      <div className="grid grid-2">
        <label className="field">
          <span>Nombre</span>
          <input name="firstName" required minLength={2} defaultValue={patient?.firstName} />
        </label>
        <label className="field">
          <span>Apellido</span>
          <input name="lastName" required minLength={2} defaultValue={patient?.lastName} />
        </label>
      </div>
      <div className="grid grid-2">
        <label className="field">
          <span>Tipo documento</span>
          <input name="documentType" required defaultValue={patient?.documentType ?? "DNI"} />
        </label>
        <label className="field">
          <span>Documento</span>
          <input name="documentNumber" required minLength={4} defaultValue={patient?.documentNumber} />
        </label>
      </div>
      <div className="grid grid-2">
        <label className="field">
          <span>Telefono</span>
          <input name="phone" required minLength={6} defaultValue={patient?.phone} />
        </label>
        <label className="field">
          <span>Email</span>
          <input name="email" type="email" defaultValue={patient?.email ?? ""} />
        </label>
      </div>
      <label className="field">
        <span>Estado</span>
        <select name="status" defaultValue={patient?.status ?? "ACTIVE"}>
          <option value="ACTIVE">Activo</option>
          <option value="INACTIVE">Inactivo</option>
        </select>
      </label>
      <button className="button" type="submit">{submitLabel}</button>
    </form>
  );
}
