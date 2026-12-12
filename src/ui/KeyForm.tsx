import { useState } from 'react';
import { testKey } from '../lib/ai';
import { FAMILY } from '../lib/edition';
import { keyAllowed } from '../lib/keys';
import { isTeen } from '../lib/plan';
import { saveProfile, type Profile } from '../lib/db';
import { Note, Spinner, toast } from './kit';

/** Pass a profile to save the key to it, or, before there is one, the age and what to do with the key. */
export default function KeyForm({ profile, teen = !!profile && isTeen(profile), onSave }: { profile?: Profile; teen?: boolean; onSave?: (key: string) => void }) {
  const [key, setKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const claudeOnly = FAMILY || teen;
  const save = async () => {
    if (!keyAllowed(key.trim(), teen)) return setErr('This needs a Claude key, which starts with sk-ant-.');
    setBusy(true); setErr('');
    try { await testKey(key.trim()); if (onSave) onSave(key.trim()); else if (profile) await saveProfile({ ...profile, aiKey: key.trim() }); toast('Photo logging is on'); }
    catch (e) { setErr((e as Error).message); }
    setBusy(false);
  };
  const paste = async () => {
    try { const t = (await navigator.clipboard.readText()).trim(); if (t) { setKey(t); setErr(''); } else setErr('Nothing copied yet. Copy the key first.'); }
    catch { setErr('Your phone blocked pasting here. Press and hold the box below and choose Paste.'); }
  };
  const claudeLink = <a className="font-medium text-brand-700 underline" href="https://platform.claude.com/settings/keys" target="_blank" rel="noreferrer">Claude</a>;
  return (
    <div className="space-y-3 pb-2">
      <div className="font-semibold">Turn on photo logging</div>
      {claudeOnly ? <>
        {teen && !FAMILY && <Note tone="warn">Google's free key is only for people 18 or older. Under 18, photo logging needs a Claude key instead.</Note>}
        <p className="text-sm text-ink-muted">An adult sets this up once with their own Claude API account. AI then reads the photos and you check its guesses.</p>
        <ul className="list-disc space-y-1 pl-5 text-sm text-ink-muted"><li>{claudeLink}: paid per photo, separate from a Claude subscription. Set a low monthly spend limit on the key's account.</li></ul>
      </> : <>
        <p className="text-sm text-ink-muted">AI reads your photos and you check its guesses. A Google key is free and takes about a minute.</p>
        <ol className="space-y-2 text-sm">
          {['Tap the button below and sign in with your Google account.', 'Tap Create API key, then copy the key it shows you.', 'Come back here and tap Paste key.'].map((t, i) => <li key={i} className="flex gap-2"><span className="grid size-6 shrink-0 place-items-center rounded-full bg-brand-600 text-xs font-semibold text-white">{i + 1}</span><span>{t}</span></li>)}
        </ol>
        <a className="btn2 flex w-full justify-center" href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer">Get a free Google key</a>
        <p className="text-xs text-ink-muted">Free with a daily limit, no card needed. On the free plan Google may use your photos to improve its products. Over-18s only.</p>
      </>}
      <div className="flex gap-2">
        <input className="field flex-1" type="password" autoComplete="off" aria-label="AI key" placeholder="Paste your key" value={key} onChange={(e) => setKey(e.target.value)} />
        {'clipboard' in navigator && 'readText' in navigator.clipboard && <button className="btn2 shrink-0" onClick={paste}>Paste key</button>}
      </div>
      {err && <Note tone="bad">{err}</Note>}
      <button className="btn flex w-full justify-center gap-2" disabled={busy || key.trim().length < 20} onClick={save}>{busy ? <Spinner /> : 'Check and save'}</button>
      {!claudeOnly && <p className="text-xs text-ink-muted">Or paste a {claudeLink} key instead: paid per photo and separate from a Claude subscription.</p>}
      <p className="text-xs text-ink-muted">The key stays on this phone and is never put in backups. Everything else in the app works without this.</p>
    </div>
  );
}
