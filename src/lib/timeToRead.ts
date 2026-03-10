/**
 * Calculates the estimated time to read a given number of words.
 * Considers an average reading speed of 238 words per minute.
 * Returns a formatted string like "2 hours 15 minutes", "45 minutes", etc.
 */
export function calculateTimeToRead(wordCount: number | null | undefined, wpm: number = 238): string {
    if (!wordCount || wordCount <= 0) {
        return '0 minutes';
    }

    const totalMinutes = Math.ceil(wordCount / wpm);

    if (totalMinutes === 0) {
        return '0 minutes';
    }

    const totalHours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;

    const days = Math.floor(totalHours / 24);
    const hours = totalHours % 24;

    const parts = [];

    if (days > 0) {
        parts.push(`${days} day${days === 1 ? '' : 's'}`);
    }

    if (hours > 0) {
        parts.push(`${hours} hour${hours === 1 ? '' : 's'}`);
    }

    if (minutes > 0 || (days === 0 && hours === 0)) {
        parts.push(`${minutes} minute${minutes === 1 ? '' : 's'}`);
    }

    return parts.join(' ');
}
