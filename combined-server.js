const http = require('http');
const fs = require('fs');
const path = require('path');
const httpProxy = require('http-proxy');

const proxy = httpProxy.createProxyServer({});
const PORT = process.env.PORT || 18789;
const GATEWAY_PORT = 8080;

// MIME types for static files
const mimeTypes = {
  '.html': 'text/html',
  '.js': 'application/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon'
};

// Serve static files from agents-dashboard directory
function serveStaticFile(req, res, filePath) {
  const ext = path.extname(filePath).toLowerCase();
  const contentType = mimeTypes[ext] || 'application/octet-stream';
  
  fs.readFile(filePath, (err, data) => {
    if (err) {
      if (err.code === 'ENOENT') {
        res.writeHead(404, { 'Content-Type': 'text/plain' });
        res.end('File not found');
      } else {
        res.writeHead(500, { 'Content-Type': 'text/plain' });
        res.end('Server error');
      }
      return;
    }
    
    res.writeHead(200, { 
      'Content-Type': contentType,
      'Cache-Control': 'public, max-age=3600'
    });
    res.end(data);
  });
}

const server = http.createServer((req, res) => {
  // Security headers
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('X-XSS-Protection', '1; mode=block');
  
  const url = req.url;
  
  // Handle /agents-dashboard/ routes
  if (url.startsWith('/agents-dashboard/')) {
    // Remove /agents-dashboard/ prefix to get the file path
    let filePath = url.replace('/agents-dashboard/', '');
    
    // If no file specified, serve index.html
    if (!filePath || filePath === '') {
      filePath = 'index.html';
    }
    
    // Prevent directory traversal
    if (filePath.includes('..')) {
      res.writeHead(403, { 'Content-Type': 'text/plain' });
      res.end('Forbidden');
      return;
    }
    
    const fullPath = path.join(__dirname, 'agents-dashboard', filePath);
    serveStaticFile(req, res, fullPath);
    return;
  }
  
  // Redirect /agents-dashboard to /agents-dashboard/
  if (url === '/agents-dashboard') {
    res.writeHead(301, { 'Location': '/agents-dashboard/' });
    res.end();
    return;
  }
  
  // Proxy everything else to OpenClaw gateway
  proxy.web(req, res, {
    target: `http://127.0.0.1:${GATEWAY_PORT}`,
    changeOrigin: true
  }, (err) => {
    console.error('Proxy error:', err);
    if (!res.headersSent) {
      res.writeHead(502, { 'Content-Type': 'text/plain' });
      res.end('Gateway unavailable');
    }
  });
});

// Handle WebSocket upgrades
server.on('upgrade', (req, socket, head) => {
  proxy.ws(req, socket, head, {
    target: `http://127.0.0.1:${GATEWAY_PORT}`
  });
});

proxy.on('error', (err, req, res) => {
  console.error('Proxy error:', err);
  if (res && !res.headersSent) {
    res.writeHead(502, { 'Content-Type': 'text/plain' });
    res.end('Gateway unavailable');
  }
});

server.listen(PORT, () => {
  console.log(`Combined server running on port ${PORT}`);
  console.log(`Agents Dashboard: http://localhost:${PORT}/agents-dashboard/`);
  console.log(`OpenClaw Gateway: http://localhost:${PORT}/`);
});
