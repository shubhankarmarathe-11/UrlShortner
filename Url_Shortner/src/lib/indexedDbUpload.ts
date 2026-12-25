import { AUTH_URL } from "@/lib/api";

export const DB_NAME = "MyTestDatabase";
export const DB_VERSION = 3;
export const INSTANT_SHARE_DB_NAME = "InstantShareDatabase";
export const INSTANT_SHARE_DB_VERSION = 1;
export const USERS_STORE = "users";
export const CHUNKS_STORE = "filechunks";

export const CHUNK_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB per chunk
export const MAX_FILE_SIZE_BYTES = 50 * 1024 * 1024; // 50 MB max limit
export const UPLOAD_CHUNK_DELAY_MS = 200;

export const FILE_UPLOAD_ENDPOINT = `${AUTH_URL || "http://localhost:8000"}/api/file/upload_file`;

export interface CustomerRecord {
  mykey: number;
  name: string;
  email: string;
}

export interface StoredFileChunk {
  filechunknumber: number;
  chunk: Blob;
  filename: string;
  filesize?: number;
  filetype?: string;
}

// const DEFAULT_CUSTOMERS: CustomerRecord[] = [
//   {
//     mykey: 1,
//     name: "Shubhankar",
//     email: "shubh@gmail.com",
//   },
//   {
//     mykey: 2,
//     name: "Shubhankar2",
//     email: "shubh2@gmail.com",
//   },
//   {
//     mykey: 3,
//     name: "Shubhankar3",
//     email: "shubh3@gmail.com",
//   },
// ];

export const sleep = (ms: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Splits a File into Blob chunks of chunkSizeInBytes (default 1 MB, 5 MB for upload).
 */
export function splitFileIntoChunks(
  file: File,
  chunkSizeInBytes = 1024 * 1024,
): Blob[] {
  const chunks: Blob[] = [];
  let offset = 0;

  while (offset < file.size) {
    const chunk = file.slice(offset, offset + chunkSizeInBytes);
    chunks.push(chunk);
    offset += chunkSizeInBytes;
  }

  return chunks;
}

export function formatBytes(bytes: number): string {
  if (bytes === 0) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  const index = Math.min(
    Math.floor(Math.log(bytes) / Math.log(1024)),
    units.length - 1,
  );
  const value = bytes / Math.pow(1024, index);
  return `${value >= 10 || index === 0 ? value.toFixed(1) : value.toFixed(2)} ${units[index]}`;
}

/**
 * Opens an IndexedDB database and ensures the filechunks object store exists.
 */
export function openUploadDatabase(
  dbName = DB_NAME,
  dbVersion = DB_VERSION,
): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === "undefined" || !window.indexedDB) {
      reject(new Error("IndexedDB is not supported in this browser."));
      return;
    }

    const request = window.indexedDB.open(dbName, dbVersion);

    request.onerror = () => {
      reject(
        request.error ||
        new Error("Permission to use IndexedDB was denied or failed."),
      );
    };

    request.onupgradeneeded = (event) => {
      const db = (event.target as IDBOpenDBRequest).result;

      // if (!db.objectStoreNames.contains(USERS_STORE)) {
      //   const objectStore = db.createObjectStore(USERS_STORE, {
      //     keyPath: "mykey",
      //   });
      //   DEFAULT_CUSTOMERS.forEach((customer) => {
      //     objectStore.add(customer);
      //   });
      // }

      if (!db.objectStoreNames.contains(CHUNKS_STORE)) {
        db.createObjectStore(CHUNKS_STORE, {
          keyPath: "filechunknumber",
        });
      }
    };

    request.onsuccess = (event) => {
      resolve((event.target as IDBOpenDBRequest).result);
    };
  });
}

// export function getPrimaryUser(
//   db: IDBDatabase,
// ): Promise<CustomerRecord | null> {
//   return new Promise((resolve) => {
//     if (!db.objectStoreNames.contains(USERS_STORE)) {
//       resolve(null);
//       return;
//     }

//     const transaction = db.transaction(USERS_STORE, "readonly");
//     const store = transaction.objectStore(USERS_STORE);
//     const getRequest = store.get(1);

//     getRequest.onsuccess = () => {
//       resolve((getRequest.result as CustomerRecord | undefined) ?? null);
//     };

//     getRequest.onerror = () => {
//       resolve(null);
//     };
//   });
// }

export function saveChunksToIndexedDB(
  db: IDBDatabase,
  file: File,
  chunks: Blob[],
): Promise<StoredFileChunk[]> {
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(CHUNKS_STORE, "readwrite");
    const store = transaction.objectStore(CHUNKS_STORE);
    const clearRequest = store.clear();

    const records: StoredFileChunk[] = chunks.map((chunk, index) => ({
      filechunknumber: index,
      chunk,
      filename: file.name,
      filesize: file.size,
      filetype: file.type,
    }));

    clearRequest.onsuccess = () => {
      records.forEach((record) => {
        store.put(record);
      });
    };

    clearRequest.onerror = () => {
      reject(
        clearRequest.error || new Error("Failed to clear previous chunks."),
      );
    };

    transaction.oncomplete = () => {
      resolve(records);
    };

    transaction.onerror = () => {
      reject(
        transaction.error ||
        new Error("Failed to save chunks in IndexedDB."),
      );
    };
  });
}

export function getStoredChunks(db: IDBDatabase): Promise<StoredFileChunk[]> {
  return new Promise((resolve, reject) => {
    if (!db.objectStoreNames.contains(CHUNKS_STORE)) {
      resolve([]);
      return;
    }

    const transaction = db.transaction(CHUNKS_STORE, "readonly");
    const store = transaction.objectStore(CHUNKS_STORE);
    const getRequest = store.getAll();

    getRequest.onsuccess = () => {
      const results = (getRequest.result as StoredFileChunk[]) || [];
      results.sort((a, b) => a.filechunknumber - b.filechunknumber);
      resolve(results);
    };

    getRequest.onerror = () => {
      reject(
        getRequest.error ||
        new Error("Failed to read chunks from IndexedDB."),
      );
    };
  });
}

export function clearStoredChunks(db: IDBDatabase): Promise<void> {
  return new Promise((resolve, reject) => {
    if (!db.objectStoreNames.contains(CHUNKS_STORE)) {
      resolve();
      return;
    }

    const transaction = db.transaction(CHUNKS_STORE, "readwrite");
    const store = transaction.objectStore(CHUNKS_STORE);
    const clearRequest = store.clear();

    clearRequest.onerror = () => {
      reject(
        clearRequest.error ||
        new Error("Failed to clear chunks from IndexedDB."),
      );
    };

    transaction.oncomplete = () => {
      resolve();
    };

    transaction.onerror = () => {
      reject(
        transaction.error ||
        new Error("Failed to clear chunks from IndexedDB."),
      );
    };
  });
}
