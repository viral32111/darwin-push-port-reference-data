use std::{fs, path::Path};

use crate::env::MyConfiguration;
use axum::{extract::State, response::Json};
use chrono::Local;
use regex::Regex;
use s3::{creds::Credentials, Bucket};
use serde_json::{json, Value};

pub async fn post_sync(State(configuration): State<MyConfiguration>) -> Json<Value> {
	// 1. Create an S3 client using the environment variables
	let bucket = match Bucket::new(
		&configuration.s3_bucket_name,
		configuration.s3_region_name.parse().unwrap(),
		Credentials::new(
			Some(&configuration.s3_access_key),
			Some(&configuration.s3_secret_key),
			None,
			None,
			None,
		)
		.unwrap(),
	) {
		Ok(bucket) => bucket.with_path_style(),
		Err(error) => {
			return Json(json!({
				"status": 1,
				"data": {
					"reason": "Error while initialising S3 bucket.",
					"error": error.to_string()
				}
			}));
		}
	};

	// 2. List all objects from the S3 bucket
	let objects = match bucket
		.list(
			format!("{}", configuration.s3_object_prefix),
			Some("/".to_string()),
		)
		.await
	{
		Ok(objects) => objects.first().unwrap().contents.clone(),
		Err(error) => {
			return Json(json!({
				"status": 1,
				"data": {
					"reason": "Error while listing objects in S3 bucket.",
					"error": error.to_string()
				}
			}));
		}
	};
	if objects.is_empty() {
		return Json(json!({
			"status": 1,
			"data": {
				"reason": "No objects found in S3 bucket."
			}
		}));
	}

	// 3. Determine which objects to download
	let download_all_objects = true; // Debugging
	let relevant_objects: Vec<_>;
	if download_all_objects {
		relevant_objects = objects.iter().collect::<Vec<_>>();
	} else {
		let today = Local::now().format("%Y%m%d").to_string();
		let pattern = Regex::new(&format!(
			r"^PPTimetable/{}\d{{6}}_(ref_v4|v8)\.xml\.gz$",
			today
		))
		.unwrap();

		relevant_objects = objects
			.iter()
			.filter(|object| pattern.is_match(&object.key))
			.collect::<Vec<_>>();
	}

	if relevant_objects.is_empty() {
		return Json(json!({
			"status": 1,
			"data": {
				"reason": "No relevant objects found in S3 bucket."
			}
		}));
	}

	// Create cache directory if it doesn't exist
	if !Path::new(&configuration.downloads_directory).exists() {
		if let Err(error) = fs::create_dir_all(&configuration.downloads_directory) {
			return Json(json!({
				"status": 1,
				"data": {
					"reason": "Error while creating cache directory.",
					"error": error.to_string()
				}
			}));
		}
	}

	// 4. Download the objects into the cache directory
	for relevant_object in relevant_objects {
		let object_key = &relevant_object.key;
		let object_name = object_key.split('/').last().unwrap();
		let object_path = format!("{}/{}", configuration.downloads_directory, object_name);

		println!("Downloading {} to {}", object_key, object_path);
		match bucket.get_object(object_key).await {
			Ok(response) => {
				// Write the data to the file
				match fs::write(&object_path, response.bytes()) {
					Ok(_) => println!("Downloaded {} to {}", object_key, object_path),
					Err(error) => {
						return Json(json!({
							"status": 1,
							"data": {
								"reason": "Error while writing S3 object to file.",
								"error": error.to_string()
							}
						}));
					}
				}
			}
			Err(error) => {
				return Json(json!({
					"status": 1,
					"data": {
						"reason": "Error while downloading S3 object.",
						"error": error.to_string()
					}
				}));
			}
		}
	}

	Json(json!({}))
}
