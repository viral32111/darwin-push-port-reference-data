import { describe, expect, test } from "bun:test"

import { DEFAULT_HTTP_REQUEST_HEADERS, DEFAULT_HTTP_RESPONSE_HEADERS } from "~/constants"

describe("Constants", () => {
	test("DEFAULT_HTTP_RESPONSE_HEADERS", () => {
		expect(DEFAULT_HTTP_RESPONSE_HEADERS).toBeObject()
		expect(DEFAULT_HTTP_RESPONSE_HEADERS).toMatchObject({
			"Cache-Control": "no-store",
			"Pragma": "no-cache",

			"Access-Control-Allow-Origin": "*",
			"Access-Control-Allow-Methods": "HEAD, GET, OPTIONS",
			"Access-Control-Allow-Credentials": "false",
			"Access-Control-Max-Age": "86400"
		})
	})

	test("DEFAULT_HTTP_REQUEST_HEADERS", () => {
		expect(DEFAULT_HTTP_REQUEST_HEADERS).toBeObject()
		expect(DEFAULT_HTTP_REQUEST_HEADERS).toMatchObject({
			"Accept": "application/json",

			"Cache-Control": "no-cache",
			"Pragma": "no-cache",

			"From": "contact@viral32111.com",
			"User-Agent": "darwin-push-port-reference-data/0.1.0 (contact@viral32111.com; https://viral32111.com)"
		})
	})
})
