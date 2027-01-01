import { DEFAULT_HTTP_RESPONSE_HEADERS } from "~/constants"

/**
 * Responds to a request with a successful JSON response.
 * @param data - The arbitrary data to return in the response.
 * @param httpStatusCode - The HTTP status code to respond with, defaults to 200 OK.
 * @returns The HTTP response.
 * @author viral32111 \<contact\@viral32111.com\>
 * @since 0.1.0
 */
export const successResponse = <Data extends Record<string, unknown>>(data: Data, httpStatusCode = 200): Response =>
	Response.json(data, {
		status: httpStatusCode,
		headers: DEFAULT_HTTP_RESPONSE_HEADERS
	})

/**
 * Responds to a request with a error JSON response.
 * @param reason - The reason for the error.
 * @param httpStatusCode - The HTTP status code to respond with, defaults to 500 Internal Server Error.
 * @returns The HTTP response.
 * @author viral32111 \<contact\@viral32111.com\>
 * @since 0.1.0
 */
export const errorResponse = (reason: string, httpStatusCode = 500): Response =>
	Response.json(
		{ reason },
		{
			status: httpStatusCode,
			headers: DEFAULT_HTTP_RESPONSE_HEADERS
		}
	)
