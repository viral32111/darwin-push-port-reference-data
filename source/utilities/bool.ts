/**
 * Converts a value to a boolean.
 * @param value - The value to convert to a boolean.
 * @returns The boolean value, or null if the value cannot be a boolean.
 * @author viral32111 \<contact\@viral32111.com\>
 * @since 0.1.0
 */
export const boolify = (value?: unknown): boolean | null => {
	if (value === undefined || value === null) return null

	if (typeof value === "boolean") return value

	if (typeof value === "number") {
		if (isNaN(value)) return null
		return value === 1
	}

	if (typeof value === "string")
		switch (value.toLowerCase()) {
			case "true":
				return true
			case "false":
				return false

			case "yes":
				return true
			case "no":
				return false

			case "on":
				return true
			case "off":
				return false

			case "1":
				return true
			case "0":
				return false

			default:
				return null
		}

	return null
}
