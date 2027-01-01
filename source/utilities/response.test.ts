import { describe, expect, test } from "bun:test"

import { errorResponse, successResponse } from "~/utilities/response"

/**
 * Tests for response helpers.
 * @author viral32111 \<contact\@viral32111.com\>
 * @since 0.1.0
 */
describe("Helpers", () => {
	describe("Response", () => {
		test("successResponse()", async () => {
			expect(successResponse({ message: "The quick brown fox jumps over the lazy dog." })).toBeInstanceOf(
				Response
			)

			expect(successResponse({ message: "The quick brown fox jumps over the lazy dog." }).status).toBe(200)
			expect(successResponse({ fooBar: true }, 201).status).toBe(201)

			expect(
				Object.fromEntries(
					successResponse({ message: "The quick brown fox jumps over the lazy dog." }).headers.entries()
				)
			).toContainKeys(["content-type", "cache-control"])

			expect(
				await successResponse({ message: "The quick brown fox jumps over the lazy dog." }).json()
			).toMatchObject({ message: "The quick brown fox jumps over the lazy dog." })
		})

		test("errorResponse()", async () => {
			expect(errorResponse("The quick brown fox jumps over the lazy dog.")).toBeInstanceOf(Response)

			expect(errorResponse("The quick brown fox jumps over the lazy dog.").status).toBe(500)
			expect(errorResponse("API route does not exist!", 404).status).toBe(404)

			expect(
				Object.fromEntries(errorResponse("The quick brown fox jumps over the lazy dog.").headers.entries())
			).toContainKeys(["content-type", "cache-control"])

			expect(await errorResponse("The quick brown fox jumps over the lazy dog.").json()).toMatchObject({
				reason: "The quick brown fox jumps over the lazy dog."
			})
		})
	})
})
