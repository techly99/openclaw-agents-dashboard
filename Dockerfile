FROM node:20-slim

WORKDIR /app

# Install OpenClaw CLI
RUN npm install -g openclaw

# Copy workspace
COPY . /workspace

# Copy agents-dashboard static files
COPY agents-dashboard /workspace/agents-dashboard

# Set working directory
WORKDIR /workspace

# Set environment
ENV OPENCLAW_WORKSPACE=/workspace
ENV OPENCLAW_CONFIG_PATH=/workspace/.openclaw/openclaw.json
ENV NODE_ENV=production

# Create startup script
RUN cat > /start.sh << 'EOF'
#!/bin/bash
set -e

echo "Starting OpenClaw gateway on port 8080..."

# Start OpenClaw gateway in background on port 8080
openclaw gateway --bind 127.0.0.1 --port 8080 &
GATEWAY_PID=$!

# Wait for gateway to be ready
echo "Waiting for OpenClaw gateway to start..."
for i in {1..60}; do
  if curl -s http://localhost:8080/openclaw >/dev/null 2>&1 || curl -s http://localhost:8080/ >/dev/null 2>&1; then
    echo "Gateway is ready!"
    break
  fi
  if [ $i -eq 60 ]; then
    echo "Warning: Gateway may not be ready, continuing anyway..."
  fi
  sleep 1
done

echo "Starting combined server on port ${PORT:-18789}..."

# Start the combined server
exec node /workspace/combined-server.js
EOF

RUN chmod +x /start.sh

# Expose the main port
EXPOSE 18789

# Start services
CMD ["/start.sh"]
