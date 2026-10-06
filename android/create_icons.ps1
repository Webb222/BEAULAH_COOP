# Create Android App Icons Script
# This script converts the app logo to all required Android icon sizes

Write-Host "Creating Android app icons..." -ForegroundColor Green

# Check if ImageMagick is available (you might need to install it)
try {
    magick -version | Out-Null
    $hasMagick = $true
} catch {
    $hasMagick = $false
    Write-Host "ImageMagick not found. We'll create a manual process." -ForegroundColor Yellow
}

# Define the required icon sizes
$iconSizes = @{
    "mipmap-mdpi" = 48
    "mipmap-hdpi" = 72
    "mipmap-xhdpi" = 96
    "mipmap-xxhdpi" = 144
    "mipmap-xxxhdpi" = 192
}

$sourceLogo = "app_logo.jpg"

if ($hasMagick) {
    # Use ImageMagick to create icons
    foreach ($folder in $iconSizes.Keys) {
        $size = $iconSizes[$folder]
        $outputPath = "app\src\main\res\$folder\ic_launcher.png"
        
        Write-Host "Creating ${size}x${size} icon for $folder..."
        magick convert $sourceLogo -resize "${size}x${size}" -background transparent $outputPath
        
        # Also create round icon
        $roundOutputPath = "app\src\main\res\$folder\ic_launcher_round.png"
        magick convert $sourceLogo -resize "${size}x${size}" -background transparent -alpha set -channel A -evaluate set 50% +channel \( +clone -distort DePolar 0 -virtual-pixel HorizontalTile -background Black -distort Polar 0 \) -compose DstIn -composite $roundOutputPath
    }
} else {
    # Manual instructions if ImageMagick is not available
    Write-Host "`nImageMagick is not installed. Please follow these steps manually:" -ForegroundColor Cyan
    Write-Host "1. Install ImageMagick from: https://imagemagick.org/script/download.php#windows" -ForegroundColor White
    Write-Host "2. Or use an online icon generator like:" -ForegroundColor White
    Write-Host "   - https://icon.kitchen/" -ForegroundColor White
    Write-Host "   - https://romannurik.github.io/AndroidAssetStudio/" -ForegroundColor White
    Write-Host "`nRequired icon sizes:" -ForegroundColor White
    
    foreach ($folder in $iconSizes.Keys) {
        $size = $iconSizes[$folder]
        Write-Host "   $folder`: ${size}x${size} px -> app\src\main\res\$folder\ic_launcher.png" -ForegroundColor Gray
    }
    
    Write-Host "`nAlternatively, I'll create a simple solution using your existing logo..." -ForegroundColor Yellow
}

Write-Host "`nDone! Remember to rebuild your Android app after updating icons." -ForegroundColor Green