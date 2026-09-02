import { validateDataset, sanitizeFilename, generateDatasetId } from "./validator.js";
import assert from "assert";

console.log("==================================================");
console.log("  FORENSIAI MODULE 1: VALIDATION SUITE START");
console.log("==================================================\n");

let passedCount = 0;
let totalCount = 0;

function runTest(testName, testFn) {
  totalCount++;
  try {
    testFn();
    console.log(`  ✅ PASS: ${testName}`);
    passedCount++;
  } catch (err) {
    console.error(`  ❌ FAIL: ${testName}`);
    console.error(`     Error: ${err.message}\n`);
  }
}

// -------------------------------------------------------------
// Test 1: Filename Sanitization & Path Traversal Prevention
// -------------------------------------------------------------
runTest("Sanitize Filename - Path Traversal & Special Characters", () => {
  assert.strictEqual(sanitizeFilename("../../etc/passwd.csv"), "passwd.csv");
  assert.strictEqual(sanitizeFilename("C:\\Windows\\System32\\bad.csv"), "bad.csv");
  assert.strictEqual(sanitizeFilename("normal_telemetry.csv"), "normal_telemetry.csv");
  assert.strictEqual(sanitizeFilename("malicious\0file.csv"), "maliciousfile.csv");
  assert.strictEqual(sanitizeFilename("no_extension"), "no_extension.csv");
  const datasetId = generateDatasetId();
  assert.ok(datasetId.startsWith("ds_"), "Dataset ID should start with ds_");
});

// -------------------------------------------------------------
// Test 2: Valid CSV
// -------------------------------------------------------------
runTest("Valid Forensic CSV", () => {
  const csvContent = 
`timestamp,sourceIp,destinationIp,userId,action,category
2026-09-02T10:00:00Z,192.168.1.100,10.0.0.5,admin,Login,Authentication
2026-09-02T10:05:00Z,192.168.1.105,10.0.0.12,analyst1,DataTransfer,Exfiltration`;

  const result = validateDataset(csvContent, "valid_telemetry.csv");
  assert.strictEqual(result.isValid, true);
  assert.strictEqual(result.status, "VALID");
  assert.ok(result.datasetId && result.datasetId.startsWith("ds_"));
  assert.strictEqual(result.rowCount, 2);
  assert.strictEqual(result.columnCount, 6);
  assert.deepStrictEqual(result.columns, ["timestamp", "sourceIp", "destinationIp", "userId", "action", "category"]);
  assert.strictEqual(result.checks.fileType.passed, true);
  assert.strictEqual(result.checks.encoding.passed, true);
  assert.strictEqual(result.checks.csvStructure.passed, true);
  assert.strictEqual(result.checks.columns.passed, true);
  assert.strictEqual(result.checks.rows.passed, true);
  assert.strictEqual(result.errors.length, 0);
});

// -------------------------------------------------------------
// Test 3: Empty CSV (0 bytes or blank)
// -------------------------------------------------------------
runTest("Empty CSV - 0 bytes", () => {
  const result = validateDataset("", "empty_file.csv");
  assert.strictEqual(result.isValid, false);
  assert.strictEqual(result.status, "ERROR");
  assert.ok(result.errors.some(e => e.code === "EMPTY_FILE"));
  assert.strictEqual(result.checks.fileSize.passed, false);
});

runTest("Empty CSV - Whitespace only", () => {
  const result = validateDataset("   \n\n\t  \r\n  ", "whitespace_only.csv");
  assert.strictEqual(result.isValid, false);
  assert.strictEqual(result.status, "INVALID");
  assert.ok(result.errors.some(e => e.code === "EMPTY_FILE"));
});

// -------------------------------------------------------------
// Test 4: Malformed CSV (Inconsistent column count / unclosed quotes)
// -------------------------------------------------------------
runTest("Malformed CSV - Mismatched row column counts", () => {
  const csvContent = 
`timestamp,sourceIp,destinationIp,action
2026-09-02T10:00:00Z,192.168.1.1,10.0.0.1,Login
2026-09-02T10:01:00Z,192.168.1.2
2026-09-02T10:02:00Z,192.168.1.3,10.0.0.3,Download,ExtraField1,ExtraField2`;

  const result = validateDataset(csvContent, "malformed_rows.csv");
  assert.strictEqual(result.isValid, false);
  assert.strictEqual(result.status, "INVALID");
  assert.ok(result.errors.some(e => e.code === "MALFORMED_CSV"));
  assert.strictEqual(result.checks.csvStructure.passed, false);
});

runTest("Malformed CSV - Unclosed Quotes", () => {
  const csvContent = 
`timestamp,sourceIp,destinationIp,action
2026-09-02T10:00:00Z,"192.168.1.1,10.0.0.1,Login`;

  const result = validateDataset(csvContent, "unclosed_quotes.csv");
  assert.strictEqual(result.isValid, false);
  assert.ok(result.errors.some(e => e.code === "MALFORMED_CSV"));
});

// -------------------------------------------------------------
// Test 5: Oversized File (boundary test)
// -------------------------------------------------------------
runTest("Oversized File - Exceeds configured limit", () => {
  const csvContent = "timestamp,sourceIp\n2026-09-02,1.1.1.1\n";
  // Set tiny limit for testing
  const result = validateDataset(csvContent, "large_file.csv", { maxSizeBytes: 10 });
  assert.strictEqual(result.isValid, false);
  assert.strictEqual(result.status, "ERROR");
  assert.ok(result.errors.some(e => e.code === "FILE_TOO_LARGE"));
  assert.strictEqual(result.checks.fileSize.passed, false);
});

// -------------------------------------------------------------
// Test 6: Invalid Extension
// -------------------------------------------------------------
runTest("Invalid File Extension - .exe, .json, .py, .pdf", () => {
  const result1 = validateDataset("timestamp,ip\n2026,1.1.1.1", "malware.exe");
  assert.strictEqual(result1.isValid, false);
  assert.strictEqual(result1.status, "ERROR");
  assert.ok(result1.errors.some(e => e.code === "INVALID_EXTENSION"));

  const result2 = validateDataset("{}", "data.json");
  assert.strictEqual(result2.isValid, false);
  assert.strictEqual(result2.status, "ERROR");
  assert.ok(result2.errors.some(e => e.code === "INVALID_EXTENSION"));
});

// -------------------------------------------------------------
// Test 7: Duplicate Column Names
// -------------------------------------------------------------
runTest("Duplicate Columns in Header", () => {
  const csvContent = 
`timestamp,sourceIp,action,sourceIp,timestamp
2026-09-02,192.168.1.1,Login,192.168.1.1,2026-09-02`;

  const result = validateDataset(csvContent, "duplicates.csv");
  assert.strictEqual(result.isValid, false);
  assert.strictEqual(result.status, "INVALID");
  assert.ok(result.errors.some(e => e.code === "DUPLICATE_COLUMNS"));
  assert.strictEqual(result.checks.columns.passed, false);
  assert.ok(result.checks.columns.duplicates.length > 0);
});

// -------------------------------------------------------------
// Test 8: Invalid Encoding / Binary File
// -------------------------------------------------------------
runTest("Invalid Encoding - Binary bytes with nulls", () => {
  const binaryBuffer = Buffer.from([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52
  ]);
  const result = validateDataset(binaryBuffer, "fake_image.csv");
  assert.strictEqual(result.isValid, false);
  assert.strictEqual(result.status, "ERROR");
  assert.ok(result.errors.some(e => e.code === "INVALID_ENCODING"));
  assert.strictEqual(result.checks.encoding.passed, false);
});

// -------------------------------------------------------------
// Test 9: Minimum Rows & Columns Thresholds
// -------------------------------------------------------------
runTest("Minimum Columns Check - Header with only 1 column", () => {
  const csvContent = "single_column_only\nvalue1\nvalue2";
  const result = validateDataset(csvContent, "single_col.csv", { minCols: 2 });
  assert.strictEqual(result.isValid, false);
  assert.strictEqual(result.status, "INVALID");
  assert.ok(result.errors.some(e => e.code === "INSUFFICIENT_COLUMNS"));
  assert.strictEqual(result.checks.columns.passed, false);
});

runTest("Minimum Rows Check - Header only with 0 data rows", () => {
  const csvContent = "timestamp,sourceIp,destinationIp";
  const result = validateDataset(csvContent, "header_only.csv", { minRows: 1 });
  assert.strictEqual(result.isValid, false);
  assert.strictEqual(result.status, "INVALID");
  assert.ok(result.errors.some(e => e.code === "INSUFFICIENT_ROWS"));
  assert.strictEqual(result.checks.rows.passed, false);
});

// -------------------------------------------------------------
// Test 10: Warning Status - Valid structure with non-standard schema
// -------------------------------------------------------------
runTest("Warning Status - Valid structure with non-forensic generic columns", () => {
  const csvContent = 
`product_id,price,quantity
101,29.99,5
102,49.99,2`;

  const result = validateDataset(csvContent, "ecommerce.csv");
  assert.strictEqual(result.isValid, true);
  assert.strictEqual(result.status, "WARNING");
  assert.ok(result.warnings.some(w => w.code === "NON_STANDARD_FORENSIC_SCHEMA"));
  assert.ok(result.datasetId.startsWith("ds_"));
  assert.strictEqual(result.rowCount, 2);
  assert.strictEqual(result.columnCount, 3);
});

console.log("\n==================================================");
console.log(`  RESULTS: ${passedCount} / ${totalCount} tests passed.`);
console.log("==================================================");

if (passedCount !== totalCount) {
  process.exit(1);
} else {
  console.log("  ALL TESTS PASSED SUCCESSFULLY! 🚀\n");
}
