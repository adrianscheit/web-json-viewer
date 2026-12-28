import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

type Listener = (event: unknown) => void;

interface FakeFile {
    name: string;
    size: number;
    text(): Promise<string>;
}

const builtHtml = readFileSync(new URL('../pages/index.html', import.meta.url), 'utf8');
const scriptPath = builtHtml.match(/<script[^>]+src="([^"]+)"/)?.[1];
if (!scriptPath) throw new Error('Built pages/index.html has no script tag');

const compiledScript = readFileSync(
    new URL(`../pages/${scriptPath.replace(/^\.\//, '')}`, import.meta.url),
    'utf8'
);

const fakeFile = (name: string, text: string, options: { size?: number; error?: Error } = {}): FakeFile => ({
    name,
    size: options.size ?? text.length,
    text: async () => {
        if (options.error) throw options.error;
        return text;
    },
});

const createViewer = () => {
    const statusEl = { textContent: '', dataset: {} as Record<string, string | undefined> };
    const inputListeners: Record<string, Listener> = {};
    const fileInput = {
        files: [] as FakeFile[],
        value: 'original',
        addEventListener(type: string, listener: Listener) {
            inputListeners[type] = listener;
        },
    };
    const pickerClasses = new Set<string>();
    const picker = {
        classList: {
            add: (name: string) => pickerClasses.add(name),
            remove: (name: string) => pickerClasses.delete(name),
        },
    };
    const documentListeners: Record<string, Listener[]> = {};
    const logs: unknown[][] = [];
    const errors: unknown[][] = [];

    const sandbox: Record<string, unknown> = {
        console: {
            log: (...args: unknown[]) => logs.push(args),
            error: (...args: unknown[]) => errors.push(args),
        },
        document: {
            querySelector: (selector: string) =>
                ({ '#status': statusEl, '#file-input': fileInput, '.file-picker': picker })[selector] ?? null,
            addEventListener: (type: string, listener: Listener) => {
                (documentListeners[type] ??= []).push(listener);
            },
        },
    };
    sandbox.window = sandbox;

    const context = vm.createContext(sandbox);
    vm.runInContext(compiledScript, context);

    const select = (files: FakeFile[]) => {
        fileInput.files = files;
        inputListeners.change?.({});
    };

    const fireDocument = (type: string, event: unknown) => {
        for (const listener of documentListeners[type] ?? []) listener(event);
    };

    // Errors thrown inside the page's realm, so `instanceof Error` behaves as in a browser.
    const makeError = (message: string): Error =>
        vm.runInContext(`new Error(${JSON.stringify(message)})`, context) as Error;

    return { statusEl, fileInput, pickerClasses, logs, errors, sandbox, select, fireDocument, makeError };
};

const flush = () => new Promise((resolve) => setTimeout(resolve, 10));

test('loads a valid JSON object with a BOM and exposes it as result', async () => {
    const viewer = createViewer();
    viewer.select([fakeFile('data.json', '\uFEFF{"a":1,"b":2}', { size: 13 })]);
    expect(viewer.fileInput.value).toBe('');

    await flush();

    expect(viewer.statusEl.dataset.state).toBe('success');
    expect(viewer.statusEl.textContent).toBe(
        'data.json (13 B): object with 2 keys. Open the console to explore result.'
    );
    expect(viewer.sandbox.result).toEqual({ a: 1, b: 2 });
    expect(viewer.logs).toHaveLength(1);
    expect(viewer.logs[0]?.[0]).toEqual({ a: 1, b: 2 });
    expect(viewer.errors).toHaveLength(0);
});

test('loads a valid JSON array and formats large file sizes', async () => {
    const viewer = createViewer();
    viewer.select([fakeFile('items.json', '[1,2,3]', { size: 5 * 1024 ** 2 })]);

    await flush();

    expect(viewer.statusEl.dataset.state).toBe('success');
    expect(viewer.statusEl.textContent).toBe(
        'items.json (5.0 MB): array with 3 items. Open the console to explore result.'
    );
    expect(viewer.sandbox.result).toEqual([1, 2, 3]);
});

test('handles a JSON null payload', async () => {
    const viewer = createViewer();
    viewer.select([fakeFile('null.json', 'null', { size: 4 })]);

    await flush();

    expect(viewer.statusEl.dataset.state).toBe('success');
    expect(viewer.statusEl.textContent).toBe('null.json (4 B): null. Open the console to explore result.');
    expect(viewer.sandbox.result).toBeNull();
});

test('reports a parse error and clears any previous result', async () => {
    const viewer = createViewer();
    viewer.sandbox.result = { stale: true };
    viewer.select([fakeFile('broken.json', '{oops')]);

    await flush();

    expect(viewer.statusEl.dataset.state).toBe('error');
    expect(viewer.statusEl.textContent.startsWith('broken.json is not valid JSON:')).toBe(true);
    expect(viewer.sandbox.result).toBeUndefined();
    expect(viewer.logs).toHaveLength(0);
    expect(viewer.errors).toHaveLength(1);
});

test('reports a file read error', async () => {
    const viewer = createViewer();
    viewer.select([fakeFile('unreadable.json', '{}', { error: viewer.makeError('read failed') })]);

    await flush();

    expect(viewer.statusEl.dataset.state).toBe('error');
    expect(viewer.statusEl.textContent).toBe('Could not read unreadable.json: read failed');
    expect(viewer.logs).toHaveLength(0);
    expect(viewer.errors).toHaveLength(1);
});

test('rejects multiple selected files', async () => {
    const viewer = createViewer();
    viewer.select([fakeFile('a.json', '{}'), fakeFile('b.json', '{}')]);

    await flush();

    expect(viewer.statusEl.dataset.state).toBe('error');
    expect(viewer.statusEl.textContent).toBe('Select exactly one JSON file.');
    expect(viewer.logs).toHaveLength(0);
});

test('ignores an empty selection and keeps the previous status', async () => {
    const viewer = createViewer();
    viewer.statusEl.textContent = 'No file loaded.';
    viewer.select([]);

    await flush();

    expect(viewer.statusEl.textContent).toBe('No file loaded.');
    expect(viewer.statusEl.dataset.state).toBeUndefined();
    expect(viewer.logs).toHaveLength(0);
});

test('can load the same file again after re-selecting it', async () => {
    const viewer = createViewer();
    const file = fakeFile('same.json', '{"n":1}');

    viewer.select([file]);
    await flush();
    viewer.select([file]);
    await flush();

    expect(viewer.statusEl.dataset.state).toBe('success');
    expect(viewer.logs).toHaveLength(2);
    expect(viewer.sandbox.result).toEqual({ n: 1 });
});

test('loads a dropped file and toggles the drag highlight', async () => {
    const viewer = createViewer();

    viewer.fireDocument('dragover', { preventDefault() {} });
    expect(viewer.pickerClasses.has('dragging')).toBe(true);

    viewer.fireDocument('dragleave', { relatedTarget: {} });
    expect(viewer.pickerClasses.has('dragging')).toBe(true);

    viewer.fireDocument('dragleave', { relatedTarget: null });
    expect(viewer.pickerClasses.has('dragging')).toBe(false);

    viewer.fireDocument('dragover', { preventDefault() {} });
    viewer.fireDocument('drop', {
        preventDefault() {},
        dataTransfer: { files: [fakeFile('drop.json', '[1,2,3]', { size: 7 })] },
    });

    expect(viewer.pickerClasses.has('dragging')).toBe(false);

    await flush();

    expect(viewer.statusEl.dataset.state).toBe('success');
    expect(viewer.statusEl.textContent).toBe(
        'drop.json (7 B): array with 3 items. Open the console to explore result.'
    );
    expect(viewer.sandbox.result).toEqual([1, 2, 3]);
});

test('reports multiple dropped files', async () => {
    const viewer = createViewer();
    viewer.fireDocument('drop', {
        preventDefault() {},
        dataTransfer: { files: [fakeFile('a.json', '{}'), fakeFile('b.json', '{}')] },
    });

    await flush();

    expect(viewer.statusEl.dataset.state).toBe('error');
    expect(viewer.statusEl.textContent).toBe('Select exactly one JSON file.');
});
