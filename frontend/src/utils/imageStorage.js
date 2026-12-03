
const DB_NAME = "verisight-image-storage";
const DB_VERSION = 1;
const STORE_NAME = "original-images";

let databasePromise = null;

/**
 * Check whether IndexedDB is available.
 */
function isIndexedDBAvailable() {
  return (
    typeof window !== "undefined" &&
    "indexedDB" in window
  );
}

/**
 * Open or create the IndexedDB database.
 */
function openDatabase() {
  if (!isIndexedDBAvailable()) {
    return Promise.reject(
      new Error("IndexedDB is not available in this browser.")
    );
  }

  if (databasePromise) {
    return databasePromise;
  }

  databasePromise = new Promise((resolve, reject) => {
    const request = window.indexedDB.open(
      DB_NAME,
      DB_VERSION
    );

    request.onupgradeneeded = () => {
      const database = request.result;

      if (!database.objectStoreNames.contains(STORE_NAME)) {
        const store = database.createObjectStore(STORE_NAME, {
          keyPath: "analysisId",
        });

        store.createIndex("savedAt", "savedAt", {
          unique: false,
        });
      }
    };

    request.onsuccess = () => {
      const database = request.result;

      database.onversionchange = () => {
        database.close();
        databasePromise = null;
      };

      resolve(database);
    };

    request.onerror = () => {
      databasePromise = null;

      reject(
        request.error ||
          new Error("Unable to open persistent image storage.")
      );
    };

    request.onblocked = () => {
      databasePromise = null;

      reject(
        new Error(
          "Image storage is blocked by another open VeriSight tab. " +
          "Close other tabs and try again."
        )
      );
    };
  });

  return databasePromise;
}

/**
 * Execute an IndexedDB transaction.
 */
function runTransaction(mode, operation) {
  return openDatabase().then(
    (database) =>
      new Promise((resolve, reject) => {
        const transaction = database.transaction(
          STORE_NAME,
          mode
        );

        const store = transaction.objectStore(STORE_NAME);
        let request;

        try {
          request = operation(store);
        } catch (error) {
          reject(error);
          return;
        }

        transaction.oncomplete = () => {
          resolve(request?.result);
        };

        transaction.onerror = () => {
          reject(
            transaction.error ||
              new Error("Image storage transaction failed.")
          );
        };

        transaction.onabort = () => {
          reject(
            transaction.error ||
              new Error("Image storage transaction was cancelled.")
          );
        };
      })
  );
}

/**
 * Save the original uploaded image.
 *
 * The image is stored as a Blob so it remains available
 * after refreshing or reopening the application.
 */
export async function saveOriginalImage(analysisId, file) {
  if (!analysisId) {
    throw new Error(
      "An analysis ID is required to save the original image."
    );
  }

  if (!(file instanceof Blob)) {
    throw new Error(
      "The original image must be a File or Blob."
    );
  }

  const record = {
    analysisId: String(analysisId),
    blob: file,
    fileName: file.name || "original-image",
    fileType: file.type || "application/octet-stream",
    fileSize: file.size,
    lastModified: file.lastModified || Date.now(),
    savedAt: new Date().toISOString(),
  };

  await runTransaction("readwrite", (store) =>
    store.put(record)
  );

  return true;
}

/**
 * Retrieve the original image using its analysis ID.
 */
export async function getOriginalImage(analysisId) {
  if (!analysisId) {
    return null;
  }

  const record = await runTransaction("readonly", (store) =>
    store.get(String(analysisId))
  );

  if (!record?.blob) {
    return null;
  }

  return new File([record.blob], record.fileName, {
    type: record.fileType,
    lastModified: record.lastModified || Date.now(),
  });
}

/**
 * Check whether an original image exists.
 */
export async function hasOriginalImage(analysisId) {
  if (!analysisId) {
    return false;
  }

  const record = await runTransaction("readonly", (store) =>
    store.get(String(analysisId))
  );

  return Boolean(record?.blob);
}

/**
 * Delete the original image associated with an analysis.
 */
export async function deleteOriginalImage(analysisId) {
  if (!analysisId) {
    return false;
  }

  await runTransaction("readwrite", (store) =>
    store.delete(String(analysisId))
  );

  return true;
}

/**
 * Delete all stored original images.
 */
export async function clearOriginalImages() {
  await runTransaction("readwrite", (store) =>
    store.clear()
  );

  return true;
}
