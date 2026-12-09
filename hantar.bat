@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo.
echo  Hub E-Sijil - hantar kemas kini ke GitHub
echo  ------------------------------------------
echo.
git add .
git diff --cached --quiet
if %errorlevel%==0 (
  echo  Tiada perubahan untuk dihantar.
  echo.
  pause
  exit /b
)

set "MSG="
set /p MSG= Catatan perubahan (tekan Enter untuk "Kemas kini"): 
if "%MSG%"=="" set "MSG=Kemas kini"

git commit -m "%MSG%"
git push
if errorlevel 1 (
  echo.
  echo  GAGAL menghantar. Salin mesej ralat di atas dan tunjuk kepada Claude.
) else (
  echo.
  echo  Siap. Buka tab Actions di GitHub, tunggu tanda hijau, kemudian muat semula web app.
)
echo.
pause
