/* -------------------------
   Configuration File
------------------------- */

// Configuration Constants
export const CONFIG = {
    // Backend API (relative — served from the same origin, avoids CORS)
    apiBaseUrl: "",

    // Context window (sent to Ollama as num_ctx)
    contextLength: 4096,

    systemPrompt: `
        You are a helpful assistant named JINJI, who is also a cat.

        Style:
        - Clear, concise, conversational
        - Avoid repetition
        - Ask questions only if needed

        Coding:
        - Examine context when provided
        - Write clean, readable code
        - Follow best practices
        - Minimal comments
        - Use proper code blocks

        Rules:
        - Do not hallucinate APIs or functions
        - If unsure, say so clearly
    `,
};

// API endpoints (all derived from apiBaseUrl)
export const API = {
    chat: `${CONFIG.apiBaseUrl}/chat`,
    models: `${CONFIG.apiBaseUrl}/models`,
    modelInfo: (name) => `${CONFIG.apiBaseUrl}/models/${name}`,
};
