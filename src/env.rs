use std::{collections::HashMap, env, error::Error, path::Path};

use env_file_reader::read_file;

#[derive(Clone)]
pub struct AppState {
	// HTTP server configuration
	pub http_listen_ip_address: String,
	pub http_listen_port_number: u16,

	// AWS S3 client configuration
	pub aws_s3_region_name: String,
	pub aws_s3_bucket_name: String,
	pub aws_s3_access_key: String,
	pub aws_s3_secret_key: String,
	pub aws_s3_object_prefix: String,

	// Downloads configuration
	pub downloads_directory: String,
	pub downloads_expiry: u64, // Seconds
}

impl Default for AppState {
	fn default() -> Self {
		Self {
			// HTTP server configuration
			http_listen_ip_address: "127.0.0.1".to_string(),
			http_listen_port_number: 3000,

			// AWS S3 client configuration
			aws_s3_region_name: "eu-west-1".to_string(),
			aws_s3_bucket_name: "darwin.xmltimetable".to_string(),
			aws_s3_access_key: String::new(), // Required
			aws_s3_secret_key: String::new(), // Required
			aws_s3_object_prefix: "PPTimetable".to_string(),

			// Downloads configuration
			downloads_directory: "/var/cache/dpprd".to_string(),
			downloads_expiry: 86400, // 1 day
		}
	}
}
pub fn load_configuration(
	environment_variables_file_path: Option<&str>,
) -> Result<AppState, Box<dyn Error>> {
	let mut configuration = AppState::default(); // Start with defaults
	let mut environment_variables = HashMap::new(); // Empty by default

	// Add any system environment variables
	for (name, value) in env::vars() {
		environment_variables.insert(name.to_uppercase(), value.trim().to_string());
	}

	// Try to read the environment variables file
	let environment_variables_file_path_or_default =
		environment_variables_file_path.unwrap_or(".env");
	if Path::new(environment_variables_file_path_or_default).exists() {
		let environment_variables_from_file =
			read_file(environment_variables_file_path_or_default)?;

		// Override the default variables with any variables from the file
		for (name, value) in environment_variables_from_file {
			environment_variables.insert(name.to_uppercase(), value.trim().to_string());
		}
	}

	// Populate the configuration with any environment variables
	if let Some(http_listen_ip_address) = environment_variables.get("DPPRD_LISTEN_ADDRESS") {
		configuration.http_listen_ip_address = http_listen_ip_address.to_string();
	}
	if let Some(_http_listen_port_number) = environment_variables.get("DPPRD_LISTEN_PORT") {
		if let Ok(http_listen_port_number) = _http_listen_port_number.parse::<u16>() {
			configuration.http_listen_port_number = http_listen_port_number;
		}
	}

	if let Some(aws_s3_region_name) = environment_variables.get("DPPRD_S3_REGION") {
		configuration.aws_s3_region_name = aws_s3_region_name.to_string();
	}
	if let Some(aws_s3_bucket_name) = environment_variables.get("DPPRD_S3_BUCKET") {
		configuration.aws_s3_bucket_name = aws_s3_bucket_name.to_string();
	}

	configuration.aws_s3_access_key = environment_variables
		.get("DPPRD_S3_ACCESS_KEY")
		.map_or(String::new(), |value| value.to_string());
	if configuration.aws_s3_access_key.is_empty() {
		return Err("Missing required environment variable 'DPPRD_S3_ACCESS_KEY'!".into());
	}

	configuration.aws_s3_secret_key = environment_variables
		.get("DPPRD_S3_SECRET_KEY")
		.map_or(String::new(), |v| v.to_string());
	if configuration.aws_s3_secret_key.is_empty() {
		return Err("Missing required environment variable 'DPPRD_S3_SECRET_KEY'!".into());
	}

	if let Some(aws_s3_object_prefix) = environment_variables.get("DPPRD_S3_OBJECT_PREFIX") {
		configuration.aws_s3_object_prefix = aws_s3_object_prefix.to_string();
	}

	if let Some(downloads_directory) = environment_variables.get("DPPRD_DOWNLOADS_DIRECTORY") {
		configuration.downloads_directory = downloads_directory.to_string();
	}

	if let Some(_downloads_expiry) = environment_variables.get("DPPRD_DOWNLOADS_EXPIRY") {
		if let Ok(downloads_expiry) = _downloads_expiry.parse::<u64>() {
			configuration.downloads_expiry = downloads_expiry;
		}
	}

	Ok(configuration)
}
