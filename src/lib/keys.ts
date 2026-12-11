import { FAMILY } from './edition';

export const isClaudeKey = (key?: string) => !!key?.startsWith('sk-ant-');
/** Google's AI is for over-18s only. Claude's can be used by 16 and 17 year olds. */
export const keyAllowed = (key: string, teen: boolean) => isClaudeKey(key) || (!FAMILY && !teen);
