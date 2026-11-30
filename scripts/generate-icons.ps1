Add-Type -AssemblyName System.Drawing

$publicDir = "D:\Scorpio Daily Expense Tracker\public"
$androidRes = "D:\Scorpio Daily Expense Tracker\android\app\src\main\res"
$docsDir = "D:\Scorpio Daily Expense Tracker\docs\assets"

if (!(Test-Path $publicDir)) { New-Item -ItemType Directory -Path $publicDir -Force }
if (!(Test-Path $docsDir)) { New-Item -ItemType Directory -Path $docsDir -Force }

# --- Helper: Draw Scorpio Logo onto Graphics ---
function Draw-ScorpioLogo {
    param(
        [System.Drawing.Graphics]$g,
        [int]$size,
        [bool]$isRound = $false,
        [bool]$foregroundOnly = $false
    )

    $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
    $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality

    # If full icon, draw background
    if (-not $foregroundOnly) {
        $bgRect = [System.Drawing.Rectangle]::new(0, 0, $size, $size)
        if ($isRound) {
            $bgBrush = [System.Drawing.Drawing2D.LinearGradientBrush]::new(
                [System.Drawing.Point]::new(0, 0),
                [System.Drawing.Point]::new($size, $size),
                [System.Drawing.Color]::FromArgb(255, 9, 20, 30),
                [System.Drawing.Color]::FromArgb(255, 3, 10, 16)
            )
            $g.FillEllipse($bgBrush, 0, 0, $size - 1, $size - 1)
            $borderPen = [System.Drawing.Pen]::new([System.Drawing.Color]::FromArgb(180, 16, 185, 129), [Math]::Max(1.5, $size * 0.025))
            $g.DrawEllipse($borderPen, 1, 1, $size - 3, $size - 3)
            $bgBrush.Dispose()
            $borderPen.Dispose()
        } else {
            # Rounded Rectangle
            $corner = $size * 0.22
            $path = [System.Drawing.Drawing2D.GraphicsPath]::new()
            $path.AddArc(0, 0, $corner * 2, $corner * 2, 180, 90)
            $path.AddArc($size - $corner * 2, 0, $corner * 2, $corner * 2, 270, 90)
            $path.AddArc($size - $corner * 2, $size - $corner * 2, $corner * 2, $corner * 2, 0, 90)
            $path.AddArc(0, $size - $corner * 2, $corner * 2, $corner * 2, 90, 90)
            $path.CloseFigure()

            $bgBrush = [System.Drawing.Drawing2D.LinearGradientBrush]::new(
                [System.Drawing.Point]::new(0, 0),
                [System.Drawing.Point]::new($size, $size),
                [System.Drawing.Color]::FromArgb(255, 10, 25, 36),
                [System.Drawing.Color]::FromArgb(255, 2, 8, 12)
            )
            $g.FillPath($bgBrush, $path)

            $borderPen = [System.Drawing.Pen]::new([System.Drawing.Color]::FromArgb(120, 16, 185, 129), [Math]::Max(1.0, $size * 0.02))
            $g.DrawPath($borderPen, $path)
            $bgBrush.Dispose()
            $borderPen.Dispose()
            $path.Dispose()
        }
    }

    # Emblem Dimensions (Center in canvas)
    $scale = if ($foregroundOnly) { $size * 0.52 } else { $size * 0.62 }
    $cx = $size / 2.0
    $cy = $size / 2.0

    # Draw Glow Behind Logo
    $glowBrush = [System.Drawing.SolidBrush]::new([System.Drawing.Color]::FromArgb(40, 16, 185, 129))
    $glowR = $scale * 0.95
    $g.FillEllipse($glowBrush, [float]($cx - $glowR/2), [float]($cy - $glowR/2), [float]$glowR, [float]$glowR)
    $glowBrush.Dispose()

    # Scorpio Emblem Graphic (Shield, Claws, Arched Tail & Stinger)
    $scorpioPath = [System.Drawing.Drawing2D.GraphicsPath]::new()

    # Left Pincer / Claw
    $scorpioPath.AddBezier(
        [System.Drawing.PointF]::new($cx - $scale * 0.38, $cy - $scale * 0.22),
        [System.Drawing.PointF]::new($cx - $scale * 0.50, $cy - $scale * 0.05),
        [System.Drawing.PointF]::new($cx - $scale * 0.45, $cy + $scale * 0.22),
        [System.Drawing.PointF]::new($cx - $scale * 0.25, $cy + $scale * 0.32)
    )

    # Right Pincer / Claw
    $scorpioPath.AddBezier(
        [System.Drawing.PointF]::new($cx + $scale * 0.38, $cy - $scale * 0.22),
        [System.Drawing.PointF]::new($cx + $scale * 0.50, $cy - $scale * 0.05),
        [System.Drawing.PointF]::new($cx + $scale * 0.45, $cy + $scale * 0.22),
        [System.Drawing.PointF]::new($cx + $scale * 0.25, $cy + $scale * 0.32)
    )

    # Central Spine / Shield
    $spinePath = [System.Drawing.Drawing2D.GraphicsPath]::new()
    $spinePath.AddPolygon(@(
        [System.Drawing.PointF]::new($cx, $cy - $scale * 0.32),
        [System.Drawing.PointF]::new($cx + $scale * 0.18, $cy - $scale * 0.10),
        [System.Drawing.PointF]::new($cx + $scale * 0.14, $cy + $scale * 0.18),
        [System.Drawing.PointF]::new($cx, $cy + $scale * 0.38),
        [System.Drawing.PointF]::new($cx - $scale * 0.14, $cy + $scale * 0.18),
        [System.Drawing.PointF]::new($cx - $scale * 0.18, $cy - $scale * 0.10)
    ))

    # Arched Tail
    $tailPath = [System.Drawing.Drawing2D.GraphicsPath]::new()
    $tailPath.AddBezier(
        [System.Drawing.PointF]::new($cx, $cy - $scale * 0.32),
        [System.Drawing.PointF]::new($cx - $scale * 0.08, $cy - $scale * 0.48),
        [System.Drawing.PointF]::new($cx + $scale * 0.18, $cy - $scale * 0.54),
        [System.Drawing.PointF]::new($cx + $scale * 0.28, $cy - $scale * 0.38)
    )

    # Draw Emerald Gradient on Scorpio Body
    $emblemBrush = [System.Drawing.Drawing2D.LinearGradientBrush]::new(
        [System.Drawing.PointF]::new($cx - $scale * 0.4, $cy - $scale * 0.4),
        [System.Drawing.PointF]::new($cx + $scale * 0.4, $cy + $scale * 0.4),
        [System.Drawing.Color]::FromArgb(255, 52, 211, 153),
        [System.Drawing.Color]::FromArgb(255, 5, 150, 105)
    )

    # Draw Central Shield
    $g.FillPath($emblemBrush, $spinePath)
    $emblemPen = [System.Drawing.Pen]::new([System.Drawing.Color]::FromArgb(255, 167, 243, 208), [Math]::Max(1.5, $scale * 0.035))
    $g.DrawPath($emblemPen, $spinePath)

    # Draw Claws
    $clawPen = [System.Drawing.Pen]::new($emblemBrush, [Math]::Max(2.0, $scale * 0.08))
    $clawPen.StartCap = [System.Drawing.Drawing2D.LineCap]::Round
    $clawPen.EndCap = [System.Drawing.Drawing2D.LineCap]::Round
    $g.DrawPath($clawPen, $scorpioPath)

    # Draw Tail
    $tailPen = [System.Drawing.Pen]::new($emblemBrush, [Math]::Max(2.5, $scale * 0.09))
    $tailPen.StartCap = [System.Drawing.Drawing2D.LineCap]::Round
    $tailPen.EndCap = [System.Drawing.Drawing2D.LineCap]::ArrowAnchor
    $g.DrawPath($tailPen, $tailPath)

    # Golden Stinger Point
    $stingerPoint = [System.Drawing.PointF]::new($cx + $scale * 0.28, $cy - $scale * 0.38)
    $goldBrush = [System.Drawing.Drawing2D.LinearGradientBrush]::new(
        $stingerPoint,
        [System.Drawing.PointF]::new($stingerPoint.X + 10, $stingerPoint.Y + 10),
        [System.Drawing.Color]::FromArgb(255, 251, 191, 36),
        [System.Drawing.Color]::FromArgb(255, 217, 119, 6)
    )
    $stingerR = [Math]::Max(4.0, $scale * 0.12)
    $g.FillEllipse($goldBrush, [float]($stingerPoint.X - $stingerR/2), [float]($stingerPoint.Y - $stingerR/2), [float]$stingerR, [float]$stingerR)

    # Currency Glyph In Center (₹ symbol)
    $fontFamily = [System.Drawing.FontFamily]::GenericSansSerif
    $fontSize = [Math]::Max(8.0, $scale * 0.22)
    $font = [System.Drawing.Font]::new($fontFamily, $fontSize, [System.Drawing.FontStyle]::Bold)
    $textBrush = [System.Drawing.SolidBrush]::new([System.Drawing.Color]::White)
    $format = [System.Drawing.StringFormat]::new()
    $format.Alignment = [System.Drawing.StringAlignment]::Center
    $format.LineAlignment = [System.Drawing.StringAlignment]::Center
    $g.DrawString("₹", $font, $textBrush, [float]$cx, [float]($cy - $scale * 0.02), $format)

    # Cleanup
    $font.Dispose()
    $textBrush.Dispose()
    $format.Dispose()
    $goldBrush.Dispose()
    $clawPen.Dispose()
    $tailPen.Dispose()
    $emblemBrush.Dispose()
    $emblemPen.Dispose()
    $spinePath.Dispose()
    $scorpioPath.Dispose()
    $tailPath.Dispose()
}

# 1. Generate Web Icons in /public
Write-Host "Generating Web Icons in public/..."
$webSizes = @{
    "icon-512.png" = 512
    "icon-192.png" = 192
    "apple-touch-icon.png" = 180
    "favicon.png" = 64
    "favicon-32.png" = 32
}

foreach ($name in $webSizes.Keys) {
    $s = $webSizes[$name]
    $bmp = [System.Drawing.Bitmap]::new($s, $s)
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    Draw-ScorpioLogo -g $g -size $s -isRound $false -foregroundOnly $false
    $bmp.Save("$publicDir\$name", [System.Drawing.Imaging.ImageFormat]::Png)
    $g.Dispose()
    $bmp.Dispose()
}

# Copy 64px to favicon.ico
Copy-Item "$publicDir\favicon.png" "$publicDir\favicon.ico" -Force

# 2. Generate Android Mipmap Icons
Write-Host "Generating Android Mipmap Icons..."
$densities = @{
    "mipmap-mdpi" = @{ launcher = 48; foreground = 108 }
    "mipmap-hdpi" = @{ launcher = 72; foreground = 162 }
    "mipmap-xhdpi" = @{ launcher = 96; foreground = 216 }
    "mipmap-xxhdpi" = @{ launcher = 144; foreground = 324 }
    "mipmap-xxxhdpi" = @{ launcher = 192; foreground = 432 }
}

foreach ($folder in $densities.Keys) {
    $targetPath = "$androidRes\$folder"
    if (!(Test-Path $targetPath)) { New-Item -ItemType Directory -Path $targetPath -Force }

    $lSize = $densities[$folder].launcher
    $fSize = $densities[$folder].foreground

    # Standard Launcher Icon (Square with rounded corners)
    $bmp = [System.Drawing.Bitmap]::new($lSize, $lSize)
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    Draw-ScorpioLogo -g $g -size $lSize -isRound $false -foregroundOnly $false
    $bmp.Save("$targetPath\ic_launcher.png", [System.Drawing.Imaging.ImageFormat]::Png)
    $g.Dispose()
    $bmp.Dispose()

    # Round Launcher Icon (Circle)
    $bmpRound = [System.Drawing.Bitmap]::new($lSize, $lSize)
    $gRound = [System.Drawing.Graphics]::FromImage($bmpRound)
    Draw-ScorpioLogo -g $gRound -size $lSize -isRound $true -foregroundOnly $false
    $bmpRound.Save("$targetPath\ic_launcher_round.png", [System.Drawing.Imaging.ImageFormat]::Png)
    $gRound.Dispose()
    $bmpRound.Dispose()

    # Foreground Adaptive Icon (Transparent Background, 108dp canvas)
    $bmpFore = [System.Drawing.Bitmap]::new($fSize, $fSize)
    $gFore = [System.Drawing.Graphics]::FromImage($bmpFore)
    Draw-ScorpioLogo -g $gFore -size $fSize -isRound $false -foregroundOnly $true
    $bmpFore.Save("$targetPath\ic_launcher_foreground.png", [System.Drawing.Imaging.ImageFormat]::Png)
    $gFore.Dispose()
    $bmpFore.Dispose()
}

# Update ic_launcher_background.xml to Obsidian Dark Emerald (#09121A)
$bgXmlContent = @"
<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="ic_launcher_background">#09121A</color>
</resources>
"@
Set-Content -Path "$androidRes\values\ic_launcher_background.xml" -Value $bgXmlContent -Encoding UTF8

# 3. Generate GitHub Banner (1280x640)
Write-Host "Generating GitHub Banner in docs/assets and public/..."
$bWidth = 1280
$bHeight = 640
$bannerBmp = [System.Drawing.Bitmap]::new($bWidth, $bHeight)
$bgG = [System.Drawing.Graphics]::FromImage($bannerBmp)
$bgG.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
$bgG.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic

# Deep space gradient background
$bBrush = [System.Drawing.Drawing2D.LinearGradientBrush]::new(
    [System.Drawing.Point]::new(0, 0),
    [System.Drawing.Point]::new($bWidth, $bHeight),
    [System.Drawing.Color]::FromArgb(255, 6, 18, 28),
    [System.Drawing.Color]::FromArgb(255, 2, 7, 10)
)
$bgG.FillRectangle($bBrush, 0, 0, $bWidth, $bHeight)
$bBrush.Dispose()

# Radial ambient glow in center
$glowCenterBrush = [System.Drawing.SolidBrush]::new([System.Drawing.Color]::FromArgb(35, 16, 185, 129))
$bgG.FillEllipse($glowCenterBrush, 400, 40, 480, 480)
$glowCenterBrush.Dispose()

# Draw large central Scorpio logo
$logoSize = 160
$logoX = ($bWidth - $logoSize) / 2
$logoY = 70
$logoBmp = [System.Drawing.Bitmap]::new($logoSize, $logoSize)
$logoG = [System.Drawing.Graphics]::FromImage($logoBmp)
Draw-ScorpioLogo -g $logoG -size $logoSize -isRound $false -foregroundOnly $false
$bgG.DrawImage($logoBmp, [float]$logoX, [float]$logoY)
$logoG.Dispose()
$logoBmp.Dispose()

# Text Rendering
$fontTitle = [System.Drawing.Font]::new([System.Drawing.FontFamily]::GenericSansSerif, 32, [System.Drawing.FontStyle]::Bold)
$fontSub = [System.Drawing.Font]::new([System.Drawing.FontFamily]::GenericSansSerif, 14, [System.Drawing.FontStyle]::Regular)
$fontBadge = [System.Drawing.Font]::new([System.Drawing.FontFamily]::GenericSansSerif, 10, [System.Drawing.FontStyle]::Bold)

$formatCenter = [System.Drawing.StringFormat]::new()
$formatCenter.Alignment = [System.Drawing.StringAlignment]::Center

# Title
$titleBrush = [System.Drawing.SolidBrush]::new([System.Drawing.Color]::White)
$bgG.DrawString("SCORPIO DAILY EXPENSE TRACKER", $fontTitle, $titleBrush, ($bWidth / 2.0), 260, $formatCenter)

# Subtitle
$subBrush = [System.Drawing.SolidBrush]::new([System.Drawing.Color]::FromArgb(255, 148, 163, 184))
$bgG.DrawString("Offline-First Personal Finance  •  2-Way Google Drive Sync  •  On-Device OCR  •  FD/RD Vault  •  Tag Attribution", $fontSub, $subBrush, ($bWidth / 2.0), 325, $formatCenter)

# Badges Row
$badges = @("⚡ Offline-First (Dexie)", "☁️ Google Drive Auto-Sync", "📷 Tesseract OCR Receipts", "🏷️ Person Tag Attribution", "📊 Bills & EMI Manager", "🏦 Fixed & Recurring Deposits")
$badgeY = 400
$startX = 120
$badgeGap = 16
$curX = $startX

$badgeBgBrush = [System.Drawing.SolidBrush]::new([System.Drawing.Color]::FromArgb(200, 15, 23, 42))
$badgeBorderPen = [System.Drawing.Pen]::new([System.Drawing.Color]::FromArgb(255, 16, 185, 129), 1.5)
$badgeTextBrush = [System.Drawing.SolidBrush]::new([System.Drawing.Color]::FromArgb(255, 209, 250, 229))

# Draw 6 badges in 2 rows of 3
for ($i = 0; $i -lt $badges.Length; $i++) {
    $row = [Math]::Floor($i / 3)
    $col = $i % 3
    $bx = 220 + ($col * 285)
    $by = 390 + ($row * 50)
    $bw = 270
    $bh = 38

    # Rounded Badge
    $bPath = [System.Drawing.Drawing2D.GraphicsPath]::new()
    $cr = 10
    $bPath.AddArc($bx, $by, $cr * 2, $cr * 2, 180, 90)
    $bPath.AddArc($bx + $bw - $cr * 2, $by, $cr * 2, $cr * 2, 270, 90)
    $bPath.AddArc($bx + $bw - $cr * 2, $by + $bh - $cr * 2, $cr * 2, $cr * 2, 0, 90)
    $bPath.AddArc($bx, $by + $bh - $cr * 2, $cr * 2, $cr * 2, 90, 90)
    $bPath.CloseFigure()

    $bgG.FillPath($badgeBgBrush, $bPath)
    $bgG.DrawPath($badgeBorderPen, $bPath)
    $bgG.DrawString($badges[$i], $fontBadge, $badgeTextBrush, ($bx + $bw/2), ($by + 10), $formatCenter)
    $bPath.Dispose()
}

# Footer Platform pill
$pText = "Android Native APK (Capacitor 7)  |  Web PWA (React 18 + Vite + Tailwind CSS + Plus Jakarta Sans)"
$bgG.DrawString($pText, $fontSub, $subBrush, ($bWidth / 2.0), 540, $formatCenter)

# Save Banner
$bannerBmp.Save("$docsDir\banner.png", [System.Drawing.Imaging.ImageFormat]::Png)
$bannerBmp.Save("$publicDir\banner.png", [System.Drawing.Imaging.ImageFormat]::Png)

# Cleanup
$bgG.Dispose()
$bannerBmp.Dispose()
$fontTitle.Dispose()
$fontSub.Dispose()
$fontBadge.Dispose()
$titleBrush.Dispose()
$subBrush.Dispose()
$badgeBgBrush.Dispose()
$badgeBorderPen.Dispose()
$badgeTextBrush.Dispose()

Write-Host "All icons and banners generated successfully!"
