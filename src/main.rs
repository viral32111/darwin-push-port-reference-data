use axum::{
	routing::{get, post},
	Router,
};
use env::load_configuration;
use routes::{index::get_index, sync::post_sync};
use std::process::exit;
use tokio::net::TcpListener;

pub mod env;
pub mod routes;

#[tokio::main]
async fn main() {
	let configuration = match load_configuration(None) {
		Ok(config) => config,
		Err(err) => {
			eprintln!("Unable to load configuration! ({})", err);
			exit(1);
		}
	};

	let http_app = Router::new()
		.route("/", get(get_index))
		.route("/sync", post(post_sync))
		.with_state(configuration.clone());

	let http_listen_address = format!(
		"{}:{}",
		configuration.http_listen_ip_address, configuration.http_listen_port_number
	);
	let http_listener = TcpListener::bind(http_listen_address).await.unwrap();
	println!(
		"Listening for HTTP requests on '{}'...",
		http_listener.local_addr().unwrap()
	);

	axum::serve(http_listener, http_app).await.unwrap();
}
