# Generates PWA icons (PNG) for "Последний репортаж" using System.Drawing.
# Usage: powershell -NoProfile -ExecutionPolicy Bypass -File tools\make-icons.ps1
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing

$root = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
$outDir = Join-Path $root 'icons'
New-Item -ItemType Directory -Force -Path $outDir | Out-Null

function New-Color([int]$a, [int]$r, [int]$g, [int]$b) {
  return [System.Drawing.Color]::FromArgb($a, $r, $g, $b)
}

function Draw-Background($g) {
  $rect = [System.Drawing.RectangleF]::new(0, 0, 512, 512)
  $bg = [System.Drawing.Drawing2D.LinearGradientBrush]::new(
    $rect,
    (New-Color 255 17 23 38),
    (New-Color 255 4 6 11),
    [single]90
  )
  $g.FillRectangle($bg, $rect)
  $bg.Dispose()

  $glowPath = [System.Drawing.Drawing2D.GraphicsPath]::new()
  $glowPath.AddEllipse([single]40, [single]46, [single]432, [single]420)
  $pgb = [System.Drawing.Drawing2D.PathGradientBrush]::new($glowPath)
  $pgb.CenterColor = New-Color 120 104 80 38
  $pgb.SurroundColors = [System.Drawing.Color[]]@((New-Color 0 8 10 16))
  $g.FillPath($pgb, $glowPath)
  $pgb.Dispose()
  $glowPath.Dispose()
}

function Draw-Cultist($g) {
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality

  # --- hood + robe silhouette
  $hood = [System.Drawing.Drawing2D.GraphicsPath]::new()
  $hood.StartFigure()
  $hood.AddBezier([single]92, [single]492, [single]88, [single]400, [single]108, [single]300, [single]148, [single]212)
  $hood.AddBezier([single]148, [single]212, [single]166, [single]120, [single]212, [single]62, [single]256, [single]52)
  $hood.AddBezier([single]256, [single]52, [single]300, [single]62, [single]346, [single]120, [single]364, [single]212)
  $hood.AddBezier([single]364, [single]212, [single]404, [single]300, [single]424, [single]400, [single]420, [single]492)
  $hem = [System.Drawing.PointF[]]@(
    [System.Drawing.PointF]::new(120, 474),
    [System.Drawing.PointF]::new(146, 500),
    [System.Drawing.PointF]::new(178, 476),
    [System.Drawing.PointF]::new(212, 502),
    [System.Drawing.PointF]::new(232, 480),
    [System.Drawing.PointF]::new(256, 504),
    [System.Drawing.PointF]::new(280, 480),
    [System.Drawing.PointF]::new(300, 502),
    [System.Drawing.PointF]::new(334, 476),
    [System.Drawing.PointF]::new(366, 500),
    [System.Drawing.PointF]::new(392, 474),
    [System.Drawing.PointF]::new(420, 492)
  )
  $hood.AddLines($hem)
  $hood.CloseFigure()

  $hoodRect = [System.Drawing.RectangleF]::new(70, 40, 372, 470)
  $hoodBrush = [System.Drawing.Drawing2D.LinearGradientBrush]::new(
    $hoodRect,
    (New-Color 255 240 200 78),
    (New-Color 255 104 74 20),
    [single]92
  )
  $blend = [System.Drawing.Drawing2D.ColorBlend]::new(3)
  $blend.Positions = [single[]]@(0.0, 0.48, 1.0)
  $blend.Colors = [System.Drawing.Color[]]@(
    (New-Color 255 242 204 82),
    (New-Color 255 196 146 42),
    (New-Color 255 104 74 20)
  )
  $hoodBrush.InterpolationColors = $blend
  $g.FillPath($hoodBrush, $hood)
  $hoodBrush.Dispose()

  # folds + rope belt clipped to robe
  $oldClip = $g.Clip
  $g.SetClip($hood, [System.Drawing.Drawing2D.CombineMode]::Intersect)

  $fold = [System.Drawing.Pen]::new((New-Color 130 78 52 12), [single]11)
  $fold.StartCap = [System.Drawing.Drawing2D.LineCap]::Round
  $fold.EndCap = [System.Drawing.Drawing2D.LineCap]::Round
  $g.DrawBezier($fold, [single]160, [single]250, [single]140, [single]330, [single]140, [single]410, [single]150, [single]470)
  $g.DrawBezier($fold, [single]352, [single]250, [single]372, [single]330, [single]372, [single]410, [single]362, [single]470)
  $fold.Dispose()

  $foldHi = [System.Drawing.Pen]::new((New-Color 95 255 228 132), [single]7)
  $foldHi.StartCap = [System.Drawing.Drawing2D.LineCap]::Round
  $foldHi.EndCap = [System.Drawing.Drawing2D.LineCap]::Round
  $g.DrawBezier($foldHi, [single]190, [single]250, [single]176, [single]320, [single]174, [single]390, [single]178, [single]450)
  $g.DrawBezier($foldHi, [single]322, [single]250, [single]336, [single]320, [single]338, [single]390, [single]334, [single]450)
  $foldHi.Dispose()

  $belt = [System.Drawing.Pen]::new((New-Color 255 78 58 24), [single]18)
  $belt.StartCap = [System.Drawing.Drawing2D.LineCap]::Round
  $belt.EndCap = [System.Drawing.Drawing2D.LineCap]::Round
  $g.DrawBezier($belt, [single]80, [single]440, [single]170, [single]454, [single]342, [single]454, [single]432, [single]440)
  $belt.Dispose()

  $beltHi = [System.Drawing.Pen]::new((New-Color 170 202 160 76), [single]4)
  $beltHi.StartCap = [System.Drawing.Drawing2D.LineCap]::Round
  $beltHi.EndCap = [System.Drawing.Drawing2D.LineCap]::Round
  $g.DrawBezier($beltHi, [single]96, [single]436, [single]180, [single]446, [single]332, [single]446, [single]416, [single]436)
  $beltHi.Dispose()

  $g.Clip = $oldClip

  # robe outline
  $hoodPen = [System.Drawing.Pen]::new((New-Color 255 34 23 8), [single]9)
  $hoodPen.LineJoin = [System.Drawing.Drawing2D.LineJoin]::Round
  $g.DrawPath($hoodPen, $hood)
  $hoodPen.Dispose()
  $hood.Dispose()

  # --- hood opening
  $open = [System.Drawing.Drawing2D.GraphicsPath]::new()
  $open.AddEllipse([single]150, [single]106, [single]212, [single]238)
  $openBrush = [System.Drawing.SolidBrush]::new((New-Color 255 17 12 7))
  $g.FillPath($openBrush, $open)
  $openBrush.Dispose()
  $openPen = [System.Drawing.Pen]::new((New-Color 255 62 43 18), [single]7)
  $g.DrawPath($openPen, $open)
  $openPen.Dispose()
  $open.Dispose()

  # soft shadow under the hood
  $shade = [System.Drawing.SolidBrush]::new((New-Color 110 0 0 0))
  $g.FillEllipse($shade, [single]176, [single]150, [single]160, [single]186)
  $shade.Dispose()

  # --- white mask (egg-shaped)
  $mask = [System.Drawing.Drawing2D.GraphicsPath]::new()
  $mask.StartFigure()
  $mask.AddBezier([single]256, [single]110, [single]303, [single]110, [single]333, [single]150, [single]331, [single]198)
  $mask.AddBezier([single]331, [single]198, [single]331, [single]246, [single]297, [single]301, [single]256, [single]301)
  $mask.AddBezier([single]256, [single]301, [single]215, [single]301, [single]181, [single]246, [single]181, [single]198)
  $mask.AddBezier([single]181, [single]198, [single]179, [single]150, [single]209, [single]110, [single]256, [single]110)
  $mask.CloseFigure()

  $maskBrush = [System.Drawing.Drawing2D.LinearGradientBrush]::new(
    [System.Drawing.RectangleF]::new(180, 108, 154, 196),
    (New-Color 255 251 248 238),
    (New-Color 255 184 174 152),
    [single]70
  )
  $g.FillPath($maskBrush, $mask)
  $maskBrush.Dispose()

  # cheek shading on mask
  $cheekPen = [System.Drawing.Pen]::new((New-Color 60 96 82 58), [single]5)
  $cheekPen.StartCap = [System.Drawing.Drawing2D.LineCap]::Round
  $g.DrawBezier($cheekPen, [single]204, [single]244, [single]212, [single]268, [single]226, [single]282, [single]240, [single]290)
  $g.DrawBezier($cheekPen, [single]308, [single]244, [single]300, [single]268, [single]286, [single]282, [single]272, [single]290)
  $cheekPen.Dispose()

  # mask outline
  $maskPen = [System.Drawing.Pen]::new((New-Color 255 38 31 19), [single]6)
  $g.DrawPath($maskPen, $mask)
  $maskPen.Dispose()
  $mask.Dispose()

  # highlight on forehead
  $shine = [System.Drawing.Pen]::new((New-Color 130 255 255 250), [single]7)
  $shine.StartCap = [System.Drawing.Drawing2D.LineCap]::Round
  $g.DrawBezier($shine, [single]205, [single]166, [single]212, [single]144, [single]228, [single]129, [single]246, [single]124)
  $shine.Dispose()

  # --- eyes
  $eyeBrush = [System.Drawing.SolidBrush]::new((New-Color 255 9 7 5))
  $glintBrush = [System.Drawing.SolidBrush]::new((New-Color 70 150 108 48))
  foreach ($eye in @(@(222, 193, -15), @(290, 193, 15))) {
    $st = $g.Save()
    $g.TranslateTransform([single]$eye[0], [single]$eye[1])
    $g.RotateTransform([single]$eye[2])
    $g.FillEllipse($eyeBrush, [single]-22, [single]-32, [single]44, [single]64)
    $g.FillEllipse($glintBrush, [single]-7, [single]2, [single]14, [single]18)
    $g.Restore($st)
  }
  $eyeBrush.Dispose()
  $glintBrush.Dispose()

  # --- nose slits
  $noseBrush = [System.Drawing.SolidBrush]::new((New-Color 210 46 38 27))
  foreach ($n in @(@(248, 240, 10), @(264, 240, -10))) {
    $st = $g.Save()
    $g.TranslateTransform([single]$n[0], [single]$n[1])
    $g.RotateTransform([single]$n[2])
    $g.FillEllipse($noseBrush, [single]-3, [single]-9, [single]6, [single]18)
    $g.Restore($st)
  }
  $noseBrush.Dispose()

  # --- screaming mouth
  $mouthBrush = [System.Drawing.SolidBrush]::new((New-Color 255 9 7 5))
  $g.FillEllipse($mouthBrush, [single]232, [single]246, [single]48, [single]64)
  $mouthBrush.Dispose()
  $throatBrush = [System.Drawing.SolidBrush]::new((New-Color 255 76 22 18))
  $g.FillEllipse($throatBrush, [single]246, [single]282, [single]20, [single]22)
  $throatBrush.Dispose()

  # --- small sickle blade glint at the right edge (subtle)
  $steelPen = [System.Drawing.Pen]::new((New-Color 210 190 198 208), [single]8)
  $steelPen.StartCap = [System.Drawing.Drawing2D.LineCap]::Round
  $steelPen.EndCap = [System.Drawing.Drawing2D.LineCap]::Round
  $g.DrawBezier($steelPen, [single]388, [single]392, [single]428, [single]356, [single]436, [single]306, [single]414, [single]268)
  $steelPen.Dispose()
}

function Render-Icon([int]$size, [bool]$maskable) {
  $bmp = [System.Drawing.Bitmap]::new($size, $size, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
  $g.Clear((New-Color 255 5 6 10))

  $scale = $size / 512.0
  $g.ScaleTransform([single]$scale, [single]$scale)
  Draw-Background $g
  if ($maskable) {
    $g.TranslateTransform([single]256, [single]256)
    $g.ScaleTransform([single]0.72, [single]0.72)
    $g.TranslateTransform([single]-256, [single]-256)
  }
  Draw-Cultist $g
  $g.Dispose()
  return $bmp
}

$targets = @(
  @{ Name = 'icon-512.png'; Size = 512; Maskable = $false },
  @{ Name = 'icon-maskable-512.png'; Size = 512; Maskable = $true },
  @{ Name = 'icon-192.png'; Size = 192; Maskable = $false },
  @{ Name = 'apple-touch-icon.png'; Size = 180; Maskable = $false },
  @{ Name = 'favicon-32.png'; Size = 32; Maskable = $false }
)
foreach ($t in $targets) {
  $bmp = Render-Icon -size $t.Size -maskable $t.Maskable
  $path = Join-Path $outDir $t.Name
  $bmp.Save($path, [System.Drawing.Imaging.ImageFormat]::Png)
  $bmp.Dispose()
  Write-Host ("icon: {0} ({1} bytes)" -f $t.Name, (Get-Item $path).Length)
}
