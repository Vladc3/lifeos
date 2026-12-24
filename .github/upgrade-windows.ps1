# Used by upgrade-windows.yml, on a throw-away machine only.
$ErrorActionPreference = 'Stop'
$run = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run'
$uninstall = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall'
$data = "$env:APPDATA\io.github.vladc3.lifeos"
$oldDir = "$env:LOCALAPPDATA\Life OS"
$newDir = "$env:LOCALAPPDATA\Daypane"
$menu = [Environment]::GetFolderPath('Programs')
$desktop = [Environment]::GetFolderPath('Desktop')
$script:failed = $false

function Check($what, $ok) {
  Write-Host "$(if ($ok) { 'ok  ' } else { 'FAIL' }) $what"
  if (-not $ok) { $script:failed = $true }
}
function Autostart($name) { (Get-ItemProperty $run).PSObject.Properties[$name].Value }

gh release download v1.4.0 -R Vladc3/lifeos -p '*x64-setup.exe' -D old
Start-Process (Get-Item old\*.exe) '/S' -Wait
Set-ItemProperty $run 'Life OS' "$oldDir\life-os.exe "
Start-Process "$oldDir\life-os.exe"
Start-Sleep 20 # the first start creates the database
Set-Content "$data\marker.txt" 'mine'

Write-Host '--- before'
Check 'the old app is installed' (Test-Path "$oldDir\life-os.exe")
Check 'the old app is running' ([bool](Get-Process life-os -ErrorAction SilentlyContinue))
Check 'it has its database' (Test-Path "$data\life-os.db")
Check 'it has a Start menu shortcut' (Test-Path "$menu\Life OS.lnk")
Check 'it has a desktop shortcut' (Test-Path "$desktop\Life OS.lnk")

$setup = Get-Item src-tauri\target\release\bundle\nsis\*-setup.exe
Start-Process $setup '/P /R /UPDATE /ARGS' # what tauri-plugin-updater runs
for ($i = 0; $i -lt 60 -and -not (Get-Process life-os -ErrorAction SilentlyContinue |
      Where-Object Path -Like "$newDir\*"); $i++) { Start-Sleep 1 }
Start-Sleep 15

Write-Host '--- after'
Check 'the new app is installed' (Test-Path "$newDir\life-os.exe")
$running = @(Get-Process life-os -ErrorAction SilentlyContinue)
Check 'only the new app is running' ($running.Count -eq 1 -and $running[0].Path -like "$newDir\*")
Check 'the old folder is gone' (-not (Test-Path $oldDir))
Check 'the old app is not in the list of apps' (-not (Test-Path "$uninstall\Life OS"))
Check 'the new app is in the list of apps' (Test-Path "$uninstall\Daypane")
Check 'the old app does not start after login' (-not (Autostart 'Life OS'))
Check 'the new app does' ((Autostart 'Daypane') -like "*$newDir\life-os.exe*")
Check 'the Start menu shortcut is new' ((Test-Path "$menu\Daypane.lnk") -and -not (Test-Path "$menu\Life OS.lnk"))
Check 'the desktop shortcut is new' ((Test-Path "$desktop\Daypane.lnk") -and -not (Test-Path "$desktop\Life OS.lnk"))
Check 'the data are still there' ((Test-Path "$data\life-os.db") -and (Test-Path "$data\marker.txt"))
$version = node -e "const {DatabaseSync}=require('node:sqlite');console.log(new DatabaseSync(process.argv[1]).prepare('SELECT max(version) v FROM _sqlx_migrations').get().v)" "$data\life-os.db"
$newest = (Get-ChildItem src-tauri\migrations\*.sql | Select-Object -Last 1).Name.Substring(0, 4)
Check "the new app opened them (migration $version of $([int]$newest))" ([int]$version -eq [int]$newest)
if ($failed) { exit 1 }
