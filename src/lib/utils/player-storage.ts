/**
 * Storage shared between the generator and the player: the player persists its
 * chapters and speed here, and the generator hands off a generated chapter list
 * through the same chapters key.
 */
export const PLAYER_CHAPTERS_KEY = 'podcast-stamps:player-chapters';
export const PLAYER_SPEED_KEY = 'podcast-stamps:player-speed';

function read(key: string): string | null {
	try {
		return globalThis.localStorage?.getItem(key) ?? null;
	} catch {
		return null;
	}
}

function write(key: string, value: string): void {
	try {
		globalThis.localStorage?.setItem(key, value);
	} catch {
		// Storage can be unavailable (private mode, quota); the player still works without it.
	}
}

export function loadChapters(): string {
	return read(PLAYER_CHAPTERS_KEY) ?? '';
}

export function saveChapters(text: string): void {
	write(PLAYER_CHAPTERS_KEY, text);
}

export function loadSpeed(): number | null {
	const value = read(PLAYER_SPEED_KEY);
	if (value === null) return null;
	const speed = Number(value);
	return Number.isFinite(speed) ? speed : null;
}

export function saveSpeed(speed: number): void {
	write(PLAYER_SPEED_KEY, String(speed));
}
