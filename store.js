// Карточки встреч. Хранятся в IndexedDB этого браузера и никуда не отправляются.
let opening = null;

function db() {
  opening ??= new Promise((resolve, reject) => {
    const r = indexedDB.open('eskiz', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('meetings', { keyPath: 'id' });
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
  return opening;
}

async function run(mode, action) {
  const tx = (await db()).transaction('meetings', mode);
  const request = action(tx.objectStore('meetings'));
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve(request.result);
    tx.onerror = tx.onabort = () => reject(tx.error);
  });
}

export const putMeeting = m => run('readwrite', s => s.put(m));
export const getMeeting = id => run('readonly', s => s.get(id));
export const deleteMeeting = id => run('readwrite', s => s.delete(id));
export const listMeetings = async () => (await run('readonly', s => s.getAll())).sort((a, b) => b.updated - a.updated);
