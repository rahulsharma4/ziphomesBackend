/**
 * Property HTTP handlers — GET public list/detail, POST seller create
 */
const propertyModel = require("../models/propertyModel");
const { validateCreateProperty } = require("../utils/propertyValidation");
const { sendSuccess, sendError } = require("../utils/apiResponse");
const { slugFromTitle } = require("../utils/slugFromTitle");
const cloudinaryConfig = require("../config/cloudinary");
const { validatePropertyImageFile } = require("../utils/propertyImageValidation");
const { processPropertyImageBuffer } = require("../utils/imagePipeline");
const { optionalExtraImageModeration } = require("../utils/imageModerationAdvanced");
const path = require("path");
const fs = require("fs/promises");

async function persistProcessedImageLocally(req, propertyId, processed) {
  const ext = ".jpg";
  const dir = path.join(process.cwd(), "uploads", "properties", String(propertyId));
  await fs.mkdir(dir, { recursive: true });
  const filename = `${Date.now()}-${Math.random().toString(16).slice(2)}${ext}`;
  const full = path.join(dir, filename);
  await fs.writeFile(full, processed.buffer);
  const host = req.get("host");
  const proto = req.headers["x-forwarded-proto"] ? String(req.headers["x-forwarded-proto"]) : req.protocol;
  return `${proto}://${host}/uploads/properties/${encodeURIComponent(String(propertyId))}/${encodeURIComponent(filename)}`;
}

function buildLocalImageUrl(req, propertyId, filename) {
  const host = req.get("host");
  const proto = req.headers["x-forwarded-proto"] ? String(req.headers["x-forwarded-proto"]) : req.protocol;
  return `${proto}://${host}/uploads/properties/${encodeURIComponent(String(propertyId))}/${encodeURIComponent(String(filename))}`;
}

async function fallbackImagesFromUploadsDir(req, propertyId) {
  const dir = path.join(process.cwd(), "uploads", "properties", String(propertyId));
  try {
    const items = await fs.readdir(dir);
    const files = items
      .map((x) => String(x))
      .filter((name) => /\.(jpe?g|png|webp|gif)$/i.test(name))
      .sort();
    return files.map((name, idx) => ({
      id: `fs-${propertyId}-${idx}`,
      image_url: buildLocalImageUrl(req, propertyId, name),
      sort_order: idx,
      is_cover: idx === 0 ? 1 : 0,
    }));
  } catch {
    return [];
  }
}

function mapPropertyDbError(err) {
  const code = err && err.code;
  if (code === "ER_ACCESS_DENIED_ERROR" || code === "ECONNREFUSED" || code === "ETIMEDOUT") {
    return { status: 503, code: "DATABASE_UNAVAILABLE", message: "service temporarily unavailable" };
  }
  if (code === "ER_NO_SUCH_TABLE") {
    return { status: 503, code: "DATABASE_UNAVAILABLE", message: "service temporarily unavailable" };
  }
  if (code === "ER_DUP_ENTRY") {
    return { status: 409, code: "DUPLICATE_SLUG", message: "could not create listing, please try again" };
  }
  return {
    status: 500,
    code: "INTERNAL_ERROR",
    message: "could not create property listing",
  };
}

async function create(req, res) {
  const v = validateCreateProperty(req.body ?? {});
  if (!v.ok) {
    return sendError(res, v.status, v.code, v.message);
  }

  const sellerId = req.user && req.user.id;
  if (sellerId == null) {
    return sendError(res, 401, "UNAUTHORIZED", "authentication required");
  }

  const n = v.normalized;
  const slug = slugFromTitle(n.title);

  try {
    const dup = await propertyModel.findRecentDuplicateByOwner({
      userId: sellerId,
      title: n.title,
      city: n.city,
      locality: n.locality,
      type: n.type,
      bhk: n.bhk,
      area: n.area,
      listingType: n.listing_type,
      withinHours: 24,
    });
    if (dup) {
      return sendError(res, 409, "DUPLICATE_LISTING", `a similar listing already exists (id=${dup.id})`);
    }

    const propertyId = await propertyModel.insertProperty({
      userId: sellerId,
      title: n.title,
      description: n.description,
      price: n.price,
      city: n.city,
      locality: n.locality,
      type: n.type,
      bhk: n.bhk,
      area: n.area,
      areaUnit: n.area_unit,
      floorLabel: n.floor_label,
      furnishing: n.furnishing,
      amenities: n.amenities,
      bathrooms: n.bathrooms,
      balconies: n.balconies,
      parking: n.parking,
      facing: n.facing,
      propertyAgeYears: n.property_age_years,
      floorNumber: n.floor_number,
      totalFloors: n.total_floors,
      latitude: n.latitude,
      longitude: n.longitude,
      landmark: n.landmark,
      societyName: n.society_name,
      projectName: n.project_name,
      reraId: n.rera_id,
      listingType: n.listing_type,
      contactName: n.contact_name,
      contactPhone: n.contact_phone,
      slug,
    });

    return sendSuccess(res, 201, { id: propertyId });
  } catch (err) {
    console.error("create property error", err);
    const mapped = mapPropertyDbError(err);
    return sendError(res, mapped.status, mapped.code, mapped.message);
  }
}

// Property types supported by browse/search filters (residential + commercial).
const ALLOWED_TYPES = new Set([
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
const ALLOWED_LISTING_TYPES = new Set(["sale", "rent"]);
const ALLOWED_SORTS = new Set(["price-low", "price-high", "newest"]);
const ALLOWED_FACING = new Set([
  "north",
  "south",
  "east",
  "west",
  "north_east",
  "north_west",
  "south_east",
  "south_west",
]);

function mapListDbError(err) {
  const code = err && err.code;
  if (code === "ER_ACCESS_DENIED_ERROR" || code === "ECONNREFUSED" || code === "ETIMEDOUT") {
    return { status: 503, code: "DATABASE_UNAVAILABLE", message: "service temporarily unavailable" };
  }
  if (code === "ER_NO_SUCH_TABLE") {
    return { status: 503, code: "DATABASE_UNAVAILABLE", message: "service temporarily unavailable" };
  }
  return {
    status: 500,
    code: "INTERNAL_ERROR",
    message: "could not load properties",
  };
}

/**
 * GET /api/properties — public catalogue with optional filters and pagination
 */
async function list(req, res) {
  const q = req.query ?? {};

  let page = parseInt(q.page, 10);
  let limit = parseInt(q.limit, 10);
  if (!Number.isFinite(page) || page < 1) page = 1;
  page = Math.floor(page);
  if (!Number.isFinite(limit) || limit < 1) limit = 10;
  if (limit > 50) limit = 50;

  const filters = {};

  if (q.city !== undefined && q.city !== null && String(q.city).trim() !== "") {
    filters.city = String(q.city).trim();
  }

  if (q.locality !== undefined && q.locality !== null && String(q.locality).trim() !== "") {
    filters.locality = String(q.locality).trim();
  }

  if (q.type !== undefined && q.type !== null && String(q.type).trim() !== "") {
    const t = String(q.type).trim().toLowerCase();
    if (!ALLOWED_TYPES.has(t)) {
      return sendError(
        res,
        400,
        "VALIDATION_ERROR",
        "type filter must be one of: flat, house, villa, plot, builder_floor, pg, office, retail, shop, warehouse, industrial, coworking, commercial_plot",
      );
    }
    filters.type = t;
  }

  if (q.bhk !== undefined && q.bhk !== null && String(q.bhk).trim() !== "") {
    const b = parseInt(String(q.bhk).trim(), 10);
    if (!Number.isFinite(b) || b < 1 || b > 10) {
      return sendError(res, 400, "VALIDATION_ERROR", "bhk filter must be between 1 and 10");
    }
    filters.bhk = b;
  }

  if (q.listing_type !== undefined && q.listing_type !== null && String(q.listing_type).trim() !== "") {
    const lt = String(q.listing_type).trim().toLowerCase();
    if (!ALLOWED_LISTING_TYPES.has(lt)) {
      return sendError(res, 400, "VALIDATION_ERROR", "listing_type filter must be sale or rent");
    }
    filters.listing_type = lt;
  }

  const hasMin = q.min_price !== undefined && q.min_price !== null && String(q.min_price).trim() !== "";
  const hasMax = q.max_price !== undefined && q.max_price !== null && String(q.max_price).trim() !== "";
  if (hasMin) {
    const minP = Number(q.min_price);
    if (!Number.isFinite(minP) || minP < 0) {
      return sendError(res, 400, "VALIDATION_ERROR", "min_price must be a non-negative number");
    }
    filters.minPrice = minP;
  }
  if (hasMax) {
    const maxP = Number(q.max_price);
    if (!Number.isFinite(maxP) || maxP < 0) {
      return sendError(res, 400, "VALIDATION_ERROR", "max_price must be a non-negative number");
    }
    filters.maxPrice = maxP;
  }
  if (filters.minPrice != null && filters.maxPrice != null && filters.minPrice > filters.maxPrice) {
    return sendError(res, 400, "VALIDATION_ERROR", "min_price cannot be greater than max_price");
  }

  // Advanced filters (P1)
  if (q.min_bathrooms !== undefined && q.min_bathrooms !== null && String(q.min_bathrooms).trim() !== "") {
    const n = parseInt(String(q.min_bathrooms).trim(), 10);
    if (!Number.isFinite(n) || n < 0 || n > 20) {
      return sendError(res, 400, "VALIDATION_ERROR", "min_bathrooms must be between 0 and 20");
    }
    filters.minBathrooms = n;
  }
  if (q.min_parking !== undefined && q.min_parking !== null && String(q.min_parking).trim() !== "") {
    const n = parseInt(String(q.min_parking).trim(), 10);
    if (!Number.isFinite(n) || n < 0 || n > 20) {
      return sendError(res, 400, "VALIDATION_ERROR", "min_parking must be between 0 and 20");
    }
    filters.minParking = n;
  }
  if (q.facing !== undefined && q.facing !== null && String(q.facing).trim() !== "") {
    const f = String(q.facing).trim().toLowerCase();
    if (!ALLOWED_FACING.has(f)) {
      return sendError(
        res,
        400,
        "VALIDATION_ERROR",
        "facing must be one of: north, south, east, west, north_east, north_west, south_east, south_west",
      );
    }
    filters.facing = f;
  }
  if (q.max_age_years !== undefined && q.max_age_years !== null && String(q.max_age_years).trim() !== "") {
    const n = parseInt(String(q.max_age_years).trim(), 10);
    if (!Number.isFinite(n) || n < 0 || n > 200) {
      return sendError(res, 400, "VALIDATION_ERROR", "max_age_years must be between 0 and 200");
    }
    filters.maxAgeYears = n;
  }
  if (q.min_area !== undefined && q.min_area !== null && String(q.min_area).trim() !== "") {
    const n = Number(String(q.min_area).trim());
    if (!Number.isFinite(n) || n < 0) {
      return sendError(res, 400, "VALIDATION_ERROR", "min_area must be a non-negative number");
    }
    filters.minArea = n;
  }
  if (q.max_area !== undefined && q.max_area !== null && String(q.max_area).trim() !== "") {
    const n = Number(String(q.max_area).trim());
    if (!Number.isFinite(n) || n < 0) {
      return sendError(res, 400, "VALIDATION_ERROR", "max_area must be a non-negative number");
    }
    filters.maxArea = n;
  }
  if (filters.minArea != null && filters.maxArea != null && filters.minArea > filters.maxArea) {
    return sendError(res, 400, "VALIDATION_ERROR", "min_area cannot be greater than max_area");
  }

  let sort = "newest";
  if (q.sort !== undefined && q.sort !== null && String(q.sort).trim() !== "") {
    const s = String(q.sort).trim().toLowerCase();
    if (!ALLOWED_SORTS.has(s)) {
      return sendError(res, 400, "VALIDATION_ERROR", "sort must be one of: newest, price-low, price-high");
    }
    sort = s;
  }

  try {
    const { rows, total } = await propertyModel.findApprovedProperties(filters, page, limit, sort);
    const totalPages = limit > 0 ? Math.ceil(total / limit) : 0;

    return sendSuccess(res, 200, {
      properties: rows,
      total,
      page,
      limit,
      totalPages,
    });
  } catch (err) {
    console.error("list properties error", err);
    const mapped = mapListDbError(err);
    return sendError(res, mapped.status, mapped.code, mapped.message);
  }
}

/**
 * GET /api/properties/:slug — single approved listing + images (public)
 */
async function getBySlug(req, res) {
  const slug = req.params.slug != null ? String(req.params.slug).trim() : "";
  if (!slug) {
    return sendError(res, 404, "NOT_FOUND", "property not found");
  }

  try {
    const property = await propertyModel.findApprovedPropertyBySlug(slug);
    if (!property) {
      return sendError(res, 404, "NOT_FOUND", "property not found");
    }

    const images = await propertyModel.findApprovedPropertyImagesByPropertyId(property.id);

    return sendSuccess(res, 200, {
      property,
      images,
    });
  } catch (err) {
    console.error("get property by slug error", err);
    const mapped = mapListDbError(err);
    return sendError(res, mapped.status, mapped.code, mapped.message);
  }
}

/**
 * Parse PUT body: title, price, city, locality, map coordinates; at least one field.
 * @returns {{ ok: true, fields: object } | { ok: false, message: string }}
 */
function parsePropertyUpdateBody(body) {
  const b = body ?? {};
  const fields = {};
  if (b.title !== undefined) {
    const t = String(b.title).trim();
    if (!t) {
      return { ok: false, message: "title cannot be empty" };
    }
    fields.title = t.slice(0, 255);
  }
  if (b.price !== undefined) {
    const p = Number(b.price);
    if (!Number.isFinite(p) || p <= 0) {
      return { ok: false, message: "price must be greater than 0" };
    }
    fields.price = p;
  }
  if (b.city !== undefined) {
    const c = String(b.city).trim().toLowerCase().slice(0, 100);
    if (!c) {
      return { ok: false, message: "city cannot be empty" };
    }
    fields.city = c;
  }
  if (b.locality !== undefined) {
    const l = String(b.locality).trim().toLowerCase().slice(0, 150);
    if (!l) {
      return { ok: false, message: "locality cannot be empty" };
    }
    fields.locality = l;
  }

  const latKey = Object.prototype.hasOwnProperty.call(b, "latitude");
  const lngKey = Object.prototype.hasOwnProperty.call(b, "longitude");
  if (latKey || lngKey) {
    const latRaw = latKey ? String(b.latitude ?? "").trim() : "";
    const lngRaw = lngKey ? String(b.longitude ?? "").trim() : "";
    if (!latRaw && !lngRaw) {
      fields.latitude = null;
      fields.longitude = null;
    } else if (latRaw && lngRaw) {
      const lat = Number(latRaw);
      const lng = Number(lngRaw);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
        return { ok: false, message: "invalid latitude or longitude" };
      }
      if (lat === 0 && lng === 0) {
        return { ok: false, message: "invalid map coordinates" };
      }
      if (Math.abs(lat) > 90 || Math.abs(lng) > 180) {
        return { ok: false, message: "coordinates out of range" };
      }
      fields.latitude = lat;
      fields.longitude = lng;
    } else {
      return { ok: false, message: "latitude and longitude must be provided together" };
    }
  }

  if (Object.keys(fields).length === 0) {
    return {
      ok: false,
      message: "at least one of title, price, city, locality, or map location is required",
    };
  }
  return { ok: true, fields };
}

function parsePropertyIdParam(raw) {
  const id = parseInt(String(raw ?? ""), 10);
  if (!Number.isFinite(id) || id < 1) {
    return null;
  }
  return id;
}

function parseImageIdParam(raw) {
  const id = parseInt(String(raw ?? ""), 10);
  if (!Number.isFinite(id) || id < 1) return null;
  return id;
}

/**
 * GET /api/my-properties — authenticated seller only
 */
async function listMine(req, res) {
  const sellerId = req.user && req.user.id;
  if (sellerId == null) {
    return sendError(res, 401, "UNAUTHORIZED", "authentication required");
  }

  try {
    const q = req.query ?? {};
    let page = parseInt(q.page, 10);
    let limit = parseInt(q.limit, 10);
    if (!Number.isFinite(page) || page < 1) page = 1;
    page = Math.floor(page);
    if (!Number.isFinite(limit) || limit < 1) limit = 10;
    if (limit > 50) limit = 50;

    const { rows, total } = await propertyModel.findPropertiesBySellerIdPaged(sellerId, page, limit);
    const totalPages = limit > 0 ? Math.ceil(total / limit) : 0;

    return sendSuccess(res, 200, {
      properties: rows,
      total,
      page,
      limit,
      totalPages,
    });
  } catch (err) {
    console.error("list my properties error", err);
    const mapped = mapListDbError(err);
    return sendError(res, mapped.status, mapped.code, mapped.message);
  }
}

/**
 * PUT /api/properties/:id — owner seller only; allowed fields in parsePropertyUpdateBody
 */
async function updateById(req, res) {
  const propertyId = parsePropertyIdParam(req.params.id);
  if (propertyId == null) {
    return sendError(res, 400, "VALIDATION_ERROR", "invalid property id");
  }

  const ownerId = req.user && req.user.id;
  if (ownerId == null) {
    return sendError(res, 401, "UNAUTHORIZED", "authentication required");
  }

  const parsed = parsePropertyUpdateBody(req.body);
  if (!parsed.ok) {
    return sendError(res, 400, "VALIDATION_ERROR", parsed.message);
  }

  try {
    const affected = await propertyModel.updatePropertyByOwner(propertyId, ownerId, parsed.fields);
    if (affected === 0) {
      return sendError(res, 404, "NOT_FOUND", "property not found or access denied");
    }
    return sendSuccess(res, 200, { updated: true });
  } catch (err) {
    console.error("update property error", err);
    const mapped = mapListDbError(err);
    return sendError(res, mapped.status, mapped.code, mapped.message);
  }
}

function mapImagePipelineError(err) {
  const code = err && err.code;
  if (code === "IMAGE_EMPTY" || code === "IMAGE_INVALID") {
    return { status: 400, code: "VALIDATION_ERROR", message: "invalid image file" };
  }
  if (code === "IMAGE_TOO_SMALL") {
    return { status: 400, code: "VALIDATION_ERROR", message: "image is too small (min 240x240)" };
  }
  if (code === "INPUT_IMAGE_TOO_LARGE") {
    return { status: 400, code: "VALIDATION_ERROR", message: "image is too large" };
  }
  if (code === "IMAGE_MODERATION_BLOCKED") {
    return {
      status: 400,
      code: "POLICY_VIOLATION",
      message: err && err.message ? String(err.message) : "image rejected by moderation policy",
    };
  }
  return { status: 400, code: "VALIDATION_ERROR", message: "invalid image file" };
}

/**
 * POST /api/properties/:id/images — single image, seller owner, Cloudinary + property_images
 */
async function uploadPropertyImage(req, res) {
  const propertyId = parsePropertyIdParam(req.params.id);
  if (propertyId == null) {
    return sendError(res, 400, "VALIDATION_ERROR", "invalid property id");
  }

  const ownerId = req.user && req.user.id;
  if (ownerId == null) {
    return sendError(res, 401, "UNAUTHORIZED", "authentication required");
  }

  if (!req.file || !req.file.buffer) {
    return sendError(res, 400, "VALIDATION_ERROR", "image file is required");
  }

  const typeCheck = validatePropertyImageFile(req.file.originalname, req.file.mimetype);
  if (!typeCheck.ok) {
    return sendError(res, 400, "VALIDATION_ERROR", typeCheck.message);
  }

  const mime = req.file.mimetype;

  try {
    const property = await propertyModel.findActivePropertyByOwner(propertyId, ownerId);
    if (!property) {
      return sendError(res, 404, "NOT_FOUND", "property not found or access denied");
    }

    const existingCount = await propertyModel.countPropertyImages(propertyId);
    if (existingCount >= propertyModel.MAX_PROPERTY_IMAGES) {
      return sendError(res, 400, "VALIDATION_ERROR", "maximum image limit reached");
    }

    let processed;
    try {
      processed = await processPropertyImageBuffer(req.file.buffer);
    } catch (e) {
      const mapped = mapImagePipelineError(e);
      return sendError(res, mapped.status, mapped.code, mapped.message);
    }
    try {
      await optionalExtraImageModeration(processed.buffer, { property_id: propertyId });
    } catch (e) {
      const mapped = mapImagePipelineError(e);
      return sendError(res, mapped.status, mapped.code, mapped.message);
    }
    let imageUrl = "";
    if (cloudinaryConfig.isConfigured()) {
      try {
        imageUrl = await cloudinaryConfig.uploadPropertyImageBuffer(processed.buffer, processed.mimetype);
      } catch (e) {
        // Fall back to local storage in dev if Cloudinary fails.
        imageUrl = await persistProcessedImageLocally(req, propertyId, processed);
      }
    } else {
      imageUrl = await persistProcessedImageLocally(req, propertyId, processed);
    }
    const { is_cover: isCover } = await propertyModel.insertPropertyImage(propertyId, imageUrl);

    return sendSuccess(res, 201, { image_url: imageUrl, is_cover: isCover });
  } catch (err) {
    console.error("upload property image error", err);
    const mapped = mapListDbError(err);
    return sendError(res, mapped.status, mapped.code, mapped.message);
  }
}

/**
 * POST /api/properties/:id/images/batch — multiple images, seller owner
 * Field: images (multipart) — up to 10 at once.
 */
async function uploadPropertyImagesBatch(req, res) {
  const propertyId = parsePropertyIdParam(req.params.id);
  if (propertyId == null) {
    return sendError(res, 400, "VALIDATION_ERROR", "invalid property id");
  }

  const ownerId = req.user && req.user.id;
  if (ownerId == null) {
    return sendError(res, 401, "UNAUTHORIZED", "authentication required");
  }

  const files = Array.isArray(req.files) ? req.files : [];
  if (files.length === 0) {
    return sendError(res, 400, "VALIDATION_ERROR", "images are required");
  }

  try {
    const property = await propertyModel.findActivePropertyByOwner(propertyId, ownerId);
    if (!property) {
      return sendError(res, 404, "NOT_FOUND", "property not found or access denied");
    }

    const existingCount = await propertyModel.countPropertyImages(propertyId);
    if (existingCount >= propertyModel.MAX_PROPERTY_IMAGES) {
      return sendError(res, 400, "VALIDATION_ERROR", "maximum image limit reached");
    }
    if (existingCount + files.length > propertyModel.MAX_PROPERTY_IMAGES) {
      return sendError(
        res,
        400,
        "VALIDATION_ERROR",
        `maximum image limit is ${propertyModel.MAX_PROPERTY_IMAGES}`,
      );
    }

    const uploaded = [];
    for (const f of files) {
      if (!f || !f.buffer) continue;
      const typeCheck = validatePropertyImageFile(f.originalname, f.mimetype);
      if (!typeCheck.ok) {
        return sendError(res, 400, "VALIDATION_ERROR", typeCheck.message);
      }

      let processed;
      try {
        processed = await processPropertyImageBuffer(f.buffer);
      } catch (e) {
        const mapped = mapImagePipelineError(e);
        return sendError(res, mapped.status, mapped.code, mapped.message);
      }
      try {
        await optionalExtraImageModeration(processed.buffer, { property_id: propertyId });
      } catch (e) {
        const mapped = mapImagePipelineError(e);
        return sendError(res, mapped.status, mapped.code, mapped.message);
      }
      let imageUrl = "";
      if (cloudinaryConfig.isConfigured()) {
        try {
          imageUrl = await cloudinaryConfig.uploadPropertyImageBuffer(processed.buffer, processed.mimetype);
        } catch (e) {
          imageUrl = await persistProcessedImageLocally(req, propertyId, processed);
        }
      } else {
        imageUrl = await persistProcessedImageLocally(req, propertyId, processed);
      }
      const { is_cover: isCover } = await propertyModel.insertPropertyImage(propertyId, imageUrl);
      uploaded.push({ image_url: imageUrl, is_cover: isCover });
    }

    return sendSuccess(res, 201, { uploaded });
  } catch (err) {
    console.error("upload property images batch error", err);
    const mapped = mapListDbError(err);
    return sendError(res, mapped.status, mapped.code, mapped.message);
  }
}

/**
 * GET /api/properties/:id/images — owner seller only
 */
async function listImagesForOwner(req, res) {
  const propertyId = parsePropertyIdParam(req.params.id);
  if (propertyId == null) {
    return sendError(res, 400, "VALIDATION_ERROR", "invalid property id");
  }
  const ownerId = req.user && req.user.id;
  if (ownerId == null) {
    return sendError(res, 401, "UNAUTHORIZED", "authentication required");
  }

  try {
    const property = await propertyModel.findActivePropertyByOwner(propertyId, ownerId);
    if (!property) {
      return sendError(res, 404, "NOT_FOUND", "property not found or access denied");
    }
    const images = await propertyModel.findPropertyImagesByPropertyId(propertyId);
    return sendSuccess(res, 200, { images });
  } catch (err) {
    console.error("list property images error", err);
    const mapped = mapListDbError(err);
    return sendError(res, mapped.status, mapped.code, mapped.message);
  }
}

/**
 * PUT /api/properties/:id/images/:imageId/cover — owner seller only
 */
async function setCoverImage(req, res) {
  const propertyId = parsePropertyIdParam(req.params.id);
  const imageId = parseImageIdParam(req.params.imageId);
  if (propertyId == null || imageId == null) {
    return sendError(res, 400, "VALIDATION_ERROR", "invalid id");
  }
  const ownerId = req.user && req.user.id;
  if (ownerId == null) {
    return sendError(res, 401, "UNAUTHORIZED", "authentication required");
  }

  try {
    const property = await propertyModel.findActivePropertyByOwner(propertyId, ownerId);
    if (!property) {
      return sendError(res, 404, "NOT_FOUND", "property not found or access denied");
    }
    const ok = await propertyModel.setCoverImage(propertyId, imageId);
    if (!ok) return sendError(res, 404, "NOT_FOUND", "image not found");
    return sendSuccess(res, 200, { updated: true });
  } catch (err) {
    console.error("set cover image error", err);
    const mapped = mapListDbError(err);
    return sendError(res, mapped.status, mapped.code, mapped.message);
  }
}

/**
 * DELETE /api/properties/:id/images/:imageId — owner seller only
 */
async function deleteImage(req, res) {
  const propertyId = parsePropertyIdParam(req.params.id);
  const imageId = parseImageIdParam(req.params.imageId);
  if (propertyId == null || imageId == null) {
    return sendError(res, 400, "VALIDATION_ERROR", "invalid id");
  }
  const ownerId = req.user && req.user.id;
  if (ownerId == null) {
    return sendError(res, 401, "UNAUTHORIZED", "authentication required");
  }

  try {
    const property = await propertyModel.findActivePropertyByOwner(propertyId, ownerId);
    if (!property) {
      return sendError(res, 404, "NOT_FOUND", "property not found or access denied");
    }
    const result = await propertyModel.deletePropertyImage(propertyId, imageId);
    if (result === "not_found") return sendError(res, 404, "NOT_FOUND", "image not found");
    return sendSuccess(res, 200, { deleted: true });
  } catch (err) {
    console.error("delete property image error", err);
    const mapped = mapListDbError(err);
    return sendError(res, mapped.status, mapped.code, mapped.message);
  }
}

/**
 * PUT /api/properties/:id/images/:imageId/move — owner seller only
 * Body: { direction: "left" | "right" }
 */
async function moveImage(req, res) {
  const propertyId = parsePropertyIdParam(req.params.id);
  const imageId = parseImageIdParam(req.params.imageId);
  if (propertyId == null || imageId == null) {
    return sendError(res, 400, "VALIDATION_ERROR", "invalid id");
  }
  const ownerId = req.user && req.user.id;
  if (ownerId == null) {
    return sendError(res, 401, "UNAUTHORIZED", "authentication required");
  }
  const direction = req && req.body ? String(req.body.direction ?? "").toLowerCase() : "";
  if (direction !== "left" && direction !== "right") {
    return sendError(res, 400, "VALIDATION_ERROR", "direction must be left or right");
  }

  try {
    const property = await propertyModel.findActivePropertyByOwner(propertyId, ownerId);
    if (!property) {
      return sendError(res, 404, "NOT_FOUND", "property not found or access denied");
    }
    const result = await propertyModel.movePropertyImage(propertyId, imageId, direction);
    if (result === "not_found") return sendError(res, 404, "NOT_FOUND", "image not found");
    return sendSuccess(res, 200, { moved: result === "moved" });
  } catch (err) {
    console.error("move property image error", err);
    const mapped = mapListDbError(err);
    return sendError(res, mapped.status, mapped.code, mapped.message);
  }
}

/**
 * DELETE /api/properties/:id — soft delete, owner only
 */
async function softDeleteById(req, res) {
  const propertyId = parsePropertyIdParam(req.params.id);
  if (propertyId == null) {
    return sendError(res, 400, "VALIDATION_ERROR", "invalid property id");
  }

  const ownerId = req.user && req.user.id;
  if (ownerId == null) {
    return sendError(res, 401, "UNAUTHORIZED", "authentication required");
  }

  try {
    const affected = await propertyModel.softDeletePropertyByOwner(propertyId, ownerId);
    if (affected === 0) {
      return sendError(res, 404, "NOT_FOUND", "property not found or access denied");
    }
    return sendSuccess(res, 200, { deleted: true });
  } catch (err) {
    console.error("soft delete property error", err);
    const mapped = mapListDbError(err);
    return sendError(res, mapped.status, mapped.code, mapped.message);
  }
}

module.exports = {
  create,
  list,
  getBySlug,
  listMine,
  updateById,
  listImagesForOwner,
  uploadPropertyImage,
  uploadPropertyImagesBatch,
  setCoverImage,
  deleteImage,
  moveImage,
  softDeleteById,
};

