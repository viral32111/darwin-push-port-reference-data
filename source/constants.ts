import PACKAGE from "$"

export const BASE_URL = new URL(PACKAGE.homepage)

/**
 * The default HTTP headers to include in all responses.
 * @author viral32111 \<contact\@viral32111.com\>
 * @since 0.1.0
 */
export const DEFAULT_HTTP_RESPONSE_HEADERS: Record<string, string> = {
	"Cache-Control": "no-store",
	"Pragma": "no-cache",

	"Access-Control-Allow-Origin": "*",
	"Access-Control-Allow-Methods": "HEAD, GET, OPTIONS",
	"Access-Control-Allow-Credentials": "false",
	"Access-Control-Max-Age": "86400"
}

/**
 * The default HTTP headers to include in all requests.
 * @author viral32111 \<contact\@viral32111.com\>
 * @since 0.1.0
 */
export const DEFAULT_HTTP_REQUEST_HEADERS: Record<string, string> = {
	"Accept": "application/json",

	"Cache-Control": "no-cache",
	"Pragma": "no-cache",

	"User-Agent": `${PACKAGE.name}/${PACKAGE.version} (${PACKAGE.author.email}; ${PACKAGE.author.url})`,
	"From": PACKAGE.author.email
}
