@echo off
title Mitt Dashboard
cd /d "%~dp0"
if exist "%~dp0_update\app\dashboard.py" goto applyupdate
:afterupdate
if not exist "%~dp0app\dashboard.py" goto notunpacked
if not exist "%~dp0python\python.exe" goto nopython
echo Starter Mitt Dashboard... vinduet apnes om et oyeblikk.
echo La dette svarte vinduet sta apent (du kan minimere det).
"%~dp0python\python.exe" "%~dp0app\dashboard.py"
if errorlevel 1 pause
goto :eof

:applyupdate
echo Installerer oppdatering...
robocopy "%~dp0_update" "%~dp0." /E /XF "Start Dashboard.bat" /NFL /NDL /NJH /NJS /NP >nul
if errorlevel 8 goto updatefailed
rmdir /s /q "%~dp0_update"
echo Oppdatering installert.
goto afterupdate

:updatefailed
echo Klarte ikke a installere oppdateringen. Starter den gamle versjonen.
echo Lukk alle dashboard-vinduer og prov igjen, eller last ned zip-filen pa nytt.
rmdir /s /q "%~dp0_update"
goto afterupdate

:notunpacked
echo Programmet er ikke pakket ut riktig.
echo Hoyreklikk zip-filen, velg "Pakk ut alle..." og start pa nytt fra den utpakkede mappen.
pause
goto :eof

:nopython
echo Fant ikke mappen "python" ved siden av denne filen.
echo Pakk ut HELE zip-filen pa nytt (hoyreklikk -> "Pakk ut alle...") og prov igjen.
pause
