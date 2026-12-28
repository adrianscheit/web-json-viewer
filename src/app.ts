'use strict';

import { describe, errorMessage, formatBytes, parseJson, type StatusState } from './core.ts';

type ViewerWindow = Window & { result?: unknown };

const globalWindow = window as ViewerWindow;

const getElement = <T extends HTMLElement>(selector: string): T => {
    const element = document.querySelector<T>(selector);
    if (!element) throw new Error(`Missing element: ${selector}`);
    return element;
};

const statusEl = getElement<HTMLParagraphElement>('#status');
const fileInput = getElement<HTMLInputElement>('#file-input');
const picker = getElement<HTMLElement>('.file-picker');

const setStatus = (message: string, state: StatusState = 'idle'): void => {
    statusEl.textContent = message;
    statusEl.dataset.state = state;
};

const loadFile = async (file: File): Promise<void> => {
    setStatus(`Reading ${file.name} (${formatBytes(file.size)})...`, 'busy');

    let text: string;
    try {
        text = await file.text();
    } catch (error) {
        setStatus(`Could not read ${file.name}: ${errorMessage(error)}`, 'error');
        console.error(error);
        return;
    }

    try {
        const data = parseJson(text);
        globalWindow.result = data;
        console.log(data);
        setStatus(
            `${file.name} (${formatBytes(file.size)}): ${describe(data)}. Open the console to explore result.`,
            'success'
        );
    } catch (error) {
        globalWindow.result = undefined;
        setStatus(`${file.name} is not valid JSON: ${errorMessage(error)}`, 'error');
        console.error(error);
    }
};

const handleFiles = (files: FileList): void => {
    if (files.length !== 1) {
        setStatus('Select exactly one JSON file.', 'error');
        return;
    }
    const file = files[0];
    if (file) void loadFile(file);
};

fileInput.addEventListener('change', () => {
    if (fileInput.files && fileInput.files.length > 0) {
        handleFiles(fileInput.files);
        // Reset so selecting the same file again triggers a new load.
        fileInput.value = '';
    }
});

document.addEventListener('dragover', (event: DragEvent) => {
    event.preventDefault();
    picker.classList.add('dragging');
});

document.addEventListener('dragleave', (event: DragEvent) => {
    if (event.relatedTarget === null) picker.classList.remove('dragging');
});

document.addEventListener('drop', (event: DragEvent) => {
    event.preventDefault();
    picker.classList.remove('dragging');
    const files = event.dataTransfer?.files;
    if (files?.length) handleFiles(files);
});
