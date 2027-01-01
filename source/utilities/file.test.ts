import { afterEach, beforeEach, describe, expect, spyOn, test, type Mock } from "bun:test"

import { FileSuffix } from "~/utilities/convert"
import type { EnvironmentVariables } from "~/utilities/environment"
import { fileResponse } from "~/utilities/file"

const MOCK_ENVIRONMENT = {
	DPPRD_S3_REGION: "eu-west-2",
	DPPRD_S3_BUCKET: "example.bucket",
	DPPRD_S3_OBJECT_PREFIX: "PPTimetable/",
	DPPRD_S3_ACCESS_KEY: "example-access-key",
	DPPRD_S3_SECRET_KEY: "example-secret-key"
} as EnvironmentVariables

const createListResponse = (...names: string[]): Response =>
	new Response(
		`<ListBucketResult>${names.map(name => `<Contents><Key>PPTimetable/${name}</Key><LastModified>2026-12-20T02:05:36.000Z</LastModified><Size>1</Size></Contents>`).join("")}</ListBucketResult>`
	)

const createRequest = (accept?: string, method = "GET", path = "/"): Request =>
	new Request(`https://example.com${path}`, { method, headers: accept === undefined ? {} : { Accept: accept } })

const MOCK_CONTEXT = {
	waitUntil: (): void => {
		/* no-op */
	}
}

/**
 * Tests for file responses.
 * @author Claude Code \<claude\@anthropic.com\>
 * @since 0.1.0
 */
describe("File response", () => {
	let fetchSpy: Mock<typeof fetch>

	beforeEach(() => {
		fetchSpy = spyOn(globalThis, "fetch")
	})

	afterEach(() => {
		fetchSpy.mockRestore()
	})

	test.each([
		[FileSuffix.Reference, "20261220090000_ref_v4.xml.gz"],
		[FileSuffix.Schedule, "20261220090000_v8.xml.gz"]
	])("Responds with the latest %s file as stored", async (suffix, expectedName) => {
		const compressed = Bun.gzipSync("<xml />")
		fetchSpy
			.mockResolvedValueOnce(
				createListResponse(
					"20261220090000_v8.xml.gz",
					"20261220090000_ref_v4.xml.gz",
					"20261220020528_v8.xml.gz",
					"20261220020528_ref_v4.xml.gz",

					// Unsupported versions
					"20261220100000_v7.xml.gz",
					"20261220100000_ref_v3.xml.gz",

					// Malformed timestamps
					"20261220_v8.xml.gz",
					"20261220_ref_v4.xml.gz",
					"20261220250000_v8.xml.gz",
					"20261220250000_ref_v4.xml.gz",
					"202612201000000_v8.xml.gz",
					"202612201000000_ref_v4.xml.gz",
					"20261220100000_copy_v8.xml.gz",
					"20261220100000_copy_ref_v4.xml.gz"
				)
			)
			.mockResolvedValueOnce(new Response(compressed))

		const response = await fileResponse(
			createRequest("application/xml"),
			MOCK_ENVIRONMENT,
			"2026-12-20",
			suffix,
			MOCK_CONTEXT
		)
		expect(response.status).toBe(200)
		expect(response.headers.get("Content-Type")).toBe("application/xml")
		expect(response.headers.get("Content-Encoding")).toBe("gzip")
		expect(response.headers.get("Vary")).toBe("Accept")
		expect(await response.bytes()).toEqual(compressed)

		const [listUrl, objectUrl] = fetchSpy.mock.calls.map(([url]) => new URL(url as string))
		expect(listUrl!.searchParams.get("prefix")).toBe("PPTimetable/20261220")
		expect(objectUrl!.pathname).toEndWith(`/PPTimetable/${expectedName}`)
	})

	test("Responds with 404 when the date has no matching file", async () => {
		fetchSpy.mockResolvedValueOnce(createListResponse("20261220020528_ref_v4.xml.gz"))
		expect(
			(
				await fileResponse(
					createRequest("application/xml"),
					MOCK_ENVIRONMENT,
					"2026-12-20",
					FileSuffix.Schedule,
					MOCK_CONTEXT
				)
			).status
		).toBe(404)
	})

	test.each(["20261220", "2026-02-30", "2026-12-20/", "../2026-12-20", "2026-12-20.json"])(
		"Rejects the date %p",
		async date => {
			expect(
				(
					await fileResponse(
						createRequest("application/xml"),
						MOCK_ENVIRONMENT,
						date,
						FileSuffix.Schedule,
						MOCK_CONTEXT
					)
				).status
			).toBe(400)
			expect(fetchSpy).not.toHaveBeenCalled()
		}
	)

	test.each([
		undefined,
		"*/*",
		"text/html",
		"application/xml;q=0.9",
		"application/xml, application/json",
		"text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8"
	])("Rejects the Accept header %p", async accept => {
		const response = await fileResponse(
			createRequest(accept),
			MOCK_ENVIRONMENT,
			"2026-12-20",
			FileSuffix.Schedule,
			MOCK_CONTEXT
		)
		expect(response.status).toBe(406)
		expect(await response.json()).toEqual({
			reason: "Must explicitly accept one of: application/json, application/xml."
		})
		expect(fetchSpy).not.toHaveBeenCalled()
	})

	test.each([
		["/schedule", FileSuffix.Schedule, "/schedule/2026-12-24"],
		["/schedule/", FileSuffix.Schedule, "/schedule/2026-12-24"],
		["/reference", FileSuffix.Reference, "/reference/2026-12-23"]
	])("Redirects %s to the latest date", async (path, suffix, expected) => {
		fetchSpy.mockResolvedValueOnce(
			createListResponse(
				"20261224020519_v8.xml.gz",
				"20261223020536_ref_v4.xml.gz",
				"20261223020536_v8.xml.gz",
				"20261225020536_v7.xml.gz"
			)
		)

		const response = await fileResponse(
			createRequest("application/json", "GET", path),
			MOCK_ENVIRONMENT,
			"",
			suffix,
			MOCK_CONTEXT
		)
		expect(response.status).toBe(307)
		expect(response.headers.get("Location")).toBe(expected)
		expect(new URL(fetchSpy.mock.calls[0]![0] as string).searchParams.get("prefix")).toBe("PPTimetable/")
	})

	test("Responds with 404 instead of redirecting when there are no files", async () => {
		fetchSpy.mockResolvedValueOnce(createListResponse())
		expect(
			(
				await fileResponse(
					createRequest("application/json"),
					MOCK_ENVIRONMENT,
					"",
					FileSuffix.Schedule,
					MOCK_CONTEXT
				)
			).status
		).toBe(404)
	})

	test("Rejects unsupported methods", async () => {
		expect(
			(
				await fileResponse(
					createRequest("application/xml", "POST"),
					MOCK_ENVIRONMENT,
					"2026-12-20",
					FileSuffix.Schedule,
					MOCK_CONTEXT
				)
			).status
		).toBe(405)
	})
})
