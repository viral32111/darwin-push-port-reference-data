import { describe, expect, test } from "bun:test"

import { readTags, type XMLTag } from "~/utilities/xml"

const read = async (xml: string, chunkSize = xml.length): Promise<XMLTag[]> => {
	const bytes = new TextEncoder().encode(xml)
	const stream: ReadableStream<Uint8Array> = new ReadableStream({
		start: controller => {
			for (let index = 0; index < bytes.length; index += chunkSize)
				controller.enqueue(bytes.slice(index, index + chunkSize))
			controller.close()
		}
	})

	const tags: XMLTag[] = []
	for await (const batch of readTags(stream)) tags.push(...batch)
	return tags
}

/**
 * Tests for reading XML.
 * @author Claude Code \<claude\@anthropic.com\>
 * @since 0.1.0
 */
describe("XML reader", () => {
	const xml = `<?xml version="1.0" encoding="utf-8"?>\r\n<a one="1 &gt; 0">\r\n  <!-- <ignored> -->\n  <b-1.x two="Café &amp; Bar &#163;&#xA3;" three = ' "3"\t' />\n  <c>1 &lt; 2<![CDATA[ && <3>]]></c>\n</a>\n`

	test("Reads tags, attributes, text and entities", async () => {
		expect(await read(xml)).toEqual([
			{ name: "a", attributes: new Map([["one", "1 > 0"]]), isStart: true, isEnd: false, text: "" },
			{
				name: "b-1.x",
				attributes: new Map([
					["two", "Café & Bar ££"],
					["three", ' "3" ']
				]),
				isStart: true,
				isEnd: true,
				text: "\n  \n  "
			},
			{ name: "c", attributes: new Map(), isStart: true, isEnd: false, text: "\n  " },
			{ name: "c", attributes: new Map(), isStart: false, isEnd: true, text: "1 < 2 && <3>" },
			{ name: "a", attributes: new Map(), isStart: false, isEnd: true, text: "\n" }
		])
	})

	test("Reads the same tags when split at every byte", async () => {
		expect(await read(xml, 1)).toEqual(await read(xml))
	})

	test.each([
		["", "Unexpected end of XML."],
		["<a><b /></a", "Unexpected end of XML."],
		["<a><b />", "Unexpected end of XML."],
		["<!DOCTYPE a><a />", "Unexpected end of XML."],
		["<a b=1 />", "Unexpected end of XML."],
		["<a><b></a></b>", "Unexpected XML closing tag 'a'."],
		["<a></a></a>", "Unexpected XML closing tag 'a'."],
		["<a></a b='1'>", "Unexpected XML closing tag 'a'."],
		["<a /><a />", "XML has more than one root element."],
		["text<a />", "Text is outside of the XML root element."],
		["<a b='1' b='2' />", "Duplicate XML attribute 'b'."],
		["<a b='&unknown;' />", "Unknown XML entity '&unknown;'."],
		["<a>1 & 2</a>", "Unknown XML entity '&'."]
	])("Rejects %p", (source, message) => {
		expect(read(source)).rejects.toThrow(message)
	})
})
