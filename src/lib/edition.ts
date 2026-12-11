/**
 * Two builds of the same app. The family build (`npm run build:family`) is the one to share with 16 and 17
 * year olds: Google's terms don't allow its AI in apps under-18s are likely to use, so that build contains
 * no Google AI at all and reads photos with Claude instead.
 */
export const FAMILY = import.meta.env.VITE_EDITION === 'family';
