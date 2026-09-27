use anyhow::{Context, Result};
use serde::Deserialize;
use std::{fs, path::Path};

#[derive(Debug, Default, Deserialize)]
pub struct Config {
	#[serde(default)]
	pub locations: Vec<LocationOverride>,
}

#[derive(Debug, Deserialize)]
pub struct LocationOverride {
	pub tiploc: String,
	pub name: String,
}

pub fn load(path: &str) -> Result<Config> {
	if !Path::new(path).exists() {
		return Ok(Config::default());
	}

	let contents = fs::read_to_string(path).with_context(|| format!("Failed to read config file: {path}"))?;

	toml::from_str(&contents).with_context(|| format!("Failed to parse config file: {path}"))
}
