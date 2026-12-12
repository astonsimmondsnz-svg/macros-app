import { useState } from 'react';
import { testKey } from '../lib/ai';
import { FAMILY } from '../lib/edition';
import { keyAllowed } from '../lib/keys';
import { isTeen } from '../lib/plan';
import { saveProfile, type Profile } from '../lib/db';
import { Note, Spinner, toast } from './kit';

export default function KeyForm({ profile }: { profile: Profile }) {
  const [key, setKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const claudeOnly = FAMILY || isTeen(profile);
  const save = async () => {
    if (!keyAllowed(key.trim(), isTeen(profile))) return setErr('This needs a Claude key, which starts with sk-ant-.');
    setBusy(true); setErr('');
    try { await testKey(key.trim()); await saveProfile({ ...profile, aiKey: key.trim() }); toast('Photo logging is on'); }
    catch (e) { setErr((e as Error).message); }
    setBusy(false);
  };
  return (
    <div className="space-y-3 pb-2">
      <div className="font-semibold">Turn on photo logging</div>
      <p className="text-sm text-ink-muted">{claudeOnly ? 'An adult sets this up once with their own Claude API account. AI then reads the photos and you check its guesses.' : 'Paste a Google key or a Claude key. AI then reads your photos and you check its guesses.'}</p>
      <ul className="list-disc space-y-1 pl-5 text-sm text-ink-muted">
        {!FAMILY && !claudeOnly && <li><a className="font-medium text-brand-700 underline" href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer">Google</a>: has a free tier with limits. On it, Google may use your photos to improve its products. Over-18s only.</li>}
        <li><a className="font-medium text-brand-700 underline" href="https://platform.claude.com/settings/keys" target="_blank" rel="noreferrer">Claude</a>: paid per photo, separate from a Claude subscription. Set a low monthly spend limit on the key's account.</li>
      </ul>
      <input className="field" type="password" autoComplete="off" aria-label="AI key" placeholder="Paste your key" value={key} onChange={(e) => setKey(e.target.value)} />
      {err && <Note tone="bad">{err}</Note>}
      <button className="btn flex w-full justify-center gap-2" disabled={busy || key.trim().length < 20} onClick={save}>{busy ? <Spinner /> : 'Check and save'}</button>
      <p className="text-xs text-ink-muted">The key stays on this phone and is never put in backups. Everything else in the app works without this.</p>
    </div>
  );
}
