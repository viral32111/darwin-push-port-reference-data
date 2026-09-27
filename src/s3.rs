use anyhow::Result;
use async_compression::tokio::bufread::GzipDecoder;
use aws_config::{BehaviorVersion, SdkConfig};
use aws_credential_types::Credentials;
use aws_sdk_s3::{
	Client,
	config::{Region, SharedCredentialsProvider},
};
use regex::Regex;
use tokio::io::{AsyncBufRead, BufReader};

use crate::env::Env;

pub fn new_client(env: &Env) -> Client {
	let region = Region::new(env.s3_region.clone());
	let credentials = Credentials::from_keys(&env.s3_access_key, &env.s3_secret_key, None);

	let sdk_config = SdkConfig::builder()
		.behavior_version(BehaviorVersion::latest())
		.region(region)
		.credentials_provider(SharedCredentialsProvider::new(credentials))
		.build();

	Client::new(&sdk_config)
}

pub async fn list_keys(client: &Client, env: &Env, pattern: &str) -> Result<Vec<String>> {
	let regex = Regex::new(pattern)?;

	let response = client.list_objects_v2().bucket(&env.s3_bucket).prefix(&env.s3_object_prefix).send().await?;

	let keys = response
		.contents()
		.iter()
		.filter_map(|object| object.key())
		.filter(|key| regex.is_match(key))
		.map(str::to_owned)
		.collect();

	Ok(keys)
}

pub async fn stream_decompress(client: &Client, bucket: &str, key: &str) -> Result<impl AsyncBufRead + Unpin> {
	let response = client.get_object().bucket(bucket).key(key).send().await?;

	let reader = BufReader::new(response.body.into_async_read());

	Ok(BufReader::new(GzipDecoder::new(reader)))
}
