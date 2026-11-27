// Study-wide constants. Kept in one place so they're easy to find and change.

/** Anthropic model used for all advisor replies. */
export const MODEL_ID = "claude-sonnet-5-5";

/** Name the advisor uses in every mode (same UI everywhere). */
export const ADVISOR_NAME = "Ari";

/** Advisor reply length cap (words), as stated in every system prompt. */
export const MAX_REPLY_WORDS = 150;

/**
 * Token cap for a reply. Thinking counts toward it, so it is well above
 * the ~200 tokens a 150-word reply needs; length is controlled by the prompt.
 */
export const MAX_REPLY_TOKENS = 4000;

/**
 * Effort level for advisor replies. "low" keeps replies quick and mostly skips
 * extended thinking. (Temperature can't be set on current Claude models.)
 */
export const EFFORT = "low" as const;

/** Minimum words in the justification. */
export const MIN_JUSTIFICATION_WORDS = 50;

/** Upper bounds to keep stored text sane. */
export const MAX_CHAT_MESSAGE_CHARS = 2000;
export const MAX_JUSTIFICATION_CHARS = 8000;

export const PARTICIPANT_COOKIE = "pc";

/** Phrase an admin must type to delete all study data. */
export const RESET_PHRASE = "DELETE ALL RESPONSES";
