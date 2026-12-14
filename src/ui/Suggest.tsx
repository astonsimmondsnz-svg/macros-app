import { useState } from 'react';
import { countSuggestion } from '../lib/counter';
import { FAMILY } from '../lib/edition';
import { VERSION } from '../lib/news';
import { Sheet, Spinner, toast } from './kit';

/**
 * Suggestions go straight into a private Google Form, sent quietly in the background so the person never leaves the
 * app or sees a form. Paste the form's "formResponse" address and its one question's entry id here; until both are
 * set, the card stays hidden. The under-18 build never shows it.
 */
const FORM = 'https://docs.google.com/forms/d/e/1FAIpQLSdKDxZ_iJzVy0mzx_4wQ50Pbo4wAlFaXssX-ksiEdTtYZyp9w/formResponse';
const FIELD = 'entry.1742202201';
export const canSuggest = !FAMILY && !!FORM && !!FIELD;

async function send(text: string) {
  const ua = navigator.userAgent, phone = /iPhone|iPad/.test(ua) ? 'iPhone' : /Android/.test(ua) ? 'Android' : 'other';
  // Google sends no readable answer to another website, so "no-cors" is all that's possible: a network failure still throws.
  await fetch(FORM, { method: 'POST', mode: 'no-cors', body: new URLSearchParams({ [FIELD]: `${text}\n\n(update ${VERSION}, ${phone})` }) });
}

export function SuggestCard() {
  const [open, setOpen] = useState(false);
  if (!canSuggest) return null;
  return (
    <>
      <button className="card flex w-full items-center text-left" onClick={() => setOpen(true)}><span className="flex-1"><span className="block font-medium">Suggest an improvement</span><span className="block text-sm text-ink-muted">Something missing, annoying or broken? Say anything</span></span><span aria-hidden className="text-ink-muted">›</span></button>
      {open && <SuggestSheet onClose={() => setOpen(false)} />}
    </>
  );
}

function SuggestSheet({ onClose }: { onClose: () => void }) {
  const [text, setText] = useState(''), [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true);
    try { await send(text.trim()); countSuggestion(); toast('Sent, thank you'); onClose(); }
    catch { toast("Couldn't send. Check you're online and try again."); setBusy(false); }
  };
  return (
    <Sheet title="Suggest an improvement" onClose={onClose} action={<button className="btn flex w-full justify-center gap-2" disabled={busy || text.trim().length < 2} onClick={go}>{busy ? <Spinner /> : 'Send'}</button>}>
      <textarea rows={5} autoFocus aria-label="Your suggestion" className="field w-full" maxLength={4000} value={text} onChange={(e) => setText(e.target.value)} placeholder="What would make the app better for you?" />
      <p className="mt-2 text-xs text-ink-muted">Only what you type is sent, plus the app's update number and whether it's an iPhone or Android. No name, nothing you've logged. If you'd like a reply, add how to reach you.</p>
    </Sheet>
  );
}
