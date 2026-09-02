/**
 * FORENSIAI MODULE 3: PREPROCESSING PIPELINE TEST SUITE
 * 
 * Verifies:
 * 1. Train/Test split with zero data leakage
 * 2. Missing numerical value imputation
 * 3. Infinity & extreme value safe handling
 * 4. Missing categorical values handling
 * 5. Unknown categorical values during inference (handle_unknown='ignore')
 * 6. Timestamp semantic feature derivation
 * 7. Identifier detection and exclusion
 * 8. Schema mismatch and column reordering robustness
 * 9. Train / inference consistency
 * 10. Pipeline serialization and deserialization fidelity
 */

import { MLPreprocessingPipeline, trainTestSplit } from "./preprocessing.js";
import assert from "assert";

console.log("==================================================");
console.log("  FORENSIAI MODULE 3: PREPROCESSING SUITE START");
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
// Test 1: Zero-Leakage Train/Test Split
// -------------------------------------------------------------
runTest("1. Zero-Leakage Train/Test Splitting", () => {
  const data = [
    { id: 1, bytes: 100, label: "Normal" },
    { id: 2, bytes: 200, label: "Normal" },
    { id: 3, bytes: 300, label: "Attack" },
    { id: 4, bytes: 400, label: "Normal" },
    { id: 5, bytes: 500, label: "Attack" },
    { id: 6, bytes: 600, label: "Normal" },
    { id: 7, bytes: 700, label: "Attack" },
    { id: 8, bytes: 800, label: "Normal" },
    { id: 9, bytes: 900, label: "Attack" },
    { id: 10, bytes: 1000, label: "Attack" }
  ];

  const { trainRows, testRows, splitStats } = trainTestSplit(data, {
    testSize: 0.2,
    randomSeed: 42,
    targetColumn: "label"
  });

  assert.strictEqual(splitStats.totalRows, 10);
  assert.strictEqual(trainRows.length + testRows.length, 10);
  assert.strictEqual(testRows.length, 2);
  assert.strictEqual(trainRows.length, 8);

  // Verify no overlap in IDs between train and test
  const trainIds = new Set(trainRows.map(r => r.id));
  const testIds = new Set(testRows.map(r => r.id));
  for (const id of testIds) {
    assert.strictEqual(trainIds.has(id), false, `ID ${id} leaked between train and test!`);
  }
});

// -------------------------------------------------------------
// Test 2: Missing Numerical Values Imputation
// -------------------------------------------------------------
runTest("2. Missing Numerical Values Imputation", () => {
  // Train data numbers: 10, 20, 30, 40, 50 -> Median = 30
  const trainData = [
    { score: 10, cat: "A", label: "Normal" },
    { score: 20, cat: "A", label: "Normal" },
    { score: 30, cat: "B", label: "Attack" },
    { score: 40, cat: "B", label: "Attack" },
    { score: 50, cat: "A", label: "Normal" }
  ];

  const pipeline = new MLPreprocessingPipeline({
    scalerType: "None", // Keep raw values for inspection
    imputerStrategy: "median"
  });

  pipeline.fit(trainData, "label");
  assert.strictEqual(pipeline.numericalParams["score"].median, 30);

  // Transform test sample with missing/null/NaN score
  const testSample = [
    { score: null, cat: "A" },
    { score: "NaN", cat: "B" },
    { score: "", cat: "A" }
  ];

  const res = pipeline.transform(testSample);
  assert.strictEqual(res.rowCount, 3);
  // score is first feature -> should be imputed with train median (30)
  assert.strictEqual(res.X[0][0], 30);
  assert.strictEqual(res.X[1][0], 30);
  assert.strictEqual(res.X[2][0], 30);
});

// -------------------------------------------------------------
// Test 3: Infinity and Extreme Value Safe Handling
// -------------------------------------------------------------
runTest("3. Infinity & Extreme Value Handling", () => {
  const trainData = [
    { latency: 10 },
    { latency: 20 },
    { latency: 30 },
    { latency: 40 }
  ];

  const pipeline = new MLPreprocessingPipeline({ scalerType: "None" });
  pipeline.fit(trainData);

  const testInfinities = [
    { latency: Infinity },
    { latency: -Infinity },
    { latency: "+inf" },
    { latency: "-infinity" }
  ];

  const res = pipeline.transform(testInfinities);
  assert.strictEqual(res.rowCount, 4);

  // Check that no NaN exists and infinities are safely clamped to finite max/min
  assert.strictEqual(res.X[0][0], 40); // Clamped to training max
  assert.strictEqual(res.X[1][0], 10); // Clamped to training min
  assert.strictEqual(res.X[2][0], 40);
  assert.strictEqual(res.X[3][0], 10);
});

// -------------------------------------------------------------
// Test 4: Missing Categorical Value Imputation
// -------------------------------------------------------------
runTest("4. Missing Categorical Values Handling", () => {
  const trainData = [
    { protocol: "TCP", label: "Normal" },
    { protocol: "UDP", label: "Normal" },
    { protocol: null, label: "Attack" } // Has missing in train
  ];

  const pipeline = new MLPreprocessingPipeline();
  pipeline.fit(trainData, "label");

  assert.ok(pipeline.categoricalParams["protocol"].categories.includes("missing"));

  const testSample = [
    { protocol: "" },
    { protocol: "missing" },
    { protocol: "?" }
  ];

  const res = pipeline.transform(testSample);
  assert.strictEqual(res.rowCount, 3);
  // Verify one-hot vector is valid and does not contain NaN
  res.X.forEach(vec => {
    assert.strictEqual(vec.every(v => !isNaN(v)), true);
  });
});

// -------------------------------------------------------------
// Test 5: Unknown Categorical Values During Inference (handle_unknown='ignore')
// -------------------------------------------------------------
runTest("5. Unknown Categorical Values Safety (No NaN / Zero Vector)", () => {
  const trainData = [
    { protocol: "TCP", label: "Normal" },
    { protocol: "UDP", label: "Normal" },
    { protocol: "ICMP", label: "Attack" }
  ];

  const pipeline = new MLPreprocessingPipeline();
  pipeline.fit(trainData, "label");

  // Inference row with a brand new, unseen category "SCTP_CUSTOM"
  const inferenceData = [
    { protocol: "SCTP_CUSTOM" },
    { protocol: "UNKNOWN_PROTOCOL_123" }
  ];

  const res = pipeline.transform(inferenceData);
  assert.strictEqual(res.rowCount, 2);

  // In one-hot encoding, unknown categories must yield an all-zero vector for categorical features
  res.X.forEach(featureVector => {
    assert.strictEqual(featureVector.every(v => v === 0), true, "Unknown category should result in all 0s");
  });
});

// -------------------------------------------------------------
// Test 6: Timestamp Semantic Feature Derivation
// -------------------------------------------------------------
runTest("6. Timestamp Semantic Feature Extraction (Hour, Weekday, Day, Weekend)", () => {
  const trainData = [
    { timestamp: "2026-09-02T14:30:00Z", label: "Normal" }, // Wednesday 14:00 (weekday 3)
    { timestamp: "2026-09-06T08:00:00Z", label: "Attack" }  // Sunday 08:00 (weekday 0, weekend)
  ];

  const pipeline = new MLPreprocessingPipeline({ extractTimestampFeatures: true });
  pipeline.fit(trainData, "label");

  assert.ok(pipeline.featureSchema.includes("timestamp__hour"));
  assert.ok(pipeline.featureSchema.includes("timestamp__weekday"));
  assert.ok(pipeline.featureSchema.includes("timestamp__day"));
  assert.ok(pipeline.featureSchema.includes("timestamp__is_weekend"));

  // Transform a Sunday event
  const sundayEvent = [{ timestamp: "2026-09-06T12:00:00Z" }];
  const res = pipeline.transform(sundayEvent);
  assert.strictEqual(res.rowCount, 1);

  // Check Sunday is weekend (1)
  const isWeekendIdx = pipeline.featureSchema.indexOf("timestamp__is_weekend");
  assert.strictEqual(res.X[0][isWeekendIdx], 1);
});

// -------------------------------------------------------------
// Test 7: Identifier Detection & Auto-Exclusion
// -------------------------------------------------------------
runTest("7. Identifier Detection and Exclusion", () => {
  const trainData = [
    { id: "uuid-001", hash: "a1b2c3d4", score: 50, label: "Normal" },
    { id: "uuid-002", hash: "b2c3d4e5", score: 60, label: "Normal" },
    { id: "uuid-003", hash: "c3d4e5f6", score: 70, label: "Attack" },
    { id: "uuid-004", hash: "d4e5f6g7", score: 80, label: "Attack" }
  ];

  const pipeline = new MLPreprocessingPipeline({ dropIdentifiers: true });
  pipeline.fit(trainData, "label");

  // Check that id and hash were dropped from feature schema
  assert.strictEqual(pipeline.featureSchema.includes("id"), false);
  assert.strictEqual(pipeline.featureSchema.includes("hash"), false);
  assert.ok(pipeline.featureSchema.includes("score__scaled"));
  assert.strictEqual(pipeline.droppedColumns.length, 2);
});

// -------------------------------------------------------------
// Test 8: Schema Mismatch & Column Reordering Robustness
// -------------------------------------------------------------
runTest("8. Schema Mismatch and Column Reordering Robustness", () => {
  const trainData = [
    { colA: 10, colB: "Cat1", colC: 100, label: "Normal" },
    { colA: 20, colB: "Cat2", colC: 200, label: "Attack" }
  ];

  const pipeline = new MLPreprocessingPipeline({ scalerType: "None" });
  pipeline.fit(trainData, "label");

  // Reordered test sample with swapped columns and an extra irrelevant column
  const testReordered = [
    { colC: 100, colA: 10, colB: "Cat1", extraCol: "Ignored" }
  ];

  const resOriginal = pipeline.transform([{ colA: 10, colB: "Cat1", colC: 100 }]);
  const resReordered = pipeline.transform(testReordered);

  assert.deepStrictEqual(resOriginal.X[0], resReordered.X[0], "Transformed vector must be identical regardless of input key ordering");
});

// -------------------------------------------------------------
// Test 9: Train / Inference Consistency
// -------------------------------------------------------------
runTest("9. Train / Inference Transformation Consistency", () => {
  const trainData = [
    { packetSize: 500, protocol: "TCP", label: "Normal" },
    { packetSize: 1200, protocol: "UDP", label: "Attack" },
    { packetSize: 850, protocol: "TCP", label: "Normal" }
  ];

  const pipeline = new MLPreprocessingPipeline({ scalerType: "StandardScaler" });
  pipeline.fit(trainData, "label");

  const sample = { packetSize: 500, protocol: "TCP" };

  // Transform in training session
  const res1 = pipeline.transform(sample);

  // Serialize pipeline, deserialize in new instance (simulating production inference deployment)
  const serialized = pipeline.serialize();
  const inferencePipeline = MLPreprocessingPipeline.deserialize(serialized);

  // Transform in inference session
  const res2 = inferencePipeline.transform(sample);

  assert.deepStrictEqual(res1.X[0], res2.X[0], "Fitted pipeline and deserialized inference pipeline must produce identical numerical outputs");
  assert.deepStrictEqual(res1.featureNames, res2.featureNames);
});

// -------------------------------------------------------------
// Test 10: Serialization & Python Sklearn Spec Export
// -------------------------------------------------------------
runTest("10. Pipeline Serialization & Sklearn Spec Export", () => {
  const trainData = [
    { bytes: 100, flag: "SYN", label: "Attack" },
    { bytes: 200, flag: "ACK", label: "Normal" }
  ];

  const pipeline = new MLPreprocessingPipeline();
  pipeline.fit(trainData, "label");

  const jsonStr = JSON.stringify(pipeline.toJSON());
  assert.ok(jsonStr.length > 50);

  const restored = MLPreprocessingPipeline.fromJSON(JSON.parse(jsonStr));
  assert.strictEqual(restored.isFitted, true);
  assert.strictEqual(restored.targetEncoding.classCount, 2);

  const sklearnSpec = pipeline.exportPythonSklearnSpec();
  assert.strictEqual(sklearnSpec.framework, "scikit-learn");
  assert.ok(sklearnSpec.columnTransformer.transformers.length >= 2);
});

console.log("\n==================================================");
console.log(`  RESULTS: ${passedCount} / ${totalCount} tests passed.`);
console.log("==================================================");

if (passedCount !== totalCount) {
  process.exit(1);
} else {
  console.log("  ALL MODULE 3 PREPROCESSING TESTS PASSED! 🚀\n");
}
