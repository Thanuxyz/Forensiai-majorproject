import React, { useState, useEffect } from "react";
import { 
<<<<<<< HEAD
  FiUploadCloud, FiDatabase, FiFileText, FiCheckCircle, FiZap, FiPlusCircle, 
  FiHardDrive, FiAlertTriangle, FiAlertOctagon, FiXCircle, FiCheck, FiX, 
  FiColumns, FiLayers, FiUser, FiClock, FiRefreshCw, FiTarget, FiBarChart2,
  FiHash, FiPercent, FiCopy, FiTrendingUp, FiActivity, FiSliders, FiCpu,
  FiPlay, FiSave, FiCornerDownRight, FiBox, FiList, FiCode, FiArrowRight
} from "react-icons/fi";
import { 
  uploadDataset, getDatasets, getLocalArchive, ingestFromArchive, 
  getDatasetProfile, setDatasetTarget, preprocessDataset, 
  savePreprocessingPipeline, getPreprocessingPipeline, transformInferenceData 
} from "../services/api.js";

export default function IngestPage() {
  const [datasets, setDatasets] = useState([]);
  const [archive, setArchive] = useState([]);
  const [loading, setLoading] = useState(false);
  const [targetUpdating, setTargetUpdating] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadState, setUploadState] = useState("idle"); // 'idle' | 'uploading' | 'processing' | 'valid' | 'warning' | 'invalid' | 'error'
  const [statusMessage, setStatusMessage] = useState("");
  const [lastResult, setLastResult] = useState(null);
  const [selectedDataset, setSelectedDataset] = useState(null);
  const [activeProfile, setActiveProfile] = useState(null);
  const [activeArchiveFile, setActiveArchiveFile] = useState(null);

  // Module 3: Preprocessing States
  const [preprocConfig, setPreprocConfig] = useState({
    testSize: 0.2,
    randomSeed: 42,
    scalerType: "StandardScaler",
    imputerStrategy: "median",
    dropIdentifiers: true,
    extractTimestampFeatures: true,
    maxCategoricalCardinality: 50
  });
  const [preprocLoading, setPreprocLoading] = useState(false);
  const [preprocResult, setPreprocResult] = useState(null);
  const [pipelineSaving, setPipelineSaving] = useState(false);
  const [pipelineSavedStatus, setPipelineSavedStatus] = useState("");
  const [inferenceInput, setInferenceInput] = useState("");
  const [inferenceResult, setInferenceResult] = useState(null);
  const [inferenceLoading, setInferenceLoading] = useState(false);
  const [showSklearnSpec, setShowSklearnSpec] = useState(false);

  useEffect(() => {
    fetchInitialData();
  }, []);

  const fetchInitialData = async () => {
    try {
      const [dsList, archList] = await Promise.allSettled([
        getDatasets(),
        getLocalArchive()
      ]);
      if (dsList.status === "fulfilled") {
        const list = dsList.value || [];
        setDatasets(list);
        if (list.length > 0 && !selectedDataset && !lastResult) {
          // Select most recent dataset by default
          selectDatasetForInspection(list[0]);
        }
      }
      if (archList.status === "fulfilled") setArchive(archList.value || []);
    } catch (err) {
      console.error("Failed to load initial ingestion data", err);
    }
  };

  const selectDatasetForInspection = (ds) => {
    setSelectedDataset(ds);
    setPreprocResult(null);
    setInferenceResult(null);
    setPipelineSavedStatus("");

    if (ds.profile) {
      setActiveProfile(ds.profile);
      initInferenceSample(ds.profile);
    } else if (ds.datasetId) {
      // Fetch profile on demand if not preloaded
      fetchProfileForDataset(ds.datasetId);
    }

    // Check if saved pipeline exists for this dataset
    if (ds.datasetId) {
      getPreprocessingPipeline(ds.datasetId).then(pipe => {
        if (pipe && pipe.serializedPipeline) {
          setPipelineSavedStatus(`Saved Pipeline Loaded (${pipe.pipelineId})`);
        }
      }).catch(() => {});
    }
  };

  const initInferenceSample = (profile) => {
    if (!profile || !profile.columns) return;
    const sampleObj = {};
    profile.columns.forEach(col => {
      const prof = profile.columnProfiles?.[col];
      if (prof?.inferredType === "integer" || prof?.inferredType === "float") {
        sampleObj[col] = prof.numericalStats?.median || 0;
      } else if (prof?.inferredType === "timestamp") {
        sampleObj[col] = new Date().toISOString();
      } else if (prof?.inferredType === "boolean") {
        sampleObj[col] = true;
      } else {
        sampleObj[col] = prof?.categoricalStats?.topValues?.[0]?.value || "sample_val";
      }
    });
    setInferenceInput(JSON.stringify(sampleObj, null, 2));
  };

  const fetchProfileForDataset = async (datasetId, targetCol) => {
    try {
      const res = await getDatasetProfile(datasetId, targetCol);
      if (res && res.profile) {
        setActiveProfile(res.profile);
        initInferenceSample(res.profile);
      }
    } catch (err) {
      console.error("Failed to fetch dataset profile", err);
    }
  };

  const handleRunPreprocessing = async () => {
    const currentDs = selectedDataset || lastResult;
    if (!currentDs?.datasetId) return;

    setPreprocLoading(true);
    setPreprocResult(null);
    setPipelineSavedStatus("");

    try {
      const activeTarget = activeProfile?.targetAnalysis?.targetColumn || currentDs.targetColumn || null;
      const res = await preprocessDataset(currentDs.datasetId, {
        targetColumn: activeTarget,
        ...preprocConfig
      });
      setPreprocResult(res);
      setStatusMessage(`Preprocessing fitted: ${res.shapes?.trainRowsCount} train rows, ${res.shapes?.testRowsCount} test rows, ${res.shapes?.featureDimension} features.`);
    } catch (err) {
      console.error("Preprocessing run failed:", err);
      setStatusMessage(`Preprocessing failed: ${err.response?.data?.error || err.message}`);
    } finally {
      setPreprocLoading(false);
    }
  };

  const handleSavePipeline = async () => {
    const currentDs = selectedDataset || lastResult;
    if (!currentDs?.datasetId || !preprocResult?.serializedPipeline) return;

    setPipelineSaving(true);
    try {
      const res = await savePreprocessingPipeline(currentDs.datasetId, {
        targetColumn: preprocResult.targetColumn,
        config: preprocResult.config,
        featureSchema: preprocResult.featureSchema,
        featureMetadata: preprocResult.featureMetadata,
        serializedPipeline: preprocResult.serializedPipeline,
        trainShape: preprocResult.shapes?.X_train_shape,
        testShape: preprocResult.shapes?.X_test_shape
      });
      setPipelineSavedStatus(`Pipeline Saved: ${res.pipelineId}`);
      setStatusMessage(`Pipeline successfully serialized and persisted.`);
    } catch (err) {
      console.error("Failed to save pipeline:", err);
      setStatusMessage(`Failed to save pipeline: ${err.response?.data?.error || err.message}`);
    } finally {
      setPipelineSaving(false);
    }
  };

  const handleRunInferenceTransform = async () => {
    const currentDs = selectedDataset || lastResult;
    if (!currentDs?.datasetId) return;

    let parsedSample = null;
    try {
      parsedSample = JSON.parse(inferenceInput);
    } catch (e) {
      alert("Invalid JSON sample for inference testing. Please check JSON syntax.");
      return;
    }

    setInferenceLoading(true);
    setInferenceResult(null);

    try {
      const res = await transformInferenceData(currentDs.datasetId, {
        samples: parsedSample,
        pipelineState: preprocResult?.serializedPipeline || null
      });
      setInferenceResult(res);
    } catch (err) {
      console.error("Live inference transformation error:", err);
      alert(`Transformation failed: ${err.response?.data?.error || err.message}`);
    } finally {
      setInferenceLoading(false);
    }
  };

  const handleTargetChange = async (e) => {
    const newTarget = e.target.value;
    const currentDs = selectedDataset || lastResult;
    if (!currentDs?.datasetId) return;

    setTargetUpdating(true);
    try {
      const res = await setDatasetTarget(currentDs.datasetId, newTarget);
      if (res?.profile) {
        setActiveProfile(res.profile);
        // Update dataset in local state
        setDatasets(prev => prev.map(d => 
          d.datasetId === currentDs.datasetId 
            ? { ...d, targetColumn: res.targetColumn, profile: res.profile } 
            : d
        ));
        if (selectedDataset?.datasetId === currentDs.datasetId) {
          setSelectedDataset(prev => ({ ...prev, targetColumn: res.targetColumn, profile: res.profile }));
        }
        if (lastResult?.datasetId === currentDs.datasetId) {
          setLastResult(prev => ({ ...prev, targetColumn: res.targetColumn, profile: res.profile }));
        }
      }
    } catch (err) {
      console.error("Failed to update target column", err);
    } finally {
      setTargetUpdating(false);
    }
  };
=======
  FiUploadCloud, FiDatabase, FiFileText, FiCheckCircle, FiZap, FiPlusCircle, FiHardDrive 
} from "react-icons/fi";
import { ingestData, uploadFile, getLocalArchive, ingestFromArchive } from "../services/api.js";

export default function IngestPage() {
  const [archive, setArchive] = useState([]);
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState(null);
  const [activeFile, setActiveFile] = useState(null);

  useEffect(() => {
    fetchArchive();
  }, []);

  const fetchArchive = async () => {
    try {
      const files = await getLocalArchive();
      setArchive(files || []);
    } catch (err) {
      console.error("Failed to fetch archive", err);
    }
  };

  const parseCSV = (text) => {
    const lines = text.split(/\r?\n/).filter(line => line.trim() !== "");
    if (lines.length < 2) return [];

    const headers = lines[0].split(",").map(h => h.trim());
    
    // Improved parsing for quoted values
    const parseLine = (line) => {
      const result = [];
      let current = "";
      let inQuotes = false;
      for (let i = 0; i < line.length; i++) {
        const char = line[i];
        if (char === '"') inQuotes = !inQuotes;
        else if (char === ',' && !inQuotes) {
          result.push(current.trim());
          current = "";
        } else current += char;
      }
      result.push(current.trim());
      return result;
    };

    return lines.slice(1).map(line => {
      const values = parseLine(line);
      const obj = {};
      headers.forEach((h, i) => {
        if (h) obj[h] = values[i] || "";
      });
      return obj;
    }).filter(obj => Object.keys(obj).length > 1);
  };

  const neuralExtract = (text) => {
    const ipRegex = /\b\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}\b/g;
    const userRegex = /user[:\s]+(\S+)|account[:\s]+(\S+)|uid[:\s]+(\S+)/i;
    
    const lines = text.split(/\r?\n/).filter(l => l.trim().length > 10);
    return lines.map(line => {
      const ips = line.match(ipRegex) || [];
      const userMatch = line.match(userRegex);
      return {
        timestamp: new Date().toISOString(),
        sourceIp: ips[0] || "0.0.0.0",
        destinationIp: ips[1] || "127.0.0.1",
        userId: userMatch ? (userMatch[1] || userMatch[2] || userMatch[3]) : "unknown",
        action: "Heuristic Extraction",
        category: "Raw Log Entry",
        raw_data: line
      };
    }).filter(p => p.sourceIp !== "0.0.0.0");
  };

  const [progress, setProgress] = useState(0);
>>>>>>> ebb383d2be603964ec4273a9a7e567d9acbc3d8b

  const handleFileUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    setLoading(true);
<<<<<<< HEAD
    setUploadProgress(0);
    setUploadState("uploading");
    setStatusMessage(`Uploading ${file.name}...`);
    setLastResult(null);
    setActiveProfile(null);
    setSelectedDataset(null);

    const formData = new FormData();
    formData.append("file", file);

    try {
      const res = await uploadDataset(formData, (percent) => {
        setUploadProgress(percent);
        if (percent >= 100) {
          setUploadState("processing");
          setStatusMessage(`Processing, Validating & Profiling ${file.name}...`);
        } else {
          setStatusMessage(`Uploading ${file.name}: ${percent}%`);
        }
      });

      // Successful validation & profiling response
      const stateStatus = res.status ? res.status.toLowerCase() : "valid";
      setUploadState(stateStatus);
      setLastResult(res);
      if (res.profile) {
        setActiveProfile(res.profile);
      }
      setStatusMessage(`Dataset verified & profiled: ${res.rowCount || 0} rows, ${res.columnCount || 0} columns.`);
      fetchInitialData();
    } catch (err) {
      const errorData = err.response?.data;
      if (errorData && errorData.checks) {
        const stateStatus = errorData.status ? errorData.status.toLowerCase() : "invalid";
        setUploadState(stateStatus);
        setLastResult(errorData);
        setActiveProfile(null);
        setStatusMessage(`Validation Failed: ${errorData.errors?.[0]?.message || "Invalid dataset format"}`);
      } else {
        setUploadState("error");
        setLastResult({
          isValid: false,
          status: "ERROR",
          filename: file.name,
          fileSize: file.size,
          rowCount: 0,
          columnCount: 0,
          columns: [],
          checks: {
            fileType: { passed: file.name.endsWith(".csv"), message: file.name.endsWith(".csv") ? "CSV format" : "Non-CSV file" },
            encoding: { passed: false, message: "System / Uplink Error" },
            csvStructure: { passed: false, message: "Validation interrupted" },
            columns: { passed: false, count: 0, duplicates: [] },
            rows: { passed: false, count: 0 }
          },
          errors: [{ code: "UPLINK_FAILURE", message: err.response?.data?.error || err.message || "Failed to communicate with SOC backend." }],
          warnings: []
        });
        setActiveProfile(null);
        setStatusMessage(`Error: ${err.response?.data?.error || err.message || "Uplink failure"}`);
      }
    } finally {
      setLoading(false);
      e.target.value = null; // Reset file input
=======
    setProgress(0);
    setStatus(`Uplinking ${file.name} to SOC Core...`);

    try {
      const formData = new FormData();
      formData.append("file", file);

      // Direct upload with progress monitoring
      const res = await uploadFile(formData, (percent) => {
        setProgress(percent);
        setStatus(`Uplinking ${file.name} to SOC Core: ${percent}%`);
      });
      
      setStatus(`Uplink successful: ${res.count} signals synchronized.`);
      setProgress(100);
      fetchArchive();
      setTimeout(() => setStatus(null), 5000);
    } catch (err) {
      if (err.response?.status === 403) {
        setStatus("Error: Session expired or invalid. Please log out and sign in again.");
      } else {
        const errorMsg = err.response?.data?.error || err.message || "Uplink failure";
        setStatus(`Error: ${errorMsg}`);
      }
    } finally {
      setLoading(false);
      e.target.value = null; // Reset input
>>>>>>> ebb383d2be603964ec4273a9a7e567d9acbc3d8b
    }
  };

  const handleArchiveIngest = async (filename) => {
    setLoading(true);
<<<<<<< HEAD
    setActiveArchiveFile(filename);
    setStatusMessage(`Streaming ${filename}...`);
    try {
      const res = await ingestFromArchive(filename);
      setStatusMessage(`Archive indexed successfully: ${res.count || 0} signals.`);
      fetchInitialData();
      setTimeout(() => setStatusMessage(""), 5000);
    } catch (err) {
      setStatusMessage("Archive synchronization failed.");
    } finally {
      setLoading(false);
      setActiveArchiveFile(null);
    }
  };

  const activeInspection = selectedDataset || lastResult;

  const formatFileSize = (bytes) => {
    if (!bytes && bytes !== 0) return "0 B";
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  };

  return (
    <div className="max-w-6xl mx-auto space-y-8 animate-fade-in pb-24">
      {/* HEADER */}
      <div className="flex justify-between items-end border-b border-divider pb-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight">Dataset Ingestion &amp; Profiling</h1>
          <p className="text-[0.7rem] text-text-secondary mt-1 font-mono uppercase tracking-widest">
            Module 1 &amp; 2 // Schema Verification // Statistical Profiling // Class Distribution
          </p>
        </div>

        {/* STATUS BANNER */}
        <div className="flex items-center gap-3">
          {uploadState === "uploading" && (
            <div className="flex items-center gap-2 bg-primary/10 border border-primary/30 px-3 py-1.5 rounded-sm">
              <span className="w-2 h-2 rounded-full bg-primary animate-pulse" />
              <span className="font-mono text-[0.65rem] text-primary uppercase font-bold tracking-wider">
                Uploading: {uploadProgress}%
              </span>
            </div>
          )}

          {uploadState === "processing" && (
            <div className="flex items-center gap-2 bg-indigo-500/10 border border-indigo-500/30 px-3 py-1.5 rounded-sm">
              <span className="w-2 h-2 rounded-full bg-indigo-400 animate-ping" />
              <span className="font-mono text-[0.65rem] text-indigo-400 uppercase font-bold tracking-wider">
                Processing &amp; Profiling...
              </span>
            </div>
          )}

          {uploadState === "valid" && (
            <div className="flex items-center gap-2 bg-emerald-500/10 border border-emerald-500/30 px-3 py-1.5 rounded-sm">
              <FiCheckCircle className="text-emerald-400" size={14} />
              <span className="font-mono text-[0.65rem] text-emerald-400 uppercase font-bold tracking-wider">
                Valid &amp; Profiled
              </span>
            </div>
          )}

          {uploadState === "warning" && (
            <div className="flex items-center gap-2 bg-amber-500/10 border border-amber-500/30 px-3 py-1.5 rounded-sm">
              <FiAlertTriangle className="text-amber-400" size={14} />
              <span className="font-mono text-[0.65rem] text-amber-400 uppercase font-bold tracking-wider">
                Validation Warnings
              </span>
            </div>
          )}

          {uploadState === "invalid" && (
            <div className="flex items-center gap-2 bg-rose-500/10 border border-rose-500/30 px-3 py-1.5 rounded-sm">
              <FiAlertOctagon className="text-rose-400" size={14} />
              <span className="font-mono text-[0.65rem] text-rose-400 uppercase font-bold tracking-wider">
                Invalid CSV
              </span>
            </div>
          )}

          {uploadState === "error" && (
            <div className="flex items-center gap-2 bg-red-500/10 border border-red-500/30 px-3 py-1.5 rounded-sm">
              <FiXCircle className="text-red-400" size={14} />
              <span className="font-mono text-[0.65rem] text-red-400 uppercase font-bold tracking-wider">
                Ingestion Error
              </span>
            </div>
          )}

          <button 
            onClick={fetchInitialData} 
            className="p-1.5 border border-divider hover:border-primary text-text-secondary hover:text-primary transition-colors"
            title="Refresh Ingestion Records"
          >
            <FiRefreshCw size={14} />
          </button>
        </div>
      </div>

      {/* TOP SECTION: DROPZONE & ARCHIVE */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* EXTERNAL CSV DROPZONE */}
        <div className="space-y-4">
          <div className="label-mono flex items-center gap-2">
            <FiPlusCircle className="text-primary" /> Ingest &amp; Profile New CSV Dataset
          </div>

          <div className="soc-card p-8 border-dashed border-divider bg-surface/50 hover:bg-elevated transition-all group relative cursor-pointer overflow-hidden text-center">
=======
    setActiveFile(filename);
    setStatus(`Streaming ${filename}...`);
    try {
      const res = await ingestFromArchive(filename);
      setStatus(`Indexed ${res.count} signals.`);
      setTimeout(() => setStatus(null), 5000);
    } catch (err) {
      setStatus("Sync failed.");
    } finally {
      setLoading(false);
      setActiveFile(null);
    }
  };

  return (
    <div className="max-w-5xl mx-auto space-y-8 animate-fade-in pb-20">
      <div className="flex justify-between items-end border-b border-divider pb-4">
        <div>
          <h1 className="text-xl">Data Ingestion</h1>
          <p className="text-[0.7rem] text-text-secondary mt-1 font-mono uppercase tracking-widest">Map Telemetry to Forensic Buffer</p>
        </div>
        <div>
           {status && (
             <div className="space-y-2 text-right">
               <div className="font-mono text-[0.65rem] text-primary uppercase tracking-wider">
                 {status}
               </div>
               {loading && (
                 <div className="w-48 h-1 bg-divider rounded-full overflow-hidden ml-auto">
                   <div 
                     className="h-full bg-primary transition-all duration-300" 
                     style={{ width: `${progress}%` }}
                   />
                 </div>
               )}
             </div>
           )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* EXTERNAL UPLINK */}
        <div className="space-y-4">
          <div className="label-mono flex items-center gap-2">
            <FiPlusCircle className="text-primary" /> External Source
          </div>
          <div className="soc-card p-10 border-dashed border-divider bg-surface/50 hover:bg-elevated transition-all group relative cursor-pointer overflow-hidden">
>>>>>>> ebb383d2be603964ec4273a9a7e567d9acbc3d8b
            <input 
              type="file" 
              accept=".csv"
              onChange={handleFileUpload}
              className="absolute inset-0 opacity-0 cursor-pointer z-10"
              disabled={loading}
            />
<<<<<<< HEAD
            <div className="flex flex-col items-center justify-center space-y-3">
              <div className="text-primary group-hover:scale-110 transition-transform">
                <FiUploadCloud size={36} />
              </div>
              <div>
                <h3 className="text-sm font-bold text-text-primary uppercase tracking-tight">Drop Capture CSV File</h3>
                <p className="text-[0.65rem] text-text-muted mt-1 font-mono uppercase tracking-widest">
                  Auto-Validation &bull; Statistical Profiling &bull; Class Distribution
                </p>
              </div>
              <div className="font-mono text-[0.6rem] text-primary uppercase tracking-widest px-3 py-1 border border-primary/40 bg-primary/5">
                Browse CSV Files
              </div>
            </div>

            {loading && (
              <div className="absolute inset-x-0 bottom-0 h-1.5 bg-background overflow-hidden">
                <div 
                  className="h-full bg-primary transition-all duration-300"
                  style={{ width: `${uploadProgress}%` }}
                />
              </div>
            )}
          </div>

          <div className="soc-card p-4 bg-background border-divider/40">
            <div className="label-mono mb-2 flex items-center gap-2 text-text-secondary">
              <FiZap size={12} className="text-primary" /> Automated Forensic Profiling
            </div>
            <p className="text-[0.68rem] text-text-secondary leading-relaxed font-mono">
              Calculates exact data types, missing values, duplicates, numerical distributions (Min/Mean/Median/StdDev/Quartiles), and supervised class imbalances automatically.
            </p>
=======
            <div className="flex flex-col items-start space-y-3">
              <div className="text-primary">
                <FiUploadCloud size={32} />
              </div>
              <div>
                <h3 className="text-sm font-bold text-text-primary uppercase tracking-tight">Drop Capture File</h3>
                <p className="text-[0.65rem] text-text-muted mt-1 font-mono uppercase tracking-widest">CSV format // 5000 line limit</p>
              </div>
              <div className="font-mono text-[0.6rem] text-text-secondary uppercase tracking-widest px-2 py-1 border border-divider">
                Browse Files
              </div>
            </div>
          </div>

          <div className="soc-card p-4 bg-background">
             <div className="label-mono mb-2 flex items-center gap-2">
               <FiZap size={12} /> Protocol_Note
             </div>
             <p className="text-[0.7rem] text-text-secondary leading-relaxed font-mono uppercase tracking-tighter">
               External uploads are processed client-side. Large files ( &gt;5000 lines) should be moved to the System Archive for streaming.
             </p>
>>>>>>> ebb383d2be603964ec4273a9a7e567d9acbc3d8b
          </div>
        </div>

        {/* SYSTEM ARCHIVE */}
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div className="label-mono flex items-center gap-2">
<<<<<<< HEAD
              <FiHardDrive className="text-primary" /> System Archive Library
            </div>
            <button 
              onClick={fetchInitialData} 
              className="font-mono text-[0.65rem] text-primary hover:underline uppercase tracking-widest"
            >
              Refresh
            </button>
          </div>

          <div className="soc-card overflow-hidden">
            <div className="divide-y divide-divider max-h-[260px] overflow-y-auto">
              {archive.length > 0 ? (
                archive.map((file) => (
                  <div key={file.name} className="p-3.5 flex items-center justify-between hover:bg-elevated transition-colors">
                    <div className="flex items-center gap-3">
                      <div className="text-text-muted">
                        <FiFileText size={18} />
                      </div>
                      <div>
                        <div className="text-xs font-bold text-text-primary truncate max-w-[200px]">{file.name}</div>
                        <div className="font-mono text-[0.6rem] text-text-muted mt-0.5 uppercase tracking-tighter">
                          Size: {file.size} // Mod: {new Date(file.modified).toLocaleDateString()}
                        </div>
=======
              <FiHardDrive className="text-primary" /> System Archive
            </div>
            <button onClick={fetchArchive} className="font-mono text-[0.65rem] text-primary hover:underline uppercase tracking-widest">Refresh</button>
          </div>

          <div className="soc-card overflow-hidden">
            <div className="divide-y divide-divider max-h-[400px] overflow-y-auto">
              {archive.length > 0 ? (
                archive.map((file) => (
                  <div key={file.name} className="p-4 flex items-center justify-between hover:bg-elevated transition-colors">
                    <div className="flex items-center gap-4">
                      <div className="text-text-muted">
                        <FiFileText size={20} />
                      </div>
                      <div>
                        <div className="text-xs font-bold text-text-primary">{file.name}</div>
                        <div className="font-mono text-[0.6rem] text-text-muted mt-0.5 uppercase tracking-tighter">Size: {file.size} // Mod: {new Date(file.modified).toLocaleDateString()}</div>
>>>>>>> ebb383d2be603964ec4273a9a7e567d9acbc3d8b
                      </div>
                    </div>
                    <button 
                      onClick={() => handleArchiveIngest(file.name)}
                      disabled={loading}
<<<<<<< HEAD
                      className="btn-primary py-1 px-3 text-xs"
                    >
                      {activeArchiveFile === file.name ? "Syncing..." : "Ingest"}
=======
                      className="btn-primary py-1 px-3"
                    >
                      {activeFile === file.name ? (
                         "Syncing..." 
                      ) : (
                         "Ingest"
                      )}
>>>>>>> ebb383d2be603964ec4273a9a7e567d9acbc3d8b
                    </button>
                  </div>
                ))
              ) : (
<<<<<<< HEAD
                <div className="p-12 text-center opacity-40">
=======
                <div className="p-16 text-center opacity-30">
>>>>>>> ebb383d2be603964ec4273a9a7e567d9acbc3d8b
                  <div className="font-mono text-[0.65rem] uppercase tracking-[0.2em]">Archive library empty</div>
                </div>
              )}
            </div>
          </div>
<<<<<<< HEAD
        </div>
      </div>

      {/* MODULE 2: DATASET PROFILING DASHBOARD */}
      {activeProfile && (
        <div className="soc-card p-6 space-y-6 border border-primary/30 animate-fade-in bg-surface/80">
          {/* PROFILE HEADER & TARGET SELECTOR */}
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-divider pb-4">
            <div className="flex items-center gap-3">
              <div className="p-2 border border-primary/40 bg-primary/10 text-primary">
                <FiBarChart2 size={22} />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-base font-bold text-text-primary uppercase tracking-tight">
                    Dataset Statistical Profile
                  </h2>
                  <span className="px-2 py-0.5 text-[0.6rem] font-mono font-bold uppercase rounded-sm bg-primary/15 text-primary border border-primary/30">
                    {activeInspection?.filename || "Active Dataset"}
                  </span>
                </div>
                <div className="font-mono text-[0.65rem] text-text-muted mt-0.5">
                  Full exploratory telemetry distribution &bull; Nullness &bull; Feature Types &bull; Class Distribution
                </div>
              </div>
            </div>

            {/* TARGET SELECTION CONTROL */}
            <div className="flex items-center gap-2 bg-background border border-divider px-3 py-1.5 rounded-sm">
              <FiTarget className="text-primary" size={14} />
              <label className="font-mono text-[0.65rem] text-text-secondary uppercase">
                Target Column:
              </label>
              <select 
                value={activeProfile.targetAnalysis?.targetColumn || "none"}
                onChange={handleTargetChange}
                disabled={targetUpdating}
                className="bg-surface border border-divider text-xs font-mono text-text-primary px-2 py-1 rounded-sm focus:border-primary outline-none cursor-pointer"
              >
                <option value="none">[ None / Unsupervised Telemetry ]</option>
                {activeProfile.columns?.map((col) => (
                  <option key={col} value={col}>
                    {col} {activeProfile.columnProfiles?.[col]?.inferredType === "categorical" ? "(Categorical)" : ""}
                  </option>
                ))}
              </select>
              {targetUpdating && <span className="w-2 h-2 rounded-full bg-primary animate-ping" />}
            </div>
          </div>

          {/* HIGH LEVEL STATISTICAL METRICS */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 font-mono">
            <div className="p-3 bg-background border border-divider">
              <div className="text-[0.6rem] text-text-muted uppercase flex items-center gap-1.5">
                <FiHash size={12} className="text-primary" /> Total Rows
              </div>
              <div className="text-base font-bold text-text-primary mt-1">
                {(activeProfile.summary.totalRows || 0).toLocaleString()}
              </div>
            </div>

            <div className="p-3 bg-background border border-divider">
              <div className="text-[0.6rem] text-text-muted uppercase flex items-center gap-1.5">
                <FiColumns size={12} className="text-primary" /> Total Columns
              </div>
              <div className="text-base font-bold text-text-primary mt-1">
                {activeProfile.summary.totalColumns || 0}
              </div>
            </div>

            <div className="p-3 bg-background border border-divider">
              <div className="text-[0.6rem] text-text-muted uppercase flex items-center gap-1.5">
                <FiTrendingUp size={12} className="text-emerald-400" /> Numerical Features
              </div>
              <div className="text-base font-bold text-emerald-400 mt-1">
                {activeProfile.summary.numericalFeatureCount || 0}
              </div>
            </div>

            <div className="p-3 bg-background border border-divider">
              <div className="text-[0.6rem] text-text-muted uppercase flex items-center gap-1.5">
                <FiLayers size={12} className="text-indigo-400" /> Categorical Features
              </div>
              <div className="text-base font-bold text-indigo-400 mt-1">
                {activeProfile.summary.categoricalFeatureCount || 0}
              </div>
            </div>

            <div className="p-3 bg-background border border-divider">
              <div className="text-[0.6rem] text-text-muted uppercase flex items-center gap-1.5">
                <FiPercent size={12} className={activeProfile.summary.datasetMissingCells > 0 ? "text-amber-400" : "text-text-muted"} /> Missing Values
              </div>
              <div className={`text-base font-bold mt-1 ${activeProfile.summary.datasetMissingCells > 0 ? "text-amber-400" : "text-text-primary"}`}>
                {activeProfile.summary.datasetMissingCells} ({activeProfile.summary.totalMissingPercent}%)
              </div>
            </div>

            <div className="p-3 bg-background border border-divider">
              <div className="text-[0.6rem] text-text-muted uppercase flex items-center gap-1.5">
                <FiCopy size={12} className={activeProfile.summary.duplicateRowsCount > 0 ? "text-rose-400" : "text-text-muted"} /> Duplicate Rows
              </div>
              <div className={`text-base font-bold mt-1 ${activeProfile.summary.duplicateRowsCount > 0 ? "text-rose-400" : "text-text-primary"}`}>
                {activeProfile.summary.duplicateRowsCount} ({activeProfile.summary.duplicateRowsPercent}%)
              </div>
            </div>
          </div>

          {/* SUPERVISED TARGET / CLASS DISTRIBUTION PANEL */}
          <div className="soc-card p-5 bg-background/80 border border-divider space-y-4">
            <div className="flex items-center justify-between border-b border-divider pb-3">
              <div className="label-mono flex items-center gap-2">
                <FiTarget className="text-primary" size={14} /> Supervised Target &amp; Class Distribution
              </div>
              {activeProfile.targetAnalysis?.isTargetSupervised ? (
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 text-[0.65rem] font-mono font-bold uppercase rounded-sm bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
                    Supervised Target: {activeProfile.targetAnalysis.targetColumn}
                  </span>
                  {activeProfile.targetAnalysis.isHighlyImbalanced ? (
                    <span className="px-2 py-0.5 text-[0.65rem] font-mono font-bold uppercase rounded-sm bg-amber-500/10 text-amber-400 border border-amber-500/30">
                      Imbalance Ratio: {activeProfile.targetAnalysis.imbalanceRatio} : 1 (High)
                    </span>
                  ) : (
                    <span className="px-2 py-0.5 text-[0.65rem] font-mono font-bold uppercase rounded-sm bg-blue-500/10 text-blue-400 border border-blue-500/30">
                      Imbalance Ratio: {activeProfile.targetAnalysis.imbalanceRatio} : 1
                    </span>
                  )}
                </div>
              ) : (
                <span className="px-2 py-0.5 text-[0.65rem] font-mono font-bold uppercase rounded-sm bg-surface text-text-muted border border-divider">
                  Unsupervised Mode
                </span>
              )}
            </div>

            {activeProfile.targetAnalysis?.isTargetSupervised ? (
              <div className="space-y-4">
                {/* CLASS PILLS */}
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs text-text-secondary">Detected Classes ({activeProfile.targetAnalysis.classCount}):</span>
                  {activeProfile.targetAnalysis.classes?.map((cls, idx) => (
                    <span key={idx} className="px-2.5 py-1 bg-surface border border-divider font-mono text-xs font-bold text-text-primary rounded-sm">
                      {cls}
                    </span>
                  ))}
                </div>

                {/* VISUAL CLASS DISTRIBUTION PROGRESS BARS */}
                <div className="space-y-2">
                  {activeProfile.targetAnalysis.classDistribution?.map((item, idx) => {
                    const barColors = [
                      "bg-emerald-500", "bg-indigo-500", "bg-amber-500", 
                      "bg-rose-500", "bg-cyan-500", "bg-purple-500"
                    ];
                    const colorClass = barColors[idx % barColors.length];

                    return (
                      <div key={item.class} className="space-y-1 font-mono text-xs">
                        <div className="flex justify-between items-center text-[0.7rem]">
                          <span className="font-bold text-text-primary">{item.class}</span>
                          <span className="text-text-secondary">
                            {item.count.toLocaleString()} instances ({item.percentage}%)
                          </span>
                        </div>
                        <div className="w-full h-2 bg-surface rounded-full overflow-hidden border border-divider/40">
                          <div 
                            className={`h-full ${colorClass} transition-all duration-500`}
                            style={{ width: `${Math.max(item.percentage, 1)}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : (
              /* NO TARGET DETECTED BANNER */
              <div className="p-4 bg-amber-500/5 border border-amber-500/20 rounded-sm space-y-1">
                <div className="flex items-center gap-2 font-mono text-xs font-bold text-amber-400">
                  <FiAlertTriangle size={14} /> No supervised target detected.
                </div>
                <p className="font-mono text-[0.7rem] text-text-secondary leading-relaxed">
                  The dataset currently does not have a labelled classification target selected. Supervised ML classification requires a designated target column. You can select a target column from the dropdown above or proceed with unsupervised telemetry pattern analysis.
                </p>
              </div>
            )}
          </div>

          {/* DETAILED COLUMN STATISTICS TABLE */}
          <div className="space-y-3">
            <div className="label-mono flex items-center gap-2">
              <FiSliders className="text-primary" size={13} /> Detailed Feature Schema &amp; Statistics ({activeProfile.columns?.length || 0})
            </div>

            <div className="overflow-x-auto border border-divider">
              <table className="w-full text-left font-mono text-xs">
                <thead className="bg-background border-b border-divider text-[0.65rem] uppercase text-text-secondary tracking-wider">
                  <tr>
                    <th className="p-2.5">Feature Name</th>
                    <th className="p-2.5">Inferred Type</th>
                    <th className="p-2.5">Missingness</th>
                    <th className="p-2.5">Cardinality</th>
                    <th className="p-2.5">Attributes / Tags</th>
                    <th className="p-2.5">Summary Statistics / Top Categories</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-divider bg-surface/40">
                  {activeProfile.columns?.map((colName) => {
                    const prof = activeProfile.columnProfiles?.[colName];
                    if (!prof) return null;

                    return (
                      <tr key={colName} className="hover:bg-elevated transition-colors">
                        <td className="p-2.5 font-bold text-text-primary">
                          {colName}
                          {activeProfile.targetAnalysis?.targetColumn === colName && (
                            <span className="ml-2 px-1.5 py-0.5 text-[0.55rem] uppercase font-bold rounded-sm bg-primary/20 text-primary border border-primary/40">
                              TARGET
                            </span>
                          )}
                        </td>

                        <td className="p-2.5">
                          <span className={`px-2 py-0.5 text-[0.6rem] uppercase font-bold rounded-sm border ${
                            prof.inferredType === "integer" || prof.inferredType === "float"
                              ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/30"
                              : prof.inferredType === "timestamp"
                              ? "bg-cyan-500/10 text-cyan-400 border-cyan-500/30"
                              : prof.inferredType === "boolean"
                              ? "bg-purple-500/10 text-purple-400 border-purple-500/30"
                              : "bg-indigo-500/10 text-indigo-400 border-indigo-500/30"
                          }`}>
                            {prof.inferredType}
                          </span>
                        </td>

                        <td className="p-2.5 text-text-secondary">
                          <span className={prof.nullCount > 0 ? "text-amber-400 font-bold" : ""}>
                            {prof.nullCount} ({prof.nullPercent}%)
                          </span>
                        </td>

                        <td className="p-2.5 text-text-secondary">
                          {prof.uniqueCount.toLocaleString()} ({prof.uniquePercent}%)
                        </td>

                        <td className="p-2.5">
                          <div className="flex flex-wrap gap-1">
                            {prof.isConstant && (
                              <span className="px-1.5 py-0.5 text-[0.55rem] bg-rose-500/15 text-rose-400 border border-rose-500/30 rounded-sm">
                                Constant
                              </span>
                            )}
                            {prof.isIdentifierCandidate && (
                              <span className="px-1.5 py-0.5 text-[0.55rem] bg-blue-500/15 text-blue-400 border border-blue-500/30 rounded-sm">
                                ID Candidate
                              </span>
                            )}
                            {prof.isTimestampCandidate && (
                              <span className="px-1.5 py-0.5 text-[0.55rem] bg-cyan-500/15 text-cyan-400 border border-cyan-500/30 rounded-sm">
                                Time Format
                              </span>
                            )}
                            {!prof.isConstant && !prof.isIdentifierCandidate && !prof.isTimestampCandidate && (
                              <span className="text-[0.65rem] text-text-muted">Normal</span>
                            )}
                          </div>
                        </td>

                        <td className="p-2.5 text-[0.65rem] text-text-secondary">
                          {prof.numericalStats ? (
                            <div className="flex flex-wrap gap-x-3 gap-y-0.5">
                              <span>Min: <strong className="text-text-primary">{prof.numericalStats.min}</strong></span>
                              <span>Mean: <strong className="text-text-primary">{prof.numericalStats.mean}</strong></span>
                              <span>Median: <strong className="text-text-primary">{prof.numericalStats.median}</strong></span>
                              <span>Max: <strong className="text-text-primary">{prof.numericalStats.max}</strong></span>
                              <span>StdDev: <strong className="text-text-primary">{prof.numericalStats.stdDev}</strong></span>
                              {prof.numericalStats.zeroCount > 0 && (
                                <span className="text-text-muted">Zeros: {prof.numericalStats.zeroCount}</span>
                              )}
                            </div>
                          ) : prof.categoricalStats?.topValues?.length > 0 ? (
                            <div className="flex flex-wrap gap-1">
                              {prof.categoricalStats.topValues.slice(0, 3).map((v, i) => (
                                <span key={i} className="px-1.5 py-0.5 bg-background border border-divider text-text-muted">
                                  {v.value || '""'}: {v.count} ({v.percentage}%)
                                </span>
                              ))}
                            </div>
                          ) : (
                            <span className="text-text-muted">N/A</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* MODULE 3: MACHINE LEARNING PREPROCESSING PIPELINE DASHBOARD */}
      {activeProfile && (
        <div className="soc-card p-6 space-y-6 border border-indigo-500/40 animate-fade-in bg-surface/90">
          {/* HEADER */}
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-divider pb-4">
            <div className="flex items-center gap-3">
              <div className="p-2 border border-indigo-500/40 bg-indigo-500/10 text-indigo-400">
                <FiCpu size={22} />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-base font-bold text-text-primary uppercase tracking-tight">
                    Module 3: ML Preprocessing Pipeline
                  </h2>
                  <span className="px-2 py-0.5 text-[0.6rem] font-mono font-bold uppercase rounded-sm bg-indigo-500/15 text-indigo-400 border border-indigo-500/30">
                    Zero-Leakage &bull; Train / Inference Reusable
                  </span>
                </div>
                <div className="font-mono text-[0.65rem] text-text-muted mt-0.5">
                  Stratified Train/Test Partition &bull; Numerical Imputation &amp; Scaling &bull; Categorical One-Hot with Unknown Category Safety &bull; Temporal Derivation
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {pipelineSavedStatus && (
                <span className="px-2.5 py-1 text-[0.65rem] font-mono font-bold rounded-sm bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
                  {pipelineSavedStatus}
                </span>
              )}
              <button
                onClick={handleRunPreprocessing}
                disabled={preprocLoading}
                className="btn-primary flex items-center gap-2 py-1.5 px-4 text-xs font-mono font-bold tracking-wider"
              >
                {preprocLoading ? (
                  <>
                    <span className="w-3 h-3 rounded-full border-2 border-primary border-t-transparent animate-spin" />
                    Fitting Pipeline...
                  </>
                ) : (
                  <>
                    <FiPlay size={13} />
                    Fit Preprocessing Pipeline
                  </>
                )}
              </button>
            </div>
          </div>

          {/* CONFIGURATION BAR */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-3 p-4 bg-background border border-divider rounded-sm font-mono text-xs">
            <div>
              <label className="text-[0.65rem] text-text-secondary uppercase block mb-1">Scaler Method</label>
              <select
                value={preprocConfig.scalerType}
                onChange={(e) => setPreprocConfig(prev => ({ ...prev, scalerType: e.target.value }))}
                className="w-full bg-surface border border-divider text-xs text-text-primary px-2 py-1.5 rounded-sm outline-none focus:border-primary"
              >
                <option value="StandardScaler">StandardScaler (Z-score: μ=0, σ=1)</option>
                <option value="MinMaxScaler">MinMaxScaler (Range [0, 1])</option>
                <option value="RobustScaler">RobustScaler (Median / IQR)</option>
                <option value="None">None (Unscaled)</option>
              </select>
            </div>

            <div>
              <label className="text-[0.65rem] text-text-secondary uppercase block mb-1">Numerical Imputer</label>
              <select
                value={preprocConfig.imputerStrategy}
                onChange={(e) => setPreprocConfig(prev => ({ ...prev, imputerStrategy: e.target.value }))}
                className="w-full bg-surface border border-divider text-xs text-text-primary px-2 py-1.5 rounded-sm outline-none focus:border-primary"
              >
                <option value="median">Median (Robust)</option>
                <option value="mean">Mean (Average)</option>
                <option value="zero">Constant (Zero)</option>
              </select>
            </div>

            <div>
              <label className="text-[0.65rem] text-text-secondary uppercase block mb-1">Train/Test Split</label>
              <select
                value={preprocConfig.testSize}
                onChange={(e) => setPreprocConfig(prev => ({ ...prev, testSize: parseFloat(e.target.value) }))}
                className="w-full bg-surface border border-divider text-xs text-text-primary px-2 py-1.5 rounded-sm outline-none focus:border-primary"
              >
                <option value="0.2">80% Train / 20% Test</option>
                <option value="0.25">75% Train / 25% Test</option>
                <option value="0.3">70% Train / 30% Test</option>
                <option value="0.1">90% Train / 10% Test</option>
              </select>
            </div>

            <div className="flex flex-col justify-center gap-1.5">
              <label className="flex items-center gap-2 cursor-pointer text-[0.68rem] text-text-secondary">
                <input
                  type="checkbox"
                  checked={preprocConfig.dropIdentifiers}
                  onChange={(e) => setPreprocConfig(prev => ({ ...prev, dropIdentifiers: e.target.checked }))}
                  className="accent-primary"
                />
                <span>Drop High-Cardinality IDs</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer text-[0.68rem] text-text-secondary">
                <input
                  type="checkbox"
                  checked={preprocConfig.extractTimestampFeatures}
                  onChange={(e) => setPreprocConfig(prev => ({ ...prev, extractTimestampFeatures: e.target.checked }))}
                  className="accent-primary"
                />
                <span>Derive Temporal Features</span>
              </label>
            </div>

            <div className="flex items-center justify-end">
              <button
                onClick={() => setShowSklearnSpec(!showSklearnSpec)}
                className="w-full py-1.5 px-3 border border-divider hover:border-indigo-400 bg-surface text-text-secondary hover:text-indigo-400 flex items-center justify-center gap-1.5 transition-colors text-[0.65rem] uppercase tracking-wider"
              >
                <FiCode size={13} />
                {showSklearnSpec ? "Hide Sklearn Spec" : "Sklearn Spec"}
              </button>
            </div>
          </div>

          {/* SKLEARN SPEC VIEW */}
          {showSklearnSpec && preprocResult?.pythonSklearnSpec && (
            <div className="p-4 bg-background border border-indigo-500/30 rounded-sm space-y-2 animate-fade-in font-mono text-xs">
              <div className="flex items-center justify-between text-indigo-400 font-bold text-[0.7rem] uppercase">
                <span>Python scikit-learn ColumnTransformer Specification</span>
                <button onClick={() => setShowSklearnSpec(false)} className="text-text-muted hover:text-text-primary">✕</button>
              </div>
              <pre className="p-3 bg-surface/80 border border-divider text-[0.65rem] text-emerald-400 overflow-x-auto max-h-48 rounded-sm">
                {JSON.stringify(preprocResult.pythonSklearnSpec, null, 2)}
              </pre>
            </div>
          )}

          {/* PREPROCESSING RESULTS */}
          {preprocResult && (
            <div className="space-y-6 animate-fade-in">
              {/* METRICS ROW */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
                <div className="p-3 bg-background border border-divider">
                  <div className="text-[0.6rem] text-text-muted uppercase">Train Set Matrix</div>
                  <div className="text-base font-bold text-emerald-400 mt-1">
                    {preprocResult.shapes?.trainRowsCount} × {preprocResult.shapes?.featureDimension}
                  </div>
                  <div className="text-[0.6rem] text-text-muted mt-0.5">Rows × Features (80%)</div>
                </div>

                <div className="p-3 bg-background border border-divider">
                  <div className="text-[0.6rem] text-text-muted uppercase">Test Set Matrix</div>
                  <div className="text-base font-bold text-indigo-400 mt-1">
                    {preprocResult.shapes?.testRowsCount} × {preprocResult.shapes?.featureDimension}
                  </div>
                  <div className="text-[0.6rem] text-text-muted mt-0.5">Rows × Features (20%)</div>
                </div>

                <div className="p-3 bg-background border border-divider">
                  <div className="text-[0.6rem] text-text-muted uppercase">Engineered Features</div>
                  <div className="text-base font-bold text-primary mt-1">
                    {preprocResult.featureSchema?.length || 0}
                  </div>
                  <div className="text-[0.6rem] text-text-muted mt-0.5">Transformed Vector Dim</div>
                </div>

                <div className="p-3 bg-background border border-divider flex flex-col justify-between">
                  <div className="text-[0.6rem] text-text-muted uppercase">Target Class Mapping</div>
                  <div className="text-xs font-bold text-text-primary mt-1 truncate">
                    {preprocResult.targetEncoding ? (
                      <span>{Object.entries(preprocResult.targetEncoding.classToIdx).map(([k, v]) => `${v}:${k}`).join(", ")}</span>
                    ) : (
                      <span className="text-text-muted font-normal">Unsupervised (None)</span>
                    )}
                  </div>
                  <button
                    onClick={handleSavePipeline}
                    disabled={pipelineSaving}
                    className="mt-2 btn-secondary py-1 text-[0.65rem] flex items-center justify-center gap-1.5 uppercase font-mono"
                  >
                    <FiSave size={12} />
                    {pipelineSaving ? "Saving..." : "Save Pipeline"}
                  </button>
                </div>
              </div>

              {/* EXCLUDED IDENTIFIERS NOTICE */}
              {preprocResult.featureMetadata?.droppedIdentifiers?.length > 0 && (
                <div className="p-3 bg-blue-500/5 border border-blue-500/20 rounded-sm font-mono text-xs flex items-start gap-2.5">
                  <FiBox className="text-blue-400 shrink-0 mt-0.5" size={15} />
                  <div>
                    <div className="font-bold text-blue-400 text-[0.7rem] uppercase">
                      Ungeneralizable Identifiers Auto-Excluded ({preprocResult.featureMetadata.droppedIdentifiers.length}):
                    </div>
                    <div className="flex flex-wrap gap-2 mt-1">
                      {preprocResult.featureMetadata.droppedIdentifiers.map((item, i) => (
                        <span key={i} className="px-2 py-0.5 bg-surface border border-divider text-[0.65rem] text-text-secondary rounded-sm" title={item.reason}>
                          <strong className="text-text-primary">{item.column}</strong> ({item.reason})
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* ENGINEERED FEATURE SCHEMA TABLE */}
              <div className="space-y-2">
                <div className="label-mono flex items-center gap-2">
                  <FiList className="text-primary" size={13} /> Engineered Feature Schema ({preprocResult.featureSchema?.length || 0})
                </div>
                <div className="overflow-x-auto border border-divider max-h-56 overflow-y-auto">
                  <table className="w-full text-left font-mono text-xs">
                    <thead className="bg-background border-b border-divider text-[0.65rem] uppercase text-text-secondary tracking-wider sticky top-0">
                      <tr>
                        <th className="p-2.5">Index</th>
                        <th className="p-2.5">Transformed Feature Name</th>
                        <th className="p-2.5">Transformation Strategy</th>
                        <th className="p-2.5">Parameters Fitted (Training Only)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-divider bg-surface/30">
                      {preprocResult.featureSchema?.map((featName, idx) => {
                        let strategy = "One-Hot Encoded";
                        let paramsText = "Binary [0, 1]";

                        if (featName.endsWith("__scaled")) {
                          const baseCol = featName.replace("__scaled", "");
                          strategy = `${preprocResult.config.scalerType} + Impute (${preprocResult.config.imputerStrategy})`;
                          const p = preprocResult.serializedPipeline?.numericalParams?.[baseCol];
                          if (p) paramsText = `Median: ${p.median}, Mean: ${p.mean}, Std: ${p.std?.toFixed(3)}, Min: ${p.min}, Max: ${p.max}`;
                        } else if (featName.includes("__hour") || featName.includes("__weekday") || featName.includes("__day") || featName.includes("__is_weekend")) {
                          strategy = "Temporal Extraction";
                          paramsText = "Cyclical / Calendar normalized";
                        } else if (featName.includes("__is_private") || featName.includes("__octet1_norm")) {
                          strategy = "Structured IP Subnet";
                          paramsText = "Subnet classification";
                        }

                        return (
                          <tr key={idx} className="hover:bg-elevated transition-colors">
                            <td className="p-2.5 text-text-muted">{idx}</td>
                            <td className="p-2.5 font-bold text-text-primary">{featName}</td>
                            <td className="p-2.5">
                              <span className="px-2 py-0.5 text-[0.6rem] bg-indigo-500/10 text-indigo-400 border border-indigo-500/30 rounded-sm">
                                {strategy}
                              </span>
                            </td>
                            <td className="p-2.5 text-text-secondary text-[0.65rem]">{paramsText}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* LIVE INFERENCE SIMULATOR */}
              <div className="soc-card p-5 bg-background border border-divider space-y-4">
                <div className="flex items-center justify-between border-b border-divider pb-3">
                  <div className="label-mono flex items-center gap-2">
                    <FiZap className="text-primary" size={14} /> Live Inference Transformation Simulator
                  </div>
                  <span className="text-[0.65rem] font-mono text-text-muted">
                    Test unseen/missing records &bull; Zero NaN guarantee &bull; Exact Feature Vector Output
                  </span>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <div className="flex justify-between items-center text-[0.65rem] font-mono text-text-secondary">
                      <span>Raw Inference Sample (JSON)</span>
                      <button
                        onClick={() => initInferenceSample(activeProfile)}
                        className="text-primary hover:underline"
                      >
                        Reset Template
                      </button>
                    </div>
                    <textarea
                      value={inferenceInput}
                      onChange={(e) => setInferenceInput(e.target.value)}
                      rows={7}
                      className="w-full bg-surface border border-divider font-mono text-xs text-text-primary p-3 rounded-sm outline-none focus:border-primary"
                    />
                    <button
                      onClick={handleRunInferenceTransform}
                      disabled={inferenceLoading}
                      className="w-full btn-primary py-2 text-xs font-mono font-bold flex items-center justify-center gap-2 uppercase tracking-wider"
                    >
                      {inferenceLoading ? "Transforming..." : (
                        <>
                          <FiArrowRight size={14} /> Transform Sample Record for ML Model
                        </>
                      )}
                    </button>
                  </div>

                  <div className="space-y-2">
                    <div className="text-[0.65rem] font-mono text-text-secondary">
                      Transformed Numerical Vector Output (X_inference)
                    </div>
                    <div className="p-3 bg-surface/60 border border-divider rounded-sm font-mono text-xs min-h-[175px] max-h-[220px] overflow-y-auto">
                      {inferenceResult ? (
                        <div className="space-y-2">
                          <div className="flex justify-between items-center text-[0.65rem] text-emerald-400 border-b border-divider/50 pb-1">
                            <span>Dimension: {inferenceResult.featureCount} Features</span>
                            <span>Target Encoded: {inferenceResult.y?.[0] !== null && inferenceResult.y?.[0] !== undefined ? inferenceResult.y[0] : "None"}</span>
                          </div>
                          <pre className="text-[0.65rem] text-text-primary overflow-x-auto">
                            {JSON.stringify(inferenceResult.X?.[0], null, 2)}
                          </pre>
                        </div>
                      ) : (
                        <div className="h-full flex items-center justify-center text-text-muted text-[0.65rem] uppercase text-center p-6">
                          Click "Transform Sample Record" to see instant numerical vector output.
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* INSPECTION & VALIDATION DETAILS PANEL */}
      {activeInspection && (
        <div className="soc-card p-6 space-y-6 border border-divider animate-fade-in bg-surface/70">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-divider pb-4">
            <div className="flex items-center gap-3">
              <div className="p-2 border border-divider bg-background">
                <FiDatabase className="text-primary" size={20} />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-sm font-bold text-text-primary uppercase tracking-tight">
                    {activeInspection.filename || "Dataset Inspection"}
                  </h2>
                  <span className={`px-2 py-0.5 text-[0.6rem] font-mono font-bold uppercase rounded-sm border ${
                    (activeInspection.validationStatus || activeInspection.status) === "VALID" 
                      ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/30"
                      : (activeInspection.validationStatus || activeInspection.status) === "WARNING"
                      ? "bg-amber-500/10 text-amber-400 border-amber-500/30"
                      : (activeInspection.validationStatus || activeInspection.status) === "INVALID"
                      ? "bg-rose-500/10 text-rose-400 border-rose-500/30"
                      : "bg-red-500/10 text-red-400 border-red-500/30"
                  }`}>
                    {activeInspection.validationStatus || activeInspection.status || "VALID"}
                  </span>
                </div>
                <div className="font-mono text-[0.65rem] text-text-muted mt-0.5 flex items-center gap-4">
                  {activeInspection.datasetId && <span>ID: <strong className="text-primary">{activeInspection.datasetId}</strong></span>}
                  {activeInspection.uploadedBy && <span>BY: {activeInspection.uploadedBy}</span>}
                  {(activeInspection.uploadTimestamp || activeInspection.createdAt) && (
                    <span>TIMESTAMP: {new Date(activeInspection.uploadTimestamp || activeInspection.createdAt).toLocaleString()}</span>
                  )}
                </div>
              </div>
            </div>

            {selectedDataset && (
              <button 
                onClick={() => setSelectedDataset(null)} 
                className="font-mono text-[0.65rem] text-text-muted hover:text-text-primary uppercase tracking-wider"
              >
                Clear Selection
              </button>
            )}
          </div>

          {/* VALIDATION CHECKS BREAKDOWN */}
          {activeInspection.checks && (
            <div className="space-y-2">
              <div className="label-mono flex items-center gap-2">
                <FiCheckCircle className="text-primary" size={13} /> Validation Integrity Audit
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs font-mono">
                {Object.entries(activeInspection.checks).map(([key, check]) => {
                  if (!check || typeof check !== "object") return null;
                  const checkPassed = check.passed !== false;
                  return (
                    <div 
                      key={key} 
                      className={`p-2.5 flex items-center justify-between border ${
                        checkPassed ? "bg-background border-divider text-text-secondary" : "bg-rose-500/5 border-rose-500/30 text-rose-300"
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        {checkPassed ? (
                          <FiCheck className="text-emerald-400" size={14} />
                        ) : (
                          <FiX className="text-rose-400" size={14} />
                        )}
                        <span className="uppercase text-[0.7rem] font-bold">
                          {key.replace(/([A-Z])/g, " $1")}
                        </span>
                      </div>
                      <span className="text-[0.65rem] text-text-muted max-w-[220px] truncate text-right">
                        {check.message || (checkPassed ? "Passed" : "Failed")}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* ERRORS / WARNINGS NOTICES */}
          {activeInspection.errors && activeInspection.errors.length > 0 && (
            <div className="p-4 bg-rose-500/10 border border-rose-500/30 space-y-1">
              <div className="label-mono text-rose-400 flex items-center gap-2 font-bold">
                <FiAlertOctagon size={13} /> Errors Detected ({activeInspection.errors.length})
              </div>
              <ul className="list-disc list-inside text-[0.7rem] text-rose-300 font-mono space-y-1">
                {activeInspection.errors.map((err, idx) => (
                  <li key={idx}><strong>{err.code}:</strong> {err.message}</li>
                ))}
              </ul>
            </div>
          )}

          {activeInspection.warnings && activeInspection.warnings.length > 0 && (
            <div className="p-4 bg-amber-500/10 border border-amber-500/30 space-y-1">
              <div className="label-mono text-amber-400 flex items-center gap-2 font-bold">
                <FiAlertTriangle size={13} /> Schema Warnings ({activeInspection.warnings.length})
              </div>
              <ul className="list-disc list-inside text-[0.7rem] text-amber-300 font-mono space-y-1">
                {activeInspection.warnings.map((w, idx) => (
                  <li key={idx}><strong>{w.code}:</strong> {w.message}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {/* INGESTED DATASETS HISTORY TABLE */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div className="label-mono flex items-center gap-2">
            <FiLayers className="text-primary" /> Ingested Datasets Registry ({datasets.length})
          </div>
          <span className="font-mono text-[0.65rem] text-text-muted uppercase">
            Persisted in SQLite forensiai.db
          </span>
        </div>

        <div className="soc-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left font-mono text-xs">
              <thead className="bg-background border-b border-divider text-[0.65rem] uppercase text-text-secondary tracking-wider">
                <tr>
                  <th className="p-3">Dataset ID</th>
                  <th className="p-3">Filename</th>
                  <th className="p-3">Rows</th>
                  <th className="p-3">Cols</th>
                  <th className="p-3">Size</th>
                  <th className="p-3">Status</th>
                  <th className="p-3">Target Feature</th>
                  <th className="p-3">Date</th>
                  <th className="p-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-divider">
                {datasets.length > 0 ? (
                  datasets.map((ds) => {
                    const isSelected = selectedDataset?.datasetId === ds.datasetId;
                    return (
                      <tr 
                        key={ds.datasetId} 
                        className={`hover:bg-elevated transition-colors cursor-pointer ${
                          isSelected ? "bg-primary/10" : ""
                        }`}
                        onClick={() => selectDatasetForInspection(ds)}
                      >
                        <td className="p-3 font-bold text-primary">{ds.datasetId}</td>
                        <td className="p-3 text-text-primary font-bold">{ds.filename}</td>
                        <td className="p-3 text-text-secondary">{(ds.rowCount || 0).toLocaleString()}</td>
                        <td className="p-3 text-text-secondary">{ds.columnCount || ds.columns?.length || 0}</td>
                        <td className="p-3 text-text-secondary">{formatFileSize(ds.fileSize)}</td>
                        <td className="p-3">
                          <span className={`px-2 py-0.5 text-[0.6rem] font-bold uppercase rounded-sm border ${
                            ds.validationStatus === "VALID" 
                              ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/30"
                              : ds.validationStatus === "WARNING"
                              ? "bg-amber-500/10 text-amber-400 border-amber-500/30"
                              : "bg-rose-500/10 text-rose-400 border-rose-500/30"
                          }`}>
                            {ds.validationStatus}
                          </span>
                        </td>
                        <td className="p-3 font-bold text-text-primary">
                          {ds.targetColumn ? (
                            <span className="text-emerald-400">{ds.targetColumn}</span>
                          ) : (
                            <span className="text-text-muted font-normal">None</span>
                          )}
                        </td>
                        <td className="p-3 text-text-muted">
                          {ds.createdAt ? new Date(ds.createdAt).toLocaleDateString() : "N/A"}
                        </td>
                        <td className="p-3 text-right">
                          <button 
                            onClick={(e) => {
                              e.stopPropagation();
                              selectDatasetForInspection(ds);
                            }}
                            className="text-[0.65rem] text-primary hover:underline uppercase tracking-wider"
                          >
                            Inspect &amp; Profile
                          </button>
                        </td>
                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td colSpan={9} className="p-8 text-center text-text-muted uppercase text-[0.65rem]">
                      No datasets ingested yet. Upload a CSV file above.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
=======

          <div className="soc-card p-4 border-success/20">
             <div className="label-mono text-success mb-1 flex items-center gap-2">
               <FiCheckCircle size={12} /> Optimization
             </div>
             <p className="text-[0.7rem] text-text-secondary font-mono uppercase tracking-tighter">
               Archive files are streamed directly into the SOC core. Preferred for high-fidelity captures.
             </p>
>>>>>>> ebb383d2be603964ec4273a9a7e567d9acbc3d8b
          </div>
        </div>
      </div>
    </div>
  );
}
