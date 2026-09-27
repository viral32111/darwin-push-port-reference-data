use comfy_table::{Cell, Color, Table, presets::ASCII_FULL_CONDENSED};
use serde_json::json;
use std::collections::HashMap;
use xml::{JourneyStopKind, ReferenceData};

use crate::xml::{JourneyCategory, JourneyStatus};

mod config;
mod env;
mod s3;
mod xml;

#[tokio::main]
async fn main() -> anyhow::Result<()> {
	let env_print_table = false; // cfg!(debug_assertions)
	let env = env::load(None, env_print_table).expect("Failed to load environment variables");
	let config = config::load(&env.config_file)?;

	let s3_client = s3::new_client(&env);

	// let today = Local::now().format("%Y%m%d").to_string();
	let today = "20260624".to_string(); // Hardcoded for testing
	let pattern = format!(r"{}{}\d{{6}}_(ref_v4|v8)\.xml\.gz$", env.s3_object_prefix, today);

	let object_keys = s3::list_keys(&s3_client, &env, &pattern).await?;

	let mut timetable = Vec::new();
	let mut reference = ReferenceData {
		locations: Vec::new(),
		operators: Vec::new(),
		delay_reasons: Vec::new(),
		cancellation_reasons: Vec::new(),
		via_rules: Vec::new(),
		cis_sources: Vec::new(),
	};

	for object_key in &object_keys {
		let reader = s3::stream_decompress(&s3_client, &env.s3_bucket, object_key).await?;
		let (journeys, ref_data) = xml::parse(reader).await?;

		timetable.extend(journeys);

		if !ref_data.locations.is_empty() {
			reference = ref_data;
		}
	}

	for entry in &config.locations {
		let tiploc = entry.tiploc.to_uppercase();
		if let Some(location) = reference.locations.iter_mut().find(|l| l.tiploc == tiploc) {
			if location.name.is_none() {
				location.name = Some(entry.name.clone());
			}
		} else {
			reference.locations.push(xml::Location {
				tiploc,
				name: Some(entry.name.clone()),
				crs: None,
				operator_code: None,
			});
		}
	}

	let location_names: HashMap<&str, &str> = reference
		.locations
		.iter()
		.filter_map(|location| location.name.as_deref().map(|name| (location.tiploc.as_str(), name)))
		.collect();

	let location_crs: HashMap<&str, &str> = reference
		.locations
		.iter()
		.filter_map(|location| location.crs.as_deref().map(|crs| (location.tiploc.as_str(), crs)))
		.collect();

	let operator_names: HashMap<&str, &str> =
		reference.operators.iter().map(|operator| (operator.code.as_str(), operator.name.as_str())).collect();

	let format_stop = |tiploc: &str, crs: Option<&str>, name: Option<&str>, time: &str| -> String {
		match (name, crs) {
			(Some(name), Some(crs)) => format!("{} ({}) @ {}", name, crs, time),
			(Some(name), None) => format!("{} ({}) @ {}", name, tiploc, time),
			_ => format!("{} @ {}", tiploc, time),
		}
	};

	let format_stop_with_kind = |stop: &xml::JourneyStop| -> String {
		let prefix = match stop.kind {
			JourneyStopKind::Origin => "O",
			JourneyStopKind::OperationalOrigin => "OO",
			JourneyStopKind::CallingPoint => "C",
			JourneyStopKind::OperationalIntermediate => "OC",
			JourneyStopKind::PassingPoint => "P",
			JourneyStopKind::Destination => "D",
			JourneyStopKind::OperationalDestination => "OD",
		};

		let name = location_names.get(stop.tiploc.as_str()).copied();
		let crs = location_crs.get(stop.tiploc.as_str()).copied();

		let time = if let Some(pass) = stop.passing_time.as_deref() {
			pass.to_string()
		} else {
			match (stop.working_arrival_time.as_deref(), stop.working_departure_time.as_deref()) {
				(Some(arrive), Some(depart)) if arrive != depart => format!("{} - {}", arrive, depart),
				(Some(arrive), Some(_)) => arrive.to_string(),
				(Some(arrive), None) => arrive.to_string(),
				(None, Some(depart)) => depart.to_string(),
				(None, None) => "N/A".to_string(),
			}
		};

		format!("{}: {}", prefix, format_stop(&stop.tiploc, crs, name, &time))
	};

	let tiploc_truncate: &[(&str, &str)] = &[];

	let format_stops = |stops: &[xml::JourneyStop]| -> Vec<String> {
		let mut lines = Vec::new();
		let mut skip_until: Option<&str> = None;
		let mut skipped = 0usize;

		for (i, stop) in stops.iter().enumerate() {
			let tiploc = stop.tiploc.as_str();

			if let Some(until_tiploc) = skip_until {
				if tiploc == until_tiploc {
					if skipped > 0 {
						lines.push(format!("... {} other irrelevant stop(s) ...", skipped));
						skipped = 0;
					}
					skip_until = None;
					lines.push(format_stop_with_kind(stop));
				} else {
					skipped += 1;
				}
				continue;
			}

			let remaining = &stops[i + 1..]; // only look ahead, not at already-rendered stops
			if let Some((_, end)) = tiploc_truncate
				.iter()
				.filter(|(from, to)| *from == tiploc || *to == tiploc)
				.map(|(from, to)| {
					if *from == tiploc {
						(*from, *to)
					} else {
						(*to, *from)
					}
				})
				.filter(|(_, end)| remaining.iter().any(|s| s.tiploc.as_str() == *end))
				.max_by_key(|(_, end)| remaining.iter().rposition(|s| s.tiploc.as_str() == *end).unwrap_or(0))
			{
				skip_until = Some(end);
				lines.push(format_stop_with_kind(stop));
				continue;
			}

			lines.push(format_stop_with_kind(stop));
		}

		if skipped > 0 {
			lines.push(format!("... {} other irrelevant stop(s)", skipped));
		}

		lines
	};

	let format_operator = |operator_code: &str| -> String {
		match operator_names.get(operator_code) {
			Some(name) => format!("{} ({})", name, operator_code),
			None => operator_code.to_string(),
		}
	};

	let mut table = Table::new();
	table.load_preset(ASCII_FULL_CONDENSED);
	table.set_header(["UID", "Date", "H.C", "T.O.C", "Category", "Status", "Flags", "Journey"]);

	let origin_sort_key = |journey: &xml::Journey| -> String {
		let departure = journey
			.stops
			.iter()
			.find(|stop| stop.kind == JourneyStopKind::OperationalOrigin)
			.or_else(|| journey.stops.iter().find(|stop| stop.kind == JourneyStopKind::Origin))
			.and_then(|stop| stop.working_departure_time.as_deref())
			.unwrap_or("00:00:00");

		format!("{} {}", journey.schedule_start_date, departure)
	};

	timetable.sort_by_key(origin_sort_key);

	let tiploc_filter = [];
	timetable.retain(|journey| journey.stops.iter().any(|stop| tiploc_filter.contains(&stop.tiploc.as_str())));

	for (i, journey) in timetable.iter().enumerate() {
		let row_color = if i % 2 == 0 {
			Color::DarkGreen
		} else {
			Color::DarkBlue
		};

		let stops_text = format_stops(&journey.stops)
			.into_iter()
			.map(|line| {
				/*
				if line.starts_with("...") {
					// Grey for skipped stops
					format!("\x1b[90m{line}\x1b[0m")
				} else {
					line
				}
				*/
				line
			})
			.collect::<Vec<_>>()
			.join("\n");

		table.add_row([
			Cell::new(journey.schedule_uid.as_str()).fg(row_color),
			Cell::new(journey.schedule_start_date.as_str()).fg(row_color),
			Cell::new(journey.headcode.as_str()).fg(row_color),
			Cell::new(format_operator(&journey.operator_code)).fg(row_color),
			Cell::new(journey.category.as_ref().map(JourneyCategory::as_str).unwrap_or("")).fg(row_color),
			Cell::new(journey.status.as_ref().map(JourneyStatus::as_str).unwrap_or("")).fg(row_color),
			Cell::new(format!(
				"{}{}{}{}{}",
				if journey.is_cancelled.unwrap_or(false) {
					"C"
				} else {
					""
				},
				if journey.is_deleted.unwrap_or(false) {
					"D"
				} else {
					""
				},
				if journey.is_passenger.unwrap_or(false) {
					"P"
				} else {
					""
				},
				if journey.is_charter.unwrap_or(false) {
					"H"
				} else {
					""
				},
				if journey.when_required.unwrap_or(false) {
					"R"
				} else {
					""
				},
			))
			.fg(row_color),
			Cell::new(stops_text).fg(row_color),
		]);
	}

	println!("{table}");

	let data: Vec<serde_json::Value> = timetable
		.iter()
		.map(|journey| {
			let stops: Vec<serde_json::Value> = journey
				.stops
				.iter()
				.map(|stop| {
					json!({
						"type": match stop.kind {
							JourneyStopKind::Origin => "ORIGIN",
							JourneyStopKind::CallingPoint => "CALL",
							JourneyStopKind::PassingPoint => "PASS",
							JourneyStopKind::Destination => "DESTINATION",
							JourneyStopKind::OperationalOrigin => "OPERATIONAL_ORIGIN",
							JourneyStopKind::OperationalIntermediate => "OPERATIONAL_INTERMEDIATE",
							JourneyStopKind::OperationalDestination => "OPERATIONAL_DESTINATION",
						},
						"location": {
							"name": location_names.get(stop.tiploc.as_str()),
							"crs": location_crs.get(stop.tiploc.as_str()),
							"tiploc": stop.tiploc,
							"platform": stop.platform,
						},
						"timetable": {
							"public": {
								"arrive": stop.public_arrival_time,
								"depart": stop.public_departure_time,
							},
							"working": {
								"arrive": stop.working_arrival_time,
								"depart": stop.working_departure_time,
							},
							"pass": stop.passing_time,
						},
						"cancel": stop.is_cancelled,
						"false_destination": stop.false_destination,
						"reroute_delay": stop.reroute_delay,
					})
				})
				.collect();

			json!({
				"rid": journey.darwin_id,
				"schedule": {
					"uid": journey.schedule_uid,
					"date": journey.schedule_start_date,
				},
				"headcode": journey.headcode,
				"operator": {
					"name": operator_names.get(journey.operator_code.as_str()),
					"code": journey.operator_code,
				},
				"category": {
					"code": journey.category.as_ref().map(JourneyCategory::code),
					"text": journey.category.as_ref().map(JourneyCategory::description),
				},
				"status": {
					"code": journey.status.as_ref().map(JourneyStatus::code),
					"text": journey.status.as_ref().map(JourneyStatus::description),
				},
				"flags": {
					"cancel": journey.is_cancelled,
					"delete": journey.is_deleted,
					"passenger": journey.is_passenger,
					"charter": journey.is_charter,
					"optional": journey.when_required,
				},
				"stops": stops,
			})
		})
		.collect();

	std::fs::write("data/output.json", serde_json::to_string_pretty(&data)?)?;

	Ok(())
}
