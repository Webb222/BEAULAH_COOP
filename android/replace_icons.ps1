# Script to replace Android icons with properly sized ones from Icon.Kitchen
# 1. Download your icons from https://icon.kitchen/
# 2. Extract the zip file to a folder (let's say "downloaded_icons")
# 3. Update the $iconSource path below to point to your extracted folder
# 4. Run this script

param(
    [Parameter(Mandatory=$true)]
    [string]$iconSource
)

if (-not (Test-Path $iconSource)) {
    Write-Host "Error: Icon source folder not found: $iconSource" -ForegroundColor Red
    Write-Host "Please extract the Icon.Kitchen zip file first" -ForegroundColor Yellow
    exit 1
}

# Icon mappings from Icon.Kitchen to Android
$iconMappings = @{
    "android/mipmap-mdpi/ic_launcher.png" = "app\src\main\res\mipmap-mdpi\ic_launcher.png"
    "android/mipmap-hdpi/ic_launcher.png" = "app\src\main\res\mipmap-hdpi\ic_launcher.png"
    "android/mipmap-xhdpi/ic_launcher.png" = "app\src\main\res\mipmap-xhdpi\ic_launcher.png"
    "android/mipmap-xxhdpi/ic_launcher.png" = "app\src\main\res\mipmap-xxhdpi\ic_launcher.png"
    "android/mipmap-xxxhdpi/ic_launcher.png" = "app\src\main\res\mipmap-xxxhdpi\ic_launcher.png"
    
    "android/mipmap-mdpi/ic_launcher_round.png" = "app\src\main\res\mipmap-mdpi\ic_launcher_round.png"
    "android/mipmap-hdpi/ic_launcher_round.png" = "app\src\main\res\mipmap-hdpi\ic_launcher_round.png"
    "android/mipmap-xhdpi/ic_launcher_round.png" = "app\src\main\res\mipmap-xhdpi\ic_launcher_round.png"
    "android/mipmap-xxhdpi/ic_launcher_round.png" = "app\src\main\res\mipmap-xxhdpi\ic_launcher_round.png"
    "android/mipmap-xxxhdpi/ic_launcher_round.png" = "app\src\main\res\mipmap-xxxhdpi\ic_launcher_round.png"
}

Write-Host "Replacing Android icons..." -ForegroundColor Green

foreach ($source in $iconMappings.Keys) {
    $sourceFile = Join-Path $iconSource $source
    $targetFile = $iconMappings[$source]
    
    if (Test-Path $sourceFile) {
        Copy-Item $sourceFile $targetFile -Force
        Write-Host "✓ Copied $source" -ForegroundColor Green
    } else {
        Write-Host "⚠ Missing: $source" -ForegroundColor Yellow
    }
}

Write-Host "`nDone! Now rebuild your Android app:" -ForegroundColor Cyan
Write-Host "  cmd /c gradlew.bat clean" -ForegroundColor Gray
Write-Host "  cmd /c gradlew.bat assembleDebug" -ForegroundColor Gray
Write-Host "  adb install -r app\build\outputs\apk\debug\app-debug.apk" -ForegroundColor Gray