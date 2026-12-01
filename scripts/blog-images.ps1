# Shrinks images and copies them into public/blog/images/<post>/, then prints
# Markdown you can paste into content/blog/<post>.md.
#
#   .\scripts\blog-images.ps1 reclaiming-your-time C:\Users\me\Downloads\iphone*.PNG
#
# Images are resized to at most 800px wide and saved as JPEG (quality 85):
# phone screenshots go from ~1 MB to ~100 KB and text stays sharp.

param(
  [Parameter(Mandatory)][string]$Post,
  [Parameter(Mandatory, ValueFromRemainingArguments)][string[]]$Files
)

Add-Type -AssemblyName System.Drawing
$MaxWidth = 800
$outDir = Join-Path $PSScriptRoot "..\public\blog\images\$Post"
New-Item -ItemType Directory -Force $outDir | Out-Null

$jpeg = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object MimeType -eq 'image/jpeg'
$params = New-Object System.Drawing.Imaging.EncoderParameters 1
$params.Param[0] = New-Object System.Drawing.Imaging.EncoderParameter ([System.Drawing.Imaging.Encoder]::Quality), 85L

# Wildcards are expanded here; files are sorted naturally (2 before 10)
$paths = $Files | ForEach-Object { Get-Item $_ } |
  Sort-Object { [regex]::Replace($_.Name, '\d+', { $args[0].Value.PadLeft(8, '0') }) }

$lines = foreach ($file in $paths) {
  $src = [System.Drawing.Image]::FromFile($file.FullName)
  $scale = [Math]::Min(1, $MaxWidth / $src.Width)
  $w = [int]($src.Width * $scale); $h = [int]($src.Height * $scale)
  $dst = New-Object System.Drawing.Bitmap $w, $h
  $g = [System.Drawing.Graphics]::FromImage($dst)
  $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $g.DrawImage($src, 0, 0, $w, $h)
  $name = $file.BaseName.ToLower() + '.jpg'
  $dst.Save((Join-Path $outDir $name), $jpeg, $params)
  $g.Dispose(); $dst.Dispose(); $src.Dispose()
  "/public/blog/images/$Post/$name | "
}

"Saved to public/blog/images/$Post/. Paste this into the post and write captions after each |"
''
'```slideshow'
$lines
'```'
