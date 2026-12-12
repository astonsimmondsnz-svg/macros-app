import { useRef, type ReactNode } from 'react';
import { dateKey } from '../lib/dates';
import { getProfile, importBackup, saveBackup } from '../lib/db';
import { ask, toast } from './kit';
/** Picks a backup file and puts it back. If there is already data here, a copy of it is saved first. */
export default function RestoreButton({ className, children, confirmFirst }: { className: string; children: ReactNode; confirmFirst?: boolean }) {
  const f = useRef<HTMLInputElement>(null);
  return <><button className={className} onClick={() => f.current?.click()}>{children}</button>
    <input ref={f} type="file" accept="application/json,.json,text/plain,.txt" className="hidden" onChange={async (e) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file) return;
      if (file.size > 60e6) return toast('That file is too big to be a Macros backup.');
      if (confirmFirst && !(await ask('Replace everything with this backup?', 'Restore', 'Your food, weights, workouts and settings are replaced by what is in the file. A copy of what is here now is saved to your downloads first, in case you change your mind. Progress photos on this phone are kept.'))) return;
      try {
        const text = await file.text();
        if (await getProfile()) await saveBackup(`macros-before-restore-${dateKey()}.json`);
        const { leftOut } = await importBackup(text);
        toast(leftOut ? `Backup restored, but ${leftOut === 1 ? '1 damaged entry was' : `${leftOut} damaged entries were`} left out` : 'Backup restored');
      } catch (x) { toast((x as Error).message || 'That file could not be read.'); }
    }} /></>;
}
