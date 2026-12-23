const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const port = Number(process.env.PORT) || 4173;
const host = process.env.HOST || '0.0.0.0';
const adminPassword = process.env.XENIX_ADMIN_PASSWORD || 'TOAA';
const sessionSecret = process.env.XENIX_SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const dataFile = process.env.XENIX_DATA_FILE || path.join(__dirname, 'data', 'shared-data.json');
if (process.env.NODE_ENV === 'production' &&
    (!process.env.XENIX_ADMIN_PASSWORD || !process.env.XENIX_SESSION_SECRET)) {
    throw new Error('Production requires XENIX_ADMIN_PASSWORD and XENIX_SESSION_SECRET to be configured.');
}
const schoolCodes = new Set(['LASU', 'UNILAG', 'UI', 'OAU', 'OOU', 'ABUAD', 'Covenant University']);
const pages = new Map([
    ['/', 'index.html'],
    ['/index.html', 'index.html'],
    ['/admin.html', 'admin.html'],
    ['/supabase-config.js', 'supabase-config.js'],
    ['/googlefa3dd866c11bc03b.html', 'googlefa3dd866c11bc03b.html'],
    ['/assets/xenixbet-logo.svg', 'assets/xenixbet-logo.svg']
]);
const emptySharedData = () => ({ matches: [], schoolConfigs: {} });
let mutationQueue = Promise.resolve();

function sendJson(response, status, value, headers = {}) {
    response.writeHead(status, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
        ...headers
    });
    response.end(JSON.stringify(value));
}

function sendError(response, status, message) {
    sendJson(response, status, { error: message });
}

async function readJsonBody(request, maximumSize = 1024 * 1024) {
    const chunks = [];
    let size = 0;
    for await (const chunk of request) {
        size += chunk.length;
        if (size > maximumSize) {
            const error = new Error('Request body is too large.');
            error.status = 413;
            throw error;
        }
        chunks.push(chunk);
    }

    if (!size) return {};
    try {
        return JSON.parse(Buffer.concat(chunks).toString('utf8'));
    } catch (error) {
        const invalidJson = new Error('Request body must be valid JSON.');
        invalidJson.status = 400;
        throw invalidJson;
    }
}

async function readSharedData() {
    try {
        const content = await fs.promises.readFile(dataFile, 'utf8');
        const value = JSON.parse(content);
        if (!value || !Array.isArray(value.matches) || !value.schoolConfigs || typeof value.schoolConfigs !== 'object') {
            throw new Error('Shared data file has an invalid structure.');
        }
        return value;
    } catch (error) {
        if (error.code === 'ENOENT') return emptySharedData();
        throw error;
    }
}

function mutateSharedData(mutator) {
    const operation = mutationQueue.then(async () => {
        const data = await readSharedData();
        const result = mutator(data);
        const directory = path.dirname(dataFile);
        await fs.promises.mkdir(directory, { recursive: true });
        const temporaryFile = `${dataFile}.${process.pid}.${crypto.randomBytes(6).toString('hex')}.tmp`;
        try {
            await fs.promises.writeFile(temporaryFile, JSON.stringify(data), { encoding: 'utf8', mode: 0o600 });
            await fs.promises.rename(temporaryFile, dataFile);
        } catch (error) {
            await fs.promises.rm(temporaryFile, { force: true }).catch(() => {});
            throw error;
        }
        return result;
    });
    mutationQueue = operation.catch(() => {});
    return operation;
}

function cookieValue(request, name) {
    const cookieHeader = request.headers.cookie || '';
    const pair = cookieHeader.split(';').map(part => part.trim()).find(part => part.startsWith(`${name}=`));
    return pair ? decodeURIComponent(pair.slice(name.length + 1)) : '';
}

function createAdminSession() {
    const expires = Date.now() + 8 * 60 * 60 * 1000;
    const payload = String(expires);
    const signature = crypto.createHmac('sha256', sessionSecret).update(payload).digest('hex');
    return `${payload}.${signature}`;
}

function hasAdminSession(request) {
    const session = cookieValue(request, 'xenix_admin');
    const separator = session.indexOf('.');
    if (separator < 1) return false;
    const payload = session.slice(0, separator);
    const signature = session.slice(separator + 1);
    if (!/^\d+$/.test(payload) || Number(payload) <= Date.now()) return false;
    const expected = crypto.createHmac('sha256', sessionSecret).update(payload).digest();
    let received;
    try {
        received = Buffer.from(signature, 'hex');
    } catch (error) {
        return false;
    }
    return received.length === expected.length && crypto.timingSafeEqual(received, expected);
}

function secureCookie(request) {
    return request.socket.encrypted || process.env.XENIX_COOKIE_SECURE === 'true' ? '; Secure' : '';
}

function requireAdmin(request, response) {
    if (hasAdminSession(request)) return true;
    sendError(response, 401, 'Admin login is required.');
    return false;
}

function validateBranding(school, value) {
    if (!schoolCodes.has(school)) throw Object.assign(new Error('Unknown school.'), { status: 400 });
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
        throw Object.assign(new Error('Branding settings must be an object.'), { status: 400 });
    }
    const { logoUrl = '', logoData = '', title = '', announcement = '' } = value;
    if (![logoUrl, logoData, title, announcement].every(item => typeof item === 'string')) {
        throw Object.assign(new Error('Branding settings contain invalid values.'), { status: 400 });
    }
    if (logoUrl && (!/^https:\/\//i.test(logoUrl) || logoUrl.length > 2048)) {
        throw Object.assign(new Error('Logo URL must use HTTPS and be under 2048 characters.'), { status: 400 });
    }
    if (title.length > 100 || announcement.length > 500) {
        throw Object.assign(new Error('Title or announcement is too long.'), { status: 400 });
    }
    if (logoData && (logoData.length > 900000 ||
        !/^data:image\/(?:png|jpeg|webp);base64,[a-z0-9+/]+=*$/i.test(logoData))) {
        throw Object.assign(new Error('Uploaded logo data is invalid or too large.'), { status: 400 });
    }
    return { logoUrl, logoData, title, announcement, updatedAt: new Date().toISOString() };
}

function validateNewMatch(value) {
    if (!value || typeof value !== 'object' || Array.isArray(value) ||
        !schoolCodes.has(value.school) ||
        typeof value.home !== 'string' || !value.home.trim() || value.home.length > 80 ||
        typeof value.away !== 'string' || !value.away.trim() || value.away.length > 80 ||
        value.home.trim().toLowerCase() === value.away.trim().toLowerCase() ||
        !value.odds || !['1', 'X', '2'].every(key => Number.isFinite(Number(value.odds[key])) && Number(value.odds[key]) >= 1.01) ||
        typeof value.kickoffAt !== 'string' || !Number.isFinite(Date.parse(value.kickoffAt)) ||
        Date.parse(value.kickoffAt) <= Date.now()) {
        throw Object.assign(new Error('Match details are invalid or the kick-off time has passed.'), { status: 400 });
    }
    return {
        id: `m_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`,
        school: value.school,
        home: value.home.trim(),
        away: value.away.trim(),
        odds: { '1': Number(value.odds['1']), X: Number(value.odds.X), '2': Number(value.odds['2']) },
        status: 'scheduled',
        kickoffAt: new Date(value.kickoffAt).toISOString(),
        createdAt: new Date().toISOString()
    };
}

function validateImportedMatch(value) {
    if (!value || typeof value !== 'object' || Array.isArray(value) ||
        typeof value.id !== 'string' || !/^m_[a-zA-Z0-9_-]{1,100}$/.test(value.id) ||
        !schoolCodes.has(value.school) ||
        typeof value.home !== 'string' || !value.home.trim() || value.home.length > 80 ||
        typeof value.away !== 'string' || !value.away.trim() || value.away.length > 80 ||
        value.home.trim().toLowerCase() === value.away.trim().toLowerCase() ||
        !value.odds || !['1', 'X', '2'].every(key => Number.isFinite(Number(value.odds[key])) && Number(value.odds[key]) >= 1.01) ||
        typeof value.kickoffAt !== 'string' || !Number.isFinite(Date.parse(value.kickoffAt)) ||
        !['scheduled', 'settled'].includes(value.status) ||
        (value.status === 'settled' && !['1', 'X', '2', 'void'].includes(value.result))) {
        throw Object.assign(new Error('Existing browser match data is invalid and could not be imported.'), { status: 400 });
    }
    return {
        id: value.id,
        school: value.school,
        home: value.home.trim(),
        away: value.away.trim(),
        odds: { '1': Number(value.odds['1']), X: Number(value.odds.X), '2': Number(value.odds['2']) },
        status: value.status,
        ...(value.status === 'settled' ? { result: value.result } : {}),
        kickoffAt: new Date(value.kickoffAt).toISOString(),
        createdAt: typeof value.createdAt === 'string' && Number.isFinite(Date.parse(value.createdAt))
            ? new Date(value.createdAt).toISOString()
            : new Date().toISOString()
    };
}

async function handleApi(request, response, pathname) {
    if (pathname === '/api/shared-data' && request.method === 'GET') {
        try {
            sendJson(response, 200, await readSharedData());
        } catch (error) {
            console.error('Unable to read shared data:', error);
            sendError(response, 500, 'Unable to load shared school data.');
        }
        return true;
    }

    if (pathname === '/api/admin/login' && request.method === 'POST') {
        try {
            const body = await readJsonBody(request);
            const supplied = typeof body.password === 'string' ? Buffer.from(body.password) : Buffer.alloc(0);
            const expected = Buffer.from(adminPassword);
            const valid = supplied.length === expected.length && crypto.timingSafeEqual(supplied, expected);
            if (!valid) {
                sendError(response, 401, 'Incorrect admin password.');
                return true;
            }
            sendJson(response, 200, { authenticated: true }, {
                'Set-Cookie': `xenix_admin=${encodeURIComponent(createAdminSession())}; HttpOnly; SameSite=Strict; Path=/; Max-Age=28800${secureCookie(request)}`
            });
        } catch (error) {
            sendError(response, error.status || 400, error.message);
        }
        return true;
    }

    if (pathname === '/api/admin/session' && request.method === 'GET') {
        sendJson(response, 200, { authenticated: hasAdminSession(request) });
        return true;
    }

    if (pathname === '/api/admin/logout' && request.method === 'POST') {
        sendJson(response, 200, { authenticated: false }, {
            'Set-Cookie': `xenix_admin=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0${secureCookie(request)}`
        });
        return true;
    }

    if (pathname.startsWith('/api/') && !requireAdmin(request, response)) return true;

    if (pathname === '/api/admin/bootstrap' && request.method === 'POST') {
        try {
            const body = await readJsonBody(request, 5 * 1024 * 1024);
            if (!Array.isArray(body.matches) || !body.schoolConfigs || typeof body.schoolConfigs !== 'object' ||
                Array.isArray(body.schoolConfigs)) {
                sendError(response, 400, 'Existing browser data has an invalid structure.');
                return true;
            }
            const imported = await mutateSharedData(data => {
                if (data.matches.length || Object.keys(data.schoolConfigs).length) return false;
                const matches = body.matches.map(validateImportedMatch);
                const configs = {};
                for (const [school, branding] of Object.entries(body.schoolConfigs)) {
                    configs[school] = validateBranding(school, branding);
                }
                data.matches = matches;
                data.schoolConfigs = configs;
                return matches.length > 0 || Object.keys(configs).length > 0;
            });
            sendJson(response, 200, { imported });
        } catch (error) {
            if (error.status) sendError(response, error.status, error.message);
            else {
                console.error('Unable to import browser data:', error);
                sendError(response, 500, 'Unable to import existing browser data.');
            }
        }
        return true;
    }

    if (pathname.startsWith('/api/schools/') && request.method === 'PUT') {
        const school = decodeURIComponent(pathname.slice('/api/schools/'.length));
        try {
            const branding = validateBranding(school, await readJsonBody(request));
            await mutateSharedData(data => {
                data.schoolConfigs[school] = branding;
            });
            sendJson(response, 200, { saved: true });
        } catch (error) {
            if (error.status) sendError(response, error.status, error.message);
            else {
                console.error('Unable to save school branding:', error);
                sendError(response, 500, 'Unable to save school branding.');
            }
        }
        return true;
    }

    if (pathname === '/api/matches' && request.method === 'POST') {
        try {
            const match = validateNewMatch(await readJsonBody(request));
            await mutateSharedData(data => {
                data.matches.push(match);
            });
            sendJson(response, 201, match);
        } catch (error) {
            if (error.status) sendError(response, error.status, error.message);
            else {
                console.error('Unable to publish match:', error);
                sendError(response, 500, 'Unable to publish match.');
            }
        }
        return true;
    }

    const matchRoute = pathname.match(/^\/api\/matches\/([^/]+)$/);
    if (matchRoute && request.method === 'PUT') {
        const matchId = decodeURIComponent(matchRoute[1]);
        try {
            const body = await readJsonBody(request);
            if (!body || body.status !== 'settled' || !['1', 'X', '2', 'void'].includes(body.result)) {
                sendError(response, 400, 'Match settlement details are invalid.');
                return true;
            }
            const updated = await mutateSharedData(data => {
                const match = data.matches.find(item => item.id === matchId);
                if (!match) throw Object.assign(new Error('Match not found.'), { status: 404 });
                if (match.status !== 'scheduled') throw Object.assign(new Error('Match is already settled.'), { status: 409 });
                if (body.result !== 'void' && match.kickoffAt && Date.parse(match.kickoffAt) > Date.now()) {
                    throw Object.assign(new Error('A match can only be settled after its kick-off time.'), { status: 400 });
                }
                match.status = body.status;
                match.result = body.result;
                return match;
            });
            sendJson(response, 200, updated);
        } catch (error) {
            if (error.status) sendError(response, error.status, error.message);
            else {
                console.error('Unable to settle match:', error);
                sendError(response, 500, 'Unable to settle match.');
            }
        }
        return true;
    }

    if (matchRoute && request.method === 'DELETE') {
        const matchId = decodeURIComponent(matchRoute[1]);
        try {
            await mutateSharedData(data => {
                const index = data.matches.findIndex(item => item.id === matchId);
                if (index < 0) throw Object.assign(new Error('Match not found.'), { status: 404 });
                data.matches.splice(index, 1);
            });
            sendJson(response, 200, { deleted: true });
        } catch (error) {
            if (error.status) sendError(response, error.status, error.message);
            else {
                console.error('Unable to remove match:', error);
                sendError(response, 500, 'Unable to remove match.');
            }
        }
        return true;
    }

    if (pathname.startsWith('/api/')) {
        sendError(response, 404, 'API endpoint not found.');
        return true;
    }
    return false;
}

http.createServer(async (request, response) => {
    let pathname;
    try {
        pathname = new URL(request.url, 'http://localhost').pathname;
    } catch (error) {
        sendError(response, 400, 'Bad request.');
        return;
    }

    try {
        if (await handleApi(request, response, pathname)) return;
    } catch (error) {
        console.error('API request failed:', error);
        if (!response.headersSent) sendError(response, 500, 'Unexpected server error.');
        else response.destroy();
        return;
    }

    if (request.method !== 'GET' && request.method !== 'HEAD') {
        response.writeHead(405, { Allow: 'GET, HEAD' });
        response.end();
        return;
    }

    const fileName = pages.get(pathname);
    if (!fileName) {
        response.writeHead(404);
        response.end('Not found');
        return;
    }

    const contentType = fileName.endsWith('.html')
        ? 'text/html; charset=utf-8'
        : fileName.endsWith('.js')
            ? 'text/javascript; charset=utf-8'
        : fileName.endsWith('.svg')
            ? 'image/svg+xml; charset=utf-8'
            : 'application/octet-stream';
    fs.readFile(path.join(__dirname, fileName), (error, content) => {
        if (error) {
            console.error(`Unable to read ${fileName}:`, error);
            response.writeHead(500);
            response.end('Unable to load page');
            return;
        }

        response.writeHead(200, {
            'Content-Type': contentType,
            'Cache-Control': 'no-store',
            'X-Content-Type-Options': 'nosniff'
        });
        response.end(request.method === 'HEAD' ? undefined : content);
    });
}).listen(port, host, () => {
    console.log(`XENIXbet is available at http://${host}:${port}/`);
});
