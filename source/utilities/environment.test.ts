import { describe, expect, test } from "bun:test"

import { EnvironmentName } from "~/utilities/environment"

/**
 * Tests for environment names.
 * @author viral32111 \<contact\@viral32111.com\>
 * @since 0.1.0
 */
describe("Utilities", () => {
	test("EnvironmentName", () => {
		expect(EnvironmentName.Production.valueOf()).toBe("production")
		expect(EnvironmentName.Development.valueOf()).toBe("development")
		expect(EnvironmentName.Test.valueOf()).toBe("test")
	})
})
