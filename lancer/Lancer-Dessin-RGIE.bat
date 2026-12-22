@echo off
chcp 65001 >nul
title Dessin RGIE
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0serveur.ps1"
