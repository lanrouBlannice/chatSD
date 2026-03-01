@echo off
chcp 65001 >nul
cd /d "%~dp0"

echo [chatSD] 安装依赖...
call npm install
echo.
echo [chatSD] 编译 TypeScript...
call npx tsc
echo.
if %errorlevel% equ 0 (
    echo [chatSD] Build OK. Run start.bat to launch.
) else (
    echo [chatSD] Build FAILED.
)
pause
