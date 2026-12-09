import { Capacitor } from '@capacitor/core';
import { App } from '@capacitor/app';
import { Filesystem, Directory, Encoding } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { createJournal } from './journal.mjs';
import { validBackup } from '../js/core.js';

let bridge = null;
export const getNativeBridge = () => bridge;
export async function initializeNative() {
  if (!Capacitor.isNativePlatform()) return;
  const valid = value => value && validBackup(value.data);
  const journal = createJournal({
    list: async () => (await Filesystem.readdir({ path: '', directory: Directory.Data })).files.map(f=>f.name),
    read: async path => (await Filesystem.readFile({ path, directory: Directory.Data, encoding: Encoding.UTF8 })).data,
    write: (path, data) => Filesystem.writeFile({ path, data, directory: Directory.Data, encoding: Encoding.UTF8 })
  }, valid);
  const saved = await journal.load();
  const key = 'prikorm-v2:local';
  if (saved) localStorage.setItem(key, JSON.stringify(saved));
  else if (localStorage.getItem(key)) await journal.save(JSON.parse(localStorage.getItem(key)));
  bridge = {
    save: journal.save,
    flush: journal.flush,
    async shareFile(name, data) {
      // Private temporary cache; the user chooses the destination in the system share sheet.
      const path = `prikorm-export-${Date.now()}-${name.replace(/[^\w.-]/g, '_')}`;
      const file = await Filesystem.writeFile({ path, data, directory: Directory.Cache, encoding: Encoding.UTF8 });
      await Share.share({ title: 'Копия из Трекера прикорма', files: [file.uri], dialogTitle: 'Сохранить копию' });
    }
  };
  // Android may resolve Share before the recipient has read the file. Keep it for 24 hours.
  try {
    const cache = await Filesystem.readdir({ path: '', directory: Directory.Cache });
    for (const file of cache.files) {
      const stamp = /^prikorm-export-(\d+)-/.exec(file.name);
      if (stamp && Date.now() - Number(stamp[1]) > 86400000)
        await Filesystem.deleteFile({ path: file.name, directory: Directory.Cache });
    }
  } catch { /* Cache cleanup must not prevent opening a diary. */ }
  if (Capacitor.getPlatform() === 'android') await App.addListener('backButton', () => {
    const dialog = document.querySelector('#modal');
    if (dialog?.open) dialog.close();
    else if (!['','#home'].includes(location.hash)) location.hash = 'home';
    else App.minimizeApp();
  });
}
