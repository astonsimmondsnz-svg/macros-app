import { useState } from 'react';
import { db, exportBackup, saveBody, saveProfile, type Profile } from '../lib/db';
import { dateKey } from '../lib/dates';
import { ActivityForm, BodyForm, bodyOk, type Draft } from '../ui/BodyForm';
import { FAMILY } from '../lib/edition';
import { isTeen } from '../lib/plan';
import KeyForm from '../ui/KeyForm';
import { Header, Sheet, toast } from '../ui/kit';
import RestoreButton from '../ui/Restore';

export default function SettingsScreen({ profile }: { profile: Profile }) {
  const [b, setB] = useState<Draft | null>(null);
  const backup = async () => {
    const blob = await exportBackup();
    const file = new File([blob], `macros-backup-${dateKey()}.json`, { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(file); a.download = file.name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  };
  const wipe = async () => { if (confirm('Delete all food, weights, workouts and settings from this phone? This cannot be undone.')) { await db.delete(); location.hash = '/'; location.reload(); } };
  return (
    <>
      <Header title="Settings" />
      <div className="space-y-4">
        <button className="card flex w-full items-center text-left" onClick={() => setB({ ...profile })}><div className="flex-1"><div className="eyebrow">About you</div><div className="font-medium">{profile.age} years · {profile.heightCm} cm{profile.bodyFat ? ` · ${profile.bodyFat}% body fat` : ''}</div></div><span className="text-sm text-brand-700">Change</span></button>
        {profile.aiKey ? <div className="card flex items-center gap-2"><div className="flex-1"><div className="eyebrow">Photo logging</div><div className="font-medium">On</div></div><button className="btn2 !py-2" onClick={() => saveProfile({ ...profile, aiKey: undefined })}>Remove key</button></div> : <KeyForm profile={profile} />}
        <section className="card"><h2 className="eyebrow">Backup</h2><p className="mt-1 mb-3 text-sm text-ink-muted">Your data lives only on this phone. Save a backup now and then, and before changing phones. Meal photos and your AI key aren't included.</p>
          <div className="flex gap-2"><button className="btn2 flex-1" onClick={backup}>Save backup</button><RestoreButton confirmFirst className="btn2 flex-1">Restore</RestoreButton></div></section>
        <section className="card text-sm text-ink-muted"><h2 className="eyebrow mb-1">About</h2>
          <p>Food data: USDA FoodData Central, and <a className="underline" href="https://openfoodfacts.org" target="_blank" rel="noreferrer">Open Food Facts</a> under the <a className="underline" href="https://opendatacommons.org/licenses/odbl/1-0/" target="_blank" rel="noreferrer">Open Database License</a>. Product entries are added by volunteers, so check anything that looks off against the packet.</p>
          <p className="mt-2">What leaves your phone: barcodes that aren't in the built-in list go to Open Food Facts. Meal and label photos go to {FAMILY ? 'Anthropic, which makes Claude,' : 'Google or Anthropic, whichever key you added,'} if you turned that on. Tapping an exercise video opens a YouTube search. Nothing else.</p></section>
        <button className="w-full min-h-11 text-sm text-red-700" onClick={wipe}>Delete everything</button>
      </div>
      {b && <Sheet title="About you" onClose={() => setB(null)} action={<button className="btn w-full" disabled={!bodyOk(b)} onClick={async () => { await saveBody({ ...profile, ...(b as Profile) }); setB(null); toast(isTeen(b) ? 'Saved. Your plan is updated.' : 'Saved. Used from your next plan update.'); }}>Save</button>}><BodyForm b={b} onChange={setB} weight={false} /><div className="mt-5"><ActivityForm b={b} onChange={setB} /></div></Sheet>}
    </>
  );
}
