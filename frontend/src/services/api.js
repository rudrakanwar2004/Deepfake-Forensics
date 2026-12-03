
const API_BASE_URL = "/backend";

/* ============================================================
   1. RESPONSE HELPERS
============================================================ */

/**
 * Safely parses a backend response.
 */
async function parseResponse(response) {
  const contentType = response.headers.get("content-type") || "";

  if (contentType.includes("application/json")) {
    try {
      return await response.json();
    } catch {
      throw new Error("The backend returned invalid JSON.");
    }
  }

  return response.text();
}


/**
 * Extracts a readable error message from backend responses.
 */
function getErrorMessage(data, fallback) {
  if (typeof data === "string" && data.trim()) {
    return data;
  }

  if (data && typeof data === "object") {
    const detail = data.detail ?? data.message;

    if (typeof detail === "string" && detail.trim()) {
      return detail;
    }

    if (Array.isArray(detail)) {
      return detail
        .map((item) => {
          if (typeof item === "string") return item;
          return item?.msg || JSON.stringify(item);
        })
        .join(", ");
    }

    if (detail && typeof detail === "object") {
      return (
        detail.message ||
        detail.msg ||
        JSON.stringify(detail)
      );
    }
  }

  return fallback;
}


/**
 * Validates the uploaded image.
 */
function validateImageFile(file) {
  if (typeof File === "undefined" || !(file instanceof File)) {
    throw new Error("A valid image file is required.");
  }

  if (!file.type.startsWith("image/")) {
    throw new Error("Only image files are supported.");
  }

  if (file.size <= 0) {
    throw new Error("The selected image is empty.");
  }
}


/**
 * Validates a numeric value.
 */
function validateFiniteNumber(value, label) {
  const number = Number(value);

  if (!Number.isFinite(number)) {
    throw new Error(`${label} must be a valid number.`);
  }

  return number;
}


/* ============================================================
   2. GENERAL API REQUEST
============================================================ */

/**
 * Handles standard JSON/FormData requests.
 *
 * Do not manually set Content-Type for FormData.
 * The browser automatically adds the multipart boundary.
 */
async function apiRequest(endpoint, options = {}) {
  let response;

  try {
    response = await fetch(
      `${API_BASE_URL}${endpoint}`,
      options
    );
  } catch {
    throw new Error(
      "Cannot connect to FastAPI. Check whether the backend is running."
    );
  }

  const data = await parseResponse(response);

  if (!response.ok) {
    throw new Error(
      getErrorMessage(
        data,
        `Backend error: ${response.status}`
      )
    );
  }

  return data;
}


/* ============================================================
   3. BACKEND HEALTH CHECK
============================================================ */

/**
 * Checks whether the FastAPI backend is available.
 *
 * @returns {Promise<Object>}
 */
export function checkBackendHealth() {
  return apiRequest("/health");
}


/* ============================================================
   4. UPLOAD VALIDATION
============================================================ */

/**
 * Validates an image through FastAPI.
 *
 * @param {File} file
 * @returns {Promise<Object>}
 */
export function validateImageUpload(file) {
  validateImageFile(file);

  const formData = new FormData();

  formData.append("file", file);

  return apiRequest("/upload-check", {
    method: "POST",
    body: formData,
  });
}


/* ============================================================
   5. STANDARD IMAGE ANALYSIS
============================================================ */

/**
 * Sends an image to FastAPI for normal forensic analysis.
 *
 * Google Cloud Vision context verification is not triggered
 * by this operation.
 *
 * @param {File} file
 * @returns {Promise<Object>}
 */
export function analyzeImage(file) {
  validateImageFile(file);

  const formData = new FormData();

  formData.append("file", file);

  return apiRequest("/analyze", {
    method: "POST",
    body: formData,
  });
}


/* ============================================================
   6. STREAMING IMAGE ANALYSIS
============================================================ */

/**
 * Sends an image to FastAPI and receives Server-Sent Events.
 *
 * Backend stages:
 * 1. Visual examination
 * 2. AI classification
 * 3. Manipulation localization
 * 4. Facial-region analysis
 * 5. Face detection
 * 6. Final forensic explanation
 *
 * Expected backend event structure:
 *
 * Progress:
 * {
 *   "status": "running",
 *   "stage": 1,
 *   "message": "Examining image..."
 * }
 *
 * Completion:
 * {
 *   "status": "complete",
 *   "result": { ... }
 * }
 *
 * Error:
 * {
 *   "status": "error",
 *   "message": "Analysis failed."
 * }
 *
 * @param {File} file
 * @param {Function} onProgress
 * @returns {Promise<Object>}
 */
export async function analyzeImageStream(
  file,
  onProgress
) {
  validateImageFile(file);

  const formData = new FormData();

  formData.append("file", file);

  let response;

  /* ---------- Start streaming request ---------- */

  try {
    response = await fetch(
      `${API_BASE_URL}/analyze-stream`,
      {
        method: "POST",
        body: formData,
        headers: {
          Accept: "text/event-stream",
        },
      }
    );
  } catch {
    throw new Error(
      "Cannot connect to FastAPI. Check whether the backend is running."
    );
  }

  /* ---------- Handle HTTP errors ---------- */

  if (!response.ok) {
    let data = {};

    try {
      data = await parseResponse(response);
    } catch {
      // Fall back to the HTTP status.
    }

    throw new Error(
      getErrorMessage(
        data,
        `Backend error: ${response.status}`
      )
    );
  }

  /* ---------- Validate streaming response ---------- */

  if (!response.body) {
    throw new Error(
      "Your browser does not support streaming responses."
    );
  }

  const contentType = response.headers.get("content-type") || "";

  if (
    !contentType.toLowerCase().includes("text/event-stream")
  ) {
    throw new Error(
      "The backend did not return a valid streaming response."
    );
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();

  let buffer = "";
  let finalResult = null;


  /* ==========================================================
     PROCESS SSE EVENT
  ========================================================== */

  function processEvent(event) {
    if (!event.trim()) {
      return;
    }

    const lines = event.split(/\r?\n/);

    const dataLines = [];

    for (const line of lines) {
      // Ignore comments and heartbeat messages.
      if (line.startsWith(":")) {
        continue;
      }

      // Only data fields are used by the current backend contract.
      if (line.startsWith("data:")) {
        dataLines.push(
          line.slice(5).replace(/^ /, "")
        );
      }
    }

    if (dataLines.length === 0) {
      return;
    }

    let data;

    try {
      data = JSON.parse(dataLines.join("\n"));
    } catch {
      throw new Error(
        "Received an invalid response from the backend."
      );
    }

    if (
      !data ||
      typeof data !== "object" ||
      Array.isArray(data)
    ) {
      throw new Error(
        "Received an unexpected event from the backend."
      );
    }


    /* ---------- Backend error ---------- */

    if (data.status === "error") {
      throw new Error(
        getErrorMessage(
          data,
          "Image analysis failed."
        )
      );
    }


    /* ---------- Final analysis result ---------- */

    if (data.status === "complete") {
      if (
        !data.result ||
        typeof data.result !== "object" ||
        Array.isArray(data.result)
      ) {
        throw new Error(
          "The backend returned an invalid final analysis report."
        );
      }

      finalResult = data.result;

      return;
    }


    /* ---------- Progress update ---------- */

    if (typeof onProgress === "function") {
      onProgress(data);
    }
  }


  /* ==========================================================
     READ STREAM
  ========================================================== */

  try {
    while (true) {
      const { value, done } = await reader.read();

      if (done) {
        buffer += decoder.decode();
        break;
      }

      buffer += decoder.decode(value, {
        stream: true,
      });

      // SSE events are separated by a blank line.
      // Keep the unfinished event in the buffer.
      const events = buffer.split(/\r?\n\r?\n/);

      buffer = events.pop() || "";

      for (const event of events) {
        processEvent(event);
      }
    }

    // Process any remaining event after the stream ends.
    if (buffer.trim()) {
      processEvent(buffer);
    }
  } catch (error) {
    // Stop consuming the response if parsing or callbacks fail.
    try {
      await reader.cancel(error);
    } catch {
      // Ignore cancellation errors.
    }

    throw error instanceof Error
      ? error
      : new Error("Streaming analysis failed.");
  } finally {
    reader.releaseLock();
  }


  /* ==========================================================
     VALIDATE FINAL RESULT
  ========================================================== */

  if (!finalResult) {
    throw new Error(
      "The backend stream ended without a final report."
    );
  }

  return finalResult;
}


/* ============================================================
   7. ON-DEMAND CONTEXT VERIFICATION
============================================================ */

/**
 * Sends the original uploaded image to Google Cloud Vision
 * through the FastAPI /verify-context endpoint.
 *
 * This operation is separate from normal forensic analysis.
 *
 * Backend behaviour:
 * - Checks the SHA-256 image cache.
 * - Returns cached results when available.
 * - Performs Google Web Detection when necessary.
 * - Supports forced refresh.
 *
 * @param {File} file
 * @param {boolean} forceRefresh
 * @returns {Promise<Object>}
 */
export function verifyImageContext(
  file,
  forceRefresh = false
) {
  validateImageFile(file);

  const formData = new FormData();

  formData.append("file", file);

  formData.append(
    "force_refresh",
    String(Boolean(forceRefresh))
  );

  return apiRequest("/verify-context", {
    method: "POST",
    body: formData,
  });
}


/* ============================================================
   8. SELECTED REGION ANALYSIS
============================================================ */

/**
 * Sends a selected image region to FastAPI for
 * additional visual examination.
 *
 * The original image is submitted. Coordinates identify
 * the selected region for backend processing.
 *
 * @param {Object} options
 * @returns {Promise<Object>}
 */
export async function analyzeSelectedRegion({
  file,
  x,
  y,
  width,
  height,
  localizationScore,
  priority,
  priorityNumber,
}) {
  validateImageFile(file);

  /* ---------- Validate coordinates ---------- */

  const regionX = validateFiniteNumber(x, "X coordinate");
  const regionY = validateFiniteNumber(y, "Y coordinate");

  const regionWidth = validateFiniteNumber(
    width,
    "Region width"
  );

  const regionHeight = validateFiniteNumber(
    height,
    "Region height"
  );

  if (
    regionX < 0 ||
    regionY < 0 ||
    regionWidth <= 0 ||
    regionHeight <= 0
  ) {
    throw new Error(
      "The selected region has invalid coordinates or dimensions."
    );
  }


  /* ---------- Validate localization score ---------- */

  const score = validateFiniteNumber(
    localizationScore ?? 0,
    "Localization score"
  );

  if (score < 0 || score > 1) {
    throw new Error(
      "Localization score must be between 0 and 1."
    );
  }


  /* ---------- Validate priority ---------- */

  if (
    typeof priority !== "string" ||
    !priority.trim()
  ) {
    throw new Error(
      "A valid region priority is required."
    );
  }

  const normalizedPriorityNumber = validateFiniteNumber(
    priorityNumber,
    "Priority number"
  );


  /* ---------- Prepare request ---------- */

  const formData = new FormData();

  formData.append("file", file);

  formData.append(
    "x",
    String(Math.round(regionX))
  );

  formData.append(
    "y",
    String(Math.round(regionY))
  );

  formData.append(
    "width",
    String(Math.round(regionWidth))
  );

  formData.append(
    "height",
    String(Math.round(regionHeight))
  );

  formData.append(
    "localization_score",
    String(score)
  );

  formData.append(
    "priority",
    priority.trim()
  );

  formData.append(
    "priority_number",
    String(normalizedPriorityNumber)
  );


  /* ---------- Send request ---------- */

  return apiRequest("/analyze-region", {
    method: "POST",
    body: formData,
  });
}



// const API_BASE_URL = "/backend";

// /* ============================================================
//    1. RESPONSE HELPERS
// ============================================================ */

// async function parseResponse(response) {
//   const contentType = response.headers.get("content-type") || "";

//   if (contentType.includes("application/json")) {
//     return response.json();
//   }

//   return response.text();
// }

// function getErrorMessage(data, fallback) {
//   if (typeof data === "string" && data.trim()) {
//     return data;
//   }

//   if (data && typeof data === "object") {
//     const detail = data.detail || data.message;

//     if (typeof detail === "string") {
//       return detail;
//     }

//     if (Array.isArray(detail)) {
//       return detail
//         .map((item) => item.msg || JSON.stringify(item))
//         .join(", ");
//     }

//     if (detail && typeof detail === "object") {
//       return detail.message || JSON.stringify(detail);
//     }
//   }

//   return fallback;
// }

// /* ============================================================
//    2. GENERAL API REQUEST
// ============================================================ */

// async function apiRequest(endpoint, options = {}) {
//   let response;

//   try {
//     response = await fetch(
//       `${API_BASE_URL}${endpoint}`,
//       options
//     );
//   } catch {
//     throw new Error(
//       "Cannot connect to FastAPI. Check whether the backend is running."
//     );
//   }

//   const data = await parseResponse(response);

//   if (!response.ok) {
//     throw new Error(
//       getErrorMessage(
//         data,
//         `Backend error: ${response.status}`
//       )
//     );
//   }

//   return data;
// }

// /* ============================================================
//    3. BACKEND HEALTH CHECK
// ============================================================ */

// export function checkBackendHealth() {
//   return apiRequest("/health");
// }

// /* ============================================================
//    4. STANDARD IMAGE ANALYSIS
// ============================================================ */

// /**
//  * Sends an image to FastAPI for normal analysis.
//  *
//  * @param {File} file
//  * @param {string|null} publicFigureName
//  */

// export function analyzeImage(file, publicFigureName = null) {
//   if (!(file instanceof File)) {
//     throw new Error("A valid image file is required.");
//   }

//   const formData = new FormData();

//   formData.append("file", file);

//   const name = publicFigureName?.trim();

//   if (name) {
//     formData.append("public_figure_name", name);
//   }

//   return apiRequest("/analyze", {
//     method: "POST",
//     body: formData,
//   });
// }

// /* ============================================================
//    5. STREAMING IMAGE ANALYSIS
// ============================================================ */

// /**
//  * Sends an uploaded image to FastAPI and receives
//  * Server-Sent Events (SSE) containing progress updates.
//  *
//  * Backend stages:
//  * 1. Visual examination
//  * 2. AI classification
//  * 3. Manipulation localization
//  * 4. Facial region analysis
//  * 5. Face detection and public context
//  * 6. Explanation generation
//  *
//  * @param {File} file
//  * @param {Function} onProgress
//  * @param {string|null} publicFigureName
//  *
//  * @returns {Promise<Object>} Final forensic analysis result
//  */

// export async function analyzeImageStream(
//   file,
//   onProgress,
//   publicFigureName = null
// ) {
//   if (!(file instanceof File)) {
//     throw new Error("A valid image file is required.");
//   }

//   const formData = new FormData();

//   formData.append("file", file);

//   // Optional public figure context.
//   // The backend retrieves public information for this name.
//   // It does not identify a face in the uploaded image.
//   const name = publicFigureName?.trim();

//   if (name) {
//     formData.append("public_figure_name", name);
//   }

//   let response;

//   try {
//     response = await fetch(
//       `${API_BASE_URL}/analyze-stream`,
//       {
//         method: "POST",
//         body: formData,
//       }
//     );
//   } catch {
//     throw new Error(
//       "Cannot connect to FastAPI. Check whether the backend is running."
//     );
//   }

//   if (!response.ok) {
//     let data = {};

//     try {
//       data = await parseResponse(response);
//     } catch {
//       // Use the HTTP status as the fallback error.
//     }

//     throw new Error(
//       getErrorMessage(
//         data,
//         `Backend error: ${response.status}`
//       )
//     );
//   }

//   if (!response.body) {
//     throw new Error(
//       "Your browser does not support streaming responses."
//     );
//   }

//   const contentType = response.headers.get("content-type") || "";

//   if (
//     contentType &&
//     !contentType.includes("text/event-stream")
//   ) {
//     throw new Error(
//       "The backend did not return a valid streaming response."
//     );
//   }

//   const reader = response.body.getReader();
//   const decoder = new TextDecoder();

//   let buffer = "";
//   let finalResult = null;

//   /* ---------- Process individual SSE events ---------- */

//   function processEvent(event) {
//     if (!event.trim()) {
//       return;
//     }

//     const dataLines = event
//       .split(/\r?\n/)
//       .filter((line) => line.startsWith("data:"))
//       .map((line) => line.slice(5).replace(/^ /, ""));

//     // Ignore comments and events without data.
//     if (dataLines.length === 0) {
//       return;
//     }

//     let data;

//     try {
//       data = JSON.parse(dataLines.join("\n"));
//     } catch {
//       throw new Error(
//         "Received an invalid response from the backend."
//       );
//     }

//     if (!data || typeof data !== "object") {
//       throw new Error(
//         "Received an unexpected event from the backend."
//       );
//     }

//     /* ---------- Backend error ---------- */

//     if (data.status === "error") {
//       throw new Error(
//         data.message || "Image analysis failed."
//       );
//     }

//     /* ---------- Final analysis result ---------- */

//     if (data.status === "complete") {
//       if (
//         !data.result ||
//         typeof data.result !== "object" ||
//         Array.isArray(data.result)
//       ) {
//         throw new Error(
//           "The backend returned an invalid final analysis report."
//         );
//       }

//       finalResult = data.result;
//       return;
//     }

//     /* ---------- Progress update ---------- */

//     if (typeof onProgress === "function") {
//       onProgress(data);
//     }
//   }

//   /* ---------- Read the streaming response ---------- */

//   try {
//     while (true) {
//       const { value, done } = await reader.read();

//       if (done) {
//         buffer += decoder.decode();
//         break;
//       }

//       buffer += decoder.decode(value, {
//         stream: true,
//       });

//       // SSE events are separated by blank lines.
//       const events = buffer.split(/\r?\n\r?\n/);

//       buffer = events.pop() || "";

//       for (const event of events) {
//         processEvent(event);
//       }
//     }

//     // Process a final event that may not end with a blank line.
//     if (buffer.trim()) {
//       processEvent(buffer);
//     }
//   } catch (error) {
//     throw error instanceof Error
//       ? error
//       : new Error("Streaming analysis failed.");
//   } finally {
//     reader.releaseLock();
//   }

//   /* ---------- Validate final response ---------- */

//   if (!finalResult) {
//     throw new Error(
//       "The backend stream ended without a final report."
//     );
//   }

//   return finalResult;
// }

// /* ============================================================
//    6. SELECTED REGION ANALYSIS
// ============================================================ */

// /**
//  * Sends a selected image region to the backend
//  * for additional visual examination.
//  */

// export async function analyzeSelectedRegion({
//   file,
//   x,
//   y,
//   width,
//   height,
//   localizationScore,
//   priority,
//   priorityNumber,
// }) {
//   if (!(file instanceof File)) {
//     throw new Error("A valid image file is required.");
//   }

//   const formData = new FormData();

//   formData.append("file", file);

//   formData.append(
//     "x",
//     String(Math.round(x))
//   );

//   formData.append(
//     "y",
//     String(Math.round(y))
//   );

//   formData.append(
//     "width",
//     String(Math.round(width))
//   );

//   formData.append(
//     "height",
//     String(Math.round(height))
//   );

//   formData.append(
//     "localization_score",
//     String(localizationScore)
//   );

//   formData.append("priority", priority);

//   formData.append(
//     "priority_number",
//     String(priorityNumber)
//   );

//   return apiRequest("/analyze-region", {
//     method: "POST",
//     body: formData,
//   });
// }
