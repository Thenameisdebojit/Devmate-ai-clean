@echo off
echo Fixing Next.js ChunkLoadError...
echo.

echo Clearing Next.js build cache...
if exist .next (
    rmdir /s /q .next
    echo .next cache cleared
) else (
    echo .next folder not found
)

echo.
echo Clearing webpack cache...
if exist node_modules\.cache (
    rmdir /s /q node_modules\.cache
    echo Webpack cache cleared
) else (
    echo No webpack cache found
)

echo.
echo Cache cleared successfully!
echo Please restart your dev server (npm run dev or start.bat)
echo.
pause
