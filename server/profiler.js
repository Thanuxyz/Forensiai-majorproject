import { parseCSVText, detectDelimiter } from "./validator.js";

/**
 * Checks if a string represents an ISO/standard datetime or timestamp format.
 */
function isTimestampValue(val) {
  if (typeof val !== "string" || !val.trim()) return false;
  const str = val.trim();

  // Basic regex check for common date/time formats
  // e.g. YYYY-MM-DD, YYYY/MM/DD, ISO 8601, DD-MM-YYYY, timestamp with time
  const isoLike = /^\d{4}[-/.]\d{1,2}[-/.]\d{1,2}([ T]\d{1,2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?)?$/i;
  const dateLike = /^\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4}([ T]\d{1,2}:\d{2}(:\d{2})?)?$/;
  
  if (!isoLike.test(str) && !dateLike.test(str)) return false;

  const parsed = Date.parse(str);
  return !isNaN(parsed);
}

/**
 * Checks if a value represents a missing / null / placeholder value.
 */
function isMissingValue(val) {
  if (val === null || val === undefined) return true;
  if (typeof val !== "string") return false;
  const cleaned = val.trim().toLowerCase();
  return (
    cleaned === "" ||
    cleaned === "null" ||
    cleaned === "none" ||
    cleaned === "nan" ||
    cleaned === "n/a" ||
    cleaned === "na" ||
    cleaned === "nil" ||
    cleaned === "?" ||
    cleaned === "-" ||
    cleaned === "missing"
  );
}

/**
 * Checks if a string represents a valid boolean.
 */
function isBooleanValue(val) {
  if (typeof val === "boolean") return true;
  if (typeof val !== "string") return false;
  const s = val.trim().toLowerCase();
  return s === "true" || s === "false" || s === "yes" || s === "no" || s === "t" || s === "f";
}

/**
 * Checks if a string is a valid finite number.
 */
function isNumericValue(val) {
  if (typeof val === "number") return !isNaN(val);
  if (typeof val !== "string" || !val.trim()) return false;
  const s = val.trim();
  // Ensure it's not a boolean or purely special char
  if (isBooleanValue(s)) return false;
  // Must match numeric pattern (integer or float with optional exponent)
  const num = Number(s);
  return !isNaN(num);
}

/**
 * Computes exact statistical median of an array of numbers.
 */
function computeMedian(sortedNumbers) {
  if (sortedNumbers.length === 0) return 0;
  const mid = Math.floor(sortedNumbers.length / 2);
  if (sortedNumbers.length % 2 === 0) {
    return (sortedNumbers[mid - 1] + sortedNumbers[mid]) / 2;
  }
  return sortedNumbers[mid];
}

/**
 * Computes percentile from a sorted array of numbers.
 */
function computePercentile(sortedNumbers, p) {
  if (sortedNumbers.length === 0) return 0;
  const index = (sortedNumbers.length - 1) * p;
  const lower = Math.floor(index);
  const upper = Math.ceil(index);
  const weight = index - lower;
  if (lower === upper) return sortedNumbers[lower];
  return sortedNumbers[lower] * (1 - weight) + sortedNumbers[upper] * weight;
}

/**
 * Computes standard deviation of an array of numbers given the mean.
 */
function computeStdDev(numbers, mean) {
  if (numbers.length <= 1) return 0;
  const sumSquaredDiffs = numbers.reduce((sum, val) => sum + Math.pow(val - mean, 2), 0);
  return Math.sqrt(sumSquaredDiffs / (numbers.length - 1));
}

/**
 * Evaluates target candidates from column headers and distributions.
 */
function identifyTargetCandidates(columns, columnProfiles) {
  const targetKeywords = [
    { regex: /^(target|label|class|attack|category|is_malicious|threat|status|outcome|result|verdict|anomaly)$/i, weight: 100 },
    { regex: /(attack_type|threat_level|traffic_type|malware|classification|flag|alert_type|action_taken)$/i, weight: 80 },
    { regex: /(label|target|category|class|status)/i, weight: 50 }
  ];

  const candidates = [];

  columns.forEach(colName => {
    const profile = columnProfiles[colName];
    if (!profile) return;

    // Do not consider constant columns, timestamps, or unique identifiers as target
    if (profile.isConstant || profile.isTimestampCandidate || profile.isIdentifierCandidate) {
      return;
    }

    let score = 0;
    let reason = "";

    // Keyword matching on column name
    for (const kw of targetKeywords) {
      if (kw.regex.test(colName)) {
        score += kw.weight;
        reason = `Matches target keyword pattern "${colName}"`;
        break;
      }
    }

    // Discrete low-cardinality bonus (2 to 30 distinct classes is standard for classification)
    if (profile.uniqueCount >= 2 && profile.uniqueCount <= 30) {
      if (score === 0) {
        score += 30;
        reason = `Discrete categorical feature with ${profile.uniqueCount} distinct values`;
      } else {
        score += 20;
      }
    } else if (profile.uniqueCount > 100) {
      // High cardinality penalty for targets
      score -= 40;
    }

    if (score > 20) {
      candidates.push({
        column: colName,
        confidenceScore: score,
        uniqueCount: profile.uniqueCount,
        reason
      });
    }
  });

  // Sort candidates by confidence score descending
  candidates.sort((a, b) => b.confidenceScore - a.confidenceScore);
  return candidates;
}

/**
 * Computes class distribution and imbalance statistics for a specific target column.
 */
function analyzeTargetColumn(targetColName, rawValues) {
  if (!targetColName || !rawValues) {
    return {
      isTargetSupervised: false,
      targetColumn: null,
      message: "No supervised target detected."
    };
  }

  const classCounts = {};
  let validCount = 0;

  for (const raw of rawValues) {
    if (!isMissingValue(raw)) {
      const val = String(raw).trim();
      classCounts[val] = (classCounts[val] || 0) + 1;
      validCount++;
    }
  }

  const classes = Object.keys(classCounts);
  if (classes.length < 2) {
    return {
      isTargetSupervised: false,
      targetColumn: targetColName,
      message: `Selected column "${targetColName}" has only ${classes.length} distinct non-null class. Supervised classification requires at least 2 classes.`
    };
  }

  // Sort classes by frequency descending
  const classDistribution = classes
    .map(cls => ({
      class: cls,
      count: classCounts[cls],
      percentage: Number(((classCounts[cls] / (validCount || 1)) * 100).toFixed(2))
    }))
    .sort((a, b) => b.count - a.count);

  const majorityClass = classDistribution[0];
  const minorityClass = classDistribution[classDistribution.length - 1];

  // Compute imbalance ratio: Majority Count / Minority Count
  const imbalanceRatio = Number((majorityClass.count / (minorityClass.count || 1)).toFixed(2));
  const isHighlyImbalanced = imbalanceRatio >= 5.0;

  return {
    isTargetSupervised: true,
    targetColumn: targetColName,
    classes,
    classCount: classes.length,
    totalLabeledRows: validCount,
    classDistribution,
    majorityClass,
    minorityClass,
    imbalanceRatio,
    isHighlyImbalanced,
    isBinary: classes.length === 2,
    isMulticlass: classes.length > 2,
    supervisedMLReady: true
  };
}

/**
 * Core Statistical Profiling Engine.
 * 
 * @param {Array<Array<string>>|string|Buffer} input - Parsed rows or CSV raw content
 * @param {object} options - Optional configuration { targetColumn: string | null }
 * @returns {object} Comprehensive dataset profile
 */
export function profileDataset(input, options = {}) {
  let rows = [];

  if (typeof input === "string" || Buffer.isBuffer(input)) {
    const text = Buffer.isBuffer(input) ? input.toString("utf8") : input;
    const delimiter = detectDelimiter(text);
    const parsed = parseCSVText(text, delimiter);
    rows = parsed.rows;
  } else if (Array.isArray(input)) {
    rows = input;
  }

  if (!rows || rows.length < 2) {
    return {
      error: "Dataset must contain at least a header row and 1 data row.",
      totalRows: 0,
      totalColumns: 0
    };
  }

  const headers = rows[0].map(h => (h !== undefined && h !== null ? String(h).trim() : ""));
  const dataRows = rows.slice(1);
  const totalRows = dataRows.length;
  const totalColumns = headers.length;

  // 1. Calculate Exact Duplicate Rows
  const rowHashTracker = new Set();
  let duplicateRowsCount = 0;

  dataRows.forEach(row => {
    const rowKey = row.join("|||");
    if (rowHashTracker.has(rowKey)) {
      duplicateRowsCount++;
    } else {
      rowHashTracker.add(rowKey);
    }
  });

  const duplicateRowsPercent = Number(((duplicateRowsCount / (totalRows || 1)) * 100).toFixed(2));

  // 2. Profile Each Column
  const columnProfiles = {};
  const columnsByType = {
    numerical: [],
    categorical: [],
    timestamp: [],
    boolean: [],
    identifier: [],
    constant: []
  };

  let datasetMissingCells = 0;
  const totalDatasetCells = totalRows * totalColumns;

  headers.forEach((colName, colIdx) => {
    const values = dataRows.map(r => r[colIdx]);
    let nonNullCount = 0;
    let nullCount = 0;
    const valueFrequency = new Map();
    const numericValues = [];
    let timestampMatchCount = 0;
    let booleanMatchCount = 0;
    let numericMatchCount = 0;
    let zeroCount = 0;
    let infiniteCount = 0;

    values.forEach(rawVal => {
      if (isMissingValue(rawVal)) {
        nullCount++;
        datasetMissingCells++;
      } else {
        nonNullCount++;
        const strVal = String(rawVal).trim();
        valueFrequency.set(strVal, (valueFrequency.get(strVal) || 0) + 1);

        // Check timestamp candidate
        if (isTimestampValue(strVal)) {
          timestampMatchCount++;
        }

        // Check boolean
        if (isBooleanValue(strVal)) {
          booleanMatchCount++;
        }

        // Check numerical
        if (isNumericValue(strVal)) {
          numericMatchCount++;
          const num = Number(strVal);
          if (num === 0) zeroCount++;
          if (!isFinite(num)) infiniteCount++;
          else numericValues.push(num);
        } else if (/^(inf|infinity|-inf|-infinity)$/i.test(strVal)) {
          infiniteCount++;
        }
      }
    });

    const uniqueCount = valueFrequency.size;
    const uniquePercent = Number(((uniqueCount / (totalRows || 1)) * 100).toFixed(2));
    const nullPercent = Number(((nullCount / (totalRows || 1)) * 100).toFixed(2));
    const isConstant = uniqueCount <= 1;

    // Type Inference
    let inferredType = "categorical";
    const nonNullTotal = nonNullCount || 1;

    const isTimestampCandidate = timestampMatchCount / nonNullTotal >= 0.75 || 
      (/timestamp|time|date|datetime/i.test(colName) && timestampMatchCount > 0);

    const isIdentifierCandidate = !isConstant && (
      (uniqueCount === totalRows && /id|uuid|guid|hash|ip|addr|mac/i.test(colName)) ||
      (uniquePercent > 98 && /id|uuid|guid|hash/i.test(colName))
    );

    if (isTimestampCandidate) {
      inferredType = "timestamp";
      columnsByType.timestamp.push(colName);
    } else if (numericMatchCount / nonNullTotal >= 0.85) {
      // Check if integer or float
      const isInteger = numericValues.every(n => Number.isInteger(n));
      inferredType = isInteger ? "integer" : "float";
      columnsByType.numerical.push(colName);
    } else if (booleanMatchCount / nonNullTotal >= 0.9) {
      inferredType = "boolean";
      columnsByType.boolean.push(colName);
      columnsByType.categorical.push(colName);
    } else {
      inferredType = "categorical";
      columnsByType.categorical.push(colName);
    }

    if (isIdentifierCandidate) {
      columnsByType.identifier.push(colName);
    }
    if (isConstant) {
      columnsByType.constant.push(colName);
    }

    // Top Frequent Values
    const topValues = Array.from(valueFrequency.entries())
      .map(([value, count]) => ({
        value,
        count,
        percentage: Number(((count / (totalRows || 1)) * 100).toFixed(2))
      }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 10);

    const leastFrequent = Array.from(valueFrequency.entries())
      .map(([value, count]) => ({
        value,
        count,
        percentage: Number(((count / (totalRows || 1)) * 100).toFixed(2))
      }))
      .sort((a, b) => a.count - b.count)
      .slice(0, 5);

    // Compute Numerical Stats if applicable
    let numericalStats = null;
    if (inferredType === "integer" || inferredType === "float") {
      if (numericValues.length > 0) {
        const sorted = [...numericValues].sort((a, b) => a - b);
        const min = sorted[0];
        const max = sorted[sorted.length - 1];
        const sum = sorted.reduce((acc, v) => acc + v, 0);
        const mean = Number((sum / sorted.length).toFixed(4));
        const median = Number(computeMedian(sorted).toFixed(4));
        const stdDev = Number(computeStdDev(sorted, mean).toFixed(4));
        const q25 = Number(computePercentile(sorted, 0.25).toFixed(4));
        const q75 = Number(computePercentile(sorted, 0.75).toFixed(4));

        numericalStats = {
          min,
          max,
          mean,
          median,
          stdDev,
          q25,
          q75,
          zeroCount,
          zeroPercent: Number(((zeroCount / (totalRows || 1)) * 100).toFixed(2)),
          infiniteCount,
          finiteCount: numericValues.length
        };
      } else {
        numericalStats = {
          min: 0,
          max: 0,
          mean: 0,
          median: 0,
          stdDev: 0,
          q25: 0,
          q75: 0,
          zeroCount,
          zeroPercent: 0,
          infiniteCount,
          finiteCount: 0
        };
      }
    }

    columnProfiles[colName] = {
      name: colName,
      inferredType,
      totalCount: totalRows,
      nonNullCount,
      nullCount,
      nullPercent,
      uniqueCount,
      uniquePercent,
      isConstant,
      isIdentifierCandidate,
      isTimestampCandidate,
      numericalStats,
      categoricalStats: {
        topValues,
        leastFrequent,
        cardinality: uniqueCount
      }
    };
  });

  // 3. Target Detection & Supervised Analysis
  const targetCandidates = identifyTargetCandidates(headers, columnProfiles);

  let selectedTargetCol = null;
  if (options.targetColumn !== undefined) {
    // Explicit user selection (can be string or null for "none")
    selectedTargetCol = options.targetColumn === "none" || options.targetColumn === "" ? null : options.targetColumn;
  } else if (targetCandidates.length > 0 && targetCandidates[0].confidenceScore >= 50) {
    // Auto-detect high confidence target
    selectedTargetCol = targetCandidates[0].column;
  }

  let targetAnalysis = null;
  if (selectedTargetCol && headers.includes(selectedTargetCol)) {
    const colIdx = headers.indexOf(selectedTargetCol);
    const targetValues = dataRows.map(r => r[colIdx]);
    targetAnalysis = analyzeTargetColumn(selectedTargetCol, targetValues);
  } else {
    targetAnalysis = {
      isTargetSupervised: false,
      targetColumn: null,
      message: "No supervised target detected."
    };
  }

  const totalMissingPercent = Number(((datasetMissingCells / (totalDatasetCells || 1)) * 100).toFixed(2));

  return {
    summary: {
      totalRows,
      totalColumns,
      duplicateRowsCount,
      duplicateRowsPercent,
      datasetMissingCells,
      totalMissingPercent,
      numericalFeatureCount: columnsByType.numerical.length,
      categoricalFeatureCount: columnsByType.categorical.length,
      timestampFeatureCount: columnsByType.timestamp.length,
      identifierFeatureCount: columnsByType.identifier.length,
      constantFeatureCount: columnsByType.constant.length,
      columnsByType
    },
    targetAnalysis,
    targetCandidates,
    columnProfiles,
    columns: headers
  };
}
