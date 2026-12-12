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

// Set context length dynamically
export function setContextLength(value) {
    CONFIG.contextLength = value;
}
