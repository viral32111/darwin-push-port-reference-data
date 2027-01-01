/**
 * Normalises a given value to a trimmed string, or null if the value is empty or already nullish.
 * @param value - The value to check.
 * @returns The given value as a trimmed string, or null.
 * @author viral32111 \<contact\@viral32111.com\>
 * @since 0.1.0
 */
export const nullish = (value?: unknown): string | null => {
	if (value === undefined || value === "undefined") return null
	if (value === null || value === "null") return null

	// oxlint-disable-next-line typescript/no-base-to-string
	const str = value.toString().trim()
	if (str === "" || str.length <= 0) return null

	return str
}
