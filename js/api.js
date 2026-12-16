// api.js

const CONFIG = {
  API_URL:
    "https://script.google.com/macros/s/AKfycbxu5KExFiT9S2Tb7GyrVDtDR6CX67g69Zmm5YQFDaBnIleBaTlbXndJ4dhOHlTp99ql/exec"
};

/**
 * Sends a request to Google Apps Script.
 */
async function safeFetch(action, payload = {}) {
  const idToken = getGoogleIdToken();
  if (!idToken) {
    window.location.replace(window.location.pathname.includes('/pages/') ? '../index.html' : 'index.html');
    return {
      success: false,
      message: "กรุณาลงชื่อเข้าใช้ Google อีกครั้ง"
    };
  }

  const requestBody = {
    action,
    ...payload,
    idToken
  };

  // Never print the Google ID token to the browser console.
  // Photo data stays out of browser logs while keeping action diagnostics.
  const diagnosticPayload = { ...payload };
  if (diagnosticPayload.imageBase64) diagnosticPayload.imageBase64 = '[image omitted]';
  if (diagnosticPayload.serial) diagnosticPayload.serial = '[serial omitted]';
  console.log("[API REQUEST]", { action, ...diagnosticPayload });

  try {
    const response = await fetch(CONFIG.API_URL, {
      method: "POST",
      headers: {
        "Content-Type": "text/plain;charset=utf-8"
      },
      body: JSON.stringify(requestBody)
    });

    const responseText = await response.text();

    console.log("[API STATUS]", response.status);
    // Registration responses contain physical SNs; do not log raw API bodies.

    let result;

    try {
      result = JSON.parse(responseText);
    } catch (parseError) {
      console.error("[API JSON ERROR]", parseError);

      return {
        success: false,
        message: "Backend returned invalid JSON.",
        status: response.status
      };
    }

    if (!response.ok || result.success === false) {
      console.error("[API BACKEND ERROR]", {
        action,
        status: response.status,
        result
      });
    }

    return result;

  } catch (error) {
    console.error(`[API NETWORK ERROR] ${action}`, error);

    return {
      success: false,
      message: "Network connection failed.",
      error: error.message
    };
  }
}
