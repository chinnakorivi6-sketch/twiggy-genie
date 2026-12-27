$ErrorActionPreference = "Stop"

$file = ".\menu-content-audit.csv"
$data = @(Import-Csv $file)

Write-Host "`n===== FULL MENU QUALITY AUDIT =====" -ForegroundColor Cyan

# 1. Basic counts
Write-Host "`n--- BASIC COUNTS ---" -ForegroundColor Yellow
Write-Host "Total records: $($data.Count)"
Write-Host "Unique dish names: $(($data.OldName | Sort-Object -Unique).Count)"
Write-Host "Unique image URLs: $(($data.ImageURL | Sort-Object -Unique).Count)"

# 2. Blank content
Write-Host "`n--- EMPTY CONTENT FIELDS ---" -ForegroundColor Yellow

$fields = @("Description","Ingredients","AITags","ImageURL","Cuisine","Category")

$emptyReport = foreach ($field in $fields) {
    $count = @($data | Where-Object {
        [string]::IsNullOrWhiteSpace($_.$field)
    }).Count

    [PSCustomObject]@{
        Field = $field
        EmptyRecords = $count
        Percentage = [math]::Round(($count / $data.Count) * 100, 2)
    }
}

$emptyReport | Format-Table -AutoSize

# 3. Image filename reuse
Write-Host "`n--- TOP REUSED IMAGES ---" -ForegroundColor Yellow

$imageReport = foreach ($group in ($data | Group-Object {
    try {
        [System.IO.Path]::GetFileName(([uri]$_.ImageURL).AbsolutePath)
    } catch {
        "INVALID_OR_EMPTY"
    }
})) {
    [PSCustomObject]@{
        ImageFile = $group.Name
        Records = $group.Count
        UniqueDishes = @($group.Group.OldName | Sort-Object -Unique).Count
        SampleDishes = (($group.Group.OldName | Sort-Object -Unique | Select-Object -First 5) -join ", ")
    }
}

$imageReport |
    Sort-Object Records -Descending |
    Select-Object -First 30 |
    Format-Table -Wrap -AutoSize

# 4. Cuisine distribution
Write-Host "`n--- CUISINE DISTRIBUTION ---" -ForegroundColor Yellow
$data | Group-Object Cuisine |
    Sort-Object Count -Descending |
    Select-Object Name, Count |
    Format-Table -AutoSize

# 5. Category distribution
Write-Host "`n--- CATEGORY DISTRIBUTION ---" -ForegroundColor Yellow
$data | Group-Object Category |
    Sort-Object Count -Descending |
    Select-Object Name, Count |
    Format-Table -AutoSize

# 6. Dish names repeated across restaurants
Write-Host "`n--- TOP REPEATED DISH NAMES ---" -ForegroundColor Yellow
$data | Group-Object OldName |
    Sort-Object Count -Descending |
    Select-Object -First 20 @{
        Name="Dish"
        Expression={$_.Name}
    }, Count |
    Format-Table -AutoSize

# 7. Dish names mapped to multiple cuisines
Write-Host "`n--- DISH / CUISINE MAPPING ---" -ForegroundColor Yellow

$nameCuisine = $data | Group-Object OldName | ForEach-Object {
    $cuisines = @($_.Group.Cuisine | Sort-Object -Unique)
    if ($cuisines.Count -gt 1) {
        [PSCustomObject]@{
            Dish = $_.Name
            Cuisines = $cuisines -join ", "
            Count = $_.Count
        }
    }
}

$nameCuisine | Select-Object -First 30 | Format-Table -Wrap -AutoSize

# 8. Export reports
New-Item -ItemType Directory -Force ".\image-audit\reports" | Out-Null

$emptyReport | Export-Csv ".\image-audit\reports\empty-fields.csv" -NoTypeInformation
$imageReport | Export-Csv ".\image-audit\reports\image-reuse.csv" -NoTypeInformation
$nameCuisine | Export-Csv ".\image-audit\reports\dish-cuisine-conflicts.csv" -NoTypeInformation

Write-Host "`n===== AUDIT COMPLETE =====" -ForegroundColor Green
Write-Host "Reports saved in image-audit\reports"
Write-Host "Original CSV unchanged."
Write-Host "Database unchanged."
