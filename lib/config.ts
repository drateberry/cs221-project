// Study-wide constants. Kept in one place so they're easy to find and change.

/** Anthropic model used for all advisor replies. */
export const MODEL_ID = "claude-sonnet-5-5";

/** Name the advisor uses in every mode (same UI everywhere). */
export const ADVISOR_NAME = "Ari";

/** Advisor reply length cap (words), as stated in every system prompt. */
export const MAX_REPLY_WORDS = 150;

/** Hard token cap for a reply; ~150 words plus a margin. */
export const MAX_REPLY_TOKENS = 400;

/** Low temperature for consistent behaviour across participants. */
export const TEMPERATURE = 0.3;

/** Minimum words in the justification. */
export const MIN_JUSTIFICATION_WORDS = 50;

/** Upper bounds to keep stored text sane. */
export const MAX_CHAT_MESSAGE_CHARS = 2000;
export const MAX_JUSTIFICATION_CHARS = 8000;

export const PARTICIPANT_COOKIE = "pc";
