@echo off
rem Elyvori start-all (generated; delete this line to keep your own edits)
rem متجر الأزياء العصري: double-click to start everything. Close the windows to stop.
cd /d "%~dp0"
start "متجر الأزياء العصري backend" /d "%~dp0apps\backend" cmd /k "npm run dev"
timeout /t 3 >nul
start "متجر الأزياء العصري admin" /d "%~dp0apps\admin" cmd /k "npm run dev"
start "متجر الأزياء العصري mobile" /d "%~dp0apps\mobile" cmd /k "flutter pub get && flutter run -d chrome --web-port=5050 --no-web-resources-cdn"
timeout /t 6 >nul
start "" http://localhost:5173
