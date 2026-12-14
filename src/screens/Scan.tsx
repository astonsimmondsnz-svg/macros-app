import { dateKey, dayFrom } from '../lib/dates';
import { guessSlot, slotFrom, type Profile } from '../lib/db';
import FoodSheet from '../ui/FoodSheet';
import { go, Header } from '../ui/kit';
import Scanner from '../ui/Scanner';

export default function ScanScreen({ q, profile }: { q: URLSearchParams; profile: Profile }) {
  const date = dayFrom(q.get('d')) ?? dateKey();
  const slot = slotFrom(q.get('s')) ?? guessSlot();
  return (
    <>
      <Header back title="Scan a barcode" />
      <Scanner aiKey={profile.aiKey} show={(food, again) => <FoodSheet food={food} date={date} slot={slot} onClose={again} onDone={() => go(date === dateKey() ? '/' : `/?d=${date}`, true)} />} />
    </>
  );
}
