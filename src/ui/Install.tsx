import { useEffect, useState } from 'react';
import { install, installReady, onInstall } from '../lib/install';

/** True when the app is already opened from the home screen. */
export const installed = () => matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
const ua = () => navigator.userAgent;
export const iPhone = () => /iPhone|iPad|iPod/.test(ua());
/** Messenger, Facebook, Instagram and similar open links in their own little browser. It keeps its own saved data and cannot install apps. */
const inApp = () => /WhatsApp|FBAN|FBAV|FB_IAB|Messenger|Instagram|Snapchat|TikTok|musical_ly|Line\/|MicroMessenger|Twitter|LinkedIn|GSA\/|; wv\)/i.test(ua());
/** On iPhone only Safari can be counted on to add the app to the home screen, so Brave, Chrome, Firefox and the rest are sent there too. */
const otherIPhoneBrowser = () => iPhone() && (/CriOS|FxiOS|EdgiOS|OPiOS|OPT\/|DuckDuckGo|Brave/i.test(ua()) || 'brave' in navigator);
export const inAppBrowser = () => inApp() || otherIPhoneBrowser();

/** Tells people to open the link in the real browser before they set anything up, since nothing carries across. */
export function OpenInBrowser({ compact }: { compact?: boolean }) {
  const [copied, setCopied] = useState(false);
  if (!inAppBrowser() || installed()) return null;
  // Safari opens an x-safari-https link itself on iOS 17 and later, whichever app it was tapped in.
  const url = location.origin + location.pathname + location.search;
  const android = /Android/i.test(ua());
  const chrome = `intent://${location.host}${location.pathname}${location.search}#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(url)};end`;
  const copy = async () => { try { await navigator.clipboard.writeText(url); setCopied(true); } catch { /* the link is shown anyway */ } };
  return (
    <div role="alert" className="mt-3 rounded-2xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
      <div className="font-semibold">{android ? 'Open this in Chrome first' : 'Open this in Safari first'}</div>
      {!compact && <p className="mt-1">{inApp() ? "You're in a small built-in browser (like Messenger's)." : "This browser can't reliably put the app on an iPhone's home screen."} Anything you set up here won't come with you, so switch now, before you start.</p>}
      <div className="mt-2 flex gap-2">
        {android ? <a className="btn flex-1 justify-center" href={chrome}>Open in Chrome</a>
          : <a className="btn flex-1 justify-center" href={`x-safari-${url}`}>Open in Safari</a>}
        <button className="btn2" onClick={() => void copy()}>{copied ? 'Link copied' : 'Copy link'}</button>
      </div>
      {!android && <p className="mt-2">If the button does nothing, tap Copy link, open Safari, tap the address bar at the top and choose <b>Paste and Go</b>.</p>}
      {android && copied && <p className="mt-2">Now open Chrome and paste it into the address bar.</p>}
    </div>
  );
}

/** Puts the app on the home screen. Chrome gets a real button; other browsers get the steps. */
export function InstallCard({ highlight }: { highlight?: boolean }) {
  const [ready, setReady] = useState(installReady());
  useEffect(() => onInstall(() => setReady(installReady())), []);
  if (installed()) return null;
  return (
    <section data-tour="install" className={`card ${highlight ? 'ring-2 ring-brand-600' : ''}`} aria-label="Install as an app">
      <h2 className="eyebrow">Install as an app</h2>
      <p className="mt-1 mb-3 text-sm text-ink-muted">{highlight ? 'Do this now, so you can open Macros from your home screen like any other app. Otherwise you will need this link every time.' : 'Put Macros on your home screen so it opens like any other app, with or without internet.'}</p>
      {ready ? <button className="btn w-full" onClick={() => void install()}>Add to home screen</button>
        : iPhone() ? <p className="text-sm">In Safari, tap <b>Share</b> (on newer iPhones, <b>⋯</b> then <b>Share</b>), scroll down to <b>Add to Home Screen</b>, then <b>Add</b>. Opened from WhatsApp or Messenger? Tap the compass or <b>Open in Safari</b> first. After that, open Macros from its icon.</p>
        : inAppBrowser() ? <p className="text-sm">Open this link in Chrome first, then come back to this button.</p>
        : <p className="text-sm">Tap your browser's ⋮ menu, then <b>Install app</b> or <b>Add to Home screen</b>.</p>}
    </section>
  );
}

/** iPhones keep an app on the home screen apart from the browser it was added from, so adding it first means nothing is set up twice. */
export function InstallFirst() {
  if (!iPhone() || installed() || inAppBrowser()) return null;
  return (
    <section className="card ring-2 ring-brand-600" aria-label="Add to your home screen first">
      <h2 className="font-semibold">First, add Macros to your home screen</h2>
      <p className="mt-1 text-sm text-ink-muted">On iPhone the app on your home screen keeps its own data, separate from this browser. Add it now, then do the setup in the app so you only do it once.</p>
      <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm">
        <li>Opened this from WhatsApp, Messenger or a text? Tap the <b>compass</b> at the bottom right, or <b>⋯</b> then <b>Open in Safari</b>, so it is in Safari.</li>
        <li>In Safari, tap <b>Share</b> (the square with an arrow). On newer iPhones, tap <b>⋯</b> first, then <b>Share</b>.</li>
        <li>Scroll down and tap <b>Add to Home Screen</b> (it may be under <b>View More</b>), then <b>Add</b>.</li>
        <li>Close Safari and open <b>Macros</b> from your home screen.</li>
      </ol>
    </section>
  );
}
