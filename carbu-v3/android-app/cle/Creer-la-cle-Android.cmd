@echo off
rem Double-cliquez ce fichier : il cree la cle Android de FULLX sur votre ordinateur.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0creer-cle.ps1" %*
