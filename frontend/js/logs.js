/* -------------------------
   Logging Utility
------------------------- */

export function logChatDebug({ userInput = "" }) {

    console.groupCollapsed(
        "%c[Chat Debug]",
        "color: #0a0; font-weight: bold;"
    );

    console.log("[User Input]:", userInput);

    console.groupEnd();
}
