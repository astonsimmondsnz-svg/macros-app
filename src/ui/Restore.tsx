import { useRef, type ReactNode } from 'react';
import { importBackup } from '../lib/db';
import { toast } from './kit';
export default function RestoreButton({ className, children, confirmFirst }: { className: string; children: ReactNode; confirmFirst?: boolean }) {
  const f = useRef<HTMLInputElement>(null);
  return <><button className={className} onClick={() => f.current?.click()}>{children}</button>
    <input ref={f} type="file" accept="application/json,.json" className="hidden" onChange={async (e) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file || (confirmFirst && !confirm('This replaces everything in the app on this phone. Continue?'))) return;
      try { const { leftOut } = await importBackup(await file.text()); toast(leftOut ? `Backup restored, but ${leftOut === 1 ? '1 damaged entry was' : `${leftOut} damaged entries were`} left out` : 'Backup restored'); } catch (x) { toast((x as Error).message || 'That file could not be read.'); }
    }} /></>;
}
