/**
 * FORENSIAI — MODULE 3: MACHINE LEARNING PREPROCESSING PIPELINE
 * 
 * Reusable, leakage-free preprocessing pipeline for both training and inference.
 * Supports:
 * - Train/Test Splitting (stratified / pseudo-random, zero data leakage)
 * - Numerical: NaN/null imputation, +/- infinity safe handling, scaling (Standard/MinMax/Robust)
 * - Categorical: Imputation, One-Hot Encoding, safe handling of unseen/unknown categories
 * - Timestamps: Semantic temporal feature extraction (hour, weekday, day, is_weekend, event interval)
 * - Identifiers: Automatic detection, representation, and exclusion of ungeneralizable IDs
 * - Full JSON Serialization / Deserialization for reproducible inference deployment
 */

import { detectDelimiter, parseCSVText } from "./validator.js";

/**
 * Deterministic Pseudo-Random Number Generator (Mulberry32).
 */
export function createPRNG(seed = 42) {
  let s = Math.floor(Math.abs(seed)) >>> 0;
  if (s === 0) s = 1;
  return function () {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Checks if a value is missing, null, undefined, or a blank placeholder.
 */
export function isMissingValue(val) {
  if (val === null || val === undefined) return true;
  if (typeof val === "number") return isNaN(val);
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
    cleaned === "undefined" ||
    cleaned === "missing"
  );
}

/**
 * Parses and sanitizes a numeric value, handling infinities and strings.
 */
export function parseCleanNumeric(val) {
  if (val === null || val === undefined) return NaN;
  if (typeof val === "number") return val;
  const s = String(val).trim();
  if (/^(\+?inf|\+?infinity)$/i.test(s)) return Infinity;
  if (/^(\-inf|\-infinity)$/i.test(s)) return -Infinity;
  if (isMissingValue(s)) return NaN;
  const num = Number(s);
  return isNaN(num) ? NaN : num;
}

/**
 * Checks if a string represents an ISO/standard datetime or timestamp format.
 */
export function isTimestampString(val) {
  if (typeof val !== "string" || !val.trim()) return false;
  const str = val.trim();
  const isoLike = /^\d{4}[-/.]\d{1,2}[-/.]\d{1,2}([ T]\d{1,2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?)?$/i;
  const dateLike = /^\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4}([ T]\d{1,2}:\d{2}(:\d{2})?)?$/;
  if (!isoLike.test(str) && !dateLike.test(str)) return false;
  const parsed = Date.parse(str);
  return !isNaN(parsed);
}

/**
 * Computes exact statistical median of an array of numbers.
 */
export function computeMedian(numbers) {
  if (!numbers || numbers.length === 0) return 0;
  const sorted = [...numbers].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 0) {
    return (sorted[mid - 1] + sorted[mid]) / 2;
  }
  return sorted[mid];
}

/**
 * Computes percentile from a sorted array of numbers.
 */
export function computePercentile(sortedNumbers, p) {
  if (!sortedNumbers || sortedNumbers.length === 0) return 0;
  const index = (sortedNumbers.length - 1) * p;
  const lower = Math.floor(index);
  const upper = Math.ceil(index);
  const weight = index - lower;
  if (lower === upper) return sortedNumbers[lower];
  return sortedNumbers[lower] * (1 - weight) + sortedNumbers[upper] * weight;
}

/**
 * Normalizes dataset input (CSV string, buffer, array of objects, or array of arrays)
 * into a structured object: { headers: string[], rows: Array<object> }.
 */
export function normalizeDataset(input) {
  if (!input) return { headers: [], rows: [] };

  if (typeof input === "string" || Buffer.isBuffer(input)) {
    const text = Buffer.isBuffer(input) ? input.toString("utf8") : input;
    const delimiter = detectDelimiter(text);
    const { rows } = parseCSVText(text, delimiter);
    if (!rows || rows.length < 2) return { headers: [], rows: [] };
    const headers = rows[0].map(h => (h !== undefined && h !== null ? String(h).trim() : ""));
    const dataObjects = rows.slice(1).map(row => {
      const obj = {};
      headers.forEach((h, idx) => {
        obj[h] = row[idx] !== undefined ? row[idx] : "";
      });
      return obj;
    });
    return { headers, rows: dataObjects };
  }

  if (Array.isArray(input)) {
    if (input.length === 0) return { headers: [], rows: [] };

    // Array of Objects
    if (typeof input[0] === "object" && !Array.isArray(input[0])) {
      const headers = Object.keys(input[0]);
      return { headers, rows: input };
    }

    // Array of Arrays (first row is header)
    if (Array.isArray(input[0])) {
      const headers = input[0].map(h => (h !== undefined && h !== null ? String(h).trim() : ""));
      const dataObjects = input.slice(1).map(row => {
        const obj = {};
        headers.forEach((h, idx) => {
          obj[h] = row[idx] !== undefined ? row[idx] : "";
        });
        return obj;
      });
      return { headers, rows: dataObjects };
    }
  }

  return { headers: [], rows: [] };
}

/**
 * Zero-Leakage Train/Test Split.
 * Partitions dataset into training and testing partitions using deterministic PRNG.
 * 
 * @param {Array<object>|string|Buffer} input - Dataset rows
 * @param {object} options - { testSize: 0.2, randomSeed: 42, targetColumn: string|null, stratify: boolean }
 * @returns {object} { trainRows, testRows, trainIndices, testIndices, headers }
 */
export function trainTestSplit(input, options = {}) {
  const { headers, rows } = normalizeDataset(input);
  const totalRows = rows.length;

  if (totalRows === 0) {
    return { trainRows: [], testRows: [], trainIndices: [], testIndices: [], headers: [] };
  }

  const testSize = Math.max(0.05, Math.min(0.5, options.testSize !== undefined ? options.testSize : 0.2));
  const randomSeed = options.randomSeed !== undefined ? options.randomSeed : 42;
  const targetColumn = options.targetColumn || null;
  const stratify = options.stratify !== false && targetColumn && headers.includes(targetColumn);

  const prng = createPRNG(randomSeed);

  // Helper to shuffle an array using PRNG
  function shuffleIndices(indices) {
    const arr = [...indices];
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(prng() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  let trainIndices = [];
  let testIndices = [];

  if (stratify) {
    // Stratified partitioning by target class
    const classToIndices = new Map();
    rows.forEach((row, idx) => {
      const cls = String(row[targetColumn] ?? "missing");
      if (!classToIndices.has(cls)) classToIndices.set(cls, []);
      classToIndices.get(cls).push(idx);
    });

    for (const [cls, indices] of classToIndices.entries()) {
      const shuffled = shuffleIndices(indices);
      const testCount = Math.max(1, Math.round(shuffled.length * testSize));
      const trainCount = shuffled.length - testCount;

      if (trainCount > 0) {
        trainIndices.push(...shuffled.slice(0, trainCount));
        testIndices.push(...shuffled.slice(trainCount));
      } else {
        // Fallback for single instance class
        trainIndices.push(...shuffled);
      }
    }
  } else {
    // Standard random partitioning
    const allIndices = Array.from({ length: totalRows }, (_, i) => i);
    const shuffled = shuffleIndices(allIndices);
    const testCount = Math.max(1, Math.round(totalRows * testSize));
    const trainCount = totalRows - testCount;

    trainIndices = shuffled.slice(0, trainCount);
    testIndices = shuffled.slice(trainCount);
  }

  // Sort indices for reproducible ordering
  trainIndices.sort((a, b) => a - b);
  testIndices.sort((a, b) => a - b);

  const trainRows = trainIndices.map(i => rows[i]);
  const testRows = testIndices.map(i => rows[i]);

  return {
    trainRows,
    testRows,
    trainIndices,
    testIndices,
    headers,
    splitStats: {
      totalRows,
      trainCount: trainRows.length,
      testCount: testRows.length,
      testRatio: Number((testRows.length / totalRows).toFixed(4)),
      randomSeed,
      isStratified: !!stratify
    }
  };
}

/**
 * Evaluates whether a column is an ungeneralizable identifier.
 */
function inspectIdentifierCandidate(colName, values, totalRows) {
  const lower = colName.toLowerCase();

  // Explicit ID keywords
  const isIdName = /^(id|uuid|guid|row_id|record_id|session_id|sessionid|event_id|tracking_id|token|hash|md5|sha256)$/i.test(lower) ||
                   /(^_id|_guid|_uuid)$/i.test(lower);

  const nonNulls = values.filter(v => !isMissingValue(v));
  const uniqueCount = new Set(nonNulls).size;
  const uniqueRatio = uniqueCount / (nonNulls.length || 1);

  if (isIdName && (uniqueRatio > 0.6 || totalRows < 10)) {
    return { isIdentifier: true, reason: `Matches identifier pattern "${colName}" with high uniqueness (${(uniqueRatio * 100).toFixed(1)}%)` };
  }

  if (uniqueRatio > 0.98 && totalRows >= 20 && !/port|bytes|packets|score|rate|count|size|duration/i.test(lower)) {
    return { isIdentifier: true, reason: `Extremely high uniqueness (${(uniqueRatio * 100).toFixed(1)}%) indicating row-level identifier` };
  }

  // Special representation for IP addresses
  if (/^(sourceip|destinationip|src_ip|dst_ip|client_ip|server_ip|ip_address|ip)$/i.test(lower)) {
    return { isIdentifier: true, isIpAddress: true, reason: "IP address detected; structured network subnets will be extracted instead of raw strings" };
  }

  return { isIdentifier: false };
}

/**
 * Reusable ML Preprocessing Pipeline.
 */
export class MLPreprocessingPipeline {
  constructor(config = {}) {
    this.config = {
      scalerType: config.scalerType || "StandardScaler", // 'StandardScaler' | 'MinMaxScaler' | 'RobustScaler' | 'None'
      imputerStrategy: config.imputerStrategy || "median", // 'median' | 'mean' | 'zero'
      dropIdentifiers: config.dropIdentifiers !== false,
      extractTimestampFeatures: config.extractTimestampFeatures !== false,
      maxCategoricalCardinality: config.maxCategoricalCardinality || 50,
      handleUnknownCategory: "ignore", // 'ignore' (all zeros)
      ...config
    };

    this.isFitted = false;
    this.fittedAt = null;
    this.targetColumn = null;
    this.targetEncoding = null; // { classToIdx, idxToClass, classes, isBinary }
    this.featureSchema = []; // Ordered list of transformed feature names
    this.featureMetadata = {}; // Detailed mapping info
    this.inputColumns = []; // Expected raw input column names

    // Transformer parameters fitted strictly on training data
    this.numericalParams = {}; // { [col]: { median, mean, std, min, max, q25, q75, iqr } }
    this.categoricalParams = {}; // { [col]: { categories: string[], categoryToIdx: object, hasMissing: boolean } }
    this.timestampParams = {}; // { [col]: { medianHour, medianWeekday, medianDay } }
    this.ipParams = {}; // { [col]: { isIp: boolean } }
    this.droppedColumns = []; // Columns excluded from features
  }

  /**
   * Fits the preprocessing pipeline ONLY on the training dataset.
   * 
   * @param {Array<object>|string|Buffer} trainInput - Training data rows
   * @param {string|null} targetColumn - Target label column name
   * @param {object} overrideConfig - Optional configuration overrides
   */
  fit(trainInput, targetColumn = null, overrideConfig = {}) {
    if (overrideConfig && Object.keys(overrideConfig).length > 0) {
      this.config = { ...this.config, ...overrideConfig };
    }

    const { headers, rows } = normalizeDataset(trainInput);
    if (!rows || rows.length === 0) {
      throw new Error("Cannot fit preprocessing pipeline on empty training dataset.");
    }

    this.inputColumns = headers;
    this.targetColumn = targetColumn && headers.includes(targetColumn) ? targetColumn : null;
    const totalTrainRows = rows.length;

    // Reset fitted state
    this.numericalParams = {};
    this.categoricalParams = {};
    this.timestampParams = {};
    this.ipParams = {};
    this.droppedColumns = [];
    this.featureSchema = [];
    this.featureMetadata = {
      inputColumnsCount: headers.length,
      targetColumn: this.targetColumn,
      numericalFeatures: [],
      categoricalFeatures: [],
      timestampFeatures: [],
      ipFeatures: [],
      droppedIdentifiers: [],
      transformedFeatureCount: 0
    };

    // 1. Fit Target Label Encoding (if target column specified)
    if (this.targetColumn) {
      const rawTargetValues = rows.map(r => r[this.targetColumn]).filter(v => !isMissingValue(v));
      const uniqueClasses = Array.from(new Set(rawTargetValues.map(v => String(v).trim()))).sort();

      const classToIdx = {};
      const idxToClass = {};
      uniqueClasses.forEach((cls, idx) => {
        classToIdx[cls] = idx;
        idxToClass[idx] = cls;
      });

      this.targetEncoding = {
        targetColumn: this.targetColumn,
        classes: uniqueClasses,
        classCount: uniqueClasses.length,
        classToIdx,
        idxToClass,
        isBinary: uniqueClasses.length === 2,
        isMulticlass: uniqueClasses.length > 2
      };
    } else {
      this.targetEncoding = null;
    }

    // 2. Classify and Fit Transformers for each Feature Column
    headers.forEach(colName => {
      // Skip target column from feature transformations
      if (colName === this.targetColumn) return;

      const rawValues = rows.map(r => r[colName]);
      const nonNullRaw = rawValues.filter(v => !isMissingValue(v));

      // Constant column check (zero variance in training set)
      const uniqueCount = new Set(nonNullRaw).size;
      if (uniqueCount <= 1) {
        this.droppedColumns.push({
          column: colName,
          reason: "Constant feature with zero variance in training set"
        });
        return;
      }

      // Identifier inspection
      if (this.config.dropIdentifiers) {
        const idCheck = inspectIdentifierCandidate(colName, rawValues, totalTrainRows);
        if (idCheck.isIdentifier) {
          if (idCheck.isIpAddress) {
            // IP address: extract structured binary subnets
            this.ipParams[colName] = { isIp: true };
            this.featureMetadata.ipFeatures.push(colName);
            const privateFeat = `${colName}__is_private`;
            const octet1Feat = `${colName}__octet1_norm`;
            this.featureSchema.push(privateFeat, octet1Feat);
            return;
          } else {
            // Pure ungeneralizable ID -> drop
            this.droppedColumns.push({
              column: colName,
              reason: idCheck.reason
            });
            this.featureMetadata.droppedIdentifiers.push({
              column: colName,
              reason: idCheck.reason
            });
            return;
          }
        }
      }

      // Check for Timestamp Feature
      let timestampCount = 0;
      for (const val of nonNullRaw) {
        if (isTimestampString(val)) timestampCount++;
      }

      const isTimestampCol = nonNullRaw.length > 0 && (
        timestampCount / nonNullRaw.length >= 0.75 ||
        (/timestamp|time|date|datetime/i.test(colName) && timestampCount > 0)
      );

      if (isTimestampCol && this.config.extractTimestampFeatures) {
        const parsedDates = nonNullRaw
          .map(v => new Date(v))
          .filter(d => !isNaN(d.getTime()));

        const hours = parsedDates.map(d => d.getUTCHours());
        const weekdays = parsedDates.map(d => d.getUTCDay());
        const days = parsedDates.map(d => d.getUTCDate());

        this.timestampParams[colName] = {
          medianHour: computeMedian(hours),
          medianWeekday: computeMedian(weekdays),
          medianDay: computeMedian(days)
        };

        this.featureMetadata.timestampFeatures.push(colName);
        this.featureSchema.push(
          `${colName}__hour`,
          `${colName}__weekday`,
          `${colName}__day`,
          `${colName}__is_weekend`
        );
        return;
      }

      // Check for Numerical Feature
      let numericCount = 0;
      const parsedNumerics = [];
      nonNullRaw.forEach(val => {
        const num = parseCleanNumeric(val);
        if (!isNaN(num) && isFinite(num)) {
          numericCount++;
          parsedNumerics.push(num);
        }
      });

      const isNumericCol = nonNullRaw.length > 0 && (numericCount / nonNullRaw.length >= 0.85);

      if (isNumericCol) {
        // Compute training numerical moments
        const sorted = [...parsedNumerics].sort((a, b) => a - b);
        const count = sorted.length;
        const min = count > 0 ? sorted[0] : 0;
        const max = count > 0 ? sorted[count - 1] : 0;
        const sum = sorted.reduce((acc, v) => acc + v, 0);
        const mean = count > 0 ? sum / count : 0;
        const median = count > 0 ? computeMedian(sorted) : 0;
        const q25 = count > 0 ? computePercentile(sorted, 0.25) : 0;
        const q75 = count > 0 ? computePercentile(sorted, 0.75) : 0;
        const iqr = Math.max(q75 - q25, 1e-7);

        let varianceSum = 0;
        for (const num of sorted) {
          varianceSum += Math.pow(num - mean, 2);
        }
        const std = count > 1 ? Math.sqrt(varianceSum / (count - 1)) : 1;
        const safeStd = std === 0 || isNaN(std) ? 1e-7 : std;

        this.numericalParams[colName] = {
          min,
          max,
          mean,
          median,
          std: safeStd,
          q25,
          q75,
          iqr,
          imputeValue: this.config.imputerStrategy === "mean" ? mean : this.config.imputerStrategy === "zero" ? 0 : median
        };

        this.featureMetadata.numericalFeatures.push(colName);
        this.featureSchema.push(`${colName}__scaled`);
        return;
      }

      // Categorical Feature: One-Hot Encoding
      const valueFrequency = new Map();
      let hasMissing = false;

      rawValues.forEach(val => {
        if (isMissingValue(val)) {
          hasMissing = true;
        } else {
          const str = String(val).trim();
          valueFrequency.set(str, (valueFrequency.get(str) || 0) + 1);
        }
      });

      // Sort categories by frequency and cap at maxCategoricalCardinality
      const sortedCategories = Array.from(valueFrequency.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, this.config.maxCategoricalCardinality)
        .map(([cat]) => cat);

      if (hasMissing) {
        sortedCategories.push("missing");
      }

      const categoryToIdx = {};
      sortedCategories.forEach((cat, idx) => {
        categoryToIdx[cat] = idx;
      });

      this.categoricalParams[colName] = {
        categories: sortedCategories,
        categoryToIdx,
        hasMissing
      };

      this.featureMetadata.categoricalFeatures.push(colName);
      sortedCategories.forEach(cat => {
        // Sanitize feature name
        const safeCat = cat.replace(/[^a-zA-Z0-9_-]/g, "_");
        this.featureSchema.push(`${colName}__${safeCat}`);
      });
    });

    this.featureMetadata.transformedFeatureCount = this.featureSchema.length;
    this.isFitted = true;
    this.fittedAt = new Date().toISOString();

    return this;
  }

  /**
   * Transforms raw data records into a 2D numerical matrix (X) and label array (y).
   * Can be used identically for training split, test split, or new inference samples.
   * 
   * @param {Array<object>|string|Buffer|object} input - Data rows or single object
   * @returns {object} { X: Array<Array<number>>, y: Array<number>|null, featureNames: string[], rowCount: number }
   */
  transform(input) {
    if (!this.isFitted) {
      throw new Error("Preprocessing pipeline must be fitted before transform can be called.");
    }

    let rows = [];
    if (input && typeof input === "object" && !Array.isArray(input) && !Buffer.isBuffer(input)) {
      rows = [input];
    } else {
      const normalized = normalizeDataset(input);
      rows = normalized.rows;
    }

    if (!rows || rows.length === 0) {
      return {
        X: [],
        y: this.targetEncoding ? [] : null,
        featureNames: [...this.featureSchema],
        rowCount: 0
      };
    }

    const X = [];
    const y = this.targetEncoding ? [] : null;

    rows.forEach(row => {
      const featureVector = [];

      // 1. Transform Numerical Columns
      for (const [colName, params] of Object.entries(this.numericalParams)) {
        const rawVal = row[colName];
        let num = parseCleanNumeric(rawVal);

        // Impute missing / NaN
        if (isNaN(num)) {
          num = params.imputeValue;
        } else if (num === Infinity) {
          num = params.max;
        } else if (num === -Infinity) {
          num = params.min;
        }

        // Apply Scaler
        let scaled = num;
        if (this.config.scalerType === "StandardScaler") {
          scaled = (num - params.mean) / params.std;
        } else if (this.config.scalerType === "MinMaxScaler") {
          const range = params.max - params.min || 1e-7;
          scaled = (num - params.min) / range;
        } else if (this.config.scalerType === "RobustScaler") {
          scaled = (num - params.median) / params.iqr;
        }

        // Clamp extreme numerical outliers in transformed space
        if (isNaN(scaled) || !isFinite(scaled)) {
          scaled = 0;
        }

        featureVector.push(Number(scaled.toFixed(6)));
      }

      // 2. Transform Categorical Columns (One-Hot with Unknown Category Safety)
      for (const [colName, params] of Object.entries(this.categoricalParams)) {
        const rawVal = row[colName];
        const isMissing = isMissingValue(rawVal);
        const strVal = isMissing ? "missing" : String(rawVal).trim();

        // Create one-hot zero vector of length = categories.length
        const oneHot = new Array(params.categories.length).fill(0);
        const targetIdx = params.categoryToIdx[strVal];

        // If category is known, set index to 1. If unknown, leave all zeros (handle_unknown='ignore')
        if (targetIdx !== undefined) {
          oneHot[targetIdx] = 1;
        }

        featureVector.push(...oneHot);
      }

      // 3. Transform Timestamp Columns
      for (const [colName, params] of Object.entries(this.timestampParams)) {
        const rawVal = row[colName];
        let dateObj = null;

        if (!isMissingValue(rawVal)) {
          const parsed = new Date(rawVal);
          if (!isNaN(parsed.getTime())) {
            dateObj = parsed;
          }
        }

        let hour = params.medianHour;
        let weekday = params.medianWeekday;
        let day = params.medianDay;
        let isWeekend = (weekday === 0 || weekday === 6) ? 1 : 0;

        if (dateObj) {
          hour = dateObj.getUTCHours();
          weekday = dateObj.getUTCDay();
          day = dateObj.getUTCDate();
          isWeekend = (weekday === 0 || weekday === 6) ? 1 : 0;
        }

        // Normalize cyclical/temporal features
        featureVector.push(
          Number((hour / 23).toFixed(4)),
          Number((weekday / 6).toFixed(4)),
          Number((day / 31).toFixed(4)),
          isWeekend
        );
      }

      // 4. Transform IP Columns
      for (const [colName] of Object.entries(this.ipParams)) {
        const rawVal = row[colName];
        const strIp = !isMissingValue(rawVal) ? String(rawVal).trim() : "";

        const isPrivate = /^(10\.|192\.168\.|172\.(1[6-9]|2[0-9]|3[0-1])\.|127\.)/.test(strIp) ? 1 : 0;
        const firstOctetMatch = strIp.match(/^(\d{1,3})/);
        const octet1Norm = firstOctetMatch ? Number((parseInt(firstOctetMatch[1], 10) / 255).toFixed(4)) : 0;

        featureVector.push(isPrivate, octet1Norm);
      }

      X.push(featureVector);

      // 5. Transform Target Label (if target column present)
      if (this.targetEncoding) {
        const rawTarget = row[this.targetColumn];
        if (isMissingValue(rawTarget)) {
          y.push(null);
        } else {
          const strTarget = String(rawTarget).trim();
          const labelIdx = this.targetEncoding.classToIdx[strTarget];
          y.push(labelIdx !== undefined ? labelIdx : null);
        }
      }
    });

    return {
      X,
      y,
      featureNames: [...this.featureSchema],
      rowCount: X.length
    };
  }

  /**
   * Convenience method to fit on training data and return transformed training matrices.
   */
  fitTransform(trainInput, targetColumn = null, overrideConfig = {}) {
    this.fit(trainInput, targetColumn, overrideConfig);
    return this.transform(trainInput);
  }

  /**
   * Serializes the complete fitted pipeline state into a portable JSON object.
   */
  serialize() {
    if (!this.isFitted) {
      throw new Error("Cannot serialize an unfitted preprocessing pipeline.");
    }

    return {
      version: "1.0.0",
      fittedAt: this.fittedAt,
      config: { ...this.config },
      inputColumns: [...this.inputColumns],
      targetColumn: this.targetColumn,
      targetEncoding: this.targetEncoding ? JSON.parse(JSON.stringify(this.targetEncoding)) : null,
      featureSchema: [...this.featureSchema],
      featureMetadata: JSON.parse(JSON.stringify(this.featureMetadata)),
      numericalParams: JSON.parse(JSON.stringify(this.numericalParams)),
      categoricalParams: JSON.parse(JSON.stringify(this.categoricalParams)),
      timestampParams: JSON.parse(JSON.stringify(this.timestampParams)),
      ipParams: JSON.parse(JSON.stringify(this.ipParams)),
      droppedColumns: JSON.parse(JSON.stringify(this.droppedColumns))
    };
  }

  /**
   * Serializes the pipeline state to a JSON string.
   */
  toJSON() {
    return this.serialize();
  }

  /**
   * Recreates an active, ready-to-use pipeline instance from a serialized state object or string.
   * 
   * @param {object|string} json - Serialized pipeline state
   * @returns {MLPreprocessingPipeline} Restored pipeline instance
   */
  static deserialize(json) {
    const data = typeof json === "string" ? JSON.parse(json) : json;
    if (!data || !data.config) {
      throw new Error("Invalid serialized preprocessing pipeline structure.");
    }

    const pipeline = new MLPreprocessingPipeline(data.config);
    pipeline.isFitted = true;
    pipeline.fittedAt = data.fittedAt || new Date().toISOString();
    pipeline.inputColumns = data.inputColumns || [];
    pipeline.targetColumn = data.targetColumn || null;
    pipeline.targetEncoding = data.targetEncoding || null;
    pipeline.featureSchema = data.featureSchema || [];
    pipeline.featureMetadata = data.featureMetadata || {};
    pipeline.numericalParams = data.numericalParams || {};
    pipeline.categoricalParams = data.categoricalParams || {};
    pipeline.timestampParams = data.timestampParams || {};
    pipeline.ipParams = data.ipParams || {};
    pipeline.droppedColumns = data.droppedColumns || [];

    return pipeline;
  }

  /**
   * Alias for deserialize.
   */
  static fromJSON(json) {
    return MLPreprocessingPipeline.deserialize(json);
  }

  /**
   * Generates equivalent Python scikit-learn ColumnTransformer specification.
   */
  exportPythonSklearnSpec() {
    const numCols = Object.keys(this.numericalParams);
    const catCols = Object.keys(this.categoricalParams);
    const dropCols = this.droppedColumns.map(d => d.column);

    return {
      framework: "scikit-learn",
      version: "1.4+",
      columnTransformer: {
        transformers: [
          {
            name: "num",
            pipeline: [
              { transformer: "SimpleImputer", params: { strategy: this.config.imputerStrategy } },
              { transformer: this.config.scalerType === "StandardScaler" ? "StandardScaler" : this.config.scalerType === "MinMaxScaler" ? "MinMaxScaler" : "RobustScaler" }
            ],
            columns: numCols
          },
          {
            name: "cat",
            pipeline: [
              { transformer: "SimpleImputer", params: { strategy: "constant", fill_value: "missing" } },
              { transformer: "OneHotEncoder", params: { handle_unknown: "ignore", sparse_output: false } }
            ],
            columns: catCols
          },
          {
            name: "drop",
            transformer: "drop",
            columns: dropCols
          }
        ]
      },
      targetEncoding: this.targetEncoding
    };
  }
}
