use axum::response::Json;
use serde_json::{json, Value};

pub async fn get_index() -> Json<Value> {
	let response = json!({
		"status": 0,
		"data": {
			"message": "Hello World!"
		}
	});

	Json(response)
}
