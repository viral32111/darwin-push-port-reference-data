import { afterEach, beforeEach, describe, expect, spyOn, test, type Mock } from "bun:test"

import { FileSuffix, prepareConverted, serialiseXML } from "~/utilities/convert"
import type { EnvironmentVariables } from "~/utilities/environment"
import { fileResponse } from "~/utilities/file"
import { S3Client } from "~/utilities/s3"

const REFERENCE_KEY = "PPTimetable/20261220020528_ref_v4.xml.gz"
const SCHEDULE_KEY = "PPTimetable/20261220020528_v8.xml.gz"

const JSON_REQUEST = new Request("https://example.com", { headers: { Accept: "application/json" } })
const XML_REQUEST = new Request("https://example.com", { headers: { Accept: "application/xml" } })

const REFERENCE_XML = `<PportTimetableRef timetableId="20261220020528"><LocationRef tpl="LEEDS" crs="LDS" toc="RT" locname="Leeds" /></PportTimetableRef>`
const JOURNEY_XML = `<Journey rid="1" uid="P96709" trainId="1B72" ssd="2026-12-20" toc="TP"><OR tpl="A" act="TB" wtd="10:00" /><DT tpl="B" act="TF" wta="11:00" /></Journey>`

const createSchedule = (contents: string): string =>
	`<PportTimetable timetableID="20261220020528">${contents}</PportTimetable>`

const serialise = async (xml: string): Promise<unknown> => {
	let json = ""
	for await (const chunk of serialiseXML(new Response(xml).body!)) json += chunk
	return JSON.parse(json)
}

/**
 * Tests for converting files to JSON.
 * @author Claude Code \<claude\@anthropic.com\>
 * @since 0.1.0
 */
describe("Conversion", () => {
	test("Keeps names, values and the order of a schedule verbatim", async () => {
		expect(
			await serialise(`<?xml version="1.0" encoding="utf-8"?>
				<PportTimetable timetableID="20261224020519" xmlns="http://www.thalesgroup.com/rtti/XmlTimetable/v8">
					<Journey rid="202612248096709" uid="P96709" trainId="1B72" ssd="2026-12-24" toc="TP" can="true">
						<OR tpl="MNCRIAP" act="TB" wtd="23:58:30" ptd="23:58" />
						<PP tpl="ARDWCKJ" wtp="00:01" />
						<IP tpl="STKP" act="T -D" planAct="T " wta="00:04" wtd="00:05:30" rdelay="0" />
						<PP tpl="EDGELEY" wtp="00:07" />
						<DT tpl="SHEFFLD" act="TF" wta="00:59" />
						<cancelReason tiploc="">104</cancelReason>
					</Journey>
					<Association tiploc="SOTON" category="LK"><main rid="1" wta="01:12" /><assoc rid="2" wtd="01:20:30" /></Association>
				</PportTimetable>`)
		).toEqual({
			PportTimetable: {
				timetableID: "20261224020519",
				xmlns: "http://www.thalesgroup.com/rtti/XmlTimetable/v8",
				$children: [
					{
						Journey: {
							rid: "202612248096709",
							uid: "P96709",
							trainId: "1B72",
							ssd: "2026-12-24",
							toc: "TP",
							can: "true",
							$children: [
								{ OR: { tpl: "MNCRIAP", act: "TB", wtd: "23:58:30", ptd: "23:58" } },
								{ PP: { tpl: "ARDWCKJ", wtp: "00:01" } },
								{
									IP: {
										tpl: "STKP",
										act: "T -D",
										planAct: "T ",
										wta: "00:04",
										wtd: "00:05:30",
										rdelay: "0"
									}
								},
								{ PP: { tpl: "EDGELEY", wtp: "00:07" } },
								{ DT: { tpl: "SHEFFLD", act: "TF", wta: "00:59" } },
								{ cancelReason: { tiploc: "", $children: ["104"] } }
							]
						}
					},
					{
						Association: {
							tiploc: "SOTON",
							category: "LK",
							$children: [{ main: { rid: "1", wta: "01:12" } }, { assoc: { rid: "2", wtd: "01:20:30" } }]
						}
					}
				]
			}
		})
	})

	test("Keeps text verbatim, except for whitespace between elements", async () => {
		expect(
			await serialise(
				`<category Code="B" Toc="">\n<Name>  Plenty &amp; more\t</Name>\n<Blank> </Blank><Empty></Empty><Closed />&#160;<Closed />mixed <b>"text"</b></category>`
			)
		).toEqual({
			category: {
				Code: "B",
				Toc: "",
				$children: [
					{ Name: { $children: ["  Plenty & more\t"] } },
					{ Blank: { $children: [" "] } },
					{ Empty: {} },
					{ Closed: {} },
					String.fromCodePoint(0xa0),
					{ Closed: {} },
					"mixed ",
					{ b: { $children: ['"text"'] } }
				]
			}
		})
	})

	test("Keeps elements and attributes that Darwin does not use today", async () => {
		expect(
			await serialise(`<Root><New-Element __proto__="1" constructor="2"><Nested /></New-Element></Root>`)
		).toEqual(
			JSON.parse(
				'{"Root":{"$children":[{"New-Element":{"__proto__":"1","constructor":"2","$children":[{"Nested":{}}]}}]}}'
			)
		)
	})

	describe("Storage", () => {
		const stored: Map<string, ArrayBuffer> = new Map()
		const env = {
			DPPRD_S3_REGION: "eu-west-2",
			DPPRD_S3_BUCKET: "example.bucket",
			DPPRD_S3_OBJECT_PREFIX: "PPTimetable/",
			DPPRD_S3_ACCESS_KEY: "example-access-key",
			DPPRD_S3_SECRET_KEY: "example-secret-key",
			CF_VERSION_METADATA: { id: "first-version" },
			DPPRD_CACHE: {
				get: async (key: string) =>
					await Promise.resolve(stored.has(key) ? new Response(stored.get(key)).body : null),
				put: async (key: string, value: ArrayBuffer) => {
					stored.set(key, value)
					await Promise.resolve()
				}
			}
		} as unknown as EnvironmentVariables

		const background: Array<Promise<unknown>> = []
		const context = {
			waitUntil: (promise: Promise<unknown>): void => {
				background.push(promise)
			}
		}

		let fetchSpy: Mock<typeof fetch>
		let downloads: string[]
		let files: Map<string, string>

		beforeEach(() => {
			stored.clear()
			background.length = 0
			downloads = []
			files = new Map([
				[REFERENCE_KEY, REFERENCE_XML],
				[SCHEDULE_KEY, createSchedule(JOURNEY_XML)]
			])
			fetchSpy = spyOn(globalThis, "fetch")
			fetchSpy.mockImplementation((async (input: string) => {
				const { pathname, searchParams } = new URL(input)
				if (searchParams.has("list-type"))
					return await Promise.resolve(
						new Response(
							[...files.keys()]
								.filter(key => key.startsWith(searchParams.get("prefix")!))
								.map(
									key =>
										`<Contents><Key>${key}</Key><LastModified>2026-12-20T02:05:36.000Z</LastModified><Size>1</Size></Contents>`
								)
								.join("")
						)
					)

				downloads.push(pathname)
				const xml = files.get(pathname.slice("/example.bucket/".length))!
				return await Promise.resolve(new Response(Bun.gzipSync(xml)))
			}) as typeof fetch)
		})

		afterEach(() => {
			fetchSpy.mockRestore()
		})

		test.each([
			[FileSuffix.Reference, { PportTimetableRef: { $children: [{ LocationRef: { tpl: "LEEDS" } }] } }],
			[FileSuffix.Schedule, { PportTimetable: { $children: [{ Journey: { rid: "1" } }] } }]
		])("Converts a %s file for the first request only", async (suffix, expected) => {
			for (let request = 0; request < 2; request++) {
				const response = await fileResponse(JSON_REQUEST, env, "2026-12-20", suffix, context)
				expect(response.status).toBe(200)
				expect(response.headers.get("Content-Type")).toBe("application/json")
				expect(response.headers.get("Content-Encoding")).toBe("gzip")
				expect(
					JSON.parse(new TextDecoder().decode(Bun.gunzipSync(await response.arrayBuffer())))
				).toMatchObject(expected)
				await Promise.all(background)
			}

			expect(downloads).toHaveLength(1)
		})

		test("Never caches XML", async () => {
			for (let request = 0; request < 2; request++) {
				const response = await fileResponse(XML_REQUEST, env, "2026-12-20", FileSuffix.Schedule, context)
				expect(new TextDecoder().decode(Bun.gunzipSync(await response.arrayBuffer()))).toBe(
					files.get(SCHEDULE_KEY)!
				)
			}

			expect(downloads).toHaveLength(2)
			expect(background).toBeEmpty()
			expect(stored.size).toBe(0)
		})

		test("Prepares a file once, ahead of requests", async () => {
			const client = new S3Client(env)
			await prepareConverted(env, client, "2026-12-20", FileSuffix.Schedule)
			await prepareConverted(env, client, "2026-12-20", FileSuffix.Schedule)
			await fileResponse(JSON_REQUEST, env, "2026-12-20", FileSuffix.Schedule, context)

			expect(downloads).toHaveLength(1)
			expect([...stored.keys()]).toEqual([`first-version/${SCHEDULE_KEY}`])
		})

		test("Prepares nothing until a file is published, then each revision once", async () => {
			const client = new S3Client(env)
			files.clear()
			await prepareConverted(env, client, "2026-12-20", FileSuffix.Schedule)
			expect(downloads).toBeEmpty()

			const revisedKey = SCHEDULE_KEY.replace("020528", "143000")
			for (const key of [SCHEDULE_KEY, revisedKey]) {
				files.set(key, createSchedule(JOURNEY_XML))
				await prepareConverted(env, client, "2026-12-20", FileSuffix.Schedule)
				await prepareConverted(env, client, "2026-12-20", FileSuffix.Schedule)
			}

			expect(downloads).toHaveLength(2)
			expect([...stored.keys()]).toEqual([`first-version/${SCHEDULE_KEY}`, `first-version/${revisedKey}`])
		})

		test("Converts a file again after a deployment", async () => {
			const client = new S3Client(env)
			await prepareConverted(env, client, "2026-12-20", FileSuffix.Schedule)

			const deployed = { ...env, CF_VERSION_METADATA: { ...env.CF_VERSION_METADATA, id: "second-version" } }
			await prepareConverted(deployed, client, "2026-12-20", FileSuffix.Schedule)

			expect(downloads).toHaveLength(2)
			expect([...stored.keys()]).toEqual([`first-version/${SCHEDULE_KEY}`, `second-version/${SCHEDULE_KEY}`])
		})

		describe("Revisions", () => {
			const dates = ["2026-12-19", "2026-12-20", "2026-12-21"]

			const publish = (date: string, time: string): string => {
				const timetableId = date.replaceAll("-", "") + time
				files.set(
					`PPTimetable/${timetableId}_v8.xml.gz`,
					`<PportTimetable timetableID="${timetableId}">${JOURNEY_XML}</PportTimetable>`
				)
				return timetableId
			}

			const request = async (date: string): Promise<string> => {
				const response = await fileResponse(JSON_REQUEST, env, date, FileSuffix.Schedule, context)
				const json = new TextDecoder().decode(Bun.gunzipSync(await response.arrayBuffer()))
				await Promise.all(background)
				return (JSON.parse(json) as { PportTimetable: { timetableID: string } }).PportTimetable.timetableID
			}

			test.each([
				["yesterday", "2026-12-19"],
				["today", "2026-12-20"],
				["tomorrow", "2026-12-21"]
			])("Replaces the cached schedule for %s only", async (_day, revisedDate) => {
				files.clear()
				const expected = new Map(dates.map(date => [date, publish(date, "020528")]))
				for (const date of dates) expect(await request(date)).toBe(expected.get(date)!)
				expect(downloads).toHaveLength(3)

				expected.set(revisedDate, publish(revisedDate, "143000"))
				for (let attempt = 0; attempt < 2; attempt++)
					for (const date of dates) expect(await request(date)).toBe(expected.get(date)!)

				// Just the revision, once
				expect(downloads).toHaveLength(4)
				expect(downloads.at(-1)).toEndWith(`/PPTimetable/${expected.get(revisedDate)!}_v8.xml.gz`)
			})

			test("Uses the latest timestamp regardless of the order files are published or listed", async () => {
				files.clear()
				const latest = publish("2026-12-20", "235959")
				publish("2026-12-20", "020528")
				publish("2026-12-20", "143000")

				expect(await request("2026-12-20")).toBe(latest)
			})
		})

		test("Does not cache a file that fails part way through", async () => {
			files.set(SCHEDULE_KEY, createSchedule(`${JOURNEY_XML}</Unknown>`))

			const response = await fileResponse(JSON_REQUEST, env, "2026-12-20", FileSuffix.Schedule, context)
			const results = await Promise.allSettled([response.arrayBuffer(), ...background])

			expect(results.map(({ status }) => status)).toEqual(["rejected", "rejected"])
			expect(stored.size).toBe(0)
		})
	})
})
