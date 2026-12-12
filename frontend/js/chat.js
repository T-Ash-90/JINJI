/* -------------------------
   Chat Logic
------------------------- */

import { CONFIG, API } from './config.js';
import {
    history,
    currentController,
    inputField,
    modelSelector,
    setController
} from "./state.js";

import {
    setGeneratingState,
    scrollToBottom,
    autoscroll
} from "./utils.js";

import { renderMarkdown } from "./markdown.js";
import { logChatDebug } from "./logs.js";

// Append Message
export function appendMessage(role, text) {
    const box = document.getElementById("chat-box");
    scrollToBottom();

    const div = document.createElement("div");
    div.classList.add("message", role);

    if (role === "bot") {
        const avatar = document.createElement("div");
        avatar.classList.add("avatar");

        const img = document.createElement("img");
        img.src = "assets/images/jinji.png";
        img.classList.add("avatar-img");

        avatar.appendChild(img);

        const content = document.createElement("div");
        content.classList.add("bot-content");
        content.innerHTML = text;

        div.appendChild(avatar);
        div.appendChild(content);
        box.appendChild(div);

        return content;
    } else {
        div.textContent = text;
        box.appendChild(div);

        return div;
    }
}

// -------------------------
// Transient Thinking Bubble
// -------------------------
let thinkingLines = [];
let thinkingCurrentLine = "";

function resetThinking() {
    thinkingLines = [];
    thinkingCurrentLine = "";
}

function ensureThinkingBubble(botDiv) {
    let bubble = botDiv.querySelector(".thinking-live");

    if (!bubble) {
        bubble = document.createElement("div");
        bubble.classList.add("thinking-live");
        bubble.innerHTML = `<span class="thinking-icon">💭</span><span class="thinking-text"></span>`;
        botDiv.innerHTML = "";
        botDiv.appendChild(bubble);
    }

    return bubble;
}

function appendThinking(chunk) {
    const parts = (thinkingCurrentLine + chunk).split("\n");
    thinkingCurrentLine = parts.pop();

    thinkingLines.push(...parts);
    if (thinkingLines.length > 50) {
        thinkingLines = thinkingLines.slice(-50);
    }
}

// Render only whole lines: drop complete lines from the top
// until the text fits — never crops a line mid-way.
function updateThinkingBubble(botDiv) {
    const bubble = ensureThinkingBubble(botDiv);
    const el = bubble.querySelector(".thinking-text");

    let lines = [...thinkingLines];
    if (thinkingCurrentLine) lines.push(thinkingCurrentLine);

    el.textContent = lines.join("\n");

    while (lines.length > 1 && el.scrollHeight > el.clientHeight + 2) {
        lines.shift();
        el.textContent = lines.join("\n");
    }
}

function clearThinkingBubble(botDiv) {
    botDiv.querySelector(".thinking-live")?.remove();
    // Retire the "JINJI is thinking" fallback placeholder too —
    // it must not survive into the answer (non-thinking models
    // never create .thinking-live, so this is their only cleanup).
    botDiv.querySelector("em.thinking")?.remove();
}

// -------------------------
// Collapsible Thinking Panel
// -------------------------
function buildThinkingDetails(text, { summary = "💭 View thinking" } = {}) {
    const details = document.createElement("details");
    details.classList.add("thinking-details");

    const s = document.createElement("summary");
    s.textContent = summary;
    details.appendChild(s);

    const body = document.createElement("div");
    body.className = "thinking-body";
    body.textContent = text;
    details.appendChild(body);

    return details;
}

// Ensures the bot bubble has a persistent answer element,
// so streaming never wipes the (collapsible) thinking panel.
function ensureAnswerElement(botDiv) {
    let el = botDiv.querySelector(".answer");

    if (!el) {
        clearThinkingBubble(botDiv);

        el = document.createElement("div");
        el.className = "answer";
        botDiv.appendChild(el);
    }

    return el;
}

// -------------------------
// Send Message
// -------------------------
export async function sendMessage() {
    if (!history.length || history[0].role !== "system") {
        history.unshift({ role: "system", content: CONFIG.systemPrompt });
    }

    const text = inputField.value.trim();
    if (!text || currentController) return;

    const model = modelSelector.value;
    if (!model) return;

    appendMessage("user", text);
    inputField.value = "";

    logChatDebug({ userInput: text });

    const botDiv = appendMessage(
        "bot",
        `<em class="thinking">JINJI is thinking</em>`
    );
    scrollToBottom();
    autoscroll();

    let thinkingText = "";
    let fullReply = "";
    let buffer = "";

    resetThinking();

    const controller = new AbortController();
    setController(controller);
    setGeneratingState(true);

    try {
        const res = await fetch(API.chat, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                message: text,
                history,
                model,
                options: {
                    num_ctx: CONFIG.contextLength
                }
            }),
            signal: controller.signal,
        });

        if (!res.ok || !res.body) {
            throw new Error(`HTTP ${res.status}`);
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder();

        while (true) {
            const { done, value } = await reader.read();
            if (done) break;

            buffer += decoder.decode(value, { stream: true });
            const lines = buffer.split("\n");
            buffer = lines.pop();

            for (const line of lines) {
                if (!line.trim()) continue;

                let evt;
                try {
                    evt = JSON.parse(line);
                } catch {
                    continue;
                }

                if (evt.type === "thinking") {
                    thinkingText += evt.text;

                    appendThinking(evt.text);
                    updateThinkingBubble(botDiv);
                } else if (evt.type === "content") {
                    fullReply += evt.text;

                    // Replace the live bubble with a collapsed panel
                    // on the first answer token, then stream the answer.
                    if (botDiv.querySelector(".thinking-live")) {
                        if (thinkingText) {
                            botDiv.insertBefore(
                                buildThinkingDetails(thinkingText),
                                botDiv.firstChild
                            );
                        }
                        clearThinkingBubble(botDiv);
                    }

                    const answerEl = ensureAnswerElement(botDiv);
                    answerEl.innerHTML = renderMarkdown(fullReply);
                }

                autoscroll();
            }
        }

        if (fullReply.trim()) {
            history.push({ role: "user", content: text });
            history.push({ role: "assistant", content: fullReply });
        } else if (thinkingText) {
            botDiv.innerHTML = "";
            botDiv.appendChild(buildThinkingDetails(thinkingText, {
                summary: "💭 JINJI only produced thinking output — view it"
            }));
        } else {
            botDiv.innerHTML = `<p><em>⚠️ Empty response from model.</em></p>`;
        }

    } catch (err) {
        if (err.name === "AbortError") {
            if (thinkingText) {
                const partial = fullReply.trim()
                    ? renderMarkdown(fullReply)
                    : "";
                botDiv.innerHTML = "";
                botDiv.appendChild(buildThinkingDetails(thinkingText));
                if (partial) {
                    const el = document.createElement("div");
                    el.className = "answer";
                    el.innerHTML = partial;
                    botDiv.appendChild(el);
                }
                botDiv.innerHTML += "<p><em>⛔ Generation stopped.</em></p>";
            } else {
                clearThinkingBubble(botDiv);
                botDiv.innerHTML += "<p><em>⛔ Generation stopped.</em></p>";
            }
        } else {
            clearThinkingBubble(botDiv);
            botDiv.innerHTML += "<p><em>⚠️ Error occurred.</em></p>";
        }
    } finally {
        setGeneratingState(false);
        setController(null);
        inputField.focus();
    }
}
