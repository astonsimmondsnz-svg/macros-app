import { useCallback, useEffect, useRef, useState } from 'react';
import { dateKey, dayFrom } from '../lib/dates';
import { guessSlot, slotFrom, type MealSlot, type Profile } from '../lib/db';
import { lookupBarcode } from '../lib/foods';
import { validBarcode } from '../lib/search.ts';
import type { Food } from '../lib/types';
import CustomFoodSheet from '../ui/CustomFood';
import FoodSheet from '../ui/FoodSheet';
import { go, Header, Note, Spinner } from '../ui/kit';

type Detector = { detect: (v: HTMLVideoElement) => Promise<{ rawValue: string }[]> };

export default function ScanScreen({ q, profile }: { q: URLSearchParams; profile: Profile }) {
  const date = dayFrom(q.get('d')) ?? dateKey();
  const slot = slotFrom(q.get('s')) ?? guessSlot();
  const video = useRef<HTMLVideoElement>(null);
  const track = useRef<MediaStreamTrack | null>(null);
  const paused = useRef(false);
  const [err, setErr] = useState('');
  const [torch, setTorch] = useState<boolean | null>(null), [added, setAdded] = useState(0);
  const [busy, setBusy] = useState(false);
  const [typed, setTyped] = useState('');
  const [food, setFood] = useState<Food | null>(null);
  const [miss, setMiss] = useState<{ code: string; offline: boolean } | null>(null);
  const [label, setLabel] = useState(false);

  const found = useCallback(async (code: string) => {
    if (paused.current) return;
    paused.current = true;
    navigator.vibrate?.(60);
    setBusy(true); setMiss(null);
    const r = await lookupBarcode(code);
    setBusy(false);
    if (r.kind === 'found') setFood(r.food);
    else setMiss({ code, offline: r.kind === 'offline' });
  }, []);

  useEffect(() => {
    let stop = false, timer = 0, stream: MediaStream | null = null, controls: { stop(): void } | null = null;
    let last = '';
    // Two matching reads in a row plus a check digit, so a blurry misread can't log the wrong food.
    const seen = (code: string) => { if (validBarcode(code) && code === last) void found(code); last = code; };
    (async () => {
      try {
        if (!navigator.mediaDevices) throw new Error('insecure');
        stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 }, ...({ focusMode: 'continuous' } as object) } });
        if (stop || !video.current) { stream.getTracks().forEach((t) => t.stop()); return; }
        track.current = stream.getVideoTracks()[0];
        if ((track.current.getCapabilities?.() as any)?.torch) setTorch(false);
        video.current.srcObject = stream;
        await video.current.play();
        const BD = (window as any).BarcodeDetector;
        const formats: string[] = BD ? await BD.getSupportedFormats().catch(() => []) : [];
        const want = ['ean_13', 'ean_8', 'upc_a', 'upc_e'].filter((f) => formats.includes(f));
        if (want.includes('ean_13')) {
          const det: Detector = new BD({ formats: want });
          const loop = async () => {
            if (stop) return;
            if (!paused.current && video.current) for (const c of await det.detect(video.current).catch(() => [])) seen(c.rawValue);
            timer = window.setTimeout(loop, 120);
          };
          void loop();
        } else {
          const { BrowserMultiFormatOneDReader } = await import('@zxing/browser');
          if (stop) return;
          controls = await new BrowserMultiFormatOneDReader(undefined, { delayBetweenScanAttempts: 120 }).decodeFromVideoElement(video.current, (r) => { if (r && !paused.current) seen(r.getText()); });
          if (stop) controls.stop();
        }
      } catch (e) {
        const n = (e as Error).name;
        if (!stop) setErr(n === 'NotAllowedError' ? 'Camera access is blocked. Allow it in your browser settings for this site, or type the number below.' : n === 'NotFoundError' ? 'No camera found. Type the number below.' : "Couldn't start the camera. Type the number below.");
      }
    })();
    return () => { stop = true; clearTimeout(timer); controls?.stop(); stream?.getTracks().forEach((t) => t.stop()); };
  }, [found]);

  const again = () => { setFood(null); setMiss(null); setLabel(false); setTyped(''); paused.current = false; };
  return (
    <>
      <Header back title="Scan a barcode" right={<div className="flex gap-2">{torch !== null && <button className="btn2 !py-2" aria-pressed={torch} onClick={async () => { await track.current?.applyConstraints({ advanced: [{ torch: !torch } as any] }).catch(() => {}); setTorch(!torch); }}>{torch ? 'Light off' : 'Light on'}</button>}{added > 0 && <button className="btn !py-2" onClick={() => go(date === dateKey() ? '/' : `/?d=${date}`, true)}>Done</button>}</div>} />
      {err ? <Note tone="warn">{err}</Note> : (
        <div className="relative aspect-[4/3] overflow-hidden rounded-3xl bg-black">
          <video ref={video} muted playsInline className="h-full w-full object-cover" />
          <div className="pointer-events-none absolute inset-x-8 top-1/2 h-28 -translate-y-1/2 rounded-2xl border-2 border-white/80" />
          {busy && <div className="absolute inset-0 flex items-center justify-center bg-surface/70"><Spinner /></div>}
        </div>
      )}
      {!err && !miss && <p className="mt-2 text-center text-sm text-ink-muted">Hold the barcode inside the box</p>}
      {miss && (
        <div className="mt-3 space-y-3">
          <Note tone="warn">{miss.offline ? "This product isn't saved on your phone, and the online list couldn't be reached." : "This product isn't in the food list yet."} Add it from the label once and it will scan from then on.</Note>
          <div className="flex gap-2"><button className="btn2 flex-1" onClick={again}>Scan again</button><button className="btn flex-1" onClick={() => setLabel(true)}>Add from the label</button></div>
        </div>
      )}
      <form className="mt-4 flex gap-2" onSubmit={(e) => { e.preventDefault(); paused.current = false; void found(typed); }}>
        <input className="field flex-1" inputMode="numeric" aria-label="Barcode number" placeholder="Or type the number" value={typed} onChange={(e) => setTyped(e.target.value.replace(/\D/g, ''))} />
        <button className="btn2" disabled={!validBarcode(typed) || busy}>Look up</button>
      </form>
      {typed.length >= 12 && !validBarcode(typed) && <p className="mt-1 text-xs text-ink-muted">That number doesn't add up yet. Check each digit.</p>}
      {food && <FoodSheet food={food} date={date} slot={slot} onClose={again} onDone={() => { setAdded((n) => n + 1); again(); }} />}
      {label && miss && <CustomFoodSheet barcode={miss.code} aiKey={profile.aiKey} onClose={() => setLabel(false)} onSaved={(f) => { setLabel(false); setMiss(null); setFood(f); }} />}
    </>
  );
}
