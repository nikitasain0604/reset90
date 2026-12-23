(function (root) {
  'use strict';

  const DB_NAME = 'reset90_moments_db';
  const STORE_NAME = 'day_photos';
  const DB_VERSION = 1;
  const MAX_PHOTOS_PER_DAY = 3;
  const MAX_DIM = 720;
  const ALLOWED_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp']);
  const MAX_INPUT_BYTES = 10 * 1024 * 1024;

  function openDb() {
    return new Promise((resolve, reject) => {
      if (typeof indexedDB === 'undefined') {
        reject(new Error('IndexedDB unavailable'));
        return;
      }
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error || new Error('Failed to open IndexedDB'));
    });
  }

  async function getDayPhotos(day) {
    try {
      const db = await openDb();
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const store = tx.objectStore(STORE_NAME);
        const req = store.get(String(day));
        req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
        req.onerror = () => reject(req.error);
      });
    } catch {
      return [];
    }
  }

  async function setDayPhotos(day, photos) {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const clean = Array.isArray(photos) ? photos.slice(0, MAX_PHOTOS_PER_DAY) : [];
      const req = clean.length ? store.put(clean, String(day)) : store.delete(String(day));
      req.onsuccess = () => resolve(clean);
      req.onerror = () => reject(req.error);
    });
  }

  async function getAllPhotos() {
    try {
      const db = await openDb();
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const store = tx.objectStore(STORE_NAME);
        const result = {};
        const req = store.openCursor();
        req.onsuccess = event => {
          const cursor = event.target.result;
          if (cursor) {
            if (Array.isArray(cursor.value) && cursor.value.length) {
              result[cursor.key] = cursor.value;
            }
            cursor.continue();
          } else {
            resolve(result);
          }
        };
        req.onerror = () => reject(req.error);
      });
    } catch {
      return {};
    }
  }

  async function clearAllPhotos() {
    try {
      const db = await openDb();
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const req = tx.objectStore(STORE_NAME).clear();
        req.onsuccess = () => resolve(true);
        req.onerror = () => reject(req.error);
      });
    } catch {
      return false;
    }
  }

  function validateMomentImage(file) {
    if (!file) return { ok: false, error: 'No image selected.' };
    if (!ALLOWED_TYPES.has(file.type)) {
      return { ok: false, error: 'Only PNG, JPG, or WebP images are allowed.' };
    }
    if (file.size > MAX_INPUT_BYTES) {
      return { ok: false, error: 'Image must be smaller than 10 MB.' };
    }
    return { ok: true };
  }

  function compressMomentImage(file) {
    const check = validateMomentImage(file);
    if (!check.ok) return Promise.reject(new Error(check.error));
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        URL.revokeObjectURL(url);
        const scale = Math.min(1, MAX_DIM / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', 0.78));
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error('Could not read image file.'));
      };
      img.src = url;
    });
  }

  const api = {
    MAX_PHOTOS_PER_DAY,
    getDayPhotos,
    setDayPhotos,
    getAllPhotos,
    clearAllPhotos,
    validateMomentImage,
    compressMomentImage
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ResetMoments = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
