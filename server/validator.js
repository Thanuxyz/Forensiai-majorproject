import path from "path";
import crypto from "crypto";

/**
 * Strips path traversal sequences, null bytes, special characters,
 * and ensures a safe, non-executable .csv filename.
 * Never exposes server filesystem paths.
 */
export function sanitizeFilename(rawFilename) {
  if (!rawFilename || typeof rawFilename !== "string") {
    return `dataset_${Date.now()}.csv`;
  }

  // Extract base filename (removes directory components)
  let name = path.basename(rawFilename);

  // Remove null bytes and non-printable control characters
  name = name.replace(/\0/g, "").replace(/[\x00-\x1F\x7F]/g, "");

  // Remove path traversal and illegal characters
  name = name.replace(/(\.\.[\/\\])+/g, "").replace(/[^a-zA-Z0-9._-]/g, "_");

  // Prevent hidden dotfiles or consecutive dots
  name = name.replace(/^\.+/, "").replace(/\.{2,}/g, ".");

  // Enforce .csv extension safely
  if (!name.toLowerCase().endsWith(".csv")) {
    name = `${name}.csv`;
  }

  // Truncate if excessively long
  if (name.length > 120) {
    const ext = ".csv";
    name = name.substring(0, 120 - ext.length) + ext;
  }

  return name || `dataset_${Date.now()}.csv`;
}

/**
 * Generates a unique, non-guessable dataset identifier.
 */
export function generateDatasetId() {
  const timestamp = Date.now().toString(36);
  const randomHex = crypto.randomBytes(4).toString("hex");
  return `ds_${timestamp}_${randomHex}`;
}

/**
 * Parses raw CSV text into structured rows adhering to RFC 4180 rules.
 * Handles quoted fields, escaped quotes, commas, and multiline cells.
 */
export function parseCSVText(csvText, delimiter = ",") {
  const rows = [];
  let currentRow = [];
  let currentField = "";
  let inQuotes = false;
  let hasUnclosedQuote = false;

  for (let i = 0; i < csvText.length; i++) {
    const char = csvText[i];
    const nextChar = csvText[i + 1];

    if (char === '"') {
      if (inQuotes && nextChar === '"') {
        currentField += '"';
        i++; // Skip escaped quote
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === delimiter && !inQuotes) {
      currentRow.push(currentField);
      currentField = "";
    } else if ((char === "\r" || char === "\n") && !inQuotes) {
      // Handle CRLF or LF
      if (char === "\r" && nextChar === "\n") {
        i++;
      }
      currentRow.push(currentField);
      // Only push non-empty rows or if it has multiple fields
      if (currentRow.length > 1 || (currentRow.length === 1 && currentRow[0].trim() !== "")) {
        rows.push(currentRow);
      }
      currentRow = [];
      currentField = "";
    } else {
      currentField += char;
    }
  }

  // Push trailing field/row if present
  if (currentField !== "" || currentRow.length > 0) {
    currentRow.push(currentField);
    if (currentRow.length > 1 || (currentRow.length === 1 && currentRow[0].trim() !== "")) {
      rows.push(currentRow);
    }
  }

  if (inQuotes) {
    hasUnclosedQuote = true;
  }

  return { rows, hasUnclosedQuote };
}

/**
 * Detects the most probable delimiter in the first line.
 */
export function detectDelimiter(text) {
  const firstLine = text.split(/\r?\n/)[0] || "";
  const delimiters = [",", "\t", ";", "|"];
  let bestDelimiter = ",";
  let maxCount = -1;

  for (const delim of delimiters) {
    // Count occurrences outside quotes
    let count = 0;
    let inQuotes = false;
    for (let i = 0; i < firstLine.length; i++) {
      if (firstLine[i] === '"') inQuotes = !inQuotes;
      else if (firstLine[i] === delim && !inQuotes) count++;
    }
    if (count > maxCount) {
      maxCount = count;
      bestDelimiter = delim;
    }
  }

  return bestDelimiter;
}

/**
 * Validates a dataset buffer or string against comprehensive forensic validation rules.
 * 
 * @param {Buffer|string} input - File content as Buffer or String
 * @param {string} originalFilename - Original filename before upload
 * @param {object} options - Optional validation parameters
 * @returns {object} Validation result and metadata
 */
export function validateDataset(input, originalFilename = "dataset.csv", options = {}) {
  const {
    maxSizeBytes = 500 * 1024 * 1024, // 500MB
    minRows = 1,
    minCols = 2
  } = options;

  const errors = [];
  const warnings = [];
  const checks = {
    fileType: { passed: false, message: "" },
    fileSize: { passed: false, message: "" },
    encoding: { passed: false, message: "" },
    csvStructure: { passed: false, message: "" },
    columns: { passed: false, count: 0, duplicates: [], message: "" },
    rows: { passed: false, count: 0, message: "" }
  };

  const sanitizedName = sanitizeFilename(originalFilename);
  const buffer = Buffer.isBuffer(input) ? input : Buffer.from(input || "", "utf8");
  const fileSize = buffer.length;

  // 1. File Type & Extension Check
  const lowerOriginal = (originalFilename || "").toLowerCase().trim();
  const hasCsvExtension = lowerOriginal.endsWith(".csv");
  if (!hasCsvExtension) {
    errors.push({
      code: "INVALID_EXTENSION",
      message: `Invalid file extension "${path.extname(originalFilename)}". Only .csv files are permitted.`
    });
    checks.fileType = {
      passed: false,
      message: "Rejected: File does not have a .csv extension."
    };
  } else {
    checks.fileType = {
      passed: true,
      message: "Valid CSV file extension (.csv)."
    };
  }

  // 2. File Size & Empty Check
  if (fileSize === 0) {
    errors.push({
      code: "EMPTY_FILE",
      message: "Uploaded file is empty (0 bytes)."
    });
    checks.fileSize = {
      passed: false,
      message: "Failed: File is empty (0 bytes)."
    };
  } else if (fileSize > maxSizeBytes) {
    const limitMB = (maxSizeBytes / (1024 * 1024)).toFixed(0);
    errors.push({
      code: "FILE_TOO_LARGE",
      message: `File size (${(fileSize / (1024 * 1024)).toFixed(2)} MB) exceeds maximum allowed limit of ${limitMB} MB.`
    });
    checks.fileSize = {
      passed: false,
      message: `Failed: File exceeds ${limitMB} MB limit.`
    };
  } else {
    checks.fileSize = {
      passed: true,
      message: `Valid size (${(fileSize / 1024).toFixed(2)} KB).`
    };
  }

  // Stop early if file size is 0 or extension is invalid
  if (fileSize === 0 || errors.some(e => e.code === "INVALID_EXTENSION")) {
    return buildResult({
      sanitizedName,
      fileSize,
      rowCount: 0,
      columnCount: 0,
      columns: [],
      checks,
      errors,
      warnings,
      status: "ERROR"
    });
  }

  // 3. Character Encoding & Binary File Detection
  // Check the first 8KB for null bytes and high binary control character density
  const sampleSize = Math.min(buffer.length, 8192);
  let binaryCharsCount = 0;
  for (let i = 0; i < sampleSize; i++) {
    const byte = buffer[i];
    // Check for null byte
    if (byte === 0x00) {
      binaryCharsCount += 10; // Heavily penalize null bytes
    } else if ((byte < 0x09 || (byte > 0x0a && byte < 0x0d) || (byte > 0x0d && byte < 0x20)) && byte !== 0x1b) {
      binaryCharsCount++;
    }
  }

  if (binaryCharsCount > sampleSize * 0.05 || buffer.includes(0x00)) {
    errors.push({
      code: "INVALID_ENCODING",
      message: "Invalid file encoding or binary content detected. Uploaded file must be UTF-8/ASCII plain text CSV."
    });
    checks.encoding = {
      passed: false,
      message: "Failed: Binary content or non-text byte sequence detected."
    };
    return buildResult({
      sanitizedName,
      fileSize,
      rowCount: 0,
      columnCount: 0,
      columns: [],
      checks,
      errors,
      warnings,
      status: "ERROR"
    });
  }

  // Decode UTF-8 string safely
  let text = "";
  try {
    text = buffer.toString("utf8");
    checks.encoding = {
      passed: true,
      message: "Valid UTF-8 plain text encoding."
    };
  } catch (err) {
    errors.push({
      code: "ENCODING_DECODE_ERROR",
      message: "Failed to decode file text as UTF-8."
    });
    checks.encoding = {
      passed: false,
      message: "Failed: UTF-8 decoding error."
    };
    return buildResult({
      sanitizedName,
      fileSize,
      rowCount: 0,
      columnCount: 0,
      columns: [],
      checks,
      errors,
      warnings,
      status: "ERROR"
    });
  }

  // Check if text content is purely whitespace
  if (!text.trim()) {
    errors.push({
      code: "EMPTY_FILE",
      message: "CSV file contains only whitespace or blank lines."
    });
    checks.csvStructure = {
      passed: false,
      message: "Failed: File contains no content."
    };
    return buildResult({
      sanitizedName,
      fileSize,
      rowCount: 0,
      columnCount: 0,
      columns: [],
      checks,
      errors,
      warnings,
      status: "INVALID"
    });
  }

  // 4. CSV Structure Parsing
  const delimiter = detectDelimiter(text);
  const { rows, hasUnclosedQuote } = parseCSVText(text, delimiter);

  if (hasUnclosedQuote) {
    errors.push({
      code: "MALFORMED_CSV",
      message: "CSV contains unclosed quotation marks, causing structural corruption."
    });
  }

  if (!rows || rows.length === 0) {
    errors.push({
      code: "EMPTY_CSV",
      message: "No tabular CSV data could be parsed."
    });
    checks.csvStructure = {
      passed: false,
      message: "Failed: No readable CSV rows found."
    };
    return buildResult({
      sanitizedName,
      fileSize,
      rowCount: 0,
      columnCount: 0,
      columns: [],
      checks,
      errors,
      warnings,
      status: "INVALID"
    });
  }

  // 5. Header & Column Analysis
  const rawHeaders = rows[0].map(h => (h !== undefined && h !== null ? String(h).trim() : ""));
  const columnCount = rawHeaders.length;
  checks.columns.count = columnCount;

  // Minimum columns requirement
  if (columnCount < minCols) {
    errors.push({
      code: "INSUFFICIENT_COLUMNS",
      message: `CSV must contain at least ${minCols} columns for forensic analysis. Found ${columnCount} column(s).`
    });
    checks.columns.passed = false;
    checks.columns.message = `Failed: Only ${columnCount} column(s) detected (minimum ${minCols} required).`;
  }

  // Duplicate column detection
  const seenColumns = new Map();
  const duplicateColumns = [];
  rawHeaders.forEach((col, index) => {
    const normalized = col.toLowerCase();
    if (seenColumns.has(normalized)) {
      duplicateColumns.push(col || `(Column ${index + 1})`);
    } else {
      seenColumns.set(normalized, index);
    }
  });

  if (duplicateColumns.length > 0) {
    errors.push({
      code: "DUPLICATE_COLUMNS",
      message: `Duplicate column names detected: ${[...new Set(duplicateColumns)].join(", ")}.`
    });
    checks.columns.duplicates = [...new Set(duplicateColumns)];
    checks.columns.passed = false;
  }

  // Empty header name check
  const emptyHeaders = rawHeaders.filter(h => h === "");
  if (emptyHeaders.length > 0) {
    warnings.push({
      code: "EMPTY_HEADER_NAME",
      message: `Found ${emptyHeaders.length} unnamed or blank column header(s).`
    });
  }

  if (duplicateColumns.length === 0 && columnCount >= minCols) {
    checks.columns.passed = true;
    checks.columns.message = `Header contains ${columnCount} unique column(s).`;
  }

  // 6. Row Consistency & Minimum Rows Check
  const dataRows = rows.slice(1);
  const rowCount = dataRows.length;
  checks.rows.count = rowCount;

  if (rowCount < minRows) {
    errors.push({
      code: "INSUFFICIENT_ROWS",
      message: `CSV must contain at least ${minRows} data row(s) (excluding header). Found ${rowCount} rows.`
    });
    checks.rows.passed = false;
    checks.rows.message = `Failed: 0 data rows found.`;
  } else {
    checks.rows.passed = true;
    checks.rows.message = `Contains ${rowCount} data row(s).`;
  }

  // Row Column Count Consistency Check (Malformed rows)
  let malformedRowCount = 0;
  const malformedExamples = [];
  for (let i = 0; i < dataRows.length; i++) {
    const row = dataRows[i];
    if (row.length !== columnCount) {
      malformedRowCount++;
      if (malformedExamples.length < 3) {
        malformedExamples.push(`Row ${i + 2}: expected ${columnCount} fields, found ${row.length}`);
      }
    }
  }

  if (malformedRowCount > 0) {
    errors.push({
      code: "MALFORMED_CSV",
      message: `CSV is malformed. ${malformedRowCount} row(s) have inconsistent column counts (${malformedExamples.join("; ")}).`
    });
    checks.csvStructure = {
      passed: false,
      message: `Failed: ${malformedRowCount} malformed row(s) with mismatched field counts.`
    };
  } else {
    checks.csvStructure = {
      passed: true,
      message: "Valid CSV delimiter structure and consistent field counts."
    };
  }

  // 7. Forensic Telemetry Heuristic Warnings
  const forensicFieldMatches = rawHeaders.filter(header => {
    return /timestamp|time|date|ip|src|source|dst|dest|user|account|action|event|label|attack|threat|risk|protocol|port/i.test(header);
  });

  if (forensicFieldMatches.length === 0 && errors.length === 0) {
    warnings.push({
      code: "NON_STANDARD_FORENSIC_SCHEMA",
      message: "No standard forensic telemetry headers (e.g., timestamp, sourceIp, userId, action) were detected. Custom field mapping will apply."
    });
  }

  // Determine overall status
  let finalStatus = "VALID";
  if (errors.length > 0) {
    const isCritical = errors.some(e => 
      e.code === "INVALID_EXTENSION" || 
      e.code === "FILE_TOO_LARGE" || 
      e.code === "INVALID_ENCODING"
    );
    finalStatus = isCritical ? "ERROR" : "INVALID";
  } else if (warnings.length > 0) {
    finalStatus = "WARNING";
  }

  return buildResult({
    sanitizedName,
    fileSize,
    rowCount,
    columnCount,
    columns: rawHeaders,
    checks,
    errors,
    warnings,
    status: finalStatus
  });
}

/**
 * Builds standard validation response payload.
 */
function buildResult({
  sanitizedName,
  fileSize,
  rowCount,
  columnCount,
  columns,
  checks,
  errors,
  warnings,
  status
}) {
  const isValid = status === "VALID" || status === "WARNING";
  const datasetId = isValid ? generateDatasetId() : null;

  return {
    isValid,
    status, // 'VALID' | 'WARNING' | 'INVALID' | 'ERROR'
    datasetId,
    filename: sanitizedName,
    fileSize,
    rowCount,
    columnCount,
    columns: columns || [],
    checks,
    errors,
    warnings,
    uploadTimestamp: new Date().toISOString()
  };
}
