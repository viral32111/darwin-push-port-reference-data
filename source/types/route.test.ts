import { describe, expect, test } from "bun:test"

import { Route } from "~/types/route"

/**
 * Tests for route types.
 * @author viral32111 \<contact\@viral32111.com\>
 * @since 0.1.0
 */
describe("Types", () => {
	test("Route", () => {
		expect(Route.Index.valueOf()).toBe("/")
		expect(Route.Reference.valueOf()).toBe("/reference/")
		expect(Route.Schedule.valueOf()).toBe("/schedule/")
	})
})
