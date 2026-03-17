# Discover News Feature - Troubleshooting Guide

## Problem: "Failed to load news" even though GNEWS_API_KEY is configured

### Quick Checks

1. **Verify the API key is in the correct file:**
   - The key should be in `.env.local` (preferred) or `.env`
   - Make sure there are no spaces around the `=` sign: `GNEWS_API_KEY=your_key_here`
   - No quotes needed around the value

2. **Restart the server:**
   - Environment variables are loaded when the server starts
   - After adding/changing `GNEWS_API_KEY`, restart your Next.js dev server:
     ```bash
     # Stop the server (Ctrl+C) and restart:
     npm run dev
     # or
     start.bat
     ```

3. **Test the API key:**
   - Visit: `http://localhost:5000/api/discover/test` (or your dev URL)
   - This will show:
     - Whether the key is detected
     - Whether the key is valid
     - Any error details from GNews API

4. **Check server logs:**
   - Look for `[discover/news]` or `[discover/status]` log messages
   - These will show if the key is detected and any API errors

### Common Issues

#### Issue 1: Key not detected
**Symptoms:** Status endpoint shows `configured: false`

**Solutions:**
- Verify the key is in `.env.local` (not just `.env`)
- Check for typos: `GNEWS_API_KEY` (not `GNEWS_API` or `GNEWS_KEY`)
- Restart the server after adding the key
- Make sure the file is in the project root (same directory as `package.json`)

#### Issue 2: Invalid API key
**Symptoms:** Status shows `configured: true` but news fetch fails with 401

**Solutions:**
- Get a new key from https://gnews.io
- Free tier: 100 requests/day
- Check your GNews account status
- Verify the key hasn't expired

#### Issue 3: Rate limit exceeded
**Symptoms:** Error message mentions "rate limit" or 429 status

**Solutions:**
- Wait a few minutes
- Check your GNews account limits
- Consider upgrading your GNews plan

#### Issue 4: Network/API errors
**Symptoms:** 502 or 500 errors

**Solutions:**
- Check GNews API status: https://status.gnews.io
- Verify your internet connection
- Try again in a few minutes

### Diagnostic Endpoints

- **Status:** `GET /api/discover/status` - Check if key is configured
- **Test:** `GET /api/discover/test` - Validate the API key with GNews
- **News:** `GET /api/discover/news?topic=for-you&max=20` - Fetch news

### Getting a GNews API Key

1. Visit https://gnews.io/register
2. Sign up for a free account
3. Copy your API key
4. Add to `.env.local`:
   ```
   GNEWS_API_KEY=your_key_here
   ```
5. Restart your server

### Still Not Working?

Check the browser console and server logs for:
- `[discover/news]` - News fetch errors
- `[discover/status]` - Status check logs
- `[discover/test]` - API key test results

These logs will show the exact error from GNews API.
