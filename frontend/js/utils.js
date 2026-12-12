/* -------------------------
   Utilities
------------------------- */

import {
    inputField,
    sendButton,
    stopButton,
    currentController
} from "./state.js";

import { isModelSelected } from "./models.js";

let autoScrollEnabled = true;


// -------------------------
// Scroll To Bottom
// -------------------------
export function scrollToBottom() {
    const chatBox = document.getElementById("chat-box");

    if (chatBox) {
        chatBox.scrollTop = chatBox.scrollHeight;
    }
}


// -------------------------
// Autoscroll
// -------------------------
export function autoscroll() {
    const chatBox = document.getElementById("chat-box");

    if (!chatBox) return;

    const distanceFromBottom =
        chatBox.scrollHeight -
        chatBox.scrollTop -
        chatBox.clientHeight;

    if (distanceFromBottom < 10) {
        autoScrollEnabled = true;
    }

    if (autoScrollEnabled) {
        chatBox.scrollTop = chatBox.scrollHeight;
    }
}


// -------------------------
// Track Scroll
// -------------------------
export function trackScroll() {
    const chatBox = document.getElementById("chat-box");

    if (!chatBox) return;

    chatBox.addEventListener("scroll", () => {
        const distanceFromBottom =
            chatBox.scrollHeight -
            chatBox.scrollTop -
            chatBox.clientHeight;

        autoScrollEnabled = distanceFromBottom <= 10;
    });
}


// -------------------------
// Update Send Button State
// -------------------------
export function updateSendButtonState() {
    const hasModel = isModelSelected();
    const hasText = inputField.value.trim().length > 0;
    const isBusy = currentController !== null;

    sendButton.disabled = !(hasModel && hasText) || isBusy;
}


// -------------------------
// Set Generating State
// -------------------------
export function setGeneratingState(isGenerating) {
    stopButton.disabled = !isGenerating;
    inputField.disabled = isGenerating;

    updateSendButtonState();
}


// -------------------------
// Stop Generation
// -------------------------
export function stopGeneration() {
    if (currentController) {
        currentController.abort();
    }

    updateSendButtonState();
}


// -------------------------
// Copy To Clipboard
// -------------------------
export async function copyToClipboard(text) {
    if (navigator.clipboard && window.isSecureContext) {
        try {
            await navigator.clipboard.writeText(text);
            return true;
        } catch {}
    }

    try {
        const textarea = document.createElement("textarea");

        textarea.value = text;
        textarea.style.position = "fixed";
        textarea.style.opacity = "0";

        document.body.appendChild(textarea);
        textarea.focus();
        textarea.select();

        const success = document.execCommand("copy");

        document.body.removeChild(textarea);

        return success;

    } catch {
        return false;
    }
}
