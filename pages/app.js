"use strict";
(() => {

  // src/core.ts
  var errorMessage = (error) => error instanceof Error ? error.message : String(error);
  var formatBytes = (bytes) => {
    let value = bytes;
    let unit = "B";
    for (const next of ["KB", "MB", "GB", "TB"]) {
      if (value < 1024)
        break;
      value /= 1024;
      unit = next;
    }
    const rounded = unit === "B" ? String(value) : value.toFixed(value < 10 ? 1 : 0);
    return `${rounded} ${unit}`;
  };
  var describe = (value) => {
    if (value === null)
      return "null";
    if (Array.isArray(value))
      return `array with ${value.length.toLocaleString("en-US")} items`;
    if (typeof value === "object") {
      return `object with ${Object.keys(value).length.toLocaleString("en-US")} keys`;
    }
    return typeof value;
  };
  var parseJson = (text) => JSON.parse(text.replace(/^\uFEFF/, ""));

  // src/app.ts
  var globalWindow = window;
  var getElement = (selector) => {
    const element = document.querySelector(selector);
    if (!element)
      throw new Error(`Missing element: ${selector}`);
    return element;
  };
  var statusEl = getElement("#status");
  var fileInput = getElement("#file-input");
  var picker = getElement(".file-picker");
  var setStatus = (message, state = "idle") => {
    statusEl.textContent = message;
    statusEl.dataset.state = state;
  };
  var loadFile = async (file) => {
    setStatus(`Reading ${file.name} (${formatBytes(file.size)})...`, "busy");
    let text;
    try {
      text = await file.text();
    } catch (error) {
      setStatus(`Could not read ${file.name}: ${errorMessage(error)}`, "error");
      console.error(error);
      return;
    }
    try {
      const data = parseJson(text);
      globalWindow.result = data;
      console.log(data);
      setStatus(`${file.name} (${formatBytes(file.size)}): ${describe(data)}. Open the console to explore result.`, "success");
    } catch (error) {
      globalWindow.result = undefined;
      setStatus(`${file.name} is not valid JSON: ${errorMessage(error)}`, "error");
      console.error(error);
    }
  };
  var handleFiles = (files) => {
    if (files.length !== 1) {
      setStatus("Select exactly one JSON file.", "error");
      return;
    }
    const file = files[0];
    if (file)
      loadFile(file);
  };
  fileInput.addEventListener("change", () => {
    if (fileInput.files && fileInput.files.length > 0) {
      handleFiles(fileInput.files);
      fileInput.value = "";
    }
  });
  document.addEventListener("dragover", (event) => {
    event.preventDefault();
    picker.classList.add("dragging");
  });
  document.addEventListener("dragleave", (event) => {
    if (event.relatedTarget === null)
      picker.classList.remove("dragging");
  });
  document.addEventListener("drop", (event) => {
    event.preventDefault();
    picker.classList.remove("dragging");
    const files = event.dataTransfer?.files;
    if (files?.length)
      handleFiles(files);
  });
})();
