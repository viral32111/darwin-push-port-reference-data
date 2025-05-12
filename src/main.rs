use axum::{routing::get, Router};
use env::load_configuration;
use std::process::exit;
use tokio::net::TcpListener;

pub mod env;

#[tokio::main]
async fn main() {
	let configuration = match load_configuration(None) {
		Ok(config) => config,
		Err(err) => {
			eprintln!("Unable to load configuration! ({})", err);
			exit(1);
		}
	};

	let http_app = Router::new().route("/", get(|| async { "Hello, World!" }));

	let http_listen_address = format!(
		"{}:{}",
		configuration.http_listen_ip_address, configuration.http_listen_port_number
	);
	let http_listener = TcpListener::bind(http_listen_address).await.unwrap();

	axum::serve(http_listener, http_app).await.unwrap();
}
