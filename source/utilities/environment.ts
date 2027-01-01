import { nullish } from "~/utilities/null"

export enum EnvironmentName {
	Production = "production",
	Development = "development",
	Test = "test"
}

type Bindings = "CF_VERSION_METADATA" | "DPPRD_CACHE"

export type EnvironmentVariables = Pick<Env, Bindings> & Record<keyof Omit<Env, Bindings>, string | null>

/**
 * Normalises environment variables by converting any nullish values to null, and trimming any string values.
 * Preserves CF_VERSION_METADATA and DPPRD_CACHE as they are injected by Cloudflare and cannot be converted to a string.
 * @param env - The environment variables.
 * @returns The normalised environment variables.
 * @author viral32111 \<contact\@viral32111.com\>
 * @since 0.1.0
 */
export const normaliseEnvironmentVariables = (env: Env): EnvironmentVariables =>
	// oxlint-disable-next-line typescript/no-unsafe-type-assertion
	Object.entries(env).reduce<Record<string, unknown>>((vars, [key, value]) => {
		if (key === "CF_VERSION_METADATA" || key === "DPPRD_CACHE") {
			vars[key] = value
			return vars
		}

		vars[key] = nullish(value)
		return vars
	}, {}) as EnvironmentVariables

export const isEnvironmentName = (name: string | null): name is EnvironmentName =>
	name !== null &&
	Object.values(EnvironmentName)
		.map(_enum => _enum.valueOf())
		.includes(name)
