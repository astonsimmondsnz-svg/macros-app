/** Chrome on Android offers to install the app. This keeps the offer until you ask for it. */
type Offer = Event & { prompt: () => Promise<unknown> };
let offer: Offer | null = null;
const told = new Set<() => void>();
const tell = () => told.forEach((f) => f());
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); offer = e as Offer; tell(); });
addEventListener('appinstalled', () => { offer = null; tell(); });
export const installReady = () => !!offer;
export const onInstall = (f: () => void) => { told.add(f); return () => void told.delete(f); };
export async function install() { const o = offer; offer = null; await o?.prompt(); tell(); }
