// Minimal static file server for local development: `bun run serve`.
const root = new URL('../pages/', import.meta.url);
const port = Number(process.env.PORT ?? 8000);

const contentTypes: Record<string, string> = {
    '.html': 'text/html; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.svg': 'image/svg+xml',
    '.json': 'application/json; charset=utf-8',
};

const server = Bun.serve({
    port,
    async fetch(request) {
        const { pathname } = new URL(request.url);
        let relative: string;
        try {
            relative = decodeURIComponent(pathname === '/' ? '/index.html' : pathname).replace(/^\/+/, '');
        } catch {
            return new Response('Bad request', { status: 400 });
        }
        if (relative.includes('..')) return new Response('Not found', { status: 404 });

        const file = Bun.file(new URL(relative, root));
        if (!(await file.exists())) return new Response('Not found', { status: 404 });

        const extension = relative.slice(relative.lastIndexOf('.'));
        return new Response(file, {
            headers: { 'content-type': contentTypes[extension] ?? 'application/octet-stream' },
        });
    },
});

console.log(`Serving pages/ at ${server.url}`);
