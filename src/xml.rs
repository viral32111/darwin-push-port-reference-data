use anyhow::Result;
use quick_xml::{
	Reader, XmlVersion,
	events::{Event, attributes::Attribute},
};
use std::convert::TryFrom;
use tokio::io::AsyncBufRead;

#[derive(Debug)]
pub struct Journey {
	pub darwin_id: String, // e.g., 202606228734780

	pub schedule_uid: String,        // e.g., W34780
	pub schedule_start_date: String, // YYYY-MM-DD, e.g., 2026-06-22

	pub headcode: String,      // 4 characters, e.g., 1C70
	pub operator_code: String, // 2 characters, not to be confused with 4 character CIS codes

	pub category: Option<JourneyCategory>, // 2 characters (optional, missing means regular passenger service)
	pub status: Option<JourneyStatus>,     // 1 character (optional, missing means normal service)

	pub is_cancelled: Option<bool>,
	pub is_passenger: Option<bool>,
	pub is_charter: Option<bool>,
	pub is_deleted: Option<bool>,
	pub when_required: Option<bool>,

	pub stops: Vec<JourneyStop>,
}

#[derive(Debug)]
pub struct JourneyStop {
	#[allow(dead_code)]
	pub kind: JourneyStopKind,

	pub tiploc: String,
	pub platform: Option<String>,

	pub flags: Option<String>,          // 6-12 characters
	pub original_flags: Option<String>, // 6-12 characters (optional, only when flags have changed)

	pub public_arrival_time: Option<String>,   // HH:MM
	pub public_departure_time: Option<String>, // HH:MM

	pub working_arrival_time: Option<String>,   // HH:MM / HH:MM:SS
	pub working_departure_time: Option<String>, // HH:MM / HH:MM:SS

	pub passing_time: Option<String>, // HH:MM / HH:MM:SS

	pub is_cancelled: Option<bool>,        // Only present when 'true'
	pub false_destination: Option<String>, // TIPLOC
	pub reroute_delay: Option<i32>,        // Minutes, only present when on diversion route
}

#[derive(Debug, PartialEq)]
pub enum JourneyCategory {
	// Ordinary Passenger
	OrdinaryPassenger,             // OO
	UnadvertisedOrdinaryPassenger, // OU
	LondonUnderground,             // OL
	Staff,                         // OS
	Mixed,                         // OW

	// Express Passenger
	ExpressPassenger,             // XX
	UnadvertisedExpressPassenger, // XU
	International,                // XI
	ChannelTunnel,                // XC
	SleeperInternational,         // XD
	SleeperDomestic,              // XZ
	Motorail,                     // XR

	// Non-trains
	Bus,    // BR
	BusWTT, // BS
	Ship,   // SS

	// Empty Coaching Stock (ECS)
	EmptyCoachingStock,      // EE
	EmptyCoachingStockMetro, // EL
	EmptyCoachingStockStaff, // ES

	// Parcels & Postal
	Postal,     // JJ
	Parcels,    // PP
	PostOffice, // PM
	EmptyNPCCS, // PV

	// Departmental
	Departmental,                     // DD
	CivilEngineer,                    // DH
	MechanicalElectricalEngineer,     // DI
	SignalTelecommunicationsEngineer, // DY
	Stores,                           // DQ
	Test,                             // DT

	// Light Locomotives
	LightLocomotive,        // ZZ
	LocomotiveWithBrakeVan, // ZB

	// Railfreight Distribution
	RFDAutomotiveComponents,  // J2
	RFDAutomotiveVehicles,    // H2
	RFDEdibleProducts,        // J3
	RFDIndustrialMinerals,    // J4
	RFDChemicals,             // J5
	RFDBuildingMaterials,     // J6
	RFDGeneralMerchandise,    // J8
	RFDEuropean,              // H8
	RFDFreightlinerContracts, // J9
	RFDFreightlinerOther,     // H9

	// Trainload Freight
	CoalDistributive,        // A0
	CoalElectricity,         // E0
	CoalNuclear,             // B0
	Metals,                  // B1
	Aggregates,              // B4
	DomesticIndustrialWaste, // B5
	BuildingMaterials,       // B6
	PetroleumProducts,       // B7

	// Railfreight Distribution (Channel Tunnel)
	RFDChannelTunnelMixed,            // H0
	RFDChannelTunnelIntermodal,       // H1
	RFDChannelTunnelAutomotive,       // H3
	RFDChannelTunnelContractServices, // H4
	RFDChannelTunnelHaulmark,         // H5
	RFDChannelTunnelJointVenture,     // H6
}

impl TryFrom<&str> for JourneyCategory {
	type Error = anyhow::Error;

	fn try_from(value: &str) -> Result<Self> {
		match value {
			// Ordinary Passenger
			"OO" => Ok(Self::OrdinaryPassenger),
			"OU" => Ok(Self::UnadvertisedOrdinaryPassenger),
			"OL" => Ok(Self::LondonUnderground),
			"OS" => Ok(Self::Staff),
			"OW" => Ok(Self::Mixed),

			// Express Passenger
			"XX" => Ok(Self::ExpressPassenger),
			"XU" => Ok(Self::UnadvertisedExpressPassenger),
			"XI" => Ok(Self::International),
			"XC" => Ok(Self::ChannelTunnel),
			"XD" => Ok(Self::SleeperInternational),
			"XZ" => Ok(Self::SleeperDomestic),
			"XR" => Ok(Self::Motorail),

			// Non-trains
			"BR" => Ok(Self::Bus),
			"BS" => Ok(Self::BusWTT),
			"SS" => Ok(Self::Ship),

			// Empty Coaching Stock
			"EE" => Ok(Self::EmptyCoachingStock),
			"EL" => Ok(Self::EmptyCoachingStockMetro),
			"ES" => Ok(Self::EmptyCoachingStockStaff),

			// Parcels & Postal
			"JJ" => Ok(Self::Postal),
			"PP" => Ok(Self::Parcels),
			"PM" => Ok(Self::PostOffice),
			"PV" => Ok(Self::EmptyNPCCS),

			// Departmental
			"DD" => Ok(Self::Departmental),
			"DH" => Ok(Self::CivilEngineer),
			"DI" => Ok(Self::MechanicalElectricalEngineer),
			"DY" => Ok(Self::SignalTelecommunicationsEngineer),
			"DQ" => Ok(Self::Stores),
			"DT" => Ok(Self::Test),

			// Light Locomotives
			"ZZ" => Ok(Self::LightLocomotive),
			"ZB" => Ok(Self::LocomotiveWithBrakeVan),

			// Railfreight Distribution
			"J2" => Ok(Self::RFDAutomotiveComponents),
			"H2" => Ok(Self::RFDAutomotiveVehicles),
			"J3" => Ok(Self::RFDEdibleProducts),
			"J4" => Ok(Self::RFDIndustrialMinerals),
			"J5" => Ok(Self::RFDChemicals),
			"J6" => Ok(Self::RFDBuildingMaterials),
			"J8" => Ok(Self::RFDGeneralMerchandise),
			"H8" => Ok(Self::RFDEuropean),
			"J9" => Ok(Self::RFDFreightlinerContracts),
			"H9" => Ok(Self::RFDFreightlinerOther),

			// Trainload Freight
			"A0" => Ok(Self::CoalDistributive),
			"E0" => Ok(Self::CoalElectricity),
			"B0" => Ok(Self::CoalNuclear),
			"B1" => Ok(Self::Metals),
			"B4" => Ok(Self::Aggregates),
			"B5" => Ok(Self::DomesticIndustrialWaste),
			"B6" => Ok(Self::BuildingMaterials),
			"B7" => Ok(Self::PetroleumProducts),

			// Railfreight Distribution (Channel Tunnel)
			"H0" => Ok(Self::RFDChannelTunnelMixed),
			"H1" => Ok(Self::RFDChannelTunnelIntermodal),
			"H3" => Ok(Self::RFDChannelTunnelAutomotive),
			"H4" => Ok(Self::RFDChannelTunnelContractServices),
			"H5" => Ok(Self::RFDChannelTunnelHaulmark),
			"H6" => Ok(Self::RFDChannelTunnelJointVenture),

			_ => Err(anyhow::anyhow!("Unknown journey category: '{}'", value)),
		}
	}
}

impl JourneyCategory {
	pub fn code(&self) -> &'static str {
		match self {
			// Ordinary Passenger
			Self::OrdinaryPassenger => "OO",
			Self::UnadvertisedOrdinaryPassenger => "OU",
			Self::LondonUnderground => "OL",
			Self::Staff => "OS",
			Self::Mixed => "OW",

			// Express Passenger
			Self::ExpressPassenger => "XX",
			Self::UnadvertisedExpressPassenger => "XU",
			Self::International => "XI",
			Self::ChannelTunnel => "XC",
			Self::SleeperInternational => "XD",
			Self::SleeperDomestic => "XZ",
			Self::Motorail => "XR",

			// Non-trains
			Self::Bus => "BR",
			Self::BusWTT => "BS",
			Self::Ship => "SS",

			// Empty Coaching Stock
			Self::EmptyCoachingStock => "EE",
			Self::EmptyCoachingStockMetro => "EL",
			Self::EmptyCoachingStockStaff => "ES",

			// Parcels & Postal
			Self::Postal => "JJ",
			Self::Parcels => "PP",
			Self::PostOffice => "PM",
			Self::EmptyNPCCS => "PV",

			// Departmental
			Self::Departmental => "DD",
			Self::CivilEngineer => "DH",
			Self::MechanicalElectricalEngineer => "DI",
			Self::SignalTelecommunicationsEngineer => "DY",
			Self::Stores => "DQ",
			Self::Test => "DT",

			// Light Locomotives
			Self::LightLocomotive => "ZZ",
			Self::LocomotiveWithBrakeVan => "ZB",

			// Railfreight Distribution
			Self::RFDAutomotiveComponents => "J2",
			Self::RFDAutomotiveVehicles => "H2",
			Self::RFDEdibleProducts => "J3",
			Self::RFDIndustrialMinerals => "J4",
			Self::RFDChemicals => "J5",
			Self::RFDBuildingMaterials => "J6",
			Self::RFDGeneralMerchandise => "J8",
			Self::RFDEuropean => "H8",
			Self::RFDFreightlinerContracts => "J9",
			Self::RFDFreightlinerOther => "H9",

			// Trainload Freight
			Self::CoalDistributive => "A0",
			Self::CoalElectricity => "E0",
			Self::CoalNuclear => "B0",
			Self::Metals => "B1",
			Self::Aggregates => "B4",
			Self::DomesticIndustrialWaste => "B5",
			Self::BuildingMaterials => "B6",
			Self::PetroleumProducts => "B7",

			// Railfreight Distribution (Channel Tunnel)
			Self::RFDChannelTunnelMixed => "H0",
			Self::RFDChannelTunnelIntermodal => "H1",
			Self::RFDChannelTunnelAutomotive => "H3",
			Self::RFDChannelTunnelContractServices => "H4",
			Self::RFDChannelTunnelHaulmark => "H5",
			Self::RFDChannelTunnelJointVenture => "H6",
		}
	}

	pub fn description(&self) -> Option<&'static str> {
		match self {
			// Ordinary Passenger
			Self::OrdinaryPassenger => Some("Passenger"),
			Self::UnadvertisedOrdinaryPassenger => Some("Unadvertised Passenger"),
			Self::LondonUnderground => Some("London Underground"),
			Self::Staff => Some("Staff"),

			// Express Passenger
			Self::ExpressPassenger => Some("Express Passenger"),
			Self::UnadvertisedExpressPassenger => Some("Unadvertised Express Passenger"),
			Self::International => Some("International"),
			Self::ChannelTunnel => Some("Channel Tunnel"),
			Self::SleeperInternational => Some("Sleeper (International)"),
			Self::SleeperDomestic => Some("Sleeper (Domestic)"),

			// Non-trains
			Self::Bus => Some("Bus"),
			Self::Ship => Some("Boat"),

			// Empty Coaching Stock
			Self::EmptyCoachingStock => Some("Empty Coaching Stock"),
			Self::EmptyCoachingStockStaff => Some("Empty Coaching Stock (Staff)"),

			// Light Locomotives
			Self::LightLocomotive => Some("Locomotive"),

			_ => None,
		}
	}

	pub fn as_str(&self) -> &'static str {
		self.description().unwrap_or_else(|| self.code())
	}
}

#[derive(Debug, PartialEq)]
pub enum JourneyStatus {
	// Permanent
	Bus,              // B
	Freight,          // F
	PassengerParcels, // P
	Ship,             // S
	Trip,             // T

	// Short Term Planning (STP)
	STPPassengerParcels, // 1
	STPFreight,          // 2
	STPTrip,             // 3
	STPShip,             // 4
	STPBus,              // 5
}

impl TryFrom<&str> for JourneyStatus {
	type Error = anyhow::Error;

	fn try_from(value: &str) -> Result<Self> {
		match value {
			"B" => Ok(Self::Bus),
			"F" => Ok(Self::Freight),
			"P" => Ok(Self::PassengerParcels),
			"S" => Ok(Self::Ship),
			"T" => Ok(Self::Trip),
			"1" => Ok(Self::STPPassengerParcels),
			"2" => Ok(Self::STPFreight),
			"3" => Ok(Self::STPTrip),
			"4" => Ok(Self::STPShip),
			"5" => Ok(Self::STPBus),
			_ => Err(anyhow::anyhow!("Unknown journey status: '{}'", value)),
		}
	}
}

impl JourneyStatus {
	pub fn code(&self) -> &'static str {
		match self {
			Self::Bus => "B",
			Self::Freight => "F",
			Self::PassengerParcels => "P",
			Self::Ship => "S",
			Self::Trip => "T",
			Self::STPPassengerParcels => "1",
			Self::STPFreight => "2",
			Self::STPTrip => "3",
			Self::STPShip => "4",
			Self::STPBus => "5",
		}
	}

	pub fn description(&self) -> Option<&'static str> {
		match self {
			Self::Bus => Some("Bus"),
			Self::Freight => Some("Freight"),
			Self::PassengerParcels => Some("Passenger & Parcels"),
			Self::Ship => Some("Ship"),
			Self::Trip => Some("Trip"),
			Self::STPPassengerParcels => Some("STP Passenger & Parcels"),
			Self::STPFreight => Some("STP Freight"),
			Self::STPTrip => Some("STP Trip"),
			Self::STPShip => Some("STP Ship"),
			Self::STPBus => Some("STP Bus"),
		}
	}

	pub fn as_str(&self) -> &'static str {
		self.description().unwrap_or_else(|| self.code())
	}
}

#[derive(Debug, PartialEq)]
pub enum JourneyStopKind {
	Origin,
	CallingPoint,
	PassingPoint,
	Destination,

	OperationalOrigin,
	OperationalIntermediate,
	OperationalDestination,
}

#[derive(Debug)]
pub struct Location {
	pub name: Option<String>, // Human-friendly name, usually only present for passenger stations
	pub operator_code: Option<String>, // 2 characters, not to be confused with 4 character CIS codes
	pub tiploc: String,       // 4-7 characters, for all stations, depots, sidings, and other locations
	pub crs: Option<String>,  // 3 characters, usually only for passenger stations
}

#[derive(Debug)]
pub struct Operator {
	pub name: String, // Human-friendly name
	pub code: String, // 2 characters, not to be confused with 4 character CIS codes
	pub url: String,  // National Rail TOC map URL
}

#[derive(Debug)]
pub struct Reason {
	pub code: String,        // Number, 100 to 999
	pub description: String, // Human-friendly description
}

#[derive(Debug, PartialEq)]
enum ReasonContext {
	None,

	Delay,
	Cancellation,
}

#[derive(Debug)]
pub struct ViaRule {
	pub at: String,                    // CRS
	pub destination: String,           // TIPLOC
	pub location: String,              // TIPLOC
	pub location_also: Option<String>, // TIPLOC
	pub description: String,
}

#[derive(Debug)]
pub struct CISSource {
	pub name: String, // Human-friendly name, not always the same as the TOC name
	pub code: String, // 4 characters, not to be confused with 2 character TOC codes
}

#[derive(Debug)]
pub struct ReferenceData {
	pub locations: Vec<Location>,
	pub operators: Vec<Operator>,
	pub delay_reasons: Vec<Reason>,
	pub cancellation_reasons: Vec<Reason>,
	pub via_rules: Vec<ViaRule>,
	pub cis_sources: Vec<CISSource>,
}

pub async fn parse<R: AsyncBufRead + Unpin>(reader: R) -> Result<(Vec<Journey>, ReferenceData)> {
	let mut xml = Reader::from_reader(reader);
	xml.config_mut().trim_text(true);

	let mut timetable = Vec::new();

	let mut reason_context = ReasonContext::None;
	let mut reference = ReferenceData {
		locations: Vec::new(),
		operators: Vec::new(),
		delay_reasons: Vec::new(),
		cancellation_reasons: Vec::new(),
		via_rules: Vec::new(),
		cis_sources: Vec::new(),
	};

	let mut buffer = Vec::new();

	let normalise_value =
		|attr: &Attribute| -> Result<String> { Ok(attr.normalized_value(XmlVersion::Implicit1_0)?.into_owned()) };

	let normalise_time = |time: String| -> String {
		if time.len() == 5 {
			format!("{}:00", time)
		} else {
			time
		}
	};

	let mut current_journey: Option<Journey> = None;
	loop {
		match xml.read_event_into_async(&mut buffer).await? {
			Event::Start(element) | Event::Empty(element) => match element.name().as_ref() {
				// PportTimetable @ _v8.xml
				b"Journey" => {
					let mut journey = Journey {
						darwin_id: String::new(),

						schedule_uid: String::new(),
						schedule_start_date: String::new(),

						headcode: String::new(),
						operator_code: String::new(),

						category: None,
						status: None,

						is_cancelled: None,
						is_passenger: None,
						is_charter: None,
						is_deleted: None,
						when_required: None,

						stops: Vec::new(),
					};

					for attribute in element.attributes().flatten() {
						match attribute.key.as_ref() {
							b"rid" => journey.darwin_id = normalise_value(&attribute)?,

							b"uid" => journey.schedule_uid = normalise_value(&attribute)?.to_uppercase(),
							b"ssd" => journey.schedule_start_date = normalise_value(&attribute)?,

							b"trainId" => journey.headcode = normalise_value(&attribute)?.to_uppercase(),
							b"toc" => journey.operator_code = normalise_value(&attribute)?.to_uppercase(),

							b"trainCat" => {
								let value = normalise_value(&attribute)?.to_uppercase();
								if !value.is_empty() {
									journey.category = Some(JourneyCategory::try_from(value.as_str())?);
								}
							}
							b"status" => {
								let value = normalise_value(&attribute)?.to_uppercase();
								if !value.is_empty() {
									journey.status = Some(JourneyStatus::try_from(value.as_str())?);
								}
							}

							b"can" => {
								journey.is_cancelled = Some(normalise_value(&attribute)?.to_lowercase() == "true") // Only present when 'true'
							}
							b"isPassengerSvc" => {
								journey.is_passenger = Some(normalise_value(&attribute)?.to_lowercase() != "false") // Only present when 'false'
							}
							b"isCharter" => {
								journey.is_charter = Some(normalise_value(&attribute)?.to_lowercase() == "true") // Only present when 'true'
							}
							b"deleted" => {
								journey.is_deleted = Some(normalise_value(&attribute)?.to_lowercase() == "true") // Only present when 'true'
							}
							b"qtrain" => {
								journey.when_required = Some(normalise_value(&attribute)?.to_lowercase() == "true") // Only present when 'true'
							}

							_ => {}
						}
					}

					current_journey = Some(journey);
				}

				// PportTimetable -> Journey @ _v8.xml
				b"OR" | b"IP" | b"PP" | b"DT" | b"OPOR" | b"OPIP" | b"OPDT" => {
					if let Some(ref mut journey) = current_journey {
						let kind = match element.name().as_ref() {
							b"OPOR" => JourneyStopKind::OperationalOrigin,
							b"OR" => JourneyStopKind::Origin,

							b"IP" => JourneyStopKind::CallingPoint,
							b"OPIP" => JourneyStopKind::OperationalIntermediate,

							b"DT" => JourneyStopKind::Destination,
							b"OPDT" => JourneyStopKind::OperationalDestination,

							b"PP" => JourneyStopKind::PassingPoint,

							_ => unreachable!(),
						};

						let mut location = JourneyStop {
							kind,

							tiploc: String::new(),
							platform: None,
							flags: None,
							original_flags: None,

							public_arrival_time: None,
							public_departure_time: None,

							working_arrival_time: None,
							working_departure_time: None,

							passing_time: None,

							is_cancelled: None,
							false_destination: None,
							reroute_delay: None,
						};

						for attribute in element.attributes().flatten() {
							match attribute.key.as_ref() {
								b"tpl" => location.tiploc = normalise_value(&attribute)?.to_uppercase(),
								b"plat" => location.platform = Some(normalise_value(&attribute)?.to_uppercase()),

								b"act" => {
									location.flags =
										Some(normalise_value(&attribute)?.trim().to_string().to_uppercase())
								}
								b"planAct" => {
									location.original_flags =
										Some(normalise_value(&attribute)?.trim().to_string().to_uppercase())
								}

								b"pta" => {
									location.public_arrival_time = Some(normalise_time(normalise_value(&attribute)?))
								}
								b"ptd" => {
									location.public_departure_time = Some(normalise_time(normalise_value(&attribute)?))
								}

								b"wta" => {
									location.working_arrival_time = Some(normalise_time(normalise_value(&attribute)?))
								}
								b"wtd" => {
									location.working_departure_time = Some(normalise_time(normalise_value(&attribute)?))
								}

								b"wtp" => location.passing_time = Some(normalise_time(normalise_value(&attribute)?)),

								b"can" => {
									location.is_cancelled = Some(normalise_value(&attribute)?.to_lowercase() == "true") // Only present when 'true'
								}
								b"fd" => location.false_destination = Some(normalise_value(&attribute)?.to_uppercase()),
								b"rdelay" => {
									location.reroute_delay = Some(normalise_value(&attribute)?.parse::<i32>()?)
								}

								_ => {}
							}
						}

						journey.stops.push(location);
					}
				}

				// PportTimetableRef @ _ref_v4.xml
				b"LocationRef" => {
					let mut location = Location {
						tiploc: String::new(),
						crs: None,
						operator_code: None,
						name: None,
					};

					for attribute in element.attributes().flatten() {
						match attribute.key.as_ref() {
							b"locname" => location.name = Some(normalise_value(&attribute)?),
							b"toc" => location.operator_code = Some(normalise_value(&attribute)?.to_uppercase()),
							b"tpl" => location.tiploc = normalise_value(&attribute)?.to_uppercase(),
							b"crs" => location.crs = Some(normalise_value(&attribute)?.to_uppercase()),
							_ => {}
						}
					}

					// Write off names that are identical to the TIPLOC, as they are not human-friendly
					if location.name.as_deref() == Some(location.tiploc.as_str()) {
						location.name = None;
					}

					reference.locations.push(location);
				}

				// PportTimetableRef @ _ref_v4.xml
				b"TocRef" => {
					let mut operator = Operator {
						code: String::new(),
						name: String::new(),
						url: String::new(),
					};

					for attribute in element.attributes().flatten() {
						match attribute.key.as_ref() {
							b"tocname" => operator.name = normalise_value(&attribute)?,
							b"toc" => operator.code = normalise_value(&attribute)?.to_uppercase(),
							b"url" => operator.url = normalise_value(&attribute)?,
							_ => {}
						}
					}

					reference.operators.push(operator);
				}

				// PportTimetableRef @ _ref_v4.xml
				b"LateRunningReasons" => reason_context = ReasonContext::Delay,
				b"CancellationReasons" => reason_context = ReasonContext::Cancellation,

				// PportTimetableRef @ _ref_v4.xml
				b"Reason" => {
					let mut reason = Reason {
						code: String::new(),
						description: String::new(),
					};

					for attribute in element.attributes().flatten() {
						match attribute.key.as_ref() {
							b"code" => reason.code = normalise_value(&attribute)?,
							b"reasontext" => reason.description = normalise_value(&attribute)?,
							_ => {}
						}
					}

					match reason_context {
						ReasonContext::Delay => reference.delay_reasons.push(reason),
						ReasonContext::Cancellation => reference.cancellation_reasons.push(reason),
						ReasonContext::None => {}
					}
				}

				// PportTimetableRef @ _ref_v4.xml
				b"Via" => {
					let mut via = ViaRule {
						at: String::new(),
						destination: String::new(),
						location: String::new(),
						location_also: None,
						description: String::new(),
					};

					for attribute in element.attributes().flatten() {
						match attribute.key.as_ref() {
							b"at" => via.at = normalise_value(&attribute)?.to_uppercase(),
							b"dest" => via.destination = normalise_value(&attribute)?.to_uppercase(),

							b"loc1" => via.location = normalise_value(&attribute)?.to_uppercase(),
							b"loc2" => via.location_also = Some(normalise_value(&attribute)?.to_uppercase()),

							b"viatext" => via.description = normalise_value(&attribute)?,
							_ => {}
						}
					}

					reference.via_rules.push(via);
				}

				// PportTimetableRef @ _ref_v4.xml
				b"CISSource" => {
					let mut cis = CISSource {
						code: String::new(),
						name: String::new(),
					};

					for attribute in element.attributes().flatten() {
						match attribute.key.as_ref() {
							b"code" => cis.code = normalise_value(&attribute)?,
							b"name" => cis.name = normalise_value(&attribute)?,
							_ => {}
						}
					}

					reference.cis_sources.push(cis);
				}

				_ => {}
			},

			Event::End(e) => match e.name().as_ref() {
				// PportTimetable @ _v8.xml
				b"Journey" => {
					if let Some(journey) = current_journey.take() {
						timetable.push(journey);
					}
				}

				// PportTimetableRef @ _ref_v4.xml
				b"LateRunningReasons" | b"CancellationReasons" => reason_context = ReasonContext::None,
				_ => {}
			},

			Event::Eof => break,
			_ => {}
		}
		buffer.clear();
	}

	Ok((timetable, reference))
}
