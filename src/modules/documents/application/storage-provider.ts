import { createHash, randomUUID } from "crypto";
import { mkdir, readFile, stat, writeFile } from "fs/promises";
import path from "path";
import { sanitizeFileName, validateStoredFile } from "@/modules/documents/domain/document";

export type StoredFile = {
  storageKey: string;
  fileName: string;
  mimeType: string;
  fileSize: number;
  checksum: string;
};

export interface StorageProvider {
  save(file: File, scope: { organizationId: string; clinicId: string; patientId: string }): Promise<StoredFile>;
  read(storageKey: string): Promise<Buffer>;
  info(storageKey: string): Promise<{ size: number }>;
}

const storageRoot = path.join(process.cwd(), "storage", "clinical-documents");

export class LocalStorageProvider implements StorageProvider {
  async save(file: File, scope: { organizationId: string; clinicId: string; patientId: string }): Promise<StoredFile> {
    validateStoredFile({ name: file.name, type: file.type, size: file.size });
    const fileName = sanitizeFileName(file.name);
    const extension = path.extname(fileName).toLowerCase();
    const storageKey = path.posix.join(scope.organizationId, scope.clinicId, scope.patientId, `${randomUUID()}${extension}`);
    const resolved = resolveStorageKey(storageKey);
    await mkdir(path.dirname(resolved), { recursive: true });
    const bytes = Buffer.from(await file.arrayBuffer());
    await writeFile(resolved, bytes);
    return {
      storageKey,
      fileName,
      mimeType: file.type,
      fileSize: bytes.length,
      checksum: createHash("sha256").update(bytes).digest("hex")
    };
  }

  async read(storageKey: string) {
    return readFile(resolveStorageKey(storageKey));
  }

  async info(storageKey: string) {
    const data = await stat(resolveStorageKey(storageKey));
    return { size: data.size };
  }
}

export const documentStorage = new LocalStorageProvider();

function resolveStorageKey(storageKey: string) {
  if (storageKey.includes("..") || path.isAbsolute(storageKey)) throw new Error("Storage key invalido");
  const resolved = path.resolve(storageRoot, storageKey);
  if (!resolved.startsWith(path.resolve(storageRoot))) throw new Error("Storage key fuera del storage permitido");
  return resolved;
}
