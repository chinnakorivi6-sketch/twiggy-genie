$ErrorActionPreference = "Stop"

Write-Host "`n--- TWIGGY GENIE CSV CONTENT AUDIT ---" -ForegroundColor Cyan

$file = Get-ChildItem -Path . -Filter "menu-content-audit.csv" -Recurse -File |
    Select-Object -First 1

if (-not $file) {
    Write-Host "CSV FILE NOT FOUND" -ForegroundColor Red
    exit
}

Write-Host "`nFile: $($file.FullName)"
Write-Host "Size: $([math]::Round($file.Length / 1KB, 2)) KB"

$data = @(Import-Csv -LiteralPath $file.FullName)

Write-Host "`nTotal CSV Records: $($data.Count)" -ForegroundColor Green

Write-Host "`n--- COLUMN NAMES ---" -ForegroundColor Cyan
$data[0].PSObject.Properties.Name

Write-Host "`n--- FIRST 5 RECORDS ---" -ForegroundColor Cyan
$data | Select-Object -First 5 | Format-List *

Write-Host "`n--- IMAGE RELATED COLUMNS ---" -ForegroundColor Cyan

$imageColumns = @(
    $data[0].PSObject.Properties.Name |
    Where-Object { $_ -match 'image|photo|picture|url' }
)

foreach ($column in $imageColumns) {
    Write-Host "`nColumn: $column" -ForegroundColor Yellow

    $data |
        Group-Object -Property $column |
        Sort-Object Count -Descending |
        Select-Object -First 25 @{
            Name="Image"
            Expression={$_.Name}
        }, Count |
        Format-Table -AutoSize
}

Write-Host "`n--- AUDIT COMPLETE ---" -ForegroundColor Green
Write-Host "No database changes made."
