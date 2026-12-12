/* -------------------------
   Models Logic
------------------------- */

import { CONFIG, API } from './config.js';
import { modelSelector } from "./state.js";
import { updateSendButtonState } from "./utils.js";

// Load Models
export async function loadModels() {
    try {
        const res = await fetch(API.models);
        const data = await res.json();

        modelSelector.innerHTML = "";

        const def = document.createElement("option");
        def.textContent = "-- Select a model --";
        def.value = "";
        def.disabled = true;
        def.selected = true;
        modelSelector.appendChild(def);

        if (data.status === "ok") {
            const groups = {
                cloud: { label: "Cloud Based Models", node: null },
                local: { label: "Local Models", node: null },
            };

            data.models.forEach(model => {
                const group = model.endsWith("cloud") ? groups.cloud : groups.local;

                if (!group.node) {
                    group.node = document.createElement("optgroup");
                    group.node.label = group.label;
                }

                const opt = document.createElement("option");
                opt.value = model;
                opt.textContent = model;
                group.node.appendChild(opt);
            });

            Object.values(groups).forEach(({ node }) => {
                if (node) modelSelector.appendChild(node);
            });
        }

    } catch {
        modelSelector.innerHTML = "<option>Error loading models</option>";
    }

    updateSendButtonState();
}

// Load Model Details
export async function loadModelDetails(modelName) {
    try {
        const res = await fetch(API.modelInfo(modelName));
        const data = await res.json();

        if (data.model_info) {
            const modelInfo = parseModelInfo(data.model_info);

            document.getElementById("architecture").textContent = modelInfo.architecture || "N/A";
            document.getElementById("parameters").textContent = modelInfo.parameters || "N/A";
            document.getElementById("context-length").textContent = modelInfo.contextLength || "N/A";
            document.getElementById("embedding-length").textContent = modelInfo.embeddingLength || "N/A";
            document.getElementById("quantization").textContent = modelInfo.quantization || "N/A";
            document.getElementById("model-details").style.display = "block";
        }
    } catch (error) {
        console.error("Error loading model details:", error);
    }
}

// Parse Model Info
function parseModelInfo(modelInfoText) {
    const PREFIXES = {
        "architecture": "architecture",
        "parameters": "parameters",
        "context": "contextLength",
        "embedding": "embeddingLength",
        "quantization": "quantization",
    };

    const modelInfo = {};

    modelInfoText.split("\n").forEach(line => {
        line = line.trim();
        if (!line) return;

        for (const [prefix, key] of Object.entries(PREFIXES)) {
            if (line.startsWith(prefix)) {
                modelInfo[key] = line.split(/\s+/).slice(1).join(" ").trim();
                break;
            }
        }
    });

    return modelInfo;
}

// Model Selector
export function isModelSelected() {
    return modelSelector.value && modelSelector.value.trim() !== "";
}

// Remember Last Model
const LAST_MODEL_KEY = "jinji.lastModel";

export function saveLastModel(name) {
    try {
        if (name) {
            localStorage.setItem(LAST_MODEL_KEY, name);
        } else {
            localStorage.removeItem(LAST_MODEL_KEY);
        }
    } catch {} // storage unavailable — selection still works, just not remembered
}

// Restore Last Model
export function restoreLastModel() {
    let saved;
    try {
        saved = localStorage.getItem(LAST_MODEL_KEY);
    } catch {
        return; // storage unavailable — stay on default
    }
    if (!saved) return;

    const exists = [...modelSelector.options].some(o => o.value === saved);
    if (!exists) {
        localStorage.removeItem(LAST_MODEL_KEY);
        return;
    }

    modelSelector.value = saved;

    const details = document.getElementById("model-details");
    if (details) {
        details.style.display = "block";
    }

    loadModelDetails(saved);
    updateSendButtonState();
}

// Set context length dynamically
export function setContextLength(value) {
    CONFIG.contextLength = value;
    try {
        localStorage.setItem(CONTEXT_LENGTH_KEY, value);
    } catch {} // storage unavailable — context still applies, just not remembered
}

// Restore saved context length
const CONTEXT_LENGTH_KEY = "jinji.contextLength";

export function restoreContextLength() {
    try {
        const saved = parseInt(localStorage.getItem(CONTEXT_LENGTH_KEY), 10);
        if (!saved) return null;
        return saved;
    } catch {
        return null;
    }
}
