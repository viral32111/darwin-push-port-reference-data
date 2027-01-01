import { afterEach, beforeEach, describe, expect, spyOn, test, type Mock } from "bun:test"
import { env } from "node:process"

import { boolify } from "~/utilities/bool"
import { nullish } from "~/utilities/null"
import { S3Client, type S3EnvironmentVariables } from "~/utilities/s3"

const MOCK_ENVIRONMENT: S3EnvironmentVariables = {
	DPPRD_S3_REGION: "eu-west-2",
	DPPRD_S3_BUCKET: "example.bucket",
	DPPRD_S3_OBJECT_PREFIX: "PPTimetable/",
	DPPRD_S3_ACCESS_KEY: "example-access-key",
	DPPRD_S3_SECRET_KEY: "example-secret-key"
}

const REAL_ENVIRONMENT: S3EnvironmentVariables = {
	DPPRD_S3_REGION: nullish(env.DPPRD_S3_REGION),
	DPPRD_S3_BUCKET: nullish(env.DPPRD_S3_BUCKET),
	DPPRD_S3_OBJECT_PREFIX: nullish(env.DPPRD_S3_OBJECT_PREFIX),
	DPPRD_S3_ACCESS_KEY: nullish(env.DPPRD_S3_ACCESS_KEY),
	DPPRD_S3_SECRET_KEY: nullish(env.DPPRD_S3_SECRET_KEY)
}

const TEST_S3 = boolify(env.TEST_S3) === true

const mockListResponse = (key: string, nextToken?: string): Response =>
	new Response(
		[
			`<?xml version="1.0" encoding="UTF-8"?>`,
			`<ListBucketResult xmlns="http://s3.amazonaws.com/doc/2006-03-01/">`,
			`<Name>example.bucket</Name>`,
			`<Prefix>PPTimetable/</Prefix>`,
			`<IsTruncated>${(nextToken !== undefined).toString()}</IsTruncated>`,
			nextToken !== undefined ? `<NextContinuationToken>${nextToken}</NextContinuationToken>` : "",
			`<Contents>`,
			`<Key>${key}</Key>`,
			`<LastModified>2026-12-24T02:05:36.000Z</LastModified>`,
			`<ETag>&quot;abc&quot;</ETag>`,
			`<Size>1234</Size>`,
			`</Contents>`,
			`</ListBucketResult>`
		].join("")
	)

/**
 * Tests for the S3 client.
 * @author Claude Code \<claude\@anthropic.com\>
 * @since 0.1.0
 */
describe("S3 client", () => {
	describe("Requests", () => {
		let fetchSpy: Mock<typeof fetch>

		beforeEach(() => {
			fetchSpy = spyOn(globalThis, "fetch")
		})

		afterEach(() => {
			fetchSpy.mockRestore()
		})

		test("Rejects missing configuration", () => {
			expect(() => new S3Client({ ...MOCK_ENVIRONMENT, DPPRD_S3_BUCKET: null })).toThrow("must be configured")
		})

		test("Lists objects across pages", async () => {
			fetchSpy
				.mockResolvedValueOnce(mockListResponse("PPTimetable/20261223020536_v8.xml.gz", "a+b/c="))
				.mockResolvedValueOnce(mockListResponse("PPTimetable/with%2Bplus+space.gz"))

			expect(await new S3Client(MOCK_ENVIRONMENT).listObjects()).toEqual([
				{
					key: "PPTimetable/20261223020536_v8.xml.gz",
					size: 1234,
					lastModified: new Date("2026-12-24T02:05:36.000Z")
				},
				{
					key: "PPTimetable/with+plus space.gz",
					size: 1234,
					lastModified: new Date("2026-12-24T02:05:36.000Z")
				}
			])

			const [first, second] = fetchSpy.mock.calls.map(([url]) => new URL(url as string))
			expect(first!.origin + first!.pathname).toBe("https://s3.eu-west-2.amazonaws.com/example.bucket")
			expect(first!.searchParams.get("prefix")).toBe("PPTimetable/")
			expect(first!.searchParams.has("continuation-token")).toBeFalse()
			expect(second!.searchParams.get("continuation-token")).toBe("a+b/c=")
		})

		test("Downloads an object with a signed request", async () => {
			fetchSpy.mockResolvedValueOnce(new Response("contents"))

			const response = await new S3Client(MOCK_ENVIRONMENT).getObject("PPTimetable/a+b c.gz")
			expect(await response.text()).toBe("contents")

			const [url, init] = fetchSpy.mock.calls[0]!
			expect(url).toBe("https://s3.eu-west-2.amazonaws.com/example.bucket/PPTimetable/a%2Bb%20c.gz")

			const headers = init!.headers as Headers
			expect(headers.get("User-Agent")).toStartWith("darwin-push-port-reference-data/")
			expect(headers.get("Authorization")).toMatch(
				/^AWS4-HMAC-SHA256 Credential=example-access-key\/\d{8}\/eu-west-2\/s3\/aws4_request, SignedHeaders=host;x-amz-content-sha256;x-amz-date, Signature=[\da-f]{64}$/u
			)
		})

		test("Throws the S3 error code", () => {
			fetchSpy.mockResolvedValueOnce(
				new Response("<Error><Code>NoSuchKey</Code><Message>Missing.</Message></Error>", { status: 404 })
			)

			expect(new S3Client(MOCK_ENVIRONMENT).getObject("missing")).rejects.toThrow(
				"S3 request failed with HTTP 404 (NoSuchKey)."
			)
		})
	})

	test.skipIf(!TEST_S3)("Pulls a gzipped object from the real bucket", async () => {
		const client = new S3Client(REAL_ENVIRONMENT)

		const object = (await client.listObjects()).find(({ key }) => key.endsWith(".gz"))
		expect(object).toBeDefined()

		const response = await client.getObject(object!.key)
		const bytes = new Uint8Array(await response.arrayBuffer())
		expect(bytes.byteLength).toBe(object!.size)
		expect([bytes[0], bytes[1]]).toEqual([0x1f, 0x8b])
	})
})
