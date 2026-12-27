$ErrorActionPreference = "Stop"

$data = @(Import-Csv ".\menu-content-audit.csv")

function Normalize-Text($value) {
    return (($value.ToLower() -replace '[^a-z0-9]', ''))
}

$results = foreach ($group in ($data | Group-Object OldName)) {

    $sample = $group.Group[0]

    $baseName = $sample.OldName -replace '\s+\d+$', ''

    try {
        $uri = [uri]$sample.ImageURL
        $fileName = [System.IO.Path]::GetFileName(
            [uri]::UnescapeDataString($uri.AbsolutePath)
        )
        $imageName = [System.IO.Path]::GetFileNameWithoutExtension($fileName)
    }
    catch {
        $fileName = "INVALID"
        $imageName = ""
    }

    $match = (Normalize-Text $baseName) -eq (Normalize-Text $imageName)

    [PSCustomObject]@{
        DishName = $baseName
        ImageFile = $fileName
        ImageMatch = $match
        Cuisine = $sample.Cuisine
        Category = $sample.Category
        Restaurants = @($group.Group.Restaurant | Sort-Object -Unique).Count
    }
}

Write-Host "`n--- UNIQUE DISH / IMAGE MAPPING ---" -ForegroundColor Cyan

$results |
    Sort-Object DishName -Unique |
    Format-Table DishName, ImageFile, ImageMatch, Cuisine, Category -AutoSize

Write-Host "`n--- IMAGE MATCH SUMMARY ---" -ForegroundColor Yellow

$results |
    Group-Object ImageFile |
    ForEach-Object {
        [PSCustomObject]@{
            Image = $_.Name
            DishFamilies = @($_.Group.DishName | Sort-Object -Unique).Count
            MatchingFamilies = @($_.Group | Where-Object ImageMatch).Count
            Mismatches = @($_.Group | Where-Object { -not $_.ImageMatch }).Count
        }
    } | Format-Table -AutoSize

Write-Host "`n--- CUISINE PER DISH FAMILY ---" -ForegroundColor Yellow

$cuisineReport = $data | Group-Object {
    $_.OldName -replace '\s+\d+$', ''
} | ForEach-Object {
    $cuisines = @($_.Group.Cuisine | Sort-Object -Unique)

    [PSCustomObject]@{
        Dish = $_.Name
        Cuisines = $cuisines -join ", "
        CuisineCount = $cuisines.Count
    }
}

$cuisineReport |
    Sort-Object Dish |
    Format-Table -AutoSize

New-Item -ItemType Directory -Force ".\image-audit\reports" | Out-Null

$results |
    Export-Csv ".\image-audit\reports\dish-image-matching.csv" -NoTypeInformation

$cuisineReport |
    Export-Csv ".\image-audit\reports\dish-cuisine-family-audit.csv" -NoTypeInformation

Write-Host "`n--- REPORTS CREATED ---" -ForegroundColor Green
Write-Host "dish-image-matching.csv"
Write-Host "dish-cuisine-family-audit.csv"
Write-Host "Database was NOT modified."
