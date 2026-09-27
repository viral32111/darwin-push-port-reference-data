use serde::Deserialize;

#[derive(Clone, Debug, Deserialize)]
pub struct Env {
	#[serde(default = "defaults::http_listen_address")]
	pub http_listen_address: String,

	#[serde(default = "defaults::http_listen_port")]
	pub http_listen_port: u16,

	#[serde(default = "defaults::s3_region")]
	pub s3_region: String,

	#[serde(default = "defaults::s3_bucket")]
	pub s3_bucket: String,

	// Required
	pub s3_access_key: String,
	pub s3_secret_key: String,

	#[serde(default = "defaults::s3_object_prefix")]
	pub s3_object_prefix: String,

	#[serde(default = "defaults::downloads_directory")]
	pub downloads_directory: String,

	#[serde(default = "defaults::downloads_expiry")]
	pub downloads_expiry: u64,

	#[serde(default = "defaults::config_file")]
	pub config_file: String,
}

mod defaults {
	pub fn http_listen_address() -> String {
		"127.0.0.1".into()
	}

	pub fn http_listen_port() -> u16 {
		3000
	}

	pub fn s3_region() -> String {
		"eu-west-1".into()
	}

	pub fn s3_bucket() -> String {
		"darwin.xmltimetable".into()
	}

	pub fn s3_object_prefix() -> String {
		"PPTimetable/".into()
	}

	pub fn downloads_directory() -> String {
		"/var/cache/dpprd".into()
	}

	pub fn downloads_expiry() -> u64 {
		86400
	}

	pub fn config_file() -> String {
		"/etc/dpprd.toml".into()
	}
}

pub fn load(dotenv_path: Option<&str>, verbose: bool) -> Result<Env, Box<dyn std::error::Error>> {
	let path = dotenv_path.unwrap_or(".env");

	match dotenvy::from_filename(path) {
		Ok(_) => {}

		Err(dotenvy::Error::Io(err)) if err.kind() == std::io::ErrorKind::NotFound => {} // Ignore if .env file is not found (not local dev)
		Err(err) => return Err(err.into()),
	}

	let prefix = "DPPRD_";
	let config = envy::prefixed(prefix).from_env::<Env>()?;

	if verbose {
		print_table(&config, prefix);
	}

	Ok(config)
}

fn print_table(config: &Env, prefix: &str) {
	let mut table = comfy_table::Table::new();
	table.load_preset(comfy_table::presets::ASCII_FULL_CONDENSED);
	table.set_header(["Name", "Value"]);

	let rows: &[(&str, String)] = &[
		("HTTP_LISTEN_ADDRESS", config.http_listen_address.clone()),
		("HTTP_LISTEN_PORT", config.http_listen_port.to_string()),
		("S3_REGION", config.s3_region.clone()),
		("S3_BUCKET", config.s3_bucket.clone()),
		(
			"S3_ACCESS_KEY",
			if config.s3_access_key.is_empty() { String::new() } else { "*".repeat(fastrand::usize(16..32)) },
		),
		(
			"S3_SECRET_KEY",
			if config.s3_secret_key.is_empty() { String::new() } else { "*".repeat(fastrand::usize(16..32)) },
		),
		("S3_OBJECT_PREFIX", config.s3_object_prefix.clone()),
		("DOWNLOADS_DIRECTORY", config.downloads_directory.clone()),
		("DOWNLOADS_EXPIRY", config.downloads_expiry.to_string()),
		("CONFIG_FILE", config.config_file.clone()),
	];

	for (key, value) in rows {
		table.add_row([format!("{}{}", prefix, key), value.clone()]);
	}

	println!("{table}");
}
