import { AwsClient } from "aws4fetch"

import { DEFAULT_HTTP_REQUEST_HEADERS } from "~/constants"
import type { EnvironmentVariables } from "~/utilities/environment"

/**
 * The environment variables required to access the S3 bucket.
 * @author Claude Code \<claude\@anthropic.com\>
 * @since 0.1.0
 */
export type S3EnvironmentVariables = Pick<
	EnvironmentVariables,
	"DPPRD_S3_ACCESS_KEY" | "DPPRD_S3_BUCKET" | "DPPRD_S3_OBJECT_PREFIX" | "DPPRD_S3_REGION" | "DPPRD_S3_SECRET_KEY"
>

/**
 * An object within the S3 bucket.
 * @author Claude Code \<claude\@anthropic.com\>
 * @since 0.1.0
 */
export type S3Object = {
	readonly key: string
	readonly size: number
	readonly lastModified: Date
}

/**
 * Extracts the text of the first matching element in an S3 XML response.
 * Entities are not decoded.
 * @param xml - The XML to search.
 * @param tag - The name of the element.
 * @returns The text within the element, or null if there is no such element.
 * @author Claude Code \<claude\@anthropic.com\>
 * @since 0.1.0
 */
const getElementText = (xml: string, tag: string): string | null =>
	new RegExp(`<${tag}>([^<]*)</${tag}>`, "u").exec(xml)?.[1] ?? null

/**
 * Parses an object from the XML of a Contents element in an S3 list response.
 * @param xml - The XML of the Contents element.
 * @returns The object.
 * @author Claude Code \<claude\@anthropic.com\>
 * @since 0.1.0
 */
const parseObject = (xml: string): S3Object => {
	const key = getElementText(xml, "Key")
	const size = getElementText(xml, "Size")
	const lastModified = getElementText(xml, "LastModified")
	if (key === null || size === null || lastModified === null) throw new Error("Malformed object in S3 list response.")

	return {
		key: decodeURIComponent(key.replaceAll("+", " ")),
		size: Number.parseInt(size, 10),
		lastModified: new Date(lastModified)
	}
}

/**
 * A minimal read-only client for an AWS S3 bucket.
 * @author Claude Code \<claude\@anthropic.com\>
 * @since 0.1.0
 */
export class S3Client {
	private readonly aws: AwsClient
	private readonly bucketUrl: string
	private readonly defaultPrefix: string

	/**
	 * Creates a client from the environment variables.
	 * @param env - The normalised environment variables.
	 * @throws If the region, bucket or credentials are not configured.
	 */
	public constructor(env: S3EnvironmentVariables) {
		const {
			DPPRD_S3_REGION: region,
			DPPRD_S3_BUCKET: bucket,
			DPPRD_S3_ACCESS_KEY: accessKeyId,
			DPPRD_S3_SECRET_KEY: secretAccessKey
		} = env
		if (region === null || bucket === null || accessKeyId === null || secretAccessKey === null)
			throw new Error("S3 region, bucket, access key & secret key must be configured.")

		this.aws = new AwsClient({ accessKeyId, secretAccessKey, region, service: "s3" })

		// Path-style, as the wildcard TLS certificate does not cover bucket names containing dots
		this.bucketUrl = `https://s3.${region}.amazonaws.com/${bucket}`
		this.defaultPrefix = env.DPPRD_S3_OBJECT_PREFIX ?? ""
	}

	/**
	 * Lists every object with a key starting with the prefix, across all pages.
	 * @param prefix - The key prefix, defaults to the configured prefix.
	 * @param continuationToken - The page to start from, defaults to the first.
	 * @returns The objects, in ascending key order.
	 * @throws If S3 responds with an error.
	 */
	public async listObjects(prefix = this.defaultPrefix, continuationToken?: string): Promise<S3Object[]> {
		const parameters = new URLSearchParams({ "list-type": "2", "encoding-type": "url", prefix })
		if (continuationToken !== undefined) parameters.set("continuation-token", continuationToken)

		const response = await this.request(`${this.bucketUrl}?${parameters.toString()}`)
		const xml = await response.text()

		const objects = Array.from(xml.matchAll(/<Contents>.*?<\/Contents>/gsu), ([contents]) => parseObject(contents))

		const nextToken = getElementText(xml, "NextContinuationToken")
		return nextToken === null ? objects : [...objects, ...(await this.listObjects(prefix, nextToken))]
	}

	/**
	 * Downloads an object.
	 * The body is streamed exactly as stored, so gzipped objects are still compressed.
	 * @param key - The full object key, including any prefix.
	 * @returns The HTTP response from S3.
	 * @throws If S3 responds with an error, such as the object not existing.
	 */
	public async getObject(key: string): Promise<Response> {
		return await this.request(`${this.bucketUrl}/${key.split("/").map(encodeURIComponent).join("/")}`, {
			encodeResponseBody: "manual" // Otherwise the runtime decompresses objects stored with a Content-Encoding
		})
	}

	private async request(url: string, init?: RequestInit): Promise<Response> {
		const signed = await this.aws.sign(url)

		// Default headers are added after signing, so anything rewriting them in transit cannot invalidate the signature
		const headers = new Headers({ ...DEFAULT_HTTP_REQUEST_HEADERS, Accept: "*/*" })
		for (const [name, value] of signed.headers) headers.set(name, value)

		const response = await fetch(signed.url, { ...init, headers })
		if (!response.ok) {
			const code = getElementText(await response.text(), "Code") ?? "Unknown"
			throw new Error(`S3 request failed with HTTP ${response.status.toString()} (${code}).`)
		}

		return response
	}
}
