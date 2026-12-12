import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { FSNode, IDEProject, TimelineEntry } from '@/types/ide';

interface CodeIdeDB extends DBSchema {
  projects: {
    key: string;
    value: IDEProject;
  };
  files: {
    key: string; // `${projectId}::${path}`
    value: FSNode;
    indexes: { 'by-project': string };
  };
  timeline: {
    key: string;
    value: TimelineEntry & { projectId: string };
    indexes: { 'by-project-file': [string, string] };
  };
}

const DB_NAME = 'code-ide-vfs';
const DB_VERSION = 1;

let dbPromise: Promise<IDBPDatabase<CodeIdeDB>> | null = null;

export function getIdeDB(): Promise<IDBPDatabase<CodeIdeDB>> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('IndexedDB is only available in browser environments.'));
  }
  if (!dbPromise) {
    dbPromise = openDB<CodeIdeDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('projects')) {
          db.createObjectStore('projects', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('files')) {
          const filesStore = db.createObjectStore('files', { keyPath: 'id' });
          filesStore.createIndex('by-project', 'projectId');
        }
        if (!db.objectStoreNames.contains('timeline')) {
          const timelineStore = db.createObjectStore('timeline', { keyPath: 'id' });
          timelineStore.createIndex('by-project-file', ['projectId', 'filePath']);
        }
      },
    });
  }
  return dbPromise;
}

export async function dbGetProjects(): Promise<IDEProject[]> {
  const db = await getIdeDB();
  return db.getAll('projects');
}

export async function dbPutProject(project: IDEProject): Promise<void> {
  const db = await getIdeDB();
  await db.put('projects', project);
}

export async function dbDeleteProject(projectId: string): Promise<void> {
  const db = await getIdeDB();
  const tx = db.transaction(['projects', 'files', 'timeline'], 'readwrite');
  await tx.objectStore('projects').delete(projectId);
  const files = await tx.objectStore('files').index('by-project').getAllKeys(projectId);
  for (const key of files) {
    await tx.objectStore('files').delete(key);
  }
  await tx.done;
}

export async function dbGetProjectFiles(projectId: string): Promise<FSNode[]> {
  const db = await getIdeDB();
  return db.getAllFromIndex('files', 'by-project', projectId);
}

export async function dbPutFileNode(node: FSNode): Promise<void> {
  const db = await getIdeDB();
  await db.put('files', node);
}

export async function dbDeleteFileNode(nodeId: string): Promise<void> {
  const db = await getIdeDB();
  await db.delete('files', nodeId);
}

export async function dbAddTimelineEntry(entry: TimelineEntry & { projectId: string }): Promise<void> {
  const db = await getIdeDB();
  await db.put('timeline', entry);
}

export async function dbGetTimelineEntries(projectId: string, filePath: string): Promise<TimelineEntry[]> {
  const db = await getIdeDB();
  const rows = await db.getAllFromIndex('timeline', 'by-project-file', [projectId, filePath]);
  return rows.sort((a, b) => b.timestamp - a.timestamp);
}
