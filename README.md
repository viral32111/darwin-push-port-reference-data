# 🚆 Darwin Push Port Reference Data

[![CI](https://github.com/viral32111/darwin-push-port-reference-data/actions/workflows/ci.yml/badge.svg)](https://github.com/viral32111/darwin-push-port-reference-data/actions/workflows/ci.yml)
[![Analyse](https://github.com/viral32111/darwin-push-port-reference-data/actions/workflows/analyse.yml/badge.svg)](https://github.com/viral32111/darwin-push-port-reference-data/actions/workflows/analyse.yml)
![GitHub tag (with filter)](https://img.shields.io/github/v/tag/viral32111/darwin-push-port-reference-data?label=Latest)
![GitHub repository size](https://img.shields.io/github/repo-size/viral32111/darwin-push-port-reference-data?label=Size)
![GitHub release downloads](https://img.shields.io/github/downloads/viral32111/darwin-push-port-reference-data/total?label=Downloads)
![GitHub commit activity](https://img.shields.io/github/commit-activity/m/viral32111/darwin-push-port-reference-data?label=Commits)

This project is a [RESTful API](https://en.wikipedia.org/wiki/REST) for querying the [National Rail Enquiries](https://www.nationalrail.co.uk/) [Darwin Push Port timetable & reference data](https://wiki.openraildata.com/index.php?title=Darwin:Push_Port#Darwin_Live_Feed_Topic).

## 📥 Usage

Download the [latest release](https://github.com/viral32111/darwin-push-port-reference-data/releases/latest) binary for your platform. There are only pre-built binaries for 64-bit x86 Linux.

### 🐳 Docker

Alternatively, use the [Docker image](https://github.com/viral32111/darwin-push-port-reference-data/packages) to run the service in a container.

### 🛰️ API Routes

The RESTful API serves the routes below.

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/status` | Returns details about the service. |
| `POST` | `/sync` | Synchronises the Redis database with the latest timetable & reference data from the [National Rail Darwin Push Port data](https://opendata.nationalrail.co.uk/feeds). |
| `GET` | `/locations` | Returns an array of all locations. |
| `GET` | `/locations/:code` | Returns details about a location. The path parameter must be a [TIPLOC](http://www.railwaycodes.org.uk/crs/crs0.shtm#tiploc) or [CRS](http://www.railwaycodes.org.uk/crs/crs0.shtm#crs) code. |
| `GET` | `/journeys` | Returns an array of all journeys today. |
| `GET` | `/journeys/:id` | Returns details about a journey. The path parameter must be an [RID](https://wiki.openraildata.com/index.php?title=RID) or UID. |
| `GET` | `/operators` | Returns an array of [Train Operating Companies (ToC)](https://wiki.openraildata.com/index.php/TOC_Codes). |
| `GET` | `/operators/:reference` | Returns details about a train operating company. The path parameter must be a [ToC reference](https://wiki.openraildata.com/index.php/TOC_Codes). |
| `GET` | `/reasons` | Returns an array of late running & cancellation reasons. |
| `GET` | `/reasons/:code` | Returns details about a late running or cancellation reason. The path parameter must be a reason code. |


### ⚙️ Environment Variables

| Name | Description | Default |
|------|-------------|---------|
| `DPPRD_LISTEN_ADDRESS` | The IP address to listen on for incoming HTTP requests. | `127.0.0.1` |
| `DPPRD_LISTEN_PORT` | The TCP port number to listen on for incoming HTTP requests. | `3000` |
| `DPPRD_S3_REGION` | The name of the AWS S3 region where the [National Rail Darwin Push Port data](https://opendata.nationalrail.co.uk/feeds) is stored. | `eu-west-1` |
| `DPPRD_S3_BUCKET` | The name of the AWS S3 bucket where the [National Rail Darwin Push Port data](https://opendata.nationalrail.co.uk/feeds) is stored. | `darwin.xmltimetable` |
| `DPPRD_S3_ACCESS_KEY` | The access key for authenticating to the AWS S3 bucket where the [National Rail Darwin Push Port data](https://opendata.nationalrail.co.uk/feeds) is stored. | *Required.* |
| `DPPRD_S3_SECRET_KEY` | The secret key for authenticating to the AWS S3 bucket where the [National Rail Darwin Push Port data](https://opendata.nationalrail.co.uk/feeds) is stored. | *Required.* |
| `DPPRD_S3_PREFIX` | The object prefix (directory name) in the AWS S3 bucket where the [National Rail Darwin Push Port data](https://opendata.nationalrail.co.uk/feeds) is stored. | `PPTimetable` |

## ⚖️ License

Copyright (C) 2024 [viral32111](https://viral32111.com).

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.

This program is distributed in the hope that it will be useful,
but WITHOUT ANY WARRANTY; without even the implied warranty of
MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
GNU Affero General Public License for more details.

You should have received a copy of the GNU Affero General Public License
along with this program. If not, see https://www.gnu.org/licenses.
