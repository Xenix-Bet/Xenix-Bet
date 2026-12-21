const http = require('http');
const fs = require('fs');
const path = require('path');

const port = Number(process.env.PORT) || 4173;
const pages = new Map([
    ['/', 'index.html'],
    ['/index.html', 'index.html'],
    ['/admin.html', 'admin.html'],
    ['/googlefa3dd866c11bc03b.html', 'googlefa3dd866c11bc03b.html']
]);

http.createServer((request, response) => {
    if (request.method !== 'GET' && request.method !== 'HEAD') {
        response.writeHead(405, { Allow: 'GET, HEAD' });
        response.end();
        return;
    }

    let pathname;
    try {
        pathname = new URL(request.url, 'http://localhost').pathname;
    } catch (error) {
        response.writeHead(400);
        response.end('Bad request');
        return;
    }

    const fileName = pages.get(pathname);
    if (!fileName) {
        response.writeHead(404);
        response.end('Not found');
        return;
    }

    const contentType = fileName.endsWith('.html') ? 'text/html; charset=utf-8' : 'application/octet-stream';
    fs.readFile(path.join(__dirname, fileName), (error, content) => {
        if (error) {
            console.error(`Unable to read ${fileName}:`, error);
            response.writeHead(500);
            response.end('Unable to load page');
            return;
        }

        response.writeHead(200, {
            'Content-Type': contentType,
            'X-Content-Type-Options': 'nosniff'
        });
        response.end(request.method === 'HEAD' ? undefined : content);
    });
}).listen(port, '127.0.0.1', () => {
    console.log(`XENIXbet is available at http://127.0.0.1:${port}/`);
});
