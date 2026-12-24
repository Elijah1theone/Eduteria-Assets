import { collection, doc, setDoc, deleteDoc, onSnapshot, serverTimestamp } from 'firebase/firestore';
import { db } from '../firebase';

export interface Department {
  id: string;
  name: string;
}

/**
 * Normalizes a department name into a deterministic Firestore document ID
 * so duplicate names differing only in case or whitespace are avoided.
 */
export function toDepartmentDocId(name: string): string {
  return name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || `dept-${Date.now()}`;
}

/**
 * Subscribes to the Firestore `departments` collection in real time.
 */
export function subscribeDepartments(onUpdate: (departments: Department[]) => void): () => void {
  return onSnapshot(collection(db, 'departments'), (snapshot) => {
    const list: Department[] = [];
    snapshot.forEach((d) => {
      const data = d.data();
      if (data?.name) {
        list.push({ id: d.id, name: String(data.name).trim() });
      }
    });
    list.sort((a, b) => a.name.localeCompare(b.name));
    onUpdate(list);
  });
}

/**
 * Saves a department to Firestore and returns its trimmed name.
 */
export async function saveDepartment(rawName: string): Promise<string> {
  const name = rawName.trim();
  if (!name) throw new Error('Department name cannot be empty.');
  const id = toDepartmentDocId(name);
  await setDoc(doc(db, 'departments', id), {
    name,
    createdAt: serverTimestamp(),
  });
  return name;
}

/**
 * Removes a custom department document from Firestore.
 */
export async function removeDepartment(id: string): Promise<void> {
  await deleteDoc(doc(db, 'departments', id));
}

/**
 * Merges saved Firestore departments with any department names already present on employees.
 */
export function mergeDepartmentNames(saved: Department[], employees: any[]): string[] {
  const seen = new Map<string, string>();
  for (const d of saved) {
    const trimmed = d.name.trim();
    if (trimmed) seen.set(trimmed.toLowerCase(), trimmed);
  }
  for (const emp of employees) {
    const trimmed = (emp?.department || '').trim();
    if (trimmed && !seen.has(trimmed.toLowerCase())) {
      seen.set(trimmed.toLowerCase(), trimmed);
    }
  }
  return Array.from(seen.values()).sort((a, b) => a.localeCompare(b));
}
