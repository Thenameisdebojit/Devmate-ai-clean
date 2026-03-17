# KRE General Domain – HTTPS/TLS Deployment Guide

This document describes a **production-ready HTTPS/TLS setup** for the General-domain KRE,
without impacting other domains or services.

## 1. Recommended Topology

- Internet → Reverse proxy (Nginx or Caddy) → Next.js app (Devmate) on internal HTTP.
- All TLS termination happens at the reverse proxy.
- The Next.js app continues to listen on HTTP (port 5000 by default).

```mermaid
flowchart LR
  client[UserBrowser] --> proxy[ReverseProxy(Nginx/Caddy)]
  proxy --> app[NextJSApp]
  proxy --> es[Elasticsearch]
  proxy --> kre[Other KRE Services]
```

## 2. Nginx Example Configuration

```nginx
server {
  listen 80;
  server_name your-domain.com;

  # Redirect all HTTP to HTTPS
  return 301 https://$host$request_uri;
}

server {
  listen 443 ssl http2;
  server_name your-domain.com;

  ssl_certificate     /etc/letsencrypt/live/your-domain.com/fullchain.pem;
  ssl_certificate_key /etc/letsencrypt/live/your-domain.com/privkey.pem;

  ssl_protocols TLSv1.2 TLSv1.3;
  ssl_ciphers 'ECDHE-ECDSA-AES128-GCM-SHA256:...';

  # HSTS (enable after testing)
  add_header Strict-Transport-Security \"max-age=31536000; includeSubDomains\" always;

  # Security headers
  add_header X-Frame-Options DENY;
  add_header X-Content-Type-Options nosniff;
  add_header Referrer-Policy strict-origin-when-cross-origin;

  location / {
    proxy_pass http://next-app:5000;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto https;
  }
}
```

> NOTE: `next-app` should resolve to the container or VM running the Next.js app.

## 3. LetsEncrypt Setup

- Use `certbot` or your cloud provider’s certificate manager.
- Renew certificates automatically using `certbot renew` (cron or systemd timer).

## 4. Application-Level Settings

- The app already sets `Cache-Control: no-cache, no-store, must-revalidate` globally.
- For KRE **General-domain** routes you can additionally set:
  - `Cache-Control: no-store` for API responses.
  - `Content-Type` explicitly on streaming endpoints.

## 5. Domain Isolation Considerations

- The reverse proxy only forwards traffic to the single Next.js app.
- Domain isolation between **General** and other domains remains enforced at:
  - API route level (e.g. `/api/kre/**` enforces `domain === 'general'`).
  - Data layer (`domain: 'general'` filters in indices/collections).

No additional TLS configuration is required to maintain domain isolation;
it is purely an application-level concern.\n
