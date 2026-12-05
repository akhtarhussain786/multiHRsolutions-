#!/usr/bin/env bash
set -euo pipefail

# Hostinger Ubuntu 22.04 / 24.04 VPS One-Shot Production Setup
# Usage: sudo bash deploy/setup-hostinger-vps.sh multihr.yatharthinstitution.in "mongodb+srv://..."

DOMAIN="${1:-}"
MONGO_URI="${2:-mongodb://127.0.0.1:27017/multicompany_hr}"

if [[ -z "$DOMAIN" ]]; then
  echo "Usage: sudo bash deploy/setup-hostinger-vps.sh <your-domain.com> [mongodb_uri]"
  exit 1
fi

APP_DIR="$(cd "$(dirname "$0")/.." && pwd)"
echo "==> Setting up Multi-Company HR Suite in $APP_DIR for $DOMAIN"

apt-get update -y
apt-get install -y curl gnupg nginx chromium-browser || apt-get install -y curl gnupg nginx chromium

# Install Node.js 22 LTS if not present
if ! command -v node >/dev/null 2>&1; then
  curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
  apt-get install -y nodejs
fi

# Install PM2 globally
if ! command -v pm2 >/dev/null 2>&1; then
  npm install -g pm2
fi

# Generate strong production secrets if server/.env does not exist
if [[ ! -f "$APP_DIR/server/.env" ]]; then
  JWT_HEX=$(openssl rand -hex 32)
  ENC_HEX=$(openssl rand -hex 32)
  CHROME_BIN=$(command -v chromium || command -v chromium-browser || command -v google-chrome || echo "/usr/bin/chromium")
  cat > "$APP_DIR/server/.env" <<EOF
PORT=5102
NODE_ENV=production
MONGODB_URI=$MONGO_URI
JWT_SECRET=$JWT_HEX
BACKUP_ENCRYPTION_KEY=$ENC_HEX
SESSION_TIMEOUT_MINUTES=60
CLIENT_ORIGIN=https://$DOMAIN
PUBLIC_APP_URL=https://$DOMAIN
PUBLIC_API_URL=https://$DOMAIN
CORS_ORIGINS=https://$DOMAIN,https://www.$DOMAIN
CHROME_PATH=$CHROME_BIN
UPLOAD_MAX_MB=5
EOF
  echo "==> Created production server/.env with 256-bit random secrets."
fi

cd "$APP_DIR"
npm run build:hostinger

echo "==> Seeding database (idempotent)..."
npm run seed

mkdir -p "$APP_DIR/server/logs" "$APP_DIR/server/uploads" "$APP_DIR/server/storage/pdfs"
pm2 start ecosystem.config.cjs
pm2 save
pm2 startup systemd -u root --hp /root || true

# Configure Nginx
sed "s/multihr.yatharthinstitution.in/$DOMAIN/g" "$APP_DIR/deploy/nginx-hostinger.conf" > "/etc/nginx/sites-available/$DOMAIN"
ln -sf "/etc/nginx/sites-available/$DOMAIN" "/etc/nginx/sites-enabled/$DOMAIN"
rm -f /etc/nginx/sites-enabled/default
nginx -t && systemctl reload nginx

echo ""
echo "==> Setup complete! Next step: Enable free HTTPS SSL with Certbot:"
echo "    apt-get install -y certbot python3-certbot-nginx && certbot --nginx -d $DOMAIN"
