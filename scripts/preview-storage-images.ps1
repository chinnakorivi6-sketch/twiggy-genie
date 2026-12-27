$ErrorActionPreference = "Stop"
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

$bucketUrl = "https://puiawmkybuqxegbpfooc.supabase.co/storage/v1/object/public/dish-images"
$outputDir = Join-Path (Get-Location) "image-audit\storage-preview"

New-Item -ItemType Directory -Force -Path $outputDir | Out-Null

$files = @(
    "burger.jpg",
    "butter-naan.jpg",
    "chicken-65.jpg",
    "chicken-fried-rice.jpg",
    "chicken-noodles.jpg",
    "chicken-tikka.jpg",
    "dosa.jpg",
    "egg-curry.jpg",
    "french-fries.jpg",
    "gobi-manchurian.jpg",
    "ice-cream.jpg",
    "idli.jpg",
    "masala-dosa.jpg",
    "mushroom-curry.jpg",
    "paneer-butter-masala (1).jpg",
    "paneer-butter-masala.jpg",
    "pepper-chicken.jpg",
    "pizza (1).jpg",
    "pizza.jpg"
)

Write-Host "`n--- DOWNLOADING STORAGE IMAGES ---" -ForegroundColor Cyan

foreach ($file in $files) {
    $encoded = [uri]::EscapeDataString($file)
    $url = "$bucketUrl/$encoded"
    $destination = Join-Path $outputDir $file

    try {
        Invoke-WebRequest -Uri $url -OutFile $destination -UseBasicParsing
        Write-Host "OK: $file" -ForegroundColor Green
    }
    catch {
        Write-Host "FAILED: $file - $($_.Exception.Message)" -ForegroundColor Red
    }
}

Write-Host "`n--- CREATING CONTACT SHEET ---" -ForegroundColor Cyan

Add-Type -AssemblyName System.Drawing

$images = Get-ChildItem $outputDir -File |
    Where-Object { $_.Extension -match '^\.(jpg|jpeg|png|webp)$' }

$columns = 4
$cellWidth = 260
$cellHeight = 210
$rows = [math]::Ceiling($images.Count / $columns)

$sheet = New-Object System.Drawing.Bitmap(
    ($columns * $cellWidth),
    ($rows * $cellHeight)
)

$graphics = [System.Drawing.Graphics]::FromImage($sheet)
$graphics.Clear([System.Drawing.Color]::White)
$font = New-Object System.Drawing.Font("Arial", 10)
$brush = [System.Drawing.Brushes]::Black

for ($i = 0; $i -lt $images.Count; $i++) {
    $x = ($i % $columns) * $cellWidth
    $y = [math]::Floor($i / $columns) * $cellHeight

    $img = [System.Drawing.Image]::FromFile($images[$i].FullName)
    try {
        $thumb = $img.GetThumbnailImage(230, 160, $null, [IntPtr]::Zero)
        $graphics.DrawImage($thumb, $x + 10, $y + 5, 230, 160)
        $graphics.DrawString($images[$i].Name, $font, $brush, $x + 8, $y + 170)
        $thumb.Dispose()
    }
    finally {
        $img.Dispose()
    }
}

$contactPath = Join-Path (Get-Location) "image-audit\storage-contact-sheet.jpg"
$sheet.Save($contactPath, [System.Drawing.Imaging.ImageFormat]::Jpeg)

$graphics.Dispose()
$sheet.Dispose()
$font.Dispose()

Write-Host "`n--- PREVIEW COMPLETE ---" -ForegroundColor Green
Write-Host "Downloaded images: $($images.Count)"
Write-Host "Contact sheet: $contactPath"
