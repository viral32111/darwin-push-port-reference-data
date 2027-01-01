/**
 * The most text to hold while waiting for the rest of a tag, before assuming the XML is malformed or uses unsupported syntax.
 * @author Claude Code \<claude\@anthropic.com\>
 * @since 0.1.0
 */
const MAXIMUM_INCOMPLETE_LENGTH = 65_536

/**
 * Matches the text before some markup, then the markup itself.
 * This is a processing instruction, comment, CDATA section or tag.
 * Document type declarations are unsupported.
 * @author Claude Code \<claude\@anthropic.com\>
 * @since 0.1.0
 */
const MARKUP_PATTERN =
	/(?<text>[^<]*)<(?:\?.*?\?|!--.*?--|!\[CDATA\[(?<cdata>.*?)\]\]|(?<close>\/?)(?<name>[\p{L}_:][\p{L}\p{N}_:.-]*)(?<attributes>(?:\s+[\p{L}_:][\p{L}\p{N}_:.-]*\s*=\s*(?:"[^"<]*"|'[^'<]*'))*)\s*(?<empty>\/?))>/suy

const ATTRIBUTE_PATTERN = /(?<name>[^\s=]+)\s*=\s*(?:"(?<double>[^"]*)"|'(?<single>[^']*)')/gu

const NAMED_ENTITIES: ReadonlyMap<string, string> = new Map([
	["amp", "&"],
	["lt", "<"],
	["gt", ">"],
	["quot", '"'],
	["apos", "'"]
])

/**
 * An opening, closing or self-closing XML tag.
 * @author Claude Code \<claude\@anthropic.com\>
 * @since 0.1.0
 */
export type XMLTag = {
	readonly name: string
	readonly attributes: ReadonlyMap<string, string>

	/** True for closing and self-closing tags. */
	readonly isEnd: boolean

	/** True for opening and self-closing tags. */
	readonly isStart: boolean

	/** The text between the previous tag and this one. */
	readonly text: string
}

/**
 * Decodes the entities in XML text.
 * @param text - The encoded text.
 * @returns The decoded text.
 * @throws If an entity is malformed or undefined.
 * @author Claude Code \<claude\@anthropic.com\>
 * @since 0.1.0
 */
const decodeEntities = (text: string): string =>
	text.includes("&")
		? text.replaceAll(
				/&(?:#x(?<hex>[\dA-Fa-f]+);|#(?<decimal>\d+);|(?<name>\w+);)?/gu,
				(entity, hex, decimal, name) => {
					if (typeof hex === "string") return String.fromCodePoint(Number.parseInt(hex, 16))
					if (typeof decimal === "string") return String.fromCodePoint(Number.parseInt(decimal, 10))

					const character = typeof name === "string" ? NAMED_ENTITIES.get(name) : undefined
					if (character === undefined) throw new Error(`Unknown XML entity '${entity}'.`)
					return character
				}
			)
		: text

/**
 * Checks if text is only what XML defines as whitespace, which excludes characters such as non-breaking spaces.
 * @param text - The text.
 * @returns True if the text is empty or only whitespace.
 * @author Claude Code \<claude\@anthropic.com\>
 * @since 0.1.0
 */
export const isWhitespace = (text: string): boolean => !/[^\t\n\r ]/u.test(text)

/**
 * Normalises line endings to a line feed, as the XML specification requires.
 * @param text - The text.
 * @returns The text with normalised line endings.
 * @author Claude Code \<claude\@anthropic.com\>
 * @since 0.1.0
 */
const normaliseLines = (text: string): string => (text.includes("\r") ? text.replaceAll(/\r\n?/gu, "\n") : text)

/**
 * Reads the attributes of a tag.
 * Literal tabs and line breaks become spaces, as the XML specification requires.
 * @param source - The source text of the attributes.
 * @returns The decoded attributes, in document order.
 * @throws If an attribute is duplicated.
 * @author Claude Code \<claude\@anthropic.com\>
 * @since 0.1.0
 */
const parseAttributes = (source: string): Map<string, string> => {
	const attributes: Map<string, string> = new Map()
	if (source === "") return attributes

	for (const [, name = "", double, single = ""] of source.matchAll(ATTRIBUTE_PATTERN)) {
		if (attributes.has(name)) throw new Error(`Duplicate XML attribute '${name}'.`)
		attributes.set(name, decodeEntities(normaliseLines(double ?? single).replaceAll(/[\t\n]/gu, " ")))
	}
	return attributes
}

/**
 * Reads the tags of an XML document as it is streamed, without holding the whole document in memory.
 * @param stream - The UTF-8 encoded XML.
 * @returns The tags in document order, batched by chunk.
 * @throws If the document is malformed, truncated or uses unsupported syntax.
 * @author Claude Code \<claude\@anthropic.com\>
 * @since 0.1.0
 */
export const readTags = async function* (stream: ReadableStream<Uint8Array>): AsyncGenerator<XMLTag[], void> {
	const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: false })
	const open: string[] = []
	let hasRoot = false
	let buffer = ""
	let text = ""

	for await (const chunk of stream) {
		buffer += decoder.decode(chunk, { stream: true })

		const tags: XMLTag[] = []
		let position = 0
		MARKUP_PATTERN.lastIndex = 0
		for (let match = MARKUP_PATTERN.exec(buffer); match !== null; match = MARKUP_PATTERN.exec(buffer)) {
			position = MARKUP_PATTERN.lastIndex

			const { text: before = "", cdata = "", close, name, attributes = "", empty } = match.groups ?? {}
			text += decodeEntities(normaliseLines(before)) + normaliseLines(cdata)
			if (open.length === 0) {
				if (!isWhitespace(text)) throw new Error("Text is outside of the XML root element.")
				text = ""
			}
			if (name === undefined) continue

			const isStart = close !== "/"
			const isEnd = !isStart || empty === "/"
			if (isStart) {
				if (open.length === 0 && hasRoot) throw new Error("XML has more than one root element.")
				hasRoot = true
				if (!isEnd) open.push(name)
			} else if (attributes !== "" || empty === "/" || open.pop() !== name)
				throw new Error(`Unexpected XML closing tag '${name}'.`)

			tags.push({ name, attributes: parseAttributes(attributes), isStart, isEnd, text })
			text = ""
		}

		buffer = buffer.slice(position)
		if (buffer.length > MAXIMUM_INCOMPLETE_LENGTH) throw new Error("Malformed or unsupported XML.")

		yield tags
	}

	if (!hasRoot || open.length > 0 || !isWhitespace(buffer + decoder.decode()))
		throw new Error("Unexpected end of XML.")
}
