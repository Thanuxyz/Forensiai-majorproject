import { profileDataset } from "./profiler.js";
import assert from "assert";

console.log("==================================================");
console.log("  FORENSIAI MODULE 2: PROFILER TEST SUITE START");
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
// Test 1: Normal Dataset (mixed numeric and categorical)
// -------------------------------------------------------------
runTest("1. Normal Dataset - Summary, Dimensions, and Features", () => {
  const csv = 
`timestamp,sourceIp,dstPort,protocol,bytesSent,attackType
2026-09-02T10:00:00Z,192.168.1.10,80,TCP,500,Normal
2026-09-02T10:01:00Z,192.168.1.11,443,TCP,1200,Normal
2026-09-02T10:02:00Z,192.168.1.12,22,TCP,850,BruteForce
2026-09-02T10:03:00Z,192.168.1.13,53,UDP,320,Normal`;

  const profile = profileDataset(csv);
  assert.strictEqual(profile.summary.totalRows, 4);
  assert.strictEqual(profile.summary.totalColumns, 6);
  assert.strictEqual(profile.summary.duplicateRowsCount, 0);
  assert.strictEqual(profile.summary.datasetMissingCells, 0);
  assert.ok(profile.summary.numericalFeatureCount >= 2, "Should detect at least dstPort and bytesSent as numeric");
  assert.ok(profile.summary.timestampFeatureCount >= 1, "Should detect timestamp column");
});

// -------------------------------------------------------------
// Test 2: Missing Values Dataset (nulls, empty strings, ?, NaN, percentages)
// -------------------------------------------------------------
runTest("2. Missing Values - Missing Counts and Percentages", () => {
  const csv = 
`id,score,category
1,85.5,Auth
2,,Auth
3,NaN,?
4,92.0,None
5,null,`;

  const profile = profileDataset(csv);
  assert.strictEqual(profile.summary.totalRows, 5);
  // Column score has missing values: row 2 (empty), row 3 (NaN), row 5 (null) -> 3 missing out of 5 = 60%
  const scoreProfile = profile.columnProfiles["score"];
  assert.strictEqual(scoreProfile.nullCount, 3);
  assert.strictEqual(scoreProfile.nullPercent, 60);

  // Column category has missing: row 3 (?), row 4 (None), row 5 (empty) -> 3 missing out of 5 = 60%
  const catProfile = profile.columnProfiles["category"];
  assert.strictEqual(catProfile.nullCount, 3);
  assert.strictEqual(catProfile.nullPercent, 60);
});

// -------------------------------------------------------------
// Test 3: Categorical Data (Frequencies, Cardinality, Top Values)
// -------------------------------------------------------------
runTest("3. Categorical Data - Value Counts and Cardinality", () => {
  const csv = 
`department,city
Engineering,London
Engineering,Paris
Marketing,London
Engineering,London
Sales,Tokyo`;

  const profile = profileDataset(csv);
  const deptProfile = profile.columnProfiles["department"];
  assert.strictEqual(deptProfile.uniqueCount, 3); // Engineering, Marketing, Sales
  assert.strictEqual(deptProfile.categoricalStats.topValues[0].value, "Engineering");
  assert.strictEqual(deptProfile.categoricalStats.topValues[0].count, 3);
  assert.strictEqual(deptProfile.categoricalStats.topValues[0].percentage, 60);
});

// -------------------------------------------------------------
// Test 4: Numerical Data (Min, Max, Mean, Median, StdDev, Zero, Inf)
// -------------------------------------------------------------
runTest("4. Numerical Data - Statistical Computations", () => {
  // Numbers: 10, 20, 30, 40, 50
  // Mean: 30, Median: 30, Min: 10, Max: 50
  const csv = 
`colA,colB
10,0
20,5
30,0
40,15
50,20`;

  const profile = profileDataset(csv);
  const colAStats = profile.columnProfiles["colA"].numericalStats;
  assert.strictEqual(colAStats.min, 10);
  assert.strictEqual(colAStats.max, 50);
  assert.strictEqual(colAStats.mean, 30);
  assert.strictEqual(colAStats.median, 30);
  assert.strictEqual(colAStats.q25, 20);
  assert.strictEqual(colAStats.q75, 40);

  const colBStats = profile.columnProfiles["colB"].numericalStats;
  assert.strictEqual(colBStats.zeroCount, 2);
  assert.strictEqual(colBStats.zeroPercent, 40);
});

// -------------------------------------------------------------
// Test 5: Duplicate Rows Dataset
// -------------------------------------------------------------
runTest("5. Duplicate Rows - Count and Percentage", () => {
  const csv = 
`srcIp,action
192.168.1.1,Login
192.168.1.1,Login
192.168.1.2,Logout
192.168.1.1,Login`;

  const profile = profileDataset(csv);
  assert.strictEqual(profile.summary.totalRows, 4);
  assert.strictEqual(profile.summary.duplicateRowsCount, 2);
  assert.strictEqual(profile.summary.duplicateRowsPercent, 50);
});

// -------------------------------------------------------------
// Test 6: Dataset with Target (Classes, Counts, Percentages, Imbalance Ratio)
// -------------------------------------------------------------
runTest("6. Dataset with Supervised Target", () => {
  const csv = 
`packetSize,threat_level
100,Normal
200,Normal
150,Normal
500,Malicious
600,Malicious`;

  const profile = profileDataset(csv);
  assert.strictEqual(profile.targetAnalysis.isTargetSupervised, true);
  assert.strictEqual(profile.targetAnalysis.targetColumn, "threat_level");
  assert.strictEqual(profile.targetAnalysis.classCount, 2);
  assert.strictEqual(profile.targetAnalysis.majorityClass.class, "Normal");
  assert.strictEqual(profile.targetAnalysis.majorityClass.count, 3);
  assert.strictEqual(profile.targetAnalysis.minorityClass.class, "Malicious");
  assert.strictEqual(profile.targetAnalysis.minorityClass.count, 2);
  assert.strictEqual(profile.targetAnalysis.imbalanceRatio, 1.5);
  assert.strictEqual(profile.targetAnalysis.isHighlyImbalanced, false);
});

// -------------------------------------------------------------
// Test 7: Dataset Without Target (pure telemetry)
// -------------------------------------------------------------
runTest("7. Dataset Without Target - Cleanly Flags No Target", () => {
  const csv = 
`timestamp,sourceIp,destinationIp,packetLength
2026-09-02T10:00:00Z,10.0.0.1,10.0.0.2,120
2026-09-02T10:01:00Z,10.0.0.3,10.0.0.4,340
2026-09-02T10:02:00Z,10.0.0.5,10.0.0.6,560`;

  // Without specifying target and without low-cardinality discrete columns
  const profile = profileDataset(csv, { targetColumn: null });
  assert.strictEqual(profile.targetAnalysis.isTargetSupervised, false);
  assert.strictEqual(profile.targetAnalysis.targetColumn, null);
  assert.strictEqual(profile.targetAnalysis.message, "No supervised target detected.");
});

// -------------------------------------------------------------
// Test 8: Highly Imbalanced Target Dataset
// -------------------------------------------------------------
runTest("8. Highly Imbalanced Target - Flags Imbalance Ratio >= 5:1", () => {
  // 10 Normal, 1 Attack -> Imbalance Ratio = 10 : 1
  const rows = [
    "featureA,attack",
    ...Array(10).fill("50,Normal"),
    "900,Malicious"
  ].join("\n");

  const profile = profileDataset(rows);
  assert.strictEqual(profile.targetAnalysis.isTargetSupervised, true);
  assert.strictEqual(profile.targetAnalysis.targetColumn, "attack");
  assert.strictEqual(profile.targetAnalysis.majorityClass.count, 10);
  assert.strictEqual(profile.targetAnalysis.minorityClass.count, 1);
  assert.strictEqual(profile.targetAnalysis.imbalanceRatio, 10);
  assert.strictEqual(profile.targetAnalysis.isHighlyImbalanced, true);
});

// -------------------------------------------------------------
// Test 9: Manual Target Column Selection / Configuration
// -------------------------------------------------------------
runTest("9. Manual Target Selection Override", () => {
  const csv = 
`colA,colB,colC
10,Category1,Alpha
20,Category2,Beta
30,Category1,Alpha`;

  // User specifies colB as target
  const profile = profileDataset(csv, { targetColumn: "colB" });
  assert.strictEqual(profile.targetAnalysis.isTargetSupervised, true);
  assert.strictEqual(profile.targetAnalysis.targetColumn, "colB");
  assert.strictEqual(profile.targetAnalysis.classCount, 2);

  // User selects "none"
  const profileNone = profileDataset(csv, { targetColumn: "none" });
  assert.strictEqual(profileNone.targetAnalysis.isTargetSupervised, false);
  assert.strictEqual(profileNone.targetAnalysis.message, "No supervised target detected.");
});

console.log("\n==================================================");
console.log(`  RESULTS: ${passedCount} / ${totalCount} tests passed.`);
console.log("==================================================");

if (passedCount !== totalCount) {
  process.exit(1);
} else {
  console.log("  ALL MODULE 2 PROFILER TESTS PASSED! 🚀\n");
}
