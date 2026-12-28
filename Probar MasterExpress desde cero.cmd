@echo off
setlocal
chcp 65001 >nul
title Probar MasterExpress
where node.exe >nul 2>&1 || (echo No se encontro Node.js en el PATH. & pause & exit /b 1)
where php.exe >nul 2>&1 || (echo No se encontro PHP en el PATH. & pause & exit /b 1)
pushd "%~dp0" || (echo No se pudo abrir la carpeta del proyecto. & pause & exit /b 1)
node.exe scripts\probar.mjs --desde-cero
if errorlevel 1 pause
popd
