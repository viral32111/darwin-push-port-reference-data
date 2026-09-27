use chrono::Local;
use xml::ReferenceData;

mod config;
mod env;
mod s3;
mod xml;

#[tokio::main]
async fn main() -> anyhow::Result<()> {
	let env = env::load(None, cfg!(debug_assertions)).expect("Failed to load environment variables");
	let config = config::load(&env.config_file)?;

	let s3_client = s3::new_client(&env);

	let today = Local::now().format("%Y%m%d").to_string();
	let pattern = format!(r"{}{}\d{{6}}_(ref_v4|v8)\.xml\.gz$", env.s3_object_prefix, today);

	let object_keys = s3::list_keys(&s3_client, &env, &pattern).await?;

	let mut timetable = Vec::new();
	let mut state = ReferenceData {
		locations: Vec::new(),
		operators: Vec::new(),
		delay_reasons: Vec::new(),
		cancellation_reasons: Vec::new(),
		via_rules: Vec::new(),
		cis_sources: Vec::new(),
	};

	for object_key in &object_keys {
		let reader = s3::stream_decompress(&s3_client, &env.s3_bucket, object_key).await?;
		let (journeys, reference) = xml::parse(reader).await?;

		timetable.extend(journeys);

		if !reference.locations.is_empty() {
			state = reference;
		}
	}

	for entry in &config.locations {
		let tiploc = entry.tiploc.to_uppercase();
		if let Some(location) = state.locations.iter_mut().find(|l| l.tiploc == tiploc) {
			if location.name.is_none() {
				location.name = Some(entry.name.clone());
			}
		} else {
			state.locations.push(xml::Location {
				tiploc,
				name: Some(entry.name.clone()),
				crs: None,
				operator_code: None,
			});
		}
	}

	Ok(())
}
