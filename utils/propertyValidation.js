/**
 * POST /api/properties body validation — matches accepted fields only.
 */

const TYPES = new Set([
  "flat",
  "house",
  "villa",
  "plot",
  "builder_floor",
  "pg",
  // commercial
  "office",
  "retail",
  "shop",
  "warehouse",
  "industrial",
  "coworking",
  "commercial_plot",
]);
const LISTING_TYPES = new Set(["sale", "rent"]);
const AREA_UNITS = new Set(["sqft", "sqm", "sqyd"]);
const FURNISHING = new Set(["unfurnished", "semi", "furnished"]);
const FACING = new Set([
  "north",
  "south",
  "east",
  "west",
  "north_east",
  "north_west",
  "south_east",
  "south_west",
]);
const PHONE_DIGITS_PATTERN = /^[0-9]{10}$/;

/**
 * @returns {{ ok: true, normalized: object } | { ok: false, status: number, code: string, message: string }}
 */
function validateCreateProperty(body) {
  const title = body?.title;
  const description = body?.description;
  const price = body?.price;
  const city = body?.city;
  const locality = body?.locality;
  const type = body?.type;
  const bhk = body?.bhk;
  const area = body?.area;
  const areaUnit = body?.area_unit;
  const listingType = body?.listing_type;
  const contactName = body?.contact_name;
  const contactPhone = body?.contact_phone;
  const floorLabel = body?.floor_label;
  const furnishing = body?.furnishing;
  const amenities = body?.amenities;
  const bathrooms = body?.bathrooms;
  const balconies = body?.balconies;
  const parking = body?.parking;
  const facing = body?.facing;
  const propertyAgeYears = body?.property_age_years;
  const floorNumber = body?.floor_number;
  const totalFloors = body?.total_floors;
  const latitude = body?.latitude;
  const longitude = body?.longitude;
  const landmark = body?.landmark;
  const societyName = body?.society_name;
  const projectName = body?.project_name;
  const reraId = body?.rera_id;

  const missing = (label, val) =>
    val === undefined || val === null || (typeof val === "string" && val.trim() === "");

  if (missing("title", title)) {
    return { ok: false, status: 400, code: "VALIDATION_ERROR", message: "title is required" };
  }
  if (missing("description", description)) {
    return { ok: false, status: 400, code: "VALIDATION_ERROR", message: "description is required" };
  }
  if (price === undefined || price === null || price === "") {
    return { ok: false, status: 400, code: "VALIDATION_ERROR", message: "price is required" };
  }
  if (missing("city", city)) {
    return { ok: false, status: 400, code: "VALIDATION_ERROR", message: "city is required" };
  }
  if (missing("locality", locality)) {
    return { ok: false, status: 400, code: "VALIDATION_ERROR", message: "locality is required" };
  }
  if (missing("type", type)) {
    return { ok: false, status: 400, code: "VALIDATION_ERROR", message: "type is required" };
  }
  if (bhk === undefined || bhk === null || bhk === "") {
    return { ok: false, status: 400, code: "VALIDATION_ERROR", message: "bhk is required" };
  }
  if (area === undefined || area === null || area === "") {
    return { ok: false, status: 400, code: "VALIDATION_ERROR", message: "area is required" };
  }
  if (missing("listing_type", listingType)) {
    return { ok: false, status: 400, code: "VALIDATION_ERROR", message: "listing_type is required" };
  }
  if (missing("contact_name", contactName)) {
    return { ok: false, status: 400, code: "VALIDATION_ERROR", message: "contact_name is required" };
  }
  if (missing("contact_phone", contactPhone)) {
    return { ok: false, status: 400, code: "VALIDATION_ERROR", message: "contact_phone is required" };
  }

  const typeNormalized = String(type).trim().toLowerCase();
  if (!TYPES.has(typeNormalized)) {
    return {
      ok: false,
      status: 400,
      code: "VALIDATION_ERROR",
      message:
        "type must be one of: flat, house, villa, plot, builder_floor, pg, office, retail, shop, warehouse, industrial, coworking, commercial_plot",
    };
  }

  const listingStr = String(listingType).trim().toLowerCase();
  if (!LISTING_TYPES.has(listingStr)) {
    return {
      ok: false,
      status: 400,
      code: "VALIDATION_ERROR",
      message: "listing_type must be sale or rent",
    };
  }

  const phoneDigitsOnly = String(contactPhone).replace(/\s+/g, "");
  if (!PHONE_DIGITS_PATTERN.test(phoneDigitsOnly)) {
    return {
      ok: false,
      status: 400,
      code: "VALIDATION_ERROR",
      message: "contact_phone must be exactly 10 numeric digits",
    };
  }

  const priceNum = Number(price);
  if (!Number.isFinite(priceNum) || priceNum <= 0) {
    return { ok: false, status: 400, code: "VALIDATION_ERROR", message: "price must be greater than 0" };
  }

  const areaNum = Number(area);
  if (!Number.isFinite(areaNum) || areaNum <= 0) {
    return { ok: false, status: 400, code: "VALIDATION_ERROR", message: "area must be greater than 0" };
  }

  const unitStr = areaUnit == null ? "sqft" : String(areaUnit).trim().toLowerCase();
  if (!AREA_UNITS.has(unitStr)) {
    return {
      ok: false,
      status: 400,
      code: "VALIDATION_ERROR",
      message: "area_unit must be one of: sqft, sqm, sqyd",
    };
  }

  const bhkNum = parseInt(String(bhk).trim(), 10);
  if (!Number.isFinite(bhkNum) || bhkNum < 1 || bhkNum > 10) {
    return {
      ok: false,
      status: 400,
      code: "VALIDATION_ERROR",
      message: "bhk must be between 1 and 10",
    };
  }

  const cityNormalized = String(city).trim().toLowerCase().slice(0, 100);
  const localityNormalized = String(locality).trim().toLowerCase().slice(0, 150);

  let floorLabelNorm = null;
  if (floorLabel !== undefined && floorLabel !== null && String(floorLabel).trim() !== "") {
    floorLabelNorm = String(floorLabel).trim().slice(0, 30);
  }

  let furnishingNorm = null;
  if (furnishing !== undefined && furnishing !== null && String(furnishing).trim() !== "") {
    const f = String(furnishing).trim().toLowerCase();
    if (!FURNISHING.has(f)) {
      return {
        ok: false,
        status: 400,
        code: "VALIDATION_ERROR",
        message: "furnishing must be one of: unfurnished, semi, furnished",
      };
    }
    furnishingNorm = f;
  }

  let amenitiesNorm = null;
  if (amenities !== undefined && amenities !== null && String(amenities).trim() !== "") {
    if (!Array.isArray(amenities)) {
      return {
        ok: false,
        status: 400,
        code: "VALIDATION_ERROR",
        message: "amenities must be an array",
      };
    }
    const cleaned = amenities
      .map((x) => String(x ?? "").trim().toLowerCase())
      .filter(Boolean)
      .slice(0, 50);
    amenitiesNorm = cleaned.length > 0 ? cleaned : null;
  }

  function parseOptionalInt(raw, { min, max, label }) {
    if (raw === undefined || raw === null || String(raw).trim() === "") return null;
    const n = parseInt(String(raw).trim(), 10);
    if (!Number.isFinite(n)) {
      throw new Error(`${label} must be a number`);
    }
    if (min != null && n < min) throw new Error(`${label} must be at least ${min}`);
    if (max != null && n > max) throw new Error(`${label} must be at most ${max}`);
    return n;
  }

  let bathroomsNorm = null;
  let balconiesNorm = null;
  let parkingNorm = null;
  let propertyAgeYearsNorm = null;
  let floorNumberNorm = null;
  let totalFloorsNorm = null;
  try {
    bathroomsNorm = parseOptionalInt(bathrooms, { min: 0, max: 20, label: "bathrooms" });
    balconiesNorm = parseOptionalInt(balconies, { min: 0, max: 20, label: "balconies" });
    parkingNorm = parseOptionalInt(parking, { min: 0, max: 20, label: "parking" });
    propertyAgeYearsNorm = parseOptionalInt(propertyAgeYears, { min: 0, max: 200, label: "property_age_years" });
    floorNumberNorm = parseOptionalInt(floorNumber, { min: 0, max: 200, label: "floor_number" });
    totalFloorsNorm = parseOptionalInt(totalFloors, { min: 0, max: 200, label: "total_floors" });
  } catch (e) {
    return { ok: false, status: 400, code: "VALIDATION_ERROR", message: e.message || "invalid numeric field" };
  }

  if (totalFloorsNorm != null && floorNumberNorm != null && floorNumberNorm > totalFloorsNorm) {
    return { ok: false, status: 400, code: "VALIDATION_ERROR", message: "floor_number cannot exceed total_floors" };
  }

  let facingNorm = null;
  if (facing !== undefined && facing !== null && String(facing).trim() !== "") {
    const f = String(facing).trim().toLowerCase();
    if (!FACING.has(f)) {
      return {
        ok: false,
        status: 400,
        code: "VALIDATION_ERROR",
        message: "facing must be one of: north, south, east, west, north_east, north_west, south_east, south_west",
      };
    }
    facingNorm = f;
  }

  function parseOptionalDecimal(raw, { min, max, label }) {
    if (raw === undefined || raw === null || String(raw).trim() === "") return null;
    const n = Number(String(raw).trim());
    if (!Number.isFinite(n)) {
      throw new Error(`${label} must be a number`);
    }
    if (min != null && n < min) throw new Error(`${label} is out of range`);
    if (max != null && n > max) throw new Error(`${label} is out of range`);
    return n;
  }

  let latNorm = null;
  let lngNorm = null;
  try {
    latNorm = parseOptionalDecimal(latitude, { min: -90, max: 90, label: "latitude" });
    lngNorm = parseOptionalDecimal(longitude, { min: -180, max: 180, label: "longitude" });
  } catch (e) {
    return { ok: false, status: 400, code: "VALIDATION_ERROR", message: e.message || "invalid geo coordinates" };
  }
  if ((latNorm != null && lngNorm == null) || (latNorm == null && lngNorm != null)) {
    return { ok: false, status: 400, code: "VALIDATION_ERROR", message: "latitude and longitude must be provided together" };
  }
  if (latNorm != null && lngNorm != null && latNorm === 0 && lngNorm === 0) {
    return {
      ok: false,
      status: 400,
      code: "VALIDATION_ERROR",
      message: "place the map pin on your property location (0,0 is not allowed)",
    };
  }

  const landmarkNorm =
    landmark !== undefined && landmark !== null && String(landmark).trim() !== ""
      ? String(landmark).trim().slice(0, 180)
      : null;
  const societyNorm =
    societyName !== undefined && societyName !== null && String(societyName).trim() !== ""
      ? String(societyName).trim().slice(0, 180)
      : null;
  const projectNorm =
    projectName !== undefined && projectName !== null && String(projectName).trim() !== ""
      ? String(projectName).trim().slice(0, 180)
      : null;
  const reraNorm =
    reraId !== undefined && reraId !== null && String(reraId).trim() !== ""
      ? String(reraId).trim().slice(0, 60)
      : null;

  return {
    ok: true,
    normalized: {
      title: String(title).trim().slice(0, 255),
      description: String(description).trim(),
      price: priceNum,
      city: cityNormalized,
      locality: localityNormalized,
      type: typeNormalized,
      bhk: bhkNum,
      area: areaNum,
      area_unit: unitStr,
      floor_label: floorLabelNorm,
      furnishing: furnishingNorm,
      amenities: amenitiesNorm,
      bathrooms: bathroomsNorm,
      balconies: balconiesNorm,
      parking: parkingNorm,
      facing: facingNorm,
      property_age_years: propertyAgeYearsNorm,
      floor_number: floorNumberNorm,
      total_floors: totalFloorsNorm,
      latitude: latNorm,
      longitude: lngNorm,
      landmark: landmarkNorm,
      society_name: societyNorm,
      project_name: projectNorm,
      rera_id: reraNorm,
      listing_type: listingStr,
      contact_name: String(contactName).trim().slice(0, 120),
      contact_phone: phoneDigitsOnly,
    },
  };
}

module.exports = { validateCreateProperty };
