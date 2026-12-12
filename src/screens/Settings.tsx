import { store } from '../lib/store';
import { useEffect, useState } from 'react';
import { analyse, canShareBackup, db, NOTES, saveBackup, saveBody, saveProfile, shareBackup, type Profile } from '../lib/db';
import { dateKey, niceDate } from '../lib/dates';
import { ACT, ActivityForm, BodyForm, bodyOk, TRAIN, type Draft } from '../ui/BodyForm';
import { FAMILY } from '../lib/edition';
import KeyForm from '../ui/KeyForm';
import { install, installReady, onInstall } from '../lib/install';
import { setWater, useWaterSettings } from '../ui/Water';
import { setTheme, theme, type Theme } from '../lib/theme';
import { ask, cx, go, Header, Sheet, Tabs, toast } from '../ui/kit';
import RestoreButton from '../ui/Restore';
import { startTour } from '../ui/Tour';
import { EquipmentCard } from '../ui/GearPicker';

export default function SettingsScreen({ profile }: { profile: Profile }) {
  const [b, setB] = useState<Draft | null>(null), [keying, setKeying] = useState(false);
  const water = useWaterSettings();
  const [look, setLook] = useState<Theme>(theme), [canAdd, setCanAdd] = useState(installReady()), [saved, setSaved] = useState(() => Number(store.get('backup') ?? 0));
  useEffect(() => onInstall(() => setCanAdd(installReady())), []);
  const wipe = async () => {
    if (!(await ask('Delete everything?', 'Delete everything', 'All your food, weights, workouts, photos and settings are removed from this phone. This cannot be undone. Save a backup first if you might want any of it back.'))) return;
    await db.delete(); NOTES.forEach((k) => store.remove(k)); location.hash = '/'; location.reload();
  };
  const H = ({ children }: { children: string }) => <h2 className="px-1 pt-2 text-sm font-semibold text-ink-muted">{children}</h2>;
  return (
    <>
      <Header title="Settings" />
      <div className="space-y-3">
        <H>You</H>
        <button className="card flex w-full items-center text-left" onClick={() => void analyse(profile).then((a) => setB({ ...profile, weightKg: Math.round((a.now?.trendKg ?? profile.startKg) * 10) / 10 }))}><div className="flex-1"><div className="eyebrow">About you</div><div className="font-medium">{profile.age} years · {profile.heightCm} cm{profile.bodyFat ? ` · ${profile.bodyFat}% body fat` : ''}</div><div className="text-sm text-ink-muted">{ACT[profile.activity]} · {TRAIN[profile.training]}</div></div><span className="text-sm text-brand-700">Change</span></button>
        <EquipmentCard />
        <div className="card flex items-center gap-2"><div className="flex-1"><div className="eyebrow">Photo logging</div><div className="font-medium">{profile.aiKey ? 'On' : 'Off'}</div>{!profile.aiKey && <div className="text-sm text-ink-muted">AI reads a photo of your meal. Needs a one-off set-up.</div>}</div>
          {profile.aiKey ? <button className="btn2 min-h-11 !py-2" onClick={async () => { if (await ask('Remove your AI key?', 'Remove', 'Photo logging turns off until you paste a key again. Everything you logged stays.')) await saveProfile({ ...profile, aiKey: undefined }); }}>Remove key</button> : <button className="btn2 min-h-11 !py-2" onClick={() => setKeying(true)}>Set up</button>}</div>
        <H>App</H>
        {canAdd && <section className="card"><h2 className="eyebrow">Add to your phone</h2><p className="mt-1 mb-3 text-sm text-ink-muted">Put Macros on your home screen so it opens like any other app, with or without internet.</p><button className="btn w-full" onClick={() => void install()}>Add to home screen</button></section>}
        <section className="card"><h2 className="eyebrow mb-2">Appearance</h2><Tabs<Theme> label="Appearance" value={look} onChange={(t) => { setTheme(t); setLook(t); }} options={[{ v: 'auto', t: 'Auto' }, { v: 'light', t: 'Light' }, { v: 'dark', t: 'Dark' }]} /><p className="mt-2 text-xs text-ink-muted">Auto follows your phone.</p></section>
        <section className="card flex items-center gap-3"><div className="flex-1"><h2 className="eyebrow">Water</h2><p className="text-sm text-ink-muted">{water.off ? 'Hidden from Today' : 'Shown on Today, with a one-tap glass button'}</p></div><button role="switch" aria-checked={!water.off} aria-label="Track water" onClick={() => setWater({ off: !water.off })} className={cx('relative my-1.5 h-8 w-14 shrink-0 rounded-full border transition-colors', water.off ? 'border-ink-muted bg-surface-track' : 'border-brand-600 bg-brand-600')}><span className={cx('absolute top-1 h-6 w-6 rounded-full bg-white shadow transition-all', water.off ? 'left-1' : 'left-7')} /></button></section>
        <H>Your data</H>
        <section className="card"><h2 className="eyebrow">Backup</h2><p className="mt-1 mb-3 text-sm text-ink-muted">Your data lives only on this phone. Save a backup now and then, and before changing phones. Meal photos, progress photos and your AI key aren't included.</p>
          <div className="flex gap-2"><button className="btn2 flex-1" onClick={() => void saveBackup().then(() => setSaved(Date.now()))}>Save backup</button><RestoreButton confirmFirst className="btn2 flex-1">Restore</RestoreButton></div>
          {canShareBackup() && <button className="btn2 mt-2 w-full" onClick={() => void shareBackup().then((ok) => ok && setSaved(Date.now()))}>Send backup to Drive, email or another app</button>}{saved > 0 && <p className="mt-2 text-xs text-ink-muted">Last saved {niceDate(dateKey(new Date(saved))).toLowerCase()}.</p>}</section>
        <H>About</H>
        <button className="card flex w-full items-center text-left" onClick={startTour}><span className="flex-1"><span className="block font-medium">Take the tour again</span><span className="block text-sm text-ink-muted">A one-minute look at where everything is</span></span><span aria-hidden className="text-ink-muted">›</span></button>
        <button className="card flex w-full items-center text-left" onClick={() => go('/science')}><span className="flex-1"><span className="block font-medium">Where the numbers come from</span><span className="block text-sm text-ink-muted">The studies behind the app, and how far to trust them</span></span><span aria-hidden className="text-ink-muted">›</span></button>
        <section className="card text-sm text-ink-muted"><h2 className="eyebrow mb-1">About</h2>
          <p>Food data: USDA FoodData Central, and <a className="underline" href="https://openfoodfacts.org" target="_blank" rel="noreferrer">Open Food Facts</a> under the <a className="underline" href="https://opendatacommons.org/licenses/odbl/1-0/" target="_blank" rel="noreferrer">Open Database License</a>. Product entries are added by volunteers, so check anything that looks off against the packet.</p>
          <p className="mt-2">Body pictures: BodyParts3D, © The Database Center for Life Science, licensed under <a className="underline" href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC Attribution 4.0 International</a>, reshaped and recoloured for this app.</p>
          <p className="mt-2">What leaves your phone: barcodes that aren't in the built-in list go to Open Food Facts, which like any website sees your internet address. Meal and label photos, and meals you describe in words, go to {FAMILY ? 'Anthropic, which makes Claude,' : 'Google or Anthropic, whichever key you added,'} if you turned that on. Tapping an exercise video opens a YouTube search. Nothing else.</p></section>
        <button className="w-full min-h-11 text-sm text-bad" onClick={wipe}>Delete everything</button>
      </div>
      {keying && !profile.aiKey && <Sheet title="Photo logging" onClose={() => setKeying(false)}><KeyForm profile={profile} /></Sheet>}
      {b && <Sheet title="About you" onClose={() => setB(null)} action={<button className="btn w-full" disabled={!bodyOk(b)} onClick={async () => { const said = await saveBody({ ...profile, ...(b as Profile) }); setB(null); toast(said); }}>Save</button>}><BodyForm b={b} onChange={setB} weight={false} /><div className="mt-5"><ActivityForm b={b} onChange={setB} /></div><p className="mt-4 text-xs text-ink-muted">Activity only sets the app's first guess of what you burn. Once you've logged food and weighed in for a few weeks, the app works out your real burn from those, which is far more accurate than any activity setting.</p></Sheet>}
    </>
  );
}
